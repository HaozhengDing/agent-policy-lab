import {digest} from './src/engine.mjs';
import {pathToFileURL} from 'node:url';

export function plan(seed=20261229) {
  if(!Number.isSafeInteger(seed)) throw Error('seed must be an integer');
  const sort=(values,key)=>[...values].sort((a,b)=>digest([seed,key,a]).localeCompare(digest([seed,key,b])));
  const byDomain=['C','D'].map(d=>sort(['L1','L2','H1','H2'].map(k=>d+k),d));
  if(seed%2) byDomain.reverse();
  const ids=byDomain[0].flatMap((x,i)=>[x,byDomain[1][i]]);
  const orders=sort(['ADF','AFD','DAF','DFA','FAD','FDA'],'teams');
  const [a,b,c]=orders[0];
  orders.push(b+c+a,c+a+b);
  const first=[],next=[];
  const rv={A:new Set(sort(ids,'A').slice(0,4)),F:new Set(sort(ids,'F').slice(0,4))};
  for(const [i,id] of ids.entries()) for(const team of orders[i]) {
    const job=id+'-'+team;
    first.push([job,'',id,'initial',team,'S',1800]);
    if(team==='D')continue;
    for(const arm of rv[team].has(id)?'RV':'VR') next.push([job+'-'+arm,job,id,'continuation',team,arm,300]);
  }
  return [...first,...next];
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const rows=plan(process.argv[2]===undefined?undefined:Number(process.argv[2]));
  console.log('job,parent,task,phase,team,branch,max_seconds');
  for(const row of rows) console.log(row.join(','));
}
