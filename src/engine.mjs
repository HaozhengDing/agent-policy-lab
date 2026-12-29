import {createHash} from 'node:crypto';
import {decide} from './policy.mjs';

const canon = x => Array.isArray(x) ? x.map(canon) :
  x !== null && typeof x === 'object'
    ? Object.fromEntries(Object.keys(x).sort().map(k => [k,canon(x[k])])) : x;
export const digest = x => createHash('sha256').update(JSON.stringify(canon(x))).digest('hex');

export function newBatch(tasks, options) {
  const {teams, seed, maxCalls, timeoutMs, repairs} = options;
  if (!Array.isArray(teams) || !teams.length || !teams.every(t => ['A','P'].includes(t))
    || new Set(teams).size !== teams.length || !tasks.length ||
    new Set(tasks.map(t=>t.id)).size !== tasks.length) throw Error('invalid teams/tasks');
  if (![maxCalls,timeoutMs,repairs,seed].every(Number.isSafeInteger) ||
      repairs < 1 || repairs > 10 || timeoutMs <= 0 || timeoutMs > 2_000_000_000)
    throw Error('invalid limits');
  const worst = tasks.length * teams.reduce((n,t)=> n + (t==='A'?1:3) + 1 + repairs,0);
  if (maxCalls < worst) throw Error('完整试验需要的调用次数上限为 ' + worst + '，当前上限过低');
  const sorted = (items, key) => [...items].sort((a,b) =>
    digest([seed,key,a]).localeCompare(digest([seed,key,b])));
  const trials = sorted(tasks.map(t=>t.id),'task').flatMap(id=>
    sorted(teams,id).map(team => ({
      id, team, order:sorted(['R','V'],[id,team]), steps:{}, results:{}
    })));
  return {schema:1, options:{...options}, worst, tasksFingerprint:taskFingerprint(tasks),
    startedAt:new Date().toISOString(), trials};
}

export const taskFingerprint = tasks => digest(tasks.map(t=>[t.id,t.prompt,t.checkSetId]));
export const callsUsed = state => state.trials.reduce((n,t)=>n+
  Object.values(t.steps).reduce((m,s)=>m+s.roles.length,0),0);
const elapsed = t => Math.ceil(performance.now()-t);

// Exactly one host writer per batch. An unresolved intent is never sent twice.
// Timings cover model requests and public checks, excluding checkpoint IO and operator pauses.
export async function execute(state, tasks, ask, save=()=>{}) {
  if (state.schema !== 1 || state.tasksFingerprint !== taskFingerprint(tasks))
    throw Error('题目或版本与检查点不符');
  for (const trial of state.trials) for (const r of Object.values(trial.results))
    if (digest(r.answer)!==r.artifactId) throw Error('恢复时发现候选与摘要不一致');
  const {maxCalls,timeoutMs,repairs} = state.options;
  for (const trial of state.trials) {
    if (trial.done) continue;
    const {steps,results,team,id} = trial;
    const task = tasks.find(t=>t.id===id);
    async function invoke(key, roles, remaining, answers=[], issues=[]) {
      if (Object.hasOwn(steps,key)) {
        if (!steps[key].outputs) {
          steps[key].outputs=roles.map(()=>({error:'interrupted_unknown'}));
          steps[key].ms=remaining;
          save(state);
        }
        return steps[key];
      }
      if (remaining<=0 || callsUsed(state)+roles.length>maxCalls)
        return {outputs:roles.map(()=>({error:'limit'})), ms:0};
      const step = steps[key]={roles};
      save(state);
      const start=performance.now();
      const controller=new AbortController();
      let timer;
      const timedOut = new Promise(resolve => {
        timer=setTimeout(()=>{controller.abort();resolve({error:'deadline'});},remaining);
      });
      async function attempt(role) {
        try {
          const input=structuredClone({id, role, prompt:task.prompt, answers, issues});
          const out=await Promise.race([ask(input,controller.signal),timedOut]);
          if (!out || typeof out!=='object') return {error:'provider'};
          const {input:i,output:o,cached,servedModel,fingerprint}=out;
          const meta={input:i,output:o,cached,servedModel,fingerprint};
          if (out.error) return {...meta,error: /^(http_\d{3}|deadline|incomplete|invalid_json)$/.test(out.error) ? out.error : 'provider'};
          if (elapsed(start)>remaining) return {...meta,error:'deadline'};
          if (!out.answer || typeof out.answer!=='object' || Array.isArray(out.answer))
            return {...meta,error:'invalid_json'};
          return {...meta,answer:structuredClone(out.answer)};
        } catch { return {error:controller.signal.aborted?'deadline':'provider'}; }
      }
      step.outputs=await Promise.all(roles.map(attempt));
      clearTimeout(timer);
      step.ms=elapsed(start);
      save(state);
      const stop=step.outputs.find(o=>/^http_(400|401|402|403|404|422|429)$/.test(o.error));
      if (stop) throw Error(stop.error+' 已停止后续派工，请检查服务配置或额度。失败记录已保存。');
      return step;
    }
    if (!results.S) {
      const initial=await invoke('first',team==='A'?['first']:['first','other'],timeoutMs);
      const drafts=initial.outputs.filter(o=>o.answer).map(o=>o.answer);
      let ms=initial.ms, answer=drafts[0]??null;
      let reason=answer?'submitted':'no_submission';
      if(team==='P') {
        // Precommitted fallback order, independent of scores.
        reason='partial_team';
        if(drafts.length===2) {
          const merge=await invoke('merge',['merge'],timeoutMs-ms,drafts);
          ms+=merge.ms;
          if(merge.outputs[0].answer) {answer=merge.outputs[0].answer; reason='merged';}
          else reason='merge_fallback';
        }
        if(!answer) reason='no_submission';
      }
      results.S={answer,ms,reason,artifactId:digest(answer)};
      save(state);
    }
    const first=results.S;
    for(const branch of trial.order) {
      if (results[branch]) continue;
      let {answer,ms}=first;
      let reason='no_submission';
      const checks=[];
      if(answer && branch==='R') {
        const review=await invoke('review',['review'],timeoutMs-ms,[answer]);
        ms+=review.ms;
        const outcome=review.outputs[0];
        if(outcome.answer) {answer=outcome.answer; reason='reviewed';}
        else reason='fallback_'+outcome.error;
      } else if(answer) {
        const seen=new Set();
        for(let i=0;;i++) {
          const target={goalId:id,revision:1,checkSetId:task.checkSetId,artifactId:digest(answer)};
          const start=performance.now();
          const issues=task.publicCheck(structuredClone(answer));
          if (!Array.isArray(issues) || !issues.every(s=>typeof s==='string')) throw Error('invalid checker');
          // Reuse recorded timing when resuming after a completed repair request.
          const checkMs=trial.checkTimes?.[i]??elapsed(start);
          (trial.checkTimes??=[])[i]=checkMs;
          ms+=checkMs;
          const evidence={...target,passed:!issues.length};
          checks.push({...evidence,issues});
          reason=decide({target,evidence,remainingMs:timeoutMs-ms,remainingCalls:repairs-i,
            noProgress:seen.has(target.artifactId)});
          if (reason!=='repair') break;
          seen.add(target.artifactId);
          const repair=await invoke('verify'+i,['verify'],timeoutMs-ms,[answer],issues);
          ms+=repair.ms;
          if(!repair.outputs[0].answer) {reason='fallback_'+repair.outputs[0].error; break;}
          answer=repair.outputs[0].answer;
        }
      }
      results[branch]={answer,ms,reason,artifactId:digest(answer),checks};
      save(state);
    }
    trial.done=true;
    save(state);
  }
  state.finishedAt??=new Date().toISOString();
  save(state);
  return state;
}
