import test from 'node:test';
import assert from 'node:assert/strict';
import {trainSelector, selectArm, shadowCompare} from '../src/selector.mjs';

const rowset = (task, family, flag, wins, costs = [1,2,2]) =>
  ['S','R','V'].map((arm, i) => ({team:'A', task, family, arm,
    publicPass:arm === 'S' ? flag : !flag, passed:wins.includes(arm), calls:costs[i]}));
const train = [...rowset('a','data',true,'S'), ...rowset('b','data',false,'RV')];
const held = [...rowset('c','other',true,'S'), ...rowset('d','other',false,'R')];
const policy = trainSelector(train, {minGroup:1});

test('training ties, scarce groups, frozen choices and S-only routing', () => {
  assert.equal(policy.fixed,'S');
  assert.equal(selectArm(policy,true),'S');
  assert.equal(selectArm(policy,false),'R');
  assert.equal(trainSelector(train).onFail.arm,'S');
  assert.ok(trainSelector(train).onFail.fallback);
  assert.equal(trainSelector(rowset('x','f',true,'RV',[1,3,2])).fixed,'V');
  assert.throws(() => { policy.onFail.arm = 'V'; }, TypeError);
  assert.throws(() => policy.trainTasks.pop(), TypeError);
  assert.throws(() => selectArm(policy,undefined), /publicPass/);
});

test('strict splits and one complete team per task', () => {
  assert.throws(() => shadowCompare({...policy,trainFamilies:[]},held), /provenance/);
  assert.throws(() => shadowCompare(policy, rowset('a','other',true,'V')), /task leakage/);
  assert.throws(() => shadowCompare(policy, rowset('z','data',true,'V')), /family leakage/);
  assert.throws(() => shadowCompare(policy, held.map(r=>({...r,team:'P'}))), /team mismatch/);
  for (const malformed of [[], held.slice(1), [...held,held[0]],
    held.map((r,i)=>i ? r : {...r,family:'x'}), held.map((r,i)=>i ? r : {...r,team:'P'}),
    held.map(r=>({...r,calls:NaN})), held.map(r=>({...r,publicPass:1}))]) {
    assert.throws(() => trainSelector(malformed));
    assert.throws(() => shadowCompare(policy,malformed));
  }
});

test('shadow scores are paired and never deploy automatically', () => {
  const s = shadowCompare(policy,held);
  assert.deepEqual(s.fixed,{n:2,passed:1,calls:2});
  assert.deepEqual(s.candidate,{n:2,passed:2,calls:3});
  assert.deepEqual(s.blockers,['small_sample','extra_calls']);
  const toggled = held.map(r => r.arm === 'S' ? r : {...r,publicPass:!r.publicPass});
  assert.deepEqual(shadowCompare(policy,toggled),s);
  const bad = shadowCompare(policy,rowset('z','other',false,'S'));
  assert.equal(bad.regressions,1);
  assert.ok(bad.blockers.includes('regression'));
  const good = shadowCompare(policy,rowset('z','other',false,'R',[1,1,1]),{minTest:1});
  assert.deepEqual(good.blockers,[]);
  assert.equal(good.autoDeploy,false);
});
