import {resolve} from 'node:path';
import {runGoal} from './src/goal-file.mjs';
import {startHarness} from './adapters/dsh/sdk.mjs';
const [mode,file,out]=process.argv.slice(2);
if(!['check','live','resume-live'].includes(mode) || !file || (mode!=='check'&&!out)){
  console.log('node persist.mjs check examples/goal.json');
  console.log('node persist.mjs live examples/goal.json runs/goal-01');
  console.log('node persist.mjs resume-live examples/goal.json runs/goal-01');
  console.log('live and resume-live use API credits. Leave secrets out of task inputs.');
  process.exitCode=1;
} else {
  const summary=await runGoal({file:resolve(file),mode,root:out&&resolve(out),connect:startHarness});
  console.log(JSON.stringify(summary,null,2));
}
