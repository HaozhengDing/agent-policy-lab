import test from 'node:test';
import assert from 'node:assert/strict';
import {visible,metering,sha} from '../adapters/dsh/persistent.mjs';
import {verifyProfile} from '../adapters/dsh/sdk.mjs';
test('DSH considers only the visible assistant text and checks core usage accounting',()=>{
  assert.equal(visible({content:[{type:'reasoning',text:'private'},{type:'text',text:'ok'}]}),'ok');
  assert.deepEqual(metering({inputTokens:5,outputTokens:3,cacheReadTokens:7,totalTokens:15}),
    {fresh:5,output:3,cached:7,write:0});
  assert.throws(()=>metering({inputTokens:12,outputTokens:3,cacheReadTokens:7,totalTokens:15}));
  assert.equal(sha('a').length,64);
  assert.throws(()=>verifyProfile('- id: persistent-pwsh\n  disabled: false'));
});
