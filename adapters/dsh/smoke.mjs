// Optional integration probe. See README.md for the two pinned DSH dependencies.
import { Context, Service } from '@deepseek-ai/cordis';
import { ToolsService, defineTool } from '@deepseek-ai/dsh-tools';
import assert from 'node:assert/strict';
import * as guard from './index.mjs';

class StubPrompt extends Service {
  constructor(ctx) { super(ctx, 'systemPrompt'); }
  tools() {}
}

const root = new Context();
try {
  await root.plugin(StubPrompt);
  await root.plugin(ToolsService);
  const agent = {};
  const current = { goalId: 'G', revision: 1, artifactId: 'A', checkSetId: 'C' };
  let evidence;
  const seen = [];
  let executed = 0;
  // A harmless tool with the relevant arguments, without a live DSH session.
  const entry = defineTool({
    name: 'update_goal', description: 'Probe.', host: 'independent',
    parameters: {
      action: { type: 'string', required: true, description: 'Action' },
      goal_id: { type: 'string', required: true, description: 'Goal' },
      revision: { type: 'number', required: true, description: 'Revision' },
    },
    output: { schema: { type: 'string' }, render: (_, text) => [{ type: 'text', text }] },
    async execute() { executed++; return 'done'; },
  });
  root.tools.setRoot({
    include() { return () => {}; },
    get(name) { return name === entry.name ? entry : undefined; },
    getAll() { return [entry]; },
  });
  const plugin = await root.plugin(guard, {
    mode: 'enforce',
    readSnapshot: a => a === agent ? { current, evidence } : undefined,
    onDecision: event => seen.push(event),
  });
  async function send(action = 'complete') {
    const calls = [{
      id: crypto.randomUUID(), name: 'update_goal',
      arguments: JSON.stringify({ action, goal_id: 'G', revision: 1 }),
    }];
    const output = await root.tools.execute({ calls, agent, signal: new AbortController().signal });
    return output.results[0].result;
  }
  assert.ok((await send()).isError);
  assert.equal(executed, 0);
  evidence = { ...current, passed: true };
  assert.equal((await send()).value, 'done');
  current.artifactId = 'A2';
  assert.ok((await send()).isError);
  assert.equal((await send('pause')).value, 'done');
  assert.deepEqual(seen.map(e => e.status), ['unavailable', 'verified', 'unverified']);
  assert.equal(executed, 2);
  await plugin.dispose();
  assert.equal((await send()).value, 'done');
  console.log('DSH guard probe passed with ToolsService and a simulated update_goal body.');
} finally {
  await root.fiber.dispose();
}
