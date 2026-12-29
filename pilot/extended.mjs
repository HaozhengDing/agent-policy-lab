// Reproduce P02B and P02C without invalidating P02's implementation digests.
// Build a private, byte-checked variant of the exact P02 sources.
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {basename,dirname,join,resolve,relative,isAbsolute} from 'node:path';
import {dir,read,program} from './common.mjs';
import {sha} from '../adapters/dsh/persistent.mjs';
import {findDSH} from '../adapters/dsh/sdk.mjs';
import assert from 'node:assert/strict';

const faults=process.argv.includes('--faults');
const [action,path,...extra]=process.argv.slice(2).filter(a=>a!=='--faults');
if(!path || !['prepare','check','run','score','analyze'].includes(action))
  throw Error('node pilot/extended.mjs prepare|check|run|score|analyze DIR [--faults] [--live] [--replay]');
const root=resolve(path);
const source=resolve(dir,'..');
const {protocol}=read(join(source,'results/p02/freeze.json'));
assert.deepEqual(program().protocol,protocol);
const tmpParent=resolve(process.env.APL_WORK||tmpdir());
mkdirSync(tmpParent,{recursive:true});
const scratch=mkdtempSync(join(realpathSync(tmpParent),faults?'p02c-':'p02b-'));
function buildAndRun(){
  const files=[...Object.keys(protocol.implementation),'analyze.mjs','faults.mjs','../docs/persistent-02b.zh.md'];
  if(faults)files.push('seed.mjs','../docs/persistent-02c.zh.md');
  for(const path of files){
    const file=resolve(dir,path),rel=relative(source,file);
    if(isAbsolute(rel)||rel.startsWith('..')) throw Error('Invalid source path');
    const out=join(scratch,rel);
    let data=readFileSync(file,'utf8').replaceAll('\r\n','\n');
    if(protocol.implementation[path])assert.equal(sha(data),protocol.implementation[path]);
    if(path==='common.mjs'){
      data=data.replace("name:'p02',","name:'p02b',")
        .replace('maxTokens:6144','maxTokens:32768')
        .replace('capCny:3','capCny:2.5')
        .replace("'../docs/persistent-02.zh.md',","'../docs/persistent-02.zh.md','../docs/persistent-02b.zh.md',");
      assert(data.includes('maxTokens:32768')&&data.includes('capCny:2.5'));
      if(faults)data=data.replace("name:'p02b',","name:'p02c',")
        .replace('maxCalls:24, capCny:2.5','maxCalls:16, capCny:1.35')
        .replace("'../docs/persistent-02b.zh.md',","'../docs/persistent-02b.zh.md','../docs/persistent-02c.zh.md','seed.mjs','faults.mjs',");
    }
    if(path==='../adapters/dsh/pilot.patch.yml')data=data.replace('maxTokens: 6144','maxTokens: 32768');
    mkdirSync(dirname(out),{recursive:true});
    writeFileSync(out,data);
  }
  const sub=faults && action==='prepare'?['seed.mjs',root]:
    ['analyze','score'].includes(action)?[action+'.mjs',root]:['run.mjs',action,root];
  const env={...process.env};
  if(action==='run')env.APL_DSH_BIN=findDSH();
  else delete env.DEEPSEEK_API_KEY;
  const result=spawnSync(process.execPath,[...sub,...extra],{cwd:join(scratch,'pilot'),env,stdio:'inherit',windowsHide:true});
  if(result.error)throw result.error;
  process.exitCode=result.status??1;
}
try {
  buildAndRun();
} finally {
  const actual=realpathSync(scratch);
  if(actual!==scratch || dirname(actual)!==realpathSync(tmpParent) || !/^p02[bc]-[A-Za-z0-9]{6}$/.test(basename(actual)))
    throw Error('Unexpected temporary directory, leaving files in place');
  rmSync(actual,{recursive:true,maxRetries:2});
}
