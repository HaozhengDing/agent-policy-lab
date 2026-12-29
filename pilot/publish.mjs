// Copy the minimal, already-sealed research record only. Never copy SDK folders.
// A structural allowlist and pattern check supplement, and cannot replace, human review.
import {existsSync,readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
import {digest} from '../src/engine.mjs';
import {read,store} from './common.mjs';

function fields(object,names){
  assert.deepEqual(Object.keys(object).sort(),names.split(' ').sort(),'Unexpected study record field');
}
function checkSource(s){
  assert(s===null||typeof s==='string');
  if(s && /(?:\b(?:sk-|gh[pousr]_|github[_]pat_)[a-zA-Z0-9_\-]{15,}|-----BEGIN [^-\n]*PRIVATE|Bearer\s+\S+|[a-z]:[\\/]Users[\\/]|\/home\/[\w.-]+\/|[\w.-]+@[\w.-]+\.[a-z]+|<think>|reasoning_content|DEEPSEEK_API_KEY)/i.test(s))
    throw Error('Review code for private data before export');
}
const [source,target]=process.argv.slice(2);
if(!source||!target)throw Error('node pilot/publish.mjs SEALED_DIR NEW_DIR_WITH_FREEZE_AND_SEAL');
const original=file=>read(join(resolve(source),file+'.json'));
const copy=file=>join(resolve(target),file+'.json');
const sealed=original('sealed'),state=original('private'),blind=original('blind');
for(const k of ['freeze','sealed'])assert.deepEqual(original(k),read(copy(k)));
for(const k of ['state','blind'])assert(!existsSync(copy(k)),'Existing public data');
assert.equal(sealed.state,digest(state));
assert.equal(sealed.tickets,blind.tickets);
assert.equal(blind.sha256,digest(blind.grades));
fields(state,'calls dsh jobs protocol start');
for(const c of Object.values(state.calls)){
  fields(c,'time promptSha result');
  fields(c.result,'text usage ms model effort cap reason receipt');
  fields(c.result.usage,'fresh cached write output');
  checkSource(c.result.text);
}
for(const j of Object.values(state.jobs)){
  fields(j,'task arm ticket source artifact ms verificationMs reason events');
  checkSource(j.source);
  for(const e of j.events) {
    fields(e,'goal round action artifact passed');
    fields(e.goal,'goalId revision checkSetId');
  }
}
fields(blind,'time tickets grades sha256');
for(const g of Object.values(blind.grades))fields(g,'votes passed score qualified');
for(const filename of ['private','blind'])checkSource(readFileSync(join(resolve(source),filename+'.json'),'utf8'));
store(copy('state'),state);
store(copy('blind'),blind);
console.log('Exported',Object.keys(state.jobs).length,'submissions. Review the staged files before sharing.');
