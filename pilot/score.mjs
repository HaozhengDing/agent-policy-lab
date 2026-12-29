import {existsSync, writeFileSync, unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {program,read,store,bench,stamp,requireLock,pathFor} from './common.mjs';
import {digest} from '../src/engine.mjs';

function judge(tickets,root){
 const cache=new Map();
 const grades={};
 const partial=join(root,'blind-progress.json');
 if(existsSync(partial)){
   const record=read(partial);
   if(record.tickets!==digest(tickets))throw Error('different tickets');
   for (const [k,v] of Object.entries(record.cache)) cache.set(k,v);
 }
 for (const {ticket,task,source} of tickets) {
   const key=digest([task,source]);
   if(!cache.has(key)){
     const check=()=>bench('grade',task,source).passed;
     const votes=[check(),check()];
     if(digest(votes[0])!==digest(votes[1]))votes.push(check());
     if(!votes.every(x=>x.length===16&&x.every(v=>typeof v==='boolean')))throw Error('invalid grade');
     const passed=votes[0].map((_,i)=>votes.filter(v=>v[i]).length>votes.length/2);
     const score=100*passed.filter(Boolean).length/passed.length;
     cache.set(key,{votes,passed,score,qualified:score>=80&&passed[0]&&passed[1]});
     store(partial,{tickets:digest(tickets),cache:Object.fromEntries(cache)});
   }
   grades[ticket]=cache.get(key);
 }
 return grades;
}

const root=pathFor(process.argv[2]??'.');
const lock=join(root,'.scoring');
const sealed=read(join(root,'sealed.json'));
const tickets=read(join(root,'tickets.json'));
const {protocol}=program();
requireLock(root,protocol);
if(sealed.tickets!==digest(tickets)||sealed.protocol!==digest(protocol)||tickets.length!==24||
   new Set(tickets.map(t=>t.ticket)).size!==24||
   Object.keys(sealed).length===0)throw Error('Not a sealed P02 batch');
writeFileSync(lock,String(process.pid),{flag:'wx'});
try {
 const file=join(root,'blind.json');
 if(existsSync(file))throw Error('Grading already complete');
 const grades=judge(tickets,root);
 store(file,{time:stamp(),tickets:digest(tickets),grades,sha256:digest(grades)});
 console.log('Blind grades locked',digest(grades));
} finally {unlinkSync(lock);}
