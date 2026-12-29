// Public checks only. A strategy never receives a hidden score or another arm's answer.
import {digest} from './engine.mjs';
import {decide} from './policy.mjs';

export function fileFromReply(text) {
  const cleaned=text.trim();
  if(!cleaned || cleaned==='KEEP')return null;
  const block=cleaned.match(/^```(?:python|py)?[ \t]*\r?\n([\s\S]*?)\r?\n```$/i);
  const code=(block?block[1]:cleaned).trimEnd();
  return code.trim()?code+'\n':null;
}

export function strictGain(oldChecks, proposed) {
  if(!Array.isArray(oldChecks) || !oldChecks.length || !Array.isArray(proposed)
    || oldChecks.length!==proposed.length || ![...oldChecks,...proposed].every(v=>typeof v==='boolean'))
    throw Error('Invalid check vectors');
  return oldChecks.every((ok,i)=>!ok||proposed[i]) && proposed.some((ok,i)=>ok&&!oldChecks[i]);
}

export function nextAction(goal,source,pass,limits) {
  if(!Array.isArray(pass) || !pass.length || pass.some(x=>typeof x!=='boolean'))throw Error('Invalid checks');
  const target={...goal,artifactId:digest(source)};
  const evidence={...target,passed:pass.every(Boolean)};
  return decide({...limits,target,evidence});
}

// Host adapters own persistence, resource metering and external effects.
// getGoal() is re-checked before every commit, including after asynchronous work.
export async function pursue({getGoal,initial,verify,attempt,budget,record,limit=1}) {
  const goal=structuredClone(getGoal());
  if(!Number.isSafeInteger(limit)||limit<0)throw Error('Invalid limit');
  let source=initial, round=0, checks;
  const same=()=>digest(goal)===digest(getGoal());
  const stop=reason=>({source,round,reason,passed:checks?.passed??[]});
  const checkStop=()=>{
    if(!same())return 'superseded';
    const b=budget();
    if(b.cancelled)return 'cancel';
    if(b.paused)return 'pause';
    if(!(Number.isFinite(b.remainingMs)&&b.remainingMs>0))return 'deadline';
    if(b.awaitingEvent)return 'wait';
  };
  if(!source)return stop('no-submission');
  while(true){
    const before=checkStop();
    if(before)return stop(before);
    if(!checks)checks=await verify(source);
    const after=checkStop();
    if(after)return stop(after);
    const b=budget();
    const action=nextAction(goal,source,checks.passed,{...b,
      remainingCalls:Math.min(limit-round,b.remainingCalls)});
    await record({goal,round,action,artifact:digest(source),passed:checks.passed});
    if(action!=='repair')return stop(checkStop()??action);
    const ready=checkStop();
    if(ready || !(budget().remainingCalls>0))return stop(ready??'limit');
    const next=await attempt({source,failures:checks.failures,round:++round});
    const interrupted=checkStop();
    if(interrupted)return stop(interrupted);
    if(!next || next===source)return stop('unchanged');
    const revised=await verify(next);
    const late=checkStop();
    if(late)return stop(late);
    const accepted=strictGain(checks.passed,revised.passed);
    await record({goal,round,action:accepted?'accept':'rollback',artifact:digest(next),passed:revised.passed});
    const moved=checkStop();
    if(moved)return stop(moved);
    if(!accepted)return stop('rollback');
    source=next;
    checks=revised;
  }
}
