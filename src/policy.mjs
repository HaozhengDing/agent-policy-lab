// Pure decisions. Only the host owns the current target and verification evidence.
const validId = v => typeof v === 'string' && v.trim().length > 0;

export function evidenceMatches(target, evidence) {
  if (!target || !evidence || evidence.passed !== true) return false;
  return Number.isSafeInteger(target.revision) && target.revision > 0 &&
    target.revision === evidence.revision &&
    ['goalId', 'artifactId', 'checkSetId'].every(k =>
      validId(target[k]) && target[k] === evidence[k]);
}

// A stop without evidence leaves the candidate available, never certified.
// A wait is a decision for the host; this library cannot wake an offline process.
export function decide({target, evidence, paused, cancelled, awaitingEvent,
                        remainingMs, remainingCalls, noProgress = false}) {
  if (cancelled) return 'cancel';
  if (paused) return 'pause';
  if (!(Number.isFinite(remainingMs) && remainingMs > 0)) return 'deadline';
  if (evidenceMatches(target, evidence)) return 'deliver';
  if (awaitingEvent) return 'wait';
  if (!Number.isSafeInteger(remainingCalls) || remainingCalls <= 0) return 'limit';
  if (noProgress) return 'stalled';
  return 'repair';
}
