import {digest, taskFingerprint, callsUsed} from './engine.mjs';

const sum=(items,field)=>items.reduce((s,i)=>s+i[field],0);
function usage(steps) {
  const calls=steps.flatMap(s=>s.outputs);
  const known=calls.filter(o=>[o.input,o.output].every(v=>Number.isSafeInteger(v)&&v>=0));
  return {calls:calls.length, knownTokens:sum(known,'input')+sum(known,'output'),
          missingUsage:calls.length-known.length, errors:calls.filter(c=>c.error).length};
}

export function report(batch,tasks) {
  if (!batch.finishedAt || !batch.trials.length || batch.trials.some(t=>!t.done))
    throw Error('批次尚未封存，暂不评分');
  if (batch.tasksFingerprint!==taskFingerprint(tasks)) throw Error('题目集不匹配');
  const rows=[];
  for (const t of batch.trials) {
    const task=tasks.find(k=>k.id===t.id);
    const paired={};
    for (const arm of ['S','R','V']) {
      const result=t.results[arm];
      if (digest(result.answer)!==result.artifactId) throw Error('候选内容与摘要不一致');
      const grade=result.answer===null?{passed:false,score:0}:task.grade(structuredClone(result.answer));
      const included=Object.entries(t.steps).filter(([k])=>
        ['first','merge'].includes(k)||(arm==='R'&&k==='review')||(arm==='V'&&k.startsWith('verify')));
      paired[arm]={task:t.id,family:task.family,team:t.team,arm,...grade,
        ...usage(included.map(([,s])=>s)), ms:result.ms,reason:result.reason,
        publicPass:result.answer!==null && task.publicCheck(result.answer).length===0};
      rows.push(paired[arm]);
    }
    for(const arm of ['S','R','V']) {
      const p=paired[arm];
      p.rescue=Number(!paired.S.passed && p.passed);
      p.regression=Number(paired.S.passed && !p.passed);
      p.extraMs=p.ms-paired.S.ms;
    }
  }
  const groups=[];
  for (const team of batch.options.teams) for(const arm of ['S','R','V']) {
    const set=rows.filter(r=>r.team===team&&r.arm===arm);
    groups.push({team,arm,n:set.length,passed:set.filter(r=>r.passed).length,
      meanScore:+(sum(set,'score')/set.length).toFixed(2),
      rescued:sum(set,'rescue'),regressed:sum(set,'regression'),
      publicFalsePass:set.filter(r=>r.publicPass&&!r.passed).length,
      ms:sum(set,'ms'),calls:sum(set,'calls'),knownTokens:sum(set,'knownTokens'),
      missingUsage:sum(set,'missingUsage'),errors:sum(set,'errors')});
  }
  const actual=usage(batch.trials.flatMap(t=>Object.values(t.steps)));
  if(actual.calls!==callsUsed(batch)) throw Error('计量不一致');
  return {schema:1,provider:batch.options.provider, model:batch.options.model,
    note:batch.options.provider==='scripted'?'预设候选演练，不能推断模型或策略优劣。':
      '微任务接线检查。公开判题代码与样本不足以支持泛化结论。',
    actual,groups,rows};
}
