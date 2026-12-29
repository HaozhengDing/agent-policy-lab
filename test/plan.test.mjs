import {test} from 'node:test';
import assert from 'node:assert/strict';
import {plan} from '../plan.mjs';
test('the 8-task study balances initial order, continuation order and parent links',()=>{
  for(const seed of [10,17,20261229]){
    const rows=plan(seed), first=rows.slice(0,24), more=rows.slice(24);
    assert.equal(rows.length,56);
    assert.equal(new Set(rows.map(r=>r[0])).size,56);
    for (const t of ['A','D','F']){
      for(let j=0;j<3;j++) {
        const count=first.filter((r,i)=>i%3===j&&r[4]===t).length;
        assert(count===2||count===3);
      }
      if(t==='D')continue;
      const group=more.filter(r=>r[4]===t);
      assert.equal(group.filter((r,i)=>i%2===0&&r[5]==='R').length,4);
      assert(group.every(r=>first.some(p=>p[0]===r[1]&&p[2]===r[2]&&p[4]===r[4])));
    }
  }
});
