// Produce the eight precommitted, non-model S candidates for P02C.
import {randomUUID} from 'node:crypto';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {newLock,program,store,stamp} from './common.mjs';
import {digest} from '../src/engine.mjs';
import {version} from '../adapters/dsh/sdk.mjs';
import {faulty} from './faults.mjs';

const root=process.argv[2], file=join(root,'private.json');
if(existsSync(file))throw Error('Existing experiment');
const {protocol}=program();
if(protocol.name!=='p02c')throw Error('Use extended.mjs prepare DIR --faults');
const jobs={};
for(const {task,arm} of protocol.jobs.filter(j=>j.arm==='S')){
  const source=faulty(task);
  jobs[task+'-S']={task,arm,source,ticket:randomUUID(),artifact:digest(source),
       ms:0,verificationMs:0,reason:'seeded',events:[]};
}
newLock(root);
store(file,{start:stamp(),dsh:version,protocol:digest(protocol),calls:{},jobs});
