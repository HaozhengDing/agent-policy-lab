// One row per paired task and batch. Numeric costs include the shared S once per arm.
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {dir,read} from './common.mjs';

const root=join(dir,'../results');
const output=join(root,'pairs.csv');
const columns=['correct','qualified','critical','reason','requests','ms','verificationMs',
               'fresh','cached','output','tokens','offpeakCny'];
const table=[['batch','task','initial','public_passed','v_triggered',
  ...['S','R','V'].flatMap(a=>columns.map(k=>a+'_'+k)),
  'V_minus_R_correct','R_minus_V_ms','R_minus_V_estimated_cny']];
for(const name of ['p02','p02b','p02c']){
  const {rows}=read(join(root,name,'summary.json'));
  for(const {task,arms,publicPassed,triggered} of rows){
    const {S,R,V}=arms;
    const initial=name==='p02c'?'seeded':S.reason==='no-submission'?'missing':'generated';
    table.push([name,task,initial,initial==='missing'?'':publicPassed,triggered,
      ...[S,R,V].flatMap(a=>columns.map(k=>k==='offpeakCny'?a[k].toFixed(8):a[k])),
      V.correct-R.correct,R.ms-V.ms,(R.offpeakCny-V.offpeakCny).toFixed(8)]);
  }
}
assert(table.length===25&&table.every(row=>row.length===table[0].length));
assert(table.flat().every(x=>x!==undefined&&/^[-\w.]*$/.test(x)));
const text=table.map(row=>row.join(',')).join('\n')+'\n';
if(process.argv.includes('--build'))writeFileSync(output,text);
else assert.equal(readFileSync(output,'utf8').replaceAll('\r\n','\n'),text);
console.log('Matched 8 paired tasks in each of 3 separate batches.');
