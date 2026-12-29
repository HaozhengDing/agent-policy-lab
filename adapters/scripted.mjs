// Deterministic plumbing exercise, never evidence of model performance.
export function scripted(tasks) {
  const entries = new Map(tasks.map(t => [t.id, t.fixture]));
  return async ({id, role}) => {
    const field = role === 'verify' || role === 'review' ? role : 'first';
    return {answer:structuredClone(entries.get(id)[field]), input:0, output:0, cached:0};
  };
}
