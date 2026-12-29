import {mkdirSync, readFileSync, writeFileSync, renameSync, rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {tasks} from './tasks/index.mjs';
import {execute,newBatch,digest} from './src/engine.mjs';
import {report} from './src/report.mjs';
import {trainSelector,shadowCompare} from './src/selector.mjs';
import {scripted} from './adapters/scripted.mjs';
import {deepseek} from './adapters/deepseek.mjs';

function atomic(file, data) {
  const tmp=file+'.'+process.pid+'.tmp';
  writeFileSync(tmp, JSON.stringify(data,null,2)+'\n',{encoding:'utf8',mode:0o600,flush:true});
  renameSync(tmp,file);
}

const implHash=digest(['cli.mjs','tasks/index.mjs','adapters/deepseek.mjs',
  'adapters/scripted.mjs','src/policy.mjs','src/engine.mjs','src/report.mjs','src/selector.mjs']
  .map(p=>readFileSync(new URL(p,import.meta.url),'utf8').replaceAll('\r\n','\n')));

function save(file, state) {
  const clean=JSON.parse(JSON.stringify(state));
  atomic(file,{...clean,checksum:digest(clean)});
}

function load(file) {
  const {checksum,...batch}=JSON.parse(readFileSync(file,'utf8'));
  if(digest(batch)!==checksum) throw Error('检查点内容已改变，不能继续');
  if(batch.implHash!==implHash) throw Error('实现版本变化，请用原版本读取或新开批次');
  if(!['scripted','deepseek'].includes(batch.options.provider)) throw Error('未知检查点格式');
  return batch;
}

async function main() {
  const [, , cmd='help', ...args]=process.argv;
  if(cmd==='help'||cmd==='--help') {
    console.log([
      'node cli.mjs demo [--out runs/demo] [--teams A,P] [--tasks 6] [--seed 17]',
      'node cli.mjs live --out runs/ds --tasks 1 --teams A --model deepseek-flash --max-calls 4',
      'node cli.mjs report --out runs/demo',
      'node cli.mjs resume --out runs/demo [--allow-live]',
      'live 和已授权的 live 恢复会发送请求并消耗 API 额度。demo 离线。'
    ].join('\n'));
    return;
  }
  if (!['demo','live','resume','report'].includes(cmd)) throw Error('未知命令，参见 node cli.mjs help');
  const existing=cmd==='resume'||cmd==='report';
  const allowed=existing?['out']:['out','tasks','teams','seed','timeout-ms','repairs','max-calls'];
  if(cmd==='live') allowed.push('model');
  const entries=Object.fromEntries(allowed.map(k=>[k,{type:'string'}]));
  if(cmd==='resume') entries['allow-live']={type:'boolean'};
  const {values:v}=parseArgs({args,options:entries});
  if (!v.out && cmd!=='demo') throw Error('请指定 --out 目录');
  const root=resolve(v.out??('demo-'+Date.now()));
  const file=join(root,'batch.json');
  let batch;
  if(!existing) {
    if(cmd==='live' && !['tasks','teams','model','max-calls'].every(k=>!!v[k]))
      throw Error('live 需要 --tasks --teams --model --max-calls');
    const count=Number(v.tasks??tasks.length);
    if(!Number.isInteger(count)||count<1||count>tasks.length) throw Error('题数超出范围');
    batch=newBatch(tasks.slice(0,count),{count,teams:(v.teams??'A,P').split(','),
      model:v.model??'fixture-v1',provider:cmd==='live'?'deepseek':'scripted',
      seed:Number(v.seed??17), timeoutMs:Number(v['timeout-ms']??120000),
      repairs:Number(v.repairs??2),maxCalls:Number(v['max-calls']??100)});
    batch.implHash=implHash;
    if(cmd==='live') deepseek({model:v.model,key:process.env.DEEPSEEK_API_KEY});
  }
  if(!existing) {
    mkdirSync(resolve(root,'..'),{recursive:true});
    mkdirSync(root); // Never overwrite a previous run.
  }
  const lock=join(root,'.running');
  writeFileSync(lock, String(process.pid), {flag:'wx'});
  try {
    if(existing) batch=load(file);
    const opt=batch.options;
    const chosen=tasks.slice(0,opt.count);
    const needsCalls=cmd!=='report'&&!batch.finishedAt;
    const live=opt.provider==='deepseek';
    if(needsCalls && live && cmd==='resume' && !v['allow-live']) throw Error('恢复在线任务需显式 --allow-live');
    if(needsCalls) {
      const ask=live?deepseek({model:opt.model,key:process.env.DEEPSEEK_API_KEY}):scripted(chosen);
      console.log(opt.provider, opt.model, '批次至多调用', batch.worst, '次');
      if(!existing) save(file,batch);
      await execute(batch,chosen,ask,s=>save(file,s));
    }
    const out=report(batch,chosen);
    if(chosen.length===tasks.length && out.actual.errors===0) {
      out.holdoutExample=opt.teams.map(team=>{
        const rows=out.rows.filter(r=>r.team===team);
        const policy=trainSelector(rows.filter(r=>r.family!=='extraction'));
        return {policy,comparison:shadowCompare(policy,rows.filter(r=>r.family==='extraction'))};
      });
    }
    atomic(join(root,'report.json'),out);
    console.log(out.note);
    console.table(out.groups);
    if(out.holdoutExample) console.log('离线留组比较（不自动部署）',out.holdoutExample.map(e=>e.comparison));
    console.log('实际合计',out.actual,'\n目录',root);
    if(out.actual.errors) process.exitCode=2;
  } finally {rmSync(lock,{force:true});}
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
