// No credentials, network, or DSH needed. --replay additionally runs the saved
// candidate programs in the same isolated Linux evaluator as the experiment.
import {spawnSync} from 'node:child_process';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
import {read,dir} from './common.mjs';

const args=process.argv.slice(2);
assert(args.every(x=>['--replay','--build'].includes(x)),'Usage: node pilot/verify.mjs [--replay] [--build]');
const root=resolve(dir,'..'),env={...process.env};
delete env.DEEPSEEK_API_KEY;
const studies=['p02','p02b','p02c'];
const load=(name,part)=>read(join(root,'results',name,part+'.json'));
const base=load('p02','freeze');
const report=[];
for(const name of studies){
  const freeze=load(name,'freeze');
  const p=freeze.protocol;
  assert.equal(p.name,name);
  assert.equal(p.maxTokens,name==='p02'?6144:32768);
  assert.deepEqual(freeze.calibration,base.calibration);
  for(const field of ['seed','model','effort','timeoutMs','branchMs','taskMs','jobs','publicPackets','heldOut'])
    assert.deepEqual(p[field],base.protocol[field],field+' mismatch');
  for(const [file,value] of Object.entries(base.protocol.implementation)){
    if(file==='common.mjs'||file==='../adapters/dsh/pilot.patch.yml')continue;
    assert.equal(p.implementation[file],value);
  }
  const cmd=name==='p02'?['pilot/analyze.mjs']:['pilot/extended.mjs','analyze'];
  if(name==='p02c')cmd.push('--faults');
  const result=spawnSync(process.execPath,[...cmd,'results/'+name,...args],{
    env,cwd:root,encoding:'utf8',windowsHide:true,stdio:['ignore','pipe','inherit']});
  if(result.error)throw result.error;
  if(result.status!==0)throw Error(name+' audit failed');
  const summary=load(name,'summary');
  assert.equal(summary.protocol,load(name,'sealed').protocol);
  report.push(summary);
  console.log(name,'ok',summary.actual.requests,'requests,',summary.triggered,'V triggers,',
    ['S','R','V'].map(a=>a+' '+summary.summary[a].correct+'/128').join(' | '));
}
assert(report[1].triggered<4,'C inclusion rule');
assert(report[0].actual.peakCny+report[1].actual.peakCny+load('p02c','freeze').protocol.capCny+0.1<=3);
assert(report[2].rows.every(r=>r.triggered),'All seeded defects were intended to fail the public checks');
assert(report.every(r=>Date.parse(r.graded)>=Math.max(...report.map(s=>Date.parse(s.sealed)))),
  'Grade must be later than all three seals');
console.log(args.includes('--replay')?'All saved candidates and public diagnostics replayed.':
  'Records and summaries verified. Use --replay for isolated execution.');
