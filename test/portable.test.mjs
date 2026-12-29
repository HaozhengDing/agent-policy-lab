import test from 'node:test';
import assert from 'node:assert/strict';
import {demo} from '../examples/portable.mjs';

test('portable example can deliver a verified non-code JSON artifact',async()=>{
  const x=await demo();
  assert.equal(x.reason,'deliver');
  assert.equal(x.requests,2);
  assert.deepEqual(x.invoice,{currency:'CNY',count:2,cents:425});
  assert.deepEqual(x.events,['repair','accept','repair','accept','deliver']);
});
test('portable example preserves the last improved invoice on regression',async()=>{
  const y=await demo({regress:true});
  assert.equal(y.reason,'rollback');
  assert.deepEqual(y.invoice,{currency:'CNY',count:2,cents:300});
  assert.deepEqual(y.passed,[true,true,false]);
});
