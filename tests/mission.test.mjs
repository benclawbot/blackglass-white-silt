import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createMission} from '../dist/mission.js';

const spawn={x:0,z:6}, relay={x:0,z:-14}, breaker={x:3,z:-40}, lift={x:0,z:-71.4};
function living(m) {return m.state.actors.filter(a=>a.hp>0)}
function clear(m) {
  assert.equal(living(m).length,3);
  for (const a of living(m)) {
    while (a.hp>0) assert.equal(m.hit(a.id),true);
    assert.equal(m.hit(a.id),false);
  }
}
function wait(m,p,t,action=false,hz=60) {
  for(let i=0; i<Math.round(t*hz); ++i) {
    m.tick(1/hz,p,action);
    assert.ok(living(m).length<=3);
  }
}
function atBreaker(m) {
  clear(m);
  m.tick(1/60,relay);
  assert.equal(m.state.checkpoint,1);
  clear(m);
  m.tick(1/60,breaker);
  assert.ok(m.state.prompt);
}
function afterBreaker(m) {
  atBreaker(m);
  wait(m,breaker,1.1,true);
  assert.equal(m.state.stage,'charge');
  clear(m);
  wait(m,breaker,8);
  assert.equal(m.state.checkpoint,2);
}

test('unopposed sprint cannot skip the relay or win by holding Use at the exit',()=>{
  const m=createMission();
  for(let i=0; i<450; ++i) m.tick(1/30,{x:0,z:6-i*5/30},true);
  assert.equal(m.state.cleared,0);
  assert.equal(m.state.checkpoint,0);
  assert.equal(m.state.stage,'relay');
  assert.equal(m.state.prompt,'');
  wait(m,lift,95,true);
  assert.equal(m.state.screen,'fail');
  assert.equal(m.state.hp,0);
  assert.equal(m.hit(1),false);
  const previous=m.state.elapsed;
  m.tick(1,spawn);
  assert.equal(m.state.elapsed,previous);
  assert.equal(m.state.shots.length,0);
});

test('breaker requires both a clear approach and a continuous held gesture',()=>{
  const m=createMission();
  clear(m);
  m.tick(0,relay);
  wait(m,breaker,2,true);
  assert.equal(m.state.stage,'approach');
  assert.equal(m.state.prompt,'');
  clear(m);
  wait(m,breaker,0.7,true);
  assert.ok(m.state.progress>0.6 && m.state.progress<0.7);
  m.tick(1/60,breaker,false);
  assert.equal(m.state.progress,0);
  wait(m,breaker,0.8,true);
  m.tick(1/60,{x:0,z:-30},true);
  assert.equal(m.state.progress,0);
  wait(m,breaker,1,true);
  assert.equal(m.state.stage,'approach');
  wait(m,breaker,0.1,true);
  assert.equal(m.state.stage,'charge');
  assert.equal(m.state.prompt,'');
  wait(m,breaker,4);
  assert.ok(Math.abs(m.state.progress-0.5)<0.001);
  const paused=m.state.progress;
  wait(m,lift,9);
  assert.equal(m.state.progress,paused);
  assert.match(m.state.objective,/Return/);
  wait(m,breaker,4.5);
  assert.equal(m.state.progress,1);
  assert.equal(m.state.checkpoint,1);
  assert.equal(m.state.stage,'charge');
  clear(m);
  m.tick(0,breaker);
  assert.equal(m.state.checkpoint,2);
});

test('death and retry retain completed chapters without stale actors, damage or input',()=>{
  const m=createMission();
  const stable=m.state;
  clear(m);
  m.tick(0,relay);
  wait(m,relay,70);
  assert.equal(stable.screen,'fail');
  assert.equal(m.restart(),stable);
  assert.equal(stable.screen,'');
  assert.equal(stable.cleared,3);
  assert.deepEqual(stable.spawn,relay);
  assert.equal(stable.hp,100);
  assert.deepEqual(stable.actors.map(a=>a.id),[4,5,6]);
  clear(m);
  wait(m,breaker,1.5,true);
  wait(m,breaker,70);
  assert.equal(stable.screen,'fail');
  m.restart();
  assert.equal(stable.progress,0);
  assert.equal(stable.stage,'approach');
  m.restart(false);
  afterBreaker(m);
  wait(m,{x:0,z:-47},70);
  assert.equal(stable.screen,'fail');
  m.restart();
  assert.deepEqual(stable.spawn,{x:0,z:-40});
  assert.equal(stable.cleared,9);
  assert.equal(stable.stage,'cross');
  assert.equal(stable.actors.length,0);
  m.tick(0,{x:0,z:-46});
  assert.deepEqual(stable.actors.map(a=>a.id),[10,11,12]);
  clear(m);
  m.tick(0,lift);
  assert.equal(stable.screen,'');
  clear(m);
  m.tick(0,lift);
  assert.equal(stable.screen,'win');
  m.restart(false);
  assert.equal(stable.cleared,0);
  assert.equal(stable.hp,stable.maxHp);
  assert.deepEqual(stable.spawn,spawn);
});

test('only board at the lift threshold, not on the road or past the gate side',()=>{
  const m=createMission();
  afterBreaker(m);
  m.tick(0,{x:0,z:-46});clear(m);
  m.tick(0,{x:0,z:-56});clear(m);
  for(const p of [{x:0,z:-64.6},{x:0,z:-68},{x:0,z:-69.94},{x:1.451,z:lift.z}]) {
    m.tick(1/60,p);
    assert.equal(m.state.screen,'');
    assert.equal(m.state.objective,'Board the lift');
    assert.deepEqual(m.state.target,lift);
  }
  m.tick(1/60,{x:1.45,z:lift.z});
  assert.equal(m.state.screen,'win');
});

test('pulses have readable lead-in, are blocked by scenery and removed on the next tick',()=>{
  let blocked=true;
  const m=createMission((_x,z)=> !(blocked && z>4 && z<5));
  wait(m,spawn,10);
  assert.equal(m.state.hp,100);
  blocked=false;
  let emitted;
  for(let i=0;i<30 && !emitted;i++) emitted=m.tick(1/30,spawn).shots[0];
  assert.equal(typeof emitted.hit,'boolean');
  assert.ok(Number.isFinite(emitted.x+emitted.z));
  m.tick(0,spawn);
  assert.equal(m.state.shots.length,0);
  m.restart(false);
  wait(m,spawn,1.5);
  assert.equal(m.state.hp,100);
  assert.equal(m.hit(1,NaN),false);
  assert.equal(m.hit(1,-1),false);
  assert.equal(m.hit(1),true);
  assert.equal(m.state.actors[0].hp,1);
  assert.equal(m.state.actors[0].hit,1);
  assert.equal(m.hit(1),true);
  assert.equal(m.hit(1),false);
  assert.equal(m.state.cleared,1);
  wait(m,spawn,0.45);
  assert.ok(m.state.actors[0].down>0.4 && m.state.actors[0].down<0.6);
  wait(m,spawn,0.6);
  assert.equal(m.state.actors[0].down,1);
  wait(m,spawn,3);
  assert.equal(m.state.actors.some(a=>a.id===1),false);
});

for (const hz of [15,30,60,120]) {
  test('player-paced full route at '+hz+' Hz: all five groups, movement, held reset, exit',()=>{
    // No skipping: walk to the current objective or spend time clearing exposed suits.
    const m=createMission((x,z)=>Math.abs(x)<2.7 && z>=-72 && z<=8 || Math.abs(x-3)<1 && Math.abs(z+40)<2);
    const p={...spawn}, s=m.state, ids=new Set(), waves=new Set();
    let cooldown=0;
    for(let i=0;i<hz*100 && !s.screen;++i) {
      const active=living(m);
      waves.add(s.wave);
      assert.ok(active.length<=3);
      for(const a of active) {
        assert.ok(Math.abs(a.x)<=2.5 && a.z>=-72 && a.z<=8);
        ids.add(a.id);
      }
      const close = active.find(a=>Math.hypot(a.x-p.x,a.z-p.z)<16);
      cooldown-=1/hz;
      if(close && cooldown<=0) {
        m.hit(close.id);
        cooldown=0.39;
      }
      const target=s.stage==='relay'?relay:s.phase===1?breaker:lift;
      const d=Math.hypot(p.x-target.x,p.z-target.z);
      if(!close && d>0.01) {
        const t=Math.min(1,4.2/hz/d);
        p.x+=(target.x-p.x)*t;
        p.z+=(target.z-p.z)*t;
      }
      m.tick(1/hz,p,Boolean(s.prompt));
    }
    assert.equal(s.screen,'win');
    assert.equal(s.cleared,s.total);
    assert.equal(ids.size,15);
    assert.deepEqual([...waves],[1,2,3,4,5]);
    assert.ok(s.elapsed>28 && s.elapsed<90);
  });
}

test('a player ahead of an event never has a group appear underneath them',()=>{
  const m=createMission();
  afterBreaker(m);
  m.tick(0,lift);
  clear(m);
  m.tick(0,lift);
  const arriving=living(m);
  assert.equal(arriving.length,3);
  assert.ok(arriving.every(a=>Math.abs(a.z-lift.z)>=6 && a.z>=-72 && a.z<=8));
  assert.equal(m.state.shots.length,0);
  wait(m,lift,1.5);
  assert.equal(m.state.hp,100);
});

test('suit indicators match their pulse and reinforcements rise with staggered timing',()=>{
  const m=createMission();
  assert.ok(living(m).every(a=>a.wake===1));
  wait(m,spawn,1.65);
  assert.equal(m.state.shots[0].id,1);
  assert.equal(m.state.actors[0].pulse,1);
  wait(m,spawn,0.2);
  assert.equal(m.state.actors[0].pulse,0);
  clear(m);
  m.tick(0,relay);
  assert.ok(living(m).every(a=>a.wake===0));
  wait(m,relay,0.25);
  const [a,b,c]=living(m);
  assert.ok(a.wake>b.wake && b.wake>c.wake && c.wake===0);
  wait(m,relay,0.9);
  assert.ok(living(m).every(a=>a.wake===1));
});

test('the same pressure window is preserved across frame rates',()=>{
  const endTimes=[15,30,60,90,120,144].map(hz=>{
    const m=createMission();
    for(let i=0;i<hz*50 && !m.state.screen;++i) m.tick(1/hz,spawn);
    assert.equal(m.state.screen,'fail');
    return m.state.elapsed;
  });
  assert.ok(Math.max(...endTimes)-Math.min(...endTimes)<=1/30+0.001);
});
