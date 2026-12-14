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

test('repeated visible pan hitches cannot hide a slow underlying cadence',()=>{
  const b=createRenderBudget();
  const ratio=()=>b.ratio(3,390,844,true);
  // One large upload in otherwise smooth motion must not cause a drop.
  for(let i=0;i<4;i++){b.sample(230);run(b,26,16.66)}
  assert.equal(ratio(),1.24);
  b.reset();
  // Same hitch every 12 frames at <40fps: resetting on each one used to
  // prevent the governor from ever completing an observation window.
  for(let i=0;i<4;i++){b.sample(230);run(b,12,26)}
  assert.ok(ratio()<1.24);
});

test('failed resolution promotions back off, but never delay a real drop or hold forever',()=>{
  const b=createRenderBudget();
  const untilChange=(ms,max)=>{
    for(let i=1;i<=max;i++)if(b.sample(ms))return i;
    assert.fail('no response after '+max+' frames');
  };
  assert.equal(untilChange(16.6,200),165);
  assert.equal(untilChange(24,55),46);
  assert.equal(untilChange(16.6,360),330);
  assert.equal(untilChange(24,55),46);
  assert.equal(untilChange(16.6,680),660);
  run(b,180,16.6); // stable: release the backoff
  assert.equal(untilChange(24,65)<=60,true);
  assert.equal(untilChange(16.6,200),165);
});

test('rotation and quality changes resize the drawing buffer only once, never for a clamped step',()=>{
  const b=createRenderBudget(),changes=[];
  const renderer={setDrawingBufferSize(...args){changes.push(args)}};
  assert.equal(b.resize(renderer,1,390,844,true),true);
  assert.equal(run(b,180,16.6),1);
  assert.equal(b.resize(renderer,1,390,844,true),false);
  assert.equal(b.resize(renderer,1,844,390,true),true);
  b.setPreset('low');
  assert.equal(b.resize(renderer,1,844,390,true),true);
  assert.equal(b.resize(renderer,1,844,390,true),false);
  assert.deepEqual(changes,[[390,844,1],[844,390,1],[844,390,.7]]);
  const next=[];
  const basic={setPixelRatio(x){next.push(x)},setSize(...args){next.push(...args)}};
  assert.equal(b.resize(basic,1,844,390,true),true);
  assert.deepEqual(next,[.7,844,390,false]);
});

test('restored drawing buffers rebuild at the same dimensions without losing the selected quality',()=>{
  const b=createRenderBudget(),changes=[],renderer={setDrawingBufferSize(...args){changes.push(args)}};
  b.setPreset('medium');
  const draw=()=>b.resize(renderer,3,844,390,true);
  assert.equal(draw(),true);assert.equal(draw(),false);
  b.invalidate();
  assert.equal(draw(),true);assert.equal(draw(),false);
  assert.deepEqual(changes,[[844,390,1.2],[844,390,1.2]]);
});
