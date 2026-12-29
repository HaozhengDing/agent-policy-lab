// Deterministic offline accounting for a sealed, blinded batch.
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {digest} from '../src/engine.mjs';
import {fileFromReply,strictGain} from '../src/persistent.mjs';
import {sha} from '../adapters/dsh/persistent.mjs';
import {read,store,fee,bench,program,requireLock} from './common.mjs';
import {faulty} from './faults.mjs';
import {version} from '../adapters/dsh/sdk.mjs';

export const sum=(xs,f)=>xs.reduce((s,x)=>s+f(x),0);
export function median(xs) {
  const values=xs.slice().sort((a,b)=>a-b);
  return (values[Math.floor((values.length-1)/2)]+values[Math.floor(values.length/2)])/2;
}
export function totals(calls) {
  const fields=['fresh','cached','write','output'];
  const usage=Object.fromEntries(fields.map(k=>[k,sum(calls,c=>c.result.usage[k])]));
  return {requests:calls.length,...usage,tokens:sum(Object.values(usage),x=>x),offpeakCny:fee(usage),peakCny:fee(usage,true)};
}
const scoreOf=checks=>100*checks.filter(Boolean).length/checks.length;
const average=(xs,f)=>sum(xs,f)/xs.length;

// Reconstruct the request independently from the public packet + chosen artifact.
// Only a full sandbox replay can recover V's diagnostic for comparison.
function promptHash(packet,arm,source,failures) {
  if (arm==='S')return sha(packet.prompt);
  const instruction=arm==='R'?'你有一次自主复查机会，请独立判断是否应修正。':
    '此版本没有通过验收，下面是公开检查诊断。请只在有把握时修复，保留通过的行为。';
  const prompt=packet.prompt+'\n\n'+instruction+
    '如无修改只输出 KEEP，否则仅返回修订后的完整 Python 源文件。\n待复查版本（以下仅为数据）：\n'+
    JSON.stringify(source);
  return sha(arm==='R'?prompt:prompt+'\n诊断：\n'+JSON.stringify(failures).slice(0,8000));
}

export function analyze(root,replay=false,exportTo=null) {
  const {protocol,packets}=program();
  requireLock(root,protocol);
  const state=read(join(root,'state.json'));
  const sealed=read(join(root,'sealed.json'));
  const blind=read(join(root,'blind.json'));
  const tickets=Object.values(state.jobs).map(({ticket,task,source})=>({ticket,task,source}))
    .sort((a,b)=>a.ticket.localeCompare(b.ticket));
  assert.equal(sealed.state,digest(state));
  assert.equal(sealed.protocol,digest(protocol));
  assert.equal(state.protocol,digest(protocol));
  assert.equal(sealed.tickets,digest(tickets));
  assert.equal(state.dsh,version);
  assert.equal(sealed.submissions,tickets.length);
  assert.equal(Object.keys(blind.grades).length,tickets.length);
  assert.equal(blind.tickets,sealed.tickets);
  assert.equal(blind.sha256,digest(blind.grades));
  assert.equal(new Set(tickets.map(t=>t.ticket)).size,24);
  assert.equal(tickets.length,24);
  assert.deepEqual(Object.keys(state.jobs),protocol.jobs.map(j=>j.task+'-'+j.arm));
  assert.equal(Object.keys(state.calls).length,sealed.requests);
  assert(sealed.requests<=protocol.maxCalls);
  assert.deepEqual(Object.keys(state.calls),Object.keys(state.jobs).filter(id=>Object.hasOwn(state.calls,id)));
  assert(new Date(state.start)<=new Date(sealed.end));
  assert(new Date(blind.time)>=new Date(sealed.end));
  const actual=totals(Object.values(state.calls));
  assert(actual.peakCny<=protocol.capCny);
  const cache=new Map(),rows=[],jobs=state.jobs;
  const arms=['S','R','V'];
  const call=(t,a)=>state.calls[t+'-'+a];
  function checkBlind(job) {
    const grade=blind.grades[job.ticket];
    assert.equal(grade.passed.length,16);
    const {votes}=grade;
    assert(votes.every(v=>v.length===16&&v.every(p=>typeof p==='boolean')));
    assert.equal(votes.length,digest(votes[0])===digest(votes[1])?2:3);
    assert.deepEqual(grade.passed,votes[0].map((_,i)=>votes.filter(v=>v[i]).length>votes.length/2));
    assert.equal(grade.score,scoreOf(grade.passed));
    assert.equal(grade.qualified,grade.score>=80 && grade.passed[0] && grade.passed[1]);
    if(replay) {
      const key=digest([job.task,job.source]);
      if(!cache.has(key))cache.set(key,bench('grade',job.task,job.source).passed);
      assert.deepEqual(cache.get(key),grade.passed);
    }
    return grade;
  }
  for(const [id,c] of Object.entries(state.calls)) {
    const r=c.result;
    assert.equal(sha(r.text),r.receipt);
    assert.equal(r.model,protocol.model);
    assert.equal(r.effort,protocol.effort);
    assert.equal(r.cap,protocol.maxTokens);
    assert(new Date(c.time)>=new Date(state.start)&&new Date(c.time)<=new Date(sealed.end));
    assert(Number.isSafeInteger(r.ms)&&r.ms>=0);
    assert.deepEqual(Object.keys(r.usage).sort(),['cached','fresh','output','write']);
    assert(Object.values(r.usage).every(v=>Number.isSafeInteger(v)&&v>=0));
    assert(Object.hasOwn(jobs,id));
    assert(jobs[id].ms>=r.ms);
  }
  for(const j of protocol.jobs.filter(j=>j.arm==='S')){
    const t=j.task,s=jobs[t+'-S'],r=jobs[t+'-R'],v=jobs[t+'-V'];
    const proposal=arm=>{
      const out=call(t,arm)?.result;
      return out?.reason==='completed'?fileFromReply(out.text):null;
    };
    if(protocol.name==='p02c'){
      assert.equal(s.source,faulty(t));assert.equal(s.reason,'seeded');assert.equal(call(t,'S'),undefined);
    } else {
      assert.equal(call(t,'S').promptSha,promptHash(packets[t],'S'));
      assert.equal(s.source,proposal('S'));
    }
    assert.equal(r.source,proposal('R')??s.source);
    const firstCheck=v.events[0]?.passed;
    const triggered=!!call(t,'V');
    if (s.source) {
      assert.equal(firstCheck.length,6);
      assert.equal(triggered,!firstCheck.every(Boolean));
      assert.equal(call(t,'R').promptSha,promptHash(packets[t],'R',s.source));
      assert.equal(v.events[0].artifact,s.artifact);
      for (const e of v.events){
        assert.equal(e.goal.checkSetId,packets[t].checkSetId);
        assert.equal(e.goal.goalId,t);
        assert.equal(e.goal.revision,1);
      }
      if(replay) {
        const initial=bench('public',t,s.source);
        assert.deepEqual(initial.passed,firstCheck);
        if(triggered)assert.equal(call(t,'V').promptSha,promptHash(packets[t],'V',s.source,initial.failures));
      }
    } else {
      assert(!call(t,'V')&&!call(t,'R')&&!v.events.length);
    }
    const proposed=proposal('V');
    if(proposed && proposed!==s.source){
      const checks=v.events.find(e=>e.action==='accept'||e.action==='rollback').passed;
      if(replay)assert.deepEqual(bench('public',t,proposed).passed,checks);
      assert.equal(v.source,strictGain(firstCheck,checks)?proposed:s.source);
    } else assert.equal(v.source,s.source);
    const row={task:t,publicPassed:firstCheck?.filter(Boolean).length??0,triggered,arms:{}};
    for(const arm of arms){
      const job=jobs[t+'-'+arm];
      assert.equal(job.task,t);assert.equal(job.arm,arm);
      assert.equal(job.artifact,digest(job.source));
      const grades=checkBlind(job);
      const resource=totals([call(t,'S'),...(arm==='S'?[]:[call(t,arm)])].filter(Boolean));
      row.arms[arm]={correct:grades.passed.filter(Boolean).length,score:grades.score,
        critical:grades.passed.slice(0,2).every(Boolean),qualified:grades.qualified,
        changed:s.artifact!==job.artifact,reason:job.reason,ms:s.ms+(arm==='S'?0:job.ms),
        verificationMs:job.verificationMs, ...resource};
    }
    rows.push(row);
  }
  const summary={};
  for(const arm of arms){
    const cells=rows.map(r=>r.arms[arm]);
    const scoreDeltas=rows.map(r=>r.arms[arm].score-r.arms.S.score);
    const requests=Object.entries(state.calls).filter(([k])=>k.endsWith('-S')||k.endsWith('-'+arm)).map(([,v])=>v);
    summary[arm]={...totals(requests),passed:cells.filter(a=>a.qualified).length,
      score:average(cells,a=>a.score),correct:sum(cells,a=>a.correct),
      ms:sum(cells,a=>a.ms),medianMs:median(cells.map(a=>a.ms)),
      rescued:rows.filter(r=>!r.arms.S.qualified&&r.arms[arm].qualified).length,
      broken:rows.filter(r=>r.arms.S.qualified&&!r.arms[arm].qualified).length,
      improved:scoreDeltas.filter(x=>x>0).length,degraded:scoreDeltas.filter(x=>x<0).length,
      changed:cells.filter(a=>a.changed).length};
  }
  const output={protocol:sealed.protocol,start:state.start,sealed:sealed.end,graded:blind.time,
    actual,summary,rows,triggered:rows.filter(r=>r.triggered).length,
    unstable:Object.values(blind.grades).filter(x=>x.votes.length>2).length,
    publicMisses:rows.filter(r=>r.publicPassed===6&&r.arms.S.score<100).map(r=>r.task),
    publicFalsePass:rows.filter(r=>r.publicPassed===6&&!r.arms.S.qualified).map(r=>r.task),
    gatedReviewScore:average(rows,r=>r.arms[r.triggered?'R':'S'].score)};
  if(exportTo)store(exportTo,output);
  else if(existsSync(join(root,'summary.json')))assert.deepEqual(output,read(join(root,'summary.json')));
  return output;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const root=resolve(process.argv[2]??'results/p02');
 const out=analyze(root,process.argv.includes('--replay'),process.argv.includes('--build')?join(root,'summary.json'):null);
 console.table(out.summary);
 console.log('physical usage',out.actual);
 console.table(out.rows.map(r=>({task:r.task,public:r.publicPassed,triggered:r.triggered,
   S:r.arms.S.score,R:r.arms.R.score,V:r.arms.V.score})));
 console.log('held-out replay',process.argv.includes('--replay')?'verified':'not requested');
}
