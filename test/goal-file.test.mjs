import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,existsSync,unlinkSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {runGoal,goalStatus} from '../src/goal-file.mjs';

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
  assert.equal(goalStatus(spec.root).reason,'pause');
  assert(!existsSync(join(spec.root,'candidate.py.txt')));
  unlinkSync(pause);
  const resumed=await runGoal({...spec,mode:'resume-live'});
  assert.equal(resumed.requests,1);assert.equal(resumed.reason,'deliver');
});

test('unconfirmed external work is not retried',async t=>{
  const spec=scenario(t);
  await assert.rejects(runGoal({...spec,connect:async()=>({request:async()=>{throw Error('network');},close(){}})}),/network/);
  assert.equal(goalStatus(spec.root).reason,'unconfirmed');
  await assert.rejects(runGoal({...spec,mode:'resume-live'}),/ambiguous/);
});

test('cancelled work and outdated goals cannot write candidates',async t=>{
  for(const cause of ['cancel','superseded']){
    const spec=scenario(t);
    const result=await runGoal({...spec,connect:async()=>({request:async()=>{
      assert.equal(goalStatus(spec.root).pending,true);
      if(cause==='cancel')writeFileSync(join(spec.root,'CANCEL'),'');
      else writeFileSync(spec.file,JSON.stringify({revision:2}));
      return {text:'good',reason:'completed'};
    },close(){}})});
    assert.equal(result.reason,cause);
    assert.equal(result.saved,false);
    assert(!existsSync(join(spec.root,'candidate.py.txt')));
    assert.equal(goalStatus(spec.root).reason,cause);
  }
});

test('a saved report cannot certify a different candidate or changed ledger',async t=>{
  const spec=scenario(t);
  await runGoal({...spec,verify:()=>({passed:[true]})});
  assert.equal(goalStatus(spec.root).requests,0);
  writeFileSync(join(spec.root,'candidate.py.txt'),'replacement');
  await assert.rejects(runGoal({...spec,mode:'resume-live'}),/candidate was changed/);
  const file=join(spec.root,'progress.json');
  const value=JSON.parse(readFileSync(file,'utf8'));
  value.deadline+=600000;
  writeFileSync(file,JSON.stringify(value));
  assert.throws(()=>goalStatus(spec.root),/integrity/);
});

test('when a later iteration regresses, persist the earlier improvement',async t=>{
  const spec=scenario(t);
  let attempts=0;
  const result=await runGoal({...spec,verify:version=>({
    passed:({bad:[true,false,false],better:[true,true,false],worse:[false,true,true]})[version.trim()],
    failures:[]}),connect:async()=>({request:async()=>({
      reason:'completed',text:++attempts===1?'better':'worse'}),close(){}})});
  assert.equal(result.reason,'rollback');
  assert.equal(result.requests,2);
  assert.equal(readFileSync(join(spec.root,'candidate.py.txt'),'utf8'),'better\n');
  assert.deepEqual(goalStatus(spec.root).passed,[true,true,false]);
});

test('cap changes must be explicit, bounded, and forwarded to DSH',async t=>{
  const spec=scenario(t);
  const task=JSON.parse(readFileSync(spec.file,'utf8'));
  for(const maxTokens of [null, 0, -1, 1.5, 32769, '6144']){
    writeFileSync(spec.file,JSON.stringify({...task,maxTokens}));
    await assert.rejects(runGoal(spec),/contract/);
  }
  writeFileSync(spec.file,JSON.stringify({...task,maxTokens:32768}));
  const out=await runGoal({...spec,connect:async(_root,options)=>{
    assert.equal(options.cap,32768);
    return {request:async()=>({text:'good',reason:'completed'}),close(){}};
  }});
  assert.equal(out.reason,'deliver');
});

test('do not silently round integers outside the safe range in a JSON goal',async t=>{
  const spec=scenario(t);
  writeFileSync(spec.file,readFileSync(spec.file,'utf8').replace('"expected":1','"expected":9007199254740993'));
  await assert.rejects(runGoal(spec),/Unsafe JSON number/);
  assert(!existsSync(spec.root));
});
