// Cordis plugin loaded into the dedicated SDK runtime. The runner independently
// verifies these receipts before treating a model response as an artifact.
import {appendFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
export const name = 'apl-persistent';
export const inject = ['tools'];
export const sha = text => createHash('sha256').update(text).digest('hex');
export function visible(message) {
  return message.content.filter(b => b.type === 'text').map(b => b.text).join('');
}
export function metering(usage) {
  const result = {fresh:usage.inputTokens, cached:usage.cacheReadTokens??0,
    write:usage.cacheWriteTokens??0, output:usage.outputTokens};
  if (!Object.values(result).every(v=>Number.isSafeInteger(v) && v>=0) ||
      Object.values(result).reduce((a,b)=>a+b,0) !== usage.totalTokens)
    throw Error('Unexpected DSH usage shape');
  return result;
}
export function apply(ctx) {
  const path=process.env.APL_RECEIPTS;
  if(!path) throw Error('Missing dedicated audit sink');
  const log=x=>appendFileSync(path,JSON.stringify(x)+'\n',{mode:0o600,flush:true});
  // Defense in depth. The SDK patch also removes all advertised tools.
  ctx.tools.guard(()=>'Only the external evaluator can execute code in this study.');
  ctx.on('session/event',(session,{type,data})=>{
    if(type==='assistant/message') log({id:session.id, type:'candidate', sha256:sha(visible(data.message)),
        usage:metering(data.usage)});
    if(type==='turn/end') log({id:session.id, type:'end', reason:data.reason.kind});
  });
  log({type:'ready',version:1});
}
