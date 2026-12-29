import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apply } from './index.mjs';

const current = { goalId: 'g', revision: 1, artifactId: 'v1', checkSetId: 'suite1' };
const evidence = { ...current, passed: true };
const agent = {};
const call = { agent, name: 'update_goal', arguments: { action: 'complete', goal_id: 'g', revision: 1 } };
function mount(config) {
  let guard;
  const events = [];
  apply({ tools: { guard(fn) { guard = fn; } } }, { onDecision: e => events.push(e), ...config });
  return { guard, events };
}

test('DSH observes only completion requests and omits user content', () => {
  const { guard, events } = mount();
  assert.equal(guard({ ...call, name: 'get_goal' }), undefined);
  for (const action of ['blocked', 'pause', 'resume', 'edit']) {
    assert.equal(guard({ ...call, arguments: { action } }), undefined);
  }
  assert.equal(guard({ ...call, arguments: { ...call.arguments, objective: 'private' } }), undefined);
  assert.deepEqual(events, [
    { type: 'goal.complete.request', mode: 'observe', status: 'unavailable', denied: false },
  ]);
});

test('DSH enforces the host snapshot for this agent, request and version', () => {
  let snapshot = { current, evidence };
  const { guard } = mount({ mode: 'enforce', readSnapshot: a => a === agent ? snapshot : undefined });
  assert.equal(guard(call), undefined);
  assert.ok(guard({ ...call, agent: {} }));
  assert.ok(guard({ ...call, arguments: { ...call.arguments, revision: 2 } }));
  assert.ok(guard({ ...call, arguments: { ...call.arguments, goal_id: 'other' } }));
  for (const patch of [{ goalId: 'other' }, { revision: 2 }, { artifactId: 'v2' },
                      { checkSetId: 'suite2' }, { passed: false }, { passed: 'true' }]) {
    snapshot = { current, evidence: { ...evidence, ...patch } };
    assert.ok(guard(call));
  }
});

test('DSH never treats model arguments, failed verification or async reads as proof', () => {
  for (const readSnapshot of [undefined, () => ({}), () => { throw Error('private'); },
                             async () => ({ current, evidence }), async () => { throw Error('private'); }]) {
    const { guard } = mount({ mode: 'enforce', readSnapshot, onDecision() { throw Error('private'); } });
    const result = guard({ ...call, arguments: { ...call.arguments, current, evidence } });
    assert.equal(typeof result, 'string');
    assert.ok(!result.includes('private'));
  }
  assert.throws(() => mount({ mode: 'typo' }));
});
