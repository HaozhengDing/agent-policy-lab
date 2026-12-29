import test from 'node:test';
import assert from 'node:assert/strict';
import {pursue,strictGain,fileFromReply} from '../src/persistent.mjs';

const sample=()=>{
 const goal={goalId:'a',revision:1,checkSetId:'a1'};
 const log=[];
 const checks={s:[true,false,false],m:[true,true,false],z:[true,true,true],r:[false,true,true]};
 return {getGoal:()=>goal, initial:'s',limit:2, log,record:e=>log.push(e),
   verify:async s=>({passed:checks[s],failures:[]}),
   attempt:async ({round})=>round===1?'m':'z',budget:()=>({remainingMs:1500,remainingCalls:2})};
};
test('two bounded repair rounds and stopping on public pass',async()=>{
 const tracking=sample(), res=await pursue(tracking);
 assert.equal(res.reason,'deliver'); assert.equal(res.round,2);
 assert.deepEqual(tracking.log.map(x=>x.action),['repair','accept','repair','accept','deliver']);
 assert.equal((await pursue({...sample(),initial:'z'})).round,0);
 assert.equal((await pursue({...sample(),limit:1})).reason,'limit');
});
test('regressions roll back, even when more tests pass overall',async()=>{
 const res=await pursue({...sample(),attempt:async()=>'r'});
 assert.equal(res.reason,'rollback'); assert.equal(res.source,'s');
 assert.throws(()=>strictGain([],[]));
 assert.throws(()=>strictGain([false],[1]));
});
test('reject stale answers, pause, wait or cancel without another dispatch',async()=>{
 const s=sample();
 s.attempt=async()=>{s.getGoal().revision++;return 'z';};
 assert.equal((await pursue(s)).reason,'superseded');
 for(const [key,reason] of [['paused','pause'],['cancelled','cancel'],['awaitingEvent','wait']]){
    assert.equal((await pursue({...sample(),budget:()=>({[key]:true,remainingMs:2})})).reason,reason);
 }
});
test('normalise one complete Markdown fence without fabricating a file',()=>{
 assert.equal(fileFromReply('KEEP'),null);
 assert.equal(fileFromReply('```python\nx=1\n```'),'x=1\n');
 assert.equal(fileFromReply('x=2'),'x=2\n');
});
