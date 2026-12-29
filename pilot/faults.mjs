// Predefined single mistakes. There is no reference to model answers or held-out grades.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {dir} from './common.mjs';

export const replacements={
  CL1:['ensure_ascii=False','ensure_ascii=True','Escapes non-ASCII export data'],
  CL2:['ROUND_HALF_EVEN','ROUND_HALF_UP','Rounds halfway cases away from zero'],
  CH1:['path[path.index(key):]+[key]','path+[key]','Includes an unrelated prefix in a cycle diagnostic'],
  CH2:['seen.add(eid)','if oid in orders or action=="open":seen.add(eid)','Forgets event IDs rejected before opening'],
  DL1:["u+=q*(12 if unit=='box' else 1)","u+=q","Mixes boxes with pieces"],
  DL2:[["if state=='paid' and value is not None:","                orders[customer].append([day,value])"].join('\n'),
       ["if state=='paid':","                orders[customer].append([day,value or 0])"].join('\n'),
       'Treats a missing payment as zero in the lag sequence'],
  DH1:["record('R',key,day,","record('R',key,payments[pid][1],",'Attributes refunds to the payment date'],
  DH2:['snapshot<t<=end','snapshot<=t<=end','Applies an event already reflected in opening inventory']
};
export function faulty(task){
  if(!Object.hasOwn(replacements,task))throw Error('Unknown fault');
  const [a,b]=replacements[task];
  const source=readFileSync(join(dir,'references',task+'.py'),'utf8').replaceAll('\r\n','\n');
  if(!source.includes(a))throw Error('Fault definition is stale');
  return source.replaceAll(a,b);
}
