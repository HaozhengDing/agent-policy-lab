import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newBatch,execute,callsUsed,digest} from '../src/engine.mjs';
import {decide,evidenceMatches} from '../src/policy.mjs';
import {report} from '../src/report.mjs';
import {deepseek} from '../adapters/deepseek.mjs';
import {scripted} from '../adapters/scripted.mjs';
import {tasks} from '../tasks/index.mjs';
const one=tasks.slice(0,1), fixture=scripted(tasks);
const make=(set=one,opts={})=>newBatch(set,{teams:['A'],provider:'scripted',seed:18,
  maxCalls:60,timeoutMs:2000,repairs:2,...opts});

test('evidence is bound to four identifiers, positive revision and strict success',()=>{
  const target={goalId:'g',revision:1,artifactId:'v',checkSetId:'c'};
  const evidence={...target,passed:true};
  const options={target,evidence,remainingMs:100,remainingCalls:1};
  assert(evidenceMatches(target,evidence));
  for(const key in target) assert(!evidenceMatches(target,{...evidence,[key]:'stale'}));
  assert(!evidenceMatches({},{passed:true}));
  assert(!evidenceMatches(target,{...evidence,passed:'true'}));
  assert.equal(decide(options),'deliver');
  assert.equal(decide({...options,paused:true}),'pause');
  assert.equal(decide({...options,cancelled:true}),'cancel');
  assert.equal(decide({...options,remainingMs:0}),'deadline');
  assert.equal(decide({...options,evidence:null,awaitingEvent:true}),'wait');
  assert.equal(decide({...options,evidence:null,remainingCalls:0}),'limit');
  assert.equal(decide({...options,evidence:null,noProgress:true}),'stalled');
});

test('paired report counts shared first work once, with rescues, regressions and false positives',async()=>{
  const b=make(tasks,{teams:['A','P']});
  assert.throws(()=>report(b,tasks));
  assert.equal(b.worst,60);
  await execute(b,tasks,fixture);
  const r=report(b,tasks);
  assert.equal(r.actual.calls,44);
  assert.equal(callsUsed(b),44);
  assert.equal(r.rows.length,36);
  for (const g of r.groups.filter(x=>x.arm==='R'))
    assert.deepEqual([g.rescued,g.regressed,g.publicFalsePass],[2,2,4]);
  b.trials[0].results.S.answer={corrupt:1};
  assert.throws(()=>report(b,tasks));
  await assert.rejects(execute(b,tasks,fixture));
});

test('call ceiling validated before work, order deterministic, hashes independent of key order',()=>{
  assert.throws(()=>make(one,{maxCalls:3}));
  assert.throws(()=>make(one,{teams:['F']}));
  assert.deepEqual(make(tasks).trials,make(tasks).trials);
  assert.equal(digest({b:2,a:1}),digest({a:1,b:2}));
});

test('no grade during work and both branches read the initial draft in isolation',async()=>{
  const b=make();
  const task={...one[0],grade(){throw Error('early grading');}};
  const seen=[];
  await execute(b,[task],async (i,signal)=>{
    assert.deepEqual(Object.keys(i).sort(),['answers','id','issues','prompt','role']);
    if(i.role!=='first') {
      assert.deepEqual(i.answers,[task.fixture.first]);
      i.answers[0].units=-1;
      assert.equal(i.issues.length>0,i.role==='verify');
    }
    seen.push(i.role);
    return fixture(i,signal);
  });
  assert.deepEqual(seen.sort(),['first','review','verify']);
  assert.deepEqual(b.trials[0].results.S.answer,task.fixture.first);
});

test('a completed request is reused after a crash before submission',async()=>{
  let copy, total=0;
  const ask=i=>{total++;return fixture(i);};
  await assert.rejects(execute(make(),one,ask,b=>{
    if (b.trials[0].steps.first?.outputs) {copy=structuredClone(b);throw Error('stop');}
  }));
  await execute(copy,one,ask);
  assert.equal(total,3);
  assert.equal(report(copy,one).actual.errors,0);
});

test('an unresolved request is not repeated during explicit resume',async()=>{
  const b=make();
  b.trials[0].steps.first={roles:['first']};
  let count=0;
  await execute(b,one,()=>{count++;});
  const r=report(b,one);
  assert.equal(count,0);
  assert.equal(r.actual.missingUsage,1);
  assert(r.rows.every(x=>!x.passed));
  assert.equal(b.trials[0].steps.first.outputs[0].error,'interrupted_unknown');
});

test('parallel timeout retains another on-time candidate and never restarts the merge',async()=>{
  const b=make(one,{teams:['P'],timeoutMs:50});
  await execute(b,one,async i=>i.role==='other'?new Promise(()=>{}):fixture(i));
  assert.deepEqual(b.trials[0].results.S.answer,one[0].fixture.first);
  assert.equal(b.trials[0].results.S.reason,'partial_team');
  assert(!b.trials[0].steps.merge);
  assert.equal(report(b,one).actual.errors,1);
});

test('an unchanged failing candidate stops early, budgets are not refilled',async()=>{
  const b=make();
  await execute(b,one,async ()=>({answer:one[0].fixture.first}));
  assert.equal(b.trials[0].results.V.reason,'stalled');
  assert.equal(report(b,one).actual.calls,3);
});

test('invalid provider configuration stops subsequent dispatch and preserves the error',async()=>{
  const b=make(tasks);let count=0;
  await assert.rejects(execute(b,tasks,async ()=>{count++;return {error:'http_401'};}),/401/);
  assert.equal(count,1);
  assert.equal(b.trials[0].steps.first.outputs[0].error,'http_401');
  assert.throws(()=>report(b,tasks));
});

test('DeepSeek adapter posts JSON, sends no fixtures or keys in prompts and discards auxiliary text',async()=>{
  let response={ok:true,json:async()=>({choices:[{finish_reason:'stop',
    message:{content:'{"total":86}',reasoning_content:'excluded'}}],usage:{prompt_tokens:10,completion_tokens:4}})};
  const ask=deepseek({model:'deepseek-flash',key:'LOCAL_TEST_KEY',request:async(url,options)=>{
    assert.equal(url,'https://api.deepseek.com/chat/completions');
    assert.equal(options.redirect,'error');
    assert(!options.body.includes('LOCAL_TEST_KEY'));
    assert(!options.body.includes('fixture'));
    const body=JSON.parse(options.body);
    assert.equal(body.response_format.type,'json_object');
    assert.equal(body.max_tokens,768);
    return response;
  }});
  const input={role:'first',prompt:'题目',fixture:'fixture'};
  const answer=await ask(input);
  assert.deepEqual(answer.answer,{total:86});
  assert.equal(answer.input,10);
  assert(!JSON.stringify(answer).includes('excluded'));
  response={ok:true,json:async()=>({choices:[{finish_reason:'stop',message:{content:'  '}}]})};
  assert.equal((await ask(input)).error,'invalid_json');
  response={ok:false,status:401};
  assert.equal((await ask(input)).error,'http_401');
});
