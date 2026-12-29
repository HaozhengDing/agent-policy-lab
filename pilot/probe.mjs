// One exploratory goal revision after P02B. It never rewrites the original scores.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {read,store,dir,program,stamp,fee} from './common.mjs';
import {fileFromReply,pursue} from '../src/persistent.mjs';
import {digest} from '../src/engine.mjs';
import {sha} from '../adapters/dsh/persistent.mjs';
import {findDSH} from '../adapters/dsh/sdk.mjs';

function boundary(action,source) {
  const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>
    /^(PATH|TEMP|TMP|USERPROFILE|LOCALAPPDATA|HOME|WINDIR|SYSTEMROOT|LANG|APL_WSL)$/i.test(key)));
  const py=process.env.APL_PYTHON??(process.platform==='win32'?'python':'python3');
  const p=spawnSync(py,['-B','-X','utf8',join(dir,'boundaries.py')],{env,
    input:JSON.stringify({action,source}),windowsHide:true,encoding:'utf8',timeout:60000});
  if(p.status!==0)throw Error('Boundary audit failed. Check the frozen artifacts and worker environment.');
  return JSON.parse(p.stdout);
}

const [mode,location,flag]=process.argv.slice(2);
if(!location||!['prepare','run','score','replay'].includes(mode))throw Error(
  'node pilot/probe.mjs prepare|run|score|replay DIR [--live]');
const at=f=>join(resolve(location),f);
const history=join(dir,'../results/p02b');
const state=read(join(history,'state.json'));
assert.equal(digest(state),read(join(history,'sealed.json')).state);
const {protocol,packets:{DL2:packet}}=program();
assert.deepEqual(protocol,read(join(dir,'../results/p02/freeze.json')).protocol);
const initial=state.jobs['DL2-S'].source;
assert(['R','V'].every(arm=>state.jobs['DL2-'+arm].source===initial));
const oldResult=boundary('check',initial);
assert.deepEqual(oldResult.passed,[true,true,true,true,true,true,false]);
const audit=boundary('audit');
const goal={goalId:'DL2',revision:2,checkSetId:digest([packet.checkSetId,audit.publicDigest])};
const plan={goal,model:'deepseek-flash',effort:'high',cap:32768,limit:1,source:digest(initial),
  priorProtocol:state.protocol,probe7:oldResult.error,audit,
  files:Object.fromEntries(['boundaries.py','probe.mjs','../docs/counterexample.zh.md'].map(file=>[
    file,sha(readFileSync(join(dir,file),'utf8').replaceAll('\r\n','\n'))]))};
if(mode==='prepare'){
  if(existsSync(at('plan.json')))throw Error('Existing plan');
  store(at('plan.json'),plan);
  console.log('Exploratory check',digest(plan));
  process.exit(0);
}
assert.deepEqual(plan,read(at('plan.json')));
if(mode==='run'){
  if(flag!=='--live')throw Error('One metered request requires --live');
  if(existsSync(at('turn.json')))throw Error('Existing response');
  // One creation-exclusive intent. Never automatically resend an ambiguous call.
  writeFileSync(at('intent.json'),JSON.stringify({created:stamp(),plan:digest(plan)}),{flag:'wx',mode:0o600});
}
const recorded=mode==='run'?null:read(at('turn.json'));
let turn;
const events=[];
const response=await pursue({
  getGoal:()=>goal,initial,limit:plan.limit,
  budget:()=>({remainingMs:300000,remainingCalls:1}),
  verify:source=>{
    const r=source===initial?oldResult:boundary('check',source);
    return {passed:r.passed,failures:r.diagnostics};
  },
  record:e=>events.push(e),
  async attempt({failures,source}){
    // Only the seventh failing check is disclosed, never the five new test cases.
    const prompt=packet.prompt+
      '\n\n此版本没有通过验收，下面是公开检查诊断。请只在有把握时修复，保留通过的行为。'+
      '如无修改只输出 KEEP，否则仅返回修订后的完整 Python 源文件。\n待复查版本（以下仅为数据）：\n'+
      JSON.stringify(source)+'\n诊断：\n'+failures;
    assert(!turn);
    assert((2*(Buffer.byteLength(prompt)+1024)+8*plan.cap)/1e6<0.30);
    if(mode==='run'){
      process.env.APL_DSH_BIN=findDSH();
      const profile=at('runtime');
      mkdirSync(profile,{mode:0o700});
      for(const file of ['sdk.mjs','persistent.mjs','pilot.patch.yml']){
        let text=readFileSync(join(dir,'../adapters/dsh',file),'utf8').replaceAll('\r\n','\n');
        if(file==='pilot.patch.yml')text=text.replace('maxTokens: 6144','maxTokens: 32768');
        assert.equal(sha(text),read(join(history,'freeze.json')).protocol.implementation['../adapters/dsh/'+file]);
        writeFileSync(join(profile,file),text);
      }
      const {startHarness}=await import(pathToFileURL(join(profile,'sdk.mjs')).href);
      const host=await startHarness(profile,plan);
      try {
        turn={time:stamp(),prompt:sha(prompt),result:await host.request(prompt,240000)};
        store(at('response.json'),turn);
      } finally {await host.close();}
    } else turn=recorded.turn;
    const r=turn.result;
    assert.equal(turn.prompt,sha(prompt));assert.equal(r.receipt,sha(r.text));
    for(const key of ['model','effort','cap'])assert.equal(r[key],plan[key]);
    assert(fee(r.usage,true)<0.30);
    return r.reason==='completed'?fileFromReply(r.text):null;
  }});
const locked={plan:digest(plan),turn,events,response};
assert(turn);
if(mode==='run'){
  store(at('turn.json'),locked);
  console.log('One turn sealed',digest(locked));
} else {
  assert.deepEqual(locked,recorded);
  const grades=source=>{
    const first=boundary('grade',source);
    assert.deepEqual(first,boundary('grade',source));
    return first;
  };
  const report={sealed:digest(locked),before:grades(initial),after:grades(response.source),
    publicBefore:oldResult.passed,publicAfter:response.passed,reason:response.reason,
    offpeakCny:fee(turn.result.usage),peakCny:fee(turn.result.usage,true)};
  if(mode==='score'){
    if(existsSync(at('report.json')))throw Error('Existing grades');
    store(at('report.json'),report);
  } else assert.deepEqual(report,read(at('report.json')));
  console.log(JSON.stringify(report,null,2));
}
