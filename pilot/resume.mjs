// Replay one recorded model answer with the real evaluator. No DSH or API key.
import {mkdtempSync,existsSync,writeFileSync,unlinkSync,rmdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
import {runGoal,goalStatus} from '../src/goal-file.mjs';
import {digest} from '../src/engine.mjs';
import {sha} from '../adapters/dsh/persistent.mjs';
import {read,dir,fee} from './common.mjs';

const file=join(dir,'../examples/goal.json');
const saved=read(join(dir,'../results/resume.json'));
assert.equal(saved.goal,digest(read(file)));
assert.equal(saved.call.response.receipt,sha(saved.call.response.text));
assert.equal(saved.offpeakCny,fee(saved.call.response.usage));
const parent=resolve(process.env.APL_WORK||tmpdir());
const temp=mkdtempSync(join(parent,'apl-resume-'));
const root=join(temp,'run');
const pause=join(root,'PAUSE');
let calls=0;
try {
  const first=await runGoal({mode:'live',root,file,connect:async(_path,options)=>({
    async request(prompt){
      assert.equal(++calls,1);
      assert.equal(options.cap,saved.call.response.cap);
      assert.equal(digest(prompt),saved.call.input);
      writeFileSync(pause,'',{flag:'wx'});
      return saved.call.response;
    },close(){}
  })});
  assert.equal(first.reason,'pause');
  assert.equal(goalStatus(root).reason,'pause');
  unlinkSync(pause);
  for(let i=0;i<2;i++){
    const resumed=await runGoal({mode:'resume-live',root,file,
      connect:async()=>{throw Error('Unexpected repeat request');}});
    assert.deepEqual(resumed,saved.finished);
    assert.deepEqual(goalStatus(root),saved.finished);
  }
  assert.deepEqual(read(join(root,'progress.json')).records,saved.records);
  console.log('Recorded response replayed. Initial 2/4, final 4/4, no additional dispatch.');
} finally {
  for(const name of ['PAUSE','candidate.py.txt','progress.json']){
    const f=join(root,name);
    if(existsSync(f))unlinkSync(f);
  }
  if(existsSync(root))rmdirSync(root);
  rmdirSync(temp);
}
