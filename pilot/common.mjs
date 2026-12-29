import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readFileSync,writeFileSync,renameSync,existsSync,mkdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {sha} from '../adapters/dsh/persistent.mjs';
import {plan} from '../plan.mjs';
import {digest} from '../src/engine.mjs';
export const dir=dirname(fileURLToPath(import.meta.url));
export const read=f=>JSON.parse(readFileSync(f,'utf8'));
export const store=(f,v)=>{
  mkdirSync(dirname(f),{recursive:true,mode:0o700});
  const t=f+'.tmp';
  writeFileSync(t,JSON.stringify(v,null,2)+'\n',{mode:0o600,flush:true});
  renameSync(t,f);
};
export const stamp=()=>new Date().toISOString();
export function bench(action,task,source){
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>
    /^(PATH|TEMP|TMP|USERPROFILE|LOCALAPPDATA|HOME|WINDIR|SYSTEMROOT|LANG|APL_WSL)$/i.test(k)));
  const p=spawnSync(process.env.APL_PYTHON??(process.platform==='win32'?'python':'python3'),
    ['-B','-X','utf8',join(dir,'bench.py')],{env,windowsHide:true,
      input:JSON.stringify({action,task,source}),encoding:'utf8',timeout:action==='calibrate'?240000:35000,
      maxBuffer:4*1024*1024});
  if(p.status!==0)throw Error('Bench process failed: '+(p.stderr??p.error??p.status));
  return JSON.parse(p.stdout);
}
export function program(){
 const manifest=bench('manifest'), ids=manifest.packets.map(p=>p.task);
 const jobs=plan().filter(r=>r[4]==='A').map(r=>({task:r[2],arm:r[5]}));
 const codeFiles=['common.mjs','run.mjs','score.mjs','isolate.py','worker.py','bench.py',
   'specs.py','cases.py','data_cases.py','../plan.mjs','../src/engine.mjs','../src/persistent.mjs',
   '../src/policy.mjs','../adapters/dsh/sdk.mjs','../adapters/dsh/persistent.mjs',
   '../adapters/dsh/pilot.patch.yml','../docs/persistent-02.zh.md',...ids.map(k=>'references/'+k+'.py')];
 const implementation=Object.fromEntries(codeFiles.map(k=>[k,sha(readFileSync(join(dir,k),'utf8').replaceAll('\r\n','\n'))]));
 const protocol={name:'p02',seed:20261229,model:'deepseek-flash',effort:'high',maxTokens:6144,
   maxCalls:24, capCny:3, timeoutMs:240000, branchMs:300000, taskMs:1800000,
   jobs,implementation,publicPackets:digest(manifest.packets),heldOut:manifest.suiteHashes};
 return {protocol,packets:Object.fromEntries(manifest.packets.map(p=>[p.task,p]))};
}
export function requireLock(root,protocol){
 const file=join(root,'freeze.json');
 if(!existsSync(file)||digest(read(file).protocol)!==digest(protocol))
   throw Error('Frozen input or implementation mismatch. Use the exact pilot commit.');
}
export function newLock(root){
 const file=join(root,'freeze.json');
 if(existsSync(file))throw Error('Cannot replace a frozen study');
 const {protocol}=program();
 const calibration=bench('calibrate');
 const lock={version:1,created:stamp(),protocol,calibration};
 store(file,lock);
 console.log('Ready',digest(lock));
}
export const fee=(u,peak=false)=>((u.fresh+u.write)+u.cached*.02+u.output*4)*(peak?2:1)/1e6;
export const pathFor=s=>resolve(s);
