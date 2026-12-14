import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRenderBudget} from '../dist/render-budget.js';
const run=(budget,frames,ms)=>Array.from({length:frames},()=>budget.sample(ms)).filter(Boolean).length;
test('scale rises only after sustained smooth frames and falls in steps under load',()=>{
 const b=createRenderBudget(),ratio=()=>b.ratio(3,390,844,true);
 assert.equal(ratio(),1.24);
 assert.equal(run(b,145,16.66),0);
 assert.equal(run(b,40,16.66),1);
 assert.ok(ratio()>1.4);
 assert.equal(run(b,15,40),0);
 assert.equal(run(b,70,40),3);
 assert.ok(ratio()<.9);
 assert.equal(run(b,80,16.66),0);
});
test('background stalls reset observation, not rendering scale',()=>{
 const b=createRenderBudget();
 run(b,18,43);
 assert.equal(b.sample(9000),false);
 assert.equal(run(b,18,43),0);
 assert.equal(b.ratio(3,390,844,true),1.24);
 assert.equal(b.ratio(1,390,844,true),1);
 assert.ok(b.ratio(3,3840,2160,false)<1);
});

test('isolated resumes do not lower fidelity, but repeated visible stalls do',()=>{
  const b=createRenderBudget();
  const ratio=()=>b.ratio(1,390,844,true);
  assert.equal(b.sample(9000),false);
  for(let i=0;i<60;i++)b.sample(1000/60);
  assert.equal(ratio(),1);
  for(let i=0;i<12;i++)b.sample(500);
  assert.ok(ratio()<1);
  const reduced=ratio();b.reset();
  assert.equal(b.sample(7200),false);
  assert.equal(ratio(),reduced);
});
