import { evidenceMatches } from '../../src/policy.mjs';

export const name = 'agent-lab-goal-guard';
export const inject = ['tools'];

const denial = 'Completion requires passing checks on the current goal revision and artifact. Ask the host verifier to check this version.';

// Guards run synchronously. Async work belongs to the host's separate verifier.
function inspect(exec, readSnapshot) {
  if (!readSnapshot || !exec.agent) return 'unavailable';
  try {
    // Never let the model choose a receipt, a file path or a verifier.
    const snapshot = readSnapshot(exec.agent);
    if (typeof snapshot?.then === 'function') {
      Promise.resolve(snapshot).catch(() => {});
      return 'unavailable';
    }
    const { current, evidence } = snapshot ?? {};
    const args = exec.arguments;
    if (!current || !evidence) return 'unavailable';
    if (args.goal_id !== current.goalId || args.revision !== current.revision)
      return 'stale-request';
    return evidenceMatches(current, evidence) === true
      ? 'verified' : 'unverified';
  } catch {
    return 'unavailable';
  }
}

export function apply(ctx, { mode = 'observe', readSnapshot, onDecision } = {}) {
  if (mode !== 'observe' && mode !== 'enforce') throw new TypeError('Use observe or enforce.');
  if (readSnapshot !== undefined && typeof readSnapshot !== 'function')
    throw new TypeError('readSnapshot must be a synchronous host function.');
  if (onDecision !== undefined && typeof onDecision !== 'function')
    throw new TypeError('onDecision must be a host function.');
  // Cordis tracks the registered guard and removes it on plugin disposal.
  ctx.tools.guard(exec => {
    if (exec.name !== 'update_goal' || exec.arguments?.action !== 'complete') return;
    const status = inspect(exec, readSnapshot);
    const denied = mode === 'enforce' && status !== 'verified';
    const event = Object.freeze({ type: 'goal.complete.request', mode, status, denied });
    try {
      if (onDecision) Promise.resolve(onDecision(event)).catch(() => {});
      else ctx.logger.info(`goal.complete.request mode=${mode} status=${status} denied=${denied}`);
    } catch {
      // Optional diagnostics must neither allow a denied request nor fail a valid one.
    }
    return denied ? denial : undefined;
  });
}
