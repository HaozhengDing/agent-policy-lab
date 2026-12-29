import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,existsSync,unlinkSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {runGoal} from '../src/goal-file.mjs';

function scenario(t){
  const path=mkdtempSync(join(tmpdir(),'apl-unit-'));
  t.after(()=>rmSync(path,{recursive:true,force:true}));
  const root=join(path,'out'),file=join(path,'goal.json');
  writeFileSync(file,JSON.stringify({goalId:'g',revision:1,seconds:90,maxRepairs:2,
     objective:'test',initial:'bad',checks:[{input:1,expected:1}]}));
  const verify=source=>({passed:[source.trim()==='good'],failures:[]});
  return {root,file,verify,mode:'live'};
}

test('no requests in check mode and no silent reuse of a directory',async t=>{
  const spec=scenario(t);
  const off=await runGoal({...spec,mode:'check'});
  assert.equal(off.requests,0);assert(!existsSync(spec.root));
  const result=await runGoal({...spec,connect:async()=>({request:async()=>({text:'good',reason:'completed'}),close(){}})});
  assert.equal(result.reason,'deliver');
  assert.equal(readFileSync(join(spec.root,'candidate.py.txt'),'utf8'),'good\n');
  await assert.rejects(runGoal(spec),/EEXIST/);
  assert.deepEqual((await runGoal({...spec,mode:'resume-live'})).reason,'deliver');
});

test('pause after a response reuses it without a second call',async t=>{
  const spec=scenario(t), pause=join(spec.root,'PAUSE');
  const result=await runGoal({...spec, connect:async()=>({request:async()=>{
    writeFileSync(pause,'');return {text:'good',reason:'completed'};
  },close(){}})});
  assert.equal(result.reason,'pause');
  assert(!existsSync(join(spec.root,'candidate.py.txt')));
  unlinkSync(pause);
  const resumed=await runGoal({...spec,mode:'resume-live'});
  assert.equal(resumed.requests,1);assert.equal(resumed.reason,'deliver');
});

test('unconfirmed external work is not retried',async t=>{
  const spec=scenario(t);
  await assert.rejects(runGoal({...spec,connect:async()=>({request:async()=>{throw Error('network');},close(){}})}),/network/);
  await assert.rejects(runGoal({...spec,mode:'resume-live'}),/ambiguous/);
});
