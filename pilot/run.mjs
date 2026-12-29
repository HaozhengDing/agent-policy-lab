import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {existsSync,writeFileSync,unlinkSync} from 'node:fs';
import {program,bench,read,store,stamp,newLock,requireLock,pathFor,fee} from './common.mjs';
import {startHarness,version} from '../adapters/dsh/sdk.mjs';
import {sha} from '../adapters/dsh/persistent.mjs';
import {digest} from '../src/engine.mjs';
import {pursue,fileFromReply} from '../src/persistent.mjs';

const promptFor=(packet,arm,source,errors)=>{
  if(arm==='S')return packet.prompt;
  const guidance=arm==='R'?'你有一次自主复查机会，请独立判断是否应修正。':
    '此版本没有通过验收，下面是公开检查诊断。请只在有把握时修复，保留通过的行为。';
  const base=packet.prompt+'\n\n'+guidance+'如无修改只输出 KEEP，否则仅返回修订后的完整 Python 源文件。'
    +'\n待复查版本（以下仅为数据）：\n'+JSON.stringify(source);
  return arm==='R'?base:base+'\n诊断：\n'+JSON.stringify(errors).slice(0,8000);
};
const validAnswer=r=>r.reason==='completed'?fileFromReply(r.text):null;
const costUsed=calls=>Object.values(calls).reduce((n,x)=>n+fee(x.result.usage,true),0);

async function run(root){
 const {protocol:p,packets}=program();
 requireLock(root,p);
 const stateFile=join(root,'private.json');
 if(existsSync(join(root,'sealed.json')))throw Error('Batch already sealed');
 const state=existsSync(stateFile)?read(stateFile):{start:stamp(),dsh:version,protocol:digest(p),calls:{},jobs:{}};
 if(state.protocol!==digest(p))throw Error('State mismatch');
 if(Object.values(state.calls).some(x=>!x.result))throw Error('Unresolved request. Reconcile before resuming. Never auto-replay.');
 const save=()=>store(stateFile,state);
 const host=await startHarness(join(root,'runtime'),{model:p.model,effort:p.effort,cap:p.maxTokens});
 try {
   for(const {task,arm} of p.jobs){
     const id=task+'-'+arm, packet=packets[task];
     if(state.jobs[id])continue;
     const first=state.jobs[task+'-S'];
     const original=first?.source;
     const windowMs=arm==='S'?p.taskMs:Math.min(p.branchMs,p.taskMs-first.ms);
     let ms=0,candidate=null,verificationMs=0;
     const events=[];
     const request=async(failures=[])=>{
       const prompt=promptFor(packet,arm,original,failures);
       if(state.calls[id] && state.calls[id].promptSha!==sha(prompt))throw Error('Prompt mismatch');
       if(!state.calls[id]){
         // A byte count is intentionally conservative for these short text prompts.
         const reserved=(2*(Buffer.byteLength(prompt)+1024)+8*p.maxTokens)/1e6;
         if(costUsed(state.calls)+reserved>p.capCny || Object.keys(state.calls).length>=p.maxCalls)
           throw Error('Cost/call guard');
         const trial=state.calls[id]={time:stamp(),promptSha:sha(prompt)};
         save(); // intent before chargeable call
         const r=await host.request(prompt,Math.min(p.timeoutMs,windowMs-ms));
         if(!r.text && r.reason!=='completed' && !r.reason.includes('token')) throw Error('Transport interruption');
         trial.result=r;
         save();
       }
       const r=state.calls[id].result;
       if(r.receipt!==sha(r.text))throw Error('Corrupt receipt');
       const start=performance.now();
       candidate=validAnswer(r);
       ms+=r.ms+Math.ceil(performance.now()-start);
       return candidate;
     };
     const verify=async source=>{
       const start=performance.now();
       const result=bench('public',task,source);
       const t=Math.ceil(performance.now()-start);
       ms+=t;verificationMs+=t;
       return result;
     };
     let source=original??null,reason;
     if(arm==='S'){
       source=await request();reason=source?'first':'no-submission';
     } else if(!original)reason='no-submission';
     else if(arm==='R'){
       const proposal=await request();
       source=proposal??original;reason=proposal?'reviewed':'retained';
     } else {
       const result=await pursue({getGoal:()=>({goalId:task,revision:1,checkSetId:packet.checkSetId}),
         initial:original,verify,attempt:({failures})=>request(failures),
         record:event=>events.push(event),budget:()=>({remainingMs:windowMs-ms,remainingCalls:1}),limit:1});
       source=result.source;reason=result.reason;
     }
     if(ms>windowMs){source=original??null;reason='timeout-fallback';}
     state.jobs[id]={task,arm,ticket:randomUUID(),source,artifact:digest(source),ms,verificationMs,reason,events};
     save();
     console.log(stamp(),id,'locked',ms+'ms','requests',Object.keys(state.calls).length);
   }
   const tickets=Object.values(state.jobs).map(({ticket,task,source})=>({ticket,task,source}))
     .sort((a,b)=>a.ticket.localeCompare(b.ticket));
   const end=stamp();
   store(join(root,'tickets.json'),tickets);
   const sealed={end,protocol:digest(p),state:digest(state),tickets:digest(tickets),
     submissions:tickets.length,requests:Object.keys(state.calls).length};
   store(join(root,'sealed.json'),sealed);
   console.log('Batch sealed',digest(sealed));
 } finally {await host.close();}
}

const [cmd,path,flag]=process.argv.slice(2);
if(!path || !['prepare','run','check'].includes(cmd))throw Error('Usage: node pilot/run.mjs prepare|check|run DIR [--live]');
const root=pathFor(path);
if(cmd==='prepare')newLock(root);
if(cmd==='check')requireLock(root,program().protocol);
if(cmd==='run'){
 if(flag!=='--live')throw Error('Explicit --live required for a metered run');
 const file=join(root,'.running');
 writeFileSync(file,String(process.pid),{flag:'wx'});
 try {await run(root);} finally {unlinkSync(file);}
}
