// A deterministic, model-free example for a non-code artifact: an invoice export.
import {pursue} from '../src/persistent.mjs';
import {digest} from '../src/engine.mjs';
import {pathToFileURL} from 'node:url';

export async function demo({regress=false}={}) {
  const records=[{id:'A',cents:300},{id:'B',cents:125}];
  const rules=[
    ['currency', x=>x.currency==='CNY'],
    ['count', x=>x.count===records.length],
    ['total', x=>x.cents===records.reduce((n,r)=>n+r.cents,0)]
  ];
  const goal={goalId:'invoice',revision:1,checkSetId:digest([records,'rules-v1'])};
  const events=[];
  const until=Date.now()+30_000;
  let remainingCalls=2;
  const result=await pursue({
    getGoal:()=>goal,
    initial:JSON.stringify({currency:'CNY',count:1,cents:300}),
    limit:2,
    budget:()=>({remainingMs:until-Date.now(),remainingCalls}),
    verify(source){
      let invoice;
      try{invoice=JSON.parse(source);}catch{}
      const passed=rules.map(([,check])=>Boolean(invoice&&check(invoice)));
      return {passed,failures:rules.flatMap(([name],i)=>passed[i]?[]:[name])};
    },
    async attempt({source,failures}){
      // Replace this callback with a metered worker. Never let it edit the rules.
      remainingCalls--;
      const next=JSON.parse(source);
      if(failures.includes('count'))next.count=records.length;
      else if(failures.includes('total')) {
        next.cents=records[0].cents+records[1].cents;
        if(regress)next.currency='EUR';
      }
      return JSON.stringify(next);
    },
    record:event=>events.push(event.action)
  });
  return {events,reason:result.reason,passed:result.passed,
    requests:2-remainingCalls,invoice:JSON.parse(result.source)};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  console.log(await demo({regress:process.argv.includes('--regress')}));
}
