// Make a portable HTML report from the published data. No fetches or dependencies.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';
import assert from 'node:assert/strict';
import {dir,read} from './common.mjs';
import {digest} from '../src/engine.mjs';
import './pairs.mjs';

const results=join(dir,'../results');
const load=(batch,name)=>read(join(results,batch,name+'.json'));
const data={batches:{},probe:load('probe','report')};
for(const batch of ['p02','p02b','p02c']) {
  const {summary,rows,actual,triggered}=load(batch,'summary');
  const {jobs}=load(batch,'state');
  const {grades}=load(batch,'blind');
  for(const row of rows) {
    const checks=jobs[row.task+'-V'].events[0];
    row.public=checks?.passed??[];
    for(const arm of ['S','R','V']) {
      const j=jobs[row.task+'-'+arm];
      const result=grades[j.ticket];
      assert.equal(result.passed.filter(Boolean).length,row.arms[arm].correct);
      assert.equal(digest(j.source),j.artifact);
      row.arms[arm].heldOut=result.passed;
    }
  }
  data.batches[batch]={summary,rows,actual,triggered};
}
const template=readFileSync(join(dir,'viewer.html.in'),'utf8');
const json=JSON.stringify(data).replaceAll('<','\\u003c');
const csv=Buffer.from('\uFEFF'+readFileSync(join(results,'pairs.csv'),'utf8'),'utf8').toString('base64');
assert.equal(template.split('__REPORT_DATA__').length,2);
assert.equal(template.split('__CSV__').length,2);
const output=resolve(process.argv[2]??'runs/persistent-v0.2.html');
if(!output.toLowerCase().endsWith('.html'))throw Error('Choose a fresh HTML output path');
mkdirSync(dirname(output),{recursive:true});
writeFileSync(output,template.replace('__REPORT_DATA__',()=>json).replace('__CSV__',()=>csv),{flag:'wx'});
console.log('Offline report created.');
