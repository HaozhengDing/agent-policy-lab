// Offline comparison for one team in one fully crossed report.
// S = submit, R = review, V = check and repair. Earlier wins the final tie.
const arms = ['S', 'R', 'V'];
const id = s => typeof s === 'string' && s.length > 0 && s === s.trim();
const positive = n => Number.isSafeInteger(n) && n > 0;

function pairs(rows) {
  if (!Array.isArray(rows) || !rows.length) throw Error('empty split');
  const team = rows[0]?.team;
  const byTask = new Map();
  for (const r of rows) {
    if (!r || ![r.task, r.family, r.team].every(id) || !arms.includes(r.arm) ||
        !positive(r.calls) || typeof r.passed !== 'boolean' || typeof r.publicPass !== 'boolean')
      throw Error('invalid row');
    if (r.team !== team) throw Error('mixed teams');
    if (!byTask.has(r.task)) byTask.set(r.task, {task:r.task, family:r.family});
    const p = byTask.get(r.task);
    if (p.family !== r.family) throw Error('inconsistent task family');
    if (p[r.arm]) throw Error('duplicate branch');
    p[r.arm] = r;
  }
  const items = [...byTask.values()];
  for (const p of items) {
    if (!arms.every(a => p[a])) throw Error('missing branch');
    if (p.R.calls < p.S.calls || p.V.calls < p.S.calls) throw Error('inconsistent call counts');
  }
  return {team, items};
}

function totals(rows) {
  const passed = rows.filter(r => r.passed).length;
  const calls = rows.reduce((n, r) => n + r.calls, 0);
  if (!Number.isSafeInteger(calls)) throw Error('call count overflow');
  return {n:rows.length, passed, calls};
}

function best(items) {
  // Identical task denominators, so comparing pass counts compares pass rates.
  return arms.map(arm => ({arm, ...totals(items.map(p => p[arm]))}))
    .sort((a, b) => b.passed - a.passed || a.calls - b.calls)[0].arm;
}

export function trainSelector(trainRows, {minGroup = 3} = {}) {
  if (!positive(minGroup)) throw Error('invalid minGroup');
  const {team, items} = pairs(trainRows);
  const fixed = best(items);
  const group = flag => {
    const sub = items.filter(p => p.S.publicPass === flag);
    const fallback = sub.length < minGroup;
    return Object.freeze({n:sub.length, fallback, arm:fallback ? fixed : best(sub)});
  };
  return Object.freeze({
    team, fixed, minGroup, onPass:group(true), onFail:group(false),
    trainTasks:Object.freeze(items.map(p => p.task).sort()),
    trainFamilies:Object.freeze([...new Set(items.map(p => p.family))].sort())
  });
}

// Only the first submission's public check is available at decision time.
export function selectArm(policy, publicPass) {
  if (typeof publicPass !== 'boolean') throw Error('expected S.publicPass');
  return (publicPass ? policy.onPass : policy.onFail).arm;
}

export function shadowCompare(policy, testRows, {minTest = 10} = {}) {
  if (!positive(minTest)) throw Error('invalid minTest');
  const {team, items} = pairs(testRows);
  const ids = a => Array.isArray(a) && a.length && a.every(id) && new Set(a).size === a.length;
  if (!ids(policy.trainTasks) || !ids(policy.trainFamilies) ||
      policy.onPass?.n + policy.onFail?.n !== policy.trainTasks.length ||
      ![policy.fixed, policy.onPass.arm, policy.onFail.arm].every(arm => arms.includes(arm)))
    throw Error('invalid policy provenance');
  if (team !== policy.team) throw Error('team mismatch');
  const tasks = new Set(policy.trainTasks), families = new Set(policy.trainFamilies);
  for (const p of items) {
    if (tasks.has(p.task)) throw Error('task leakage');
    if (families.has(p.family)) throw Error('family leakage');
  }
  const baseline = items.map(p => p[policy.fixed]);
  const routed = items.map(p => p[selectArm(policy, p.S.publicPass)]);
  const fixed = totals(baseline), candidate = totals(routed);
  const regressions = baseline.filter((r, i) => r.passed && !routed[i].passed).length;
  const blockers = [];
  if (candidate.n < minTest) blockers.push('small_sample');
  if (regressions) blockers.push('regression');
  if (candidate.calls > fixed.calls) blockers.push('extra_calls');
  if (candidate.passed <= fixed.passed && candidate.calls >= fixed.calls) blockers.push('no_gain');
  return {fixed, candidate, regressions, blockers, autoDeploy:false};
}
