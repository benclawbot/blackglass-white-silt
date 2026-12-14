// Exercise simulated clocks, not wall time. See white-input.node.mjs for
// separate through-the-controls, collision and level completion coverage.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CAMPAIGN_LEVELS} from '../dist/campaign-levels.js';
import {createCampaignMission,sectorGrid,SECTOR_SIZE} from '../dist/campaign-mission.js';
import {createMission} from '../dist/mission.js';

function sector(id){
 const level=CAMPAIGN_LEVELS.find(plan=>plan.id===id);
 const game=createCampaignMission(level,{random:()=>.2});
 const grid=sectorGrid(level);
 return {s:game.state,grid,game,point:grid.locate,tick:game.tick};
}

test('all playable starts face the first clear route without changing title vistas',()=>{
 const oldView=[-1,-1,0,0,-1,-1,0,0,1,-1];
 for(const [i,{id}] of CAMPAIGN_LEVELS.entries()){
  const {s,grid,game}=sector(id);
  const {x,z,heading,previewHeading}=s.spawn;
  assert.ok(Math.abs(previewHeading-oldView[i]*Math.PI/2)<1e-9,id+' title');
  const aim=Math.atan2(x-s.target.x,z-s.target.z);
  assert.ok(Math.cos(heading-aim)>Math.cos(.45),id+' arrow');
  for(let d=.25;d<=SECTOR_SIZE*2;d+=.25){
   assert.ok(grid.walkable(...grid.cell(x-Math.sin(heading)*d,z-Math.cos(heading)*d)),id+' opening');
  }
  const original=s.routeDistance;
  game.tick(0,s.target);
  assert.ok(Math.abs(s.routeDistance-original+SECTOR_SIZE)<1e-6,id+' downhill waypoint');
  game.restart();assert.equal(s.spawn.heading,heading);
 }
});
test('free-order guidance follows the chosen branch before ring entry and does not thrash at a tie',()=>{
 const {s,grid,tick,point}=sector('relay');
 assert.equal(s.stationId,'1');
 const second=point('2');
 tick(.05,grid.point(second.r,second.c-1));
 assert.equal(s.stationId,'2');
 assert.equal(s.stationStates['1'],'available');
 assert.equal(s.prompt,'');
 assert.ok(Math.abs(s.routeDistance-SECTOR_SIZE)<1e-6);
 const tie=grid.point(9,7); // Seven squares from each aerial.
 for(let i=0;i<6;i++){
  tick(.05,{x:tie.x+(i%2 ? .01 : -.01),z:tie.z});
  assert.equal(s.stationId,'2');
 }
 tick(.86,second,true);
 assert.equal(s.stationId,'1');
 assert.equal(s.stationStates['2'],'done');
});
test('locked exit gives a next destination, completed ring does not re-trigger, report survives the handoff',()=>{
 const {s,point,tick}=sector('relay');
 tick(.1,point('X'));assert.match(s.caption,/Exit locked.*02.*Dish array/);
 tick(1,point('1'),true);assert.match(s.caption,/faint voice/);
 tick(5,point('1'),true);assert.match(s.caption,/complete.*Dish array/);
 assert.equal(s.phase,1);assert.equal(s.prompt,'');
 tick(1,point('2'),true);tick(1,point('3'),true);tick(.1,point('X'));
 assert.equal(s.screen,'win');assert.equal(s.caption,'');
});
test('both flood legs retain their own clock and give exactly ten seconds per retry regardless of approach',()=>{
 const {s,tick,point}=sector('pumps');
 tick(.85,point('1'),true);
 for(const mark of ['1','2']){
  const base=s.remaining, phase=s.phase;
  for(const [i,offset] of [1.34,-1.34].entries()){
   tick(s.remaining,s.spawn);
   assert.equal(s.action,'recharge');assert.match(s.objective,/Recharge/);
   assert.equal(s.stationId,mark);assert.equal(s.phase,phase);
   const ledge=point(mark);ledge.x+=offset;
   tick(.61,ledge,true);
   assert.equal(s.remaining,base+10*(i+1));
   assert.equal(s.action,'race');assert.equal(s.phase,phase);
  }
  tick(.1,point(mark==='1'?'2':'3'));
 }
 assert.equal(s.action,'exit');
});
test('timed gates, survey, mirror lock and heat release honour exact deadlines at varied refresh rates',()=>{
 for(const hz of [15,30,60,90,120,144]){
  const run=(game,t,location,hold=false)=>{
   const whole=Math.floor(hz*t);
   for(let n=0;n<whole;n++)game.tick(1/hz,location,hold);
   if(t>whole/hz)game.tick(t-whole/hz,location,hold);
  };
  for(const time of [1.4,2.38]){
   const furnace=sector('kilns');
   run(furnace,time,furnace.point('1'),true);
   assert.equal(furnace.s.prompt,'RELEASE',hz+'Hz / '+time);
   furnace.tick(1/hz,furnace.point('1'));
   assert.equal(furnace.s.phase,1);
  }
  const mirror=sector('glass');
  run(mirror,1.15,{...mirror.point('1'),heading:Math.PI/2});
  assert.equal(mirror.s.phase,1);
  const ice=sector('reservoir');
  ice.tick(0,ice.point('2'));run(ice,2.5,ice.point('2'));
  assert.equal(ice.s.phase,1);
  const turbine=sector('turbine');
  run(turbine,4,turbine.point('1'),true);
  assert.equal(turbine.s.phase,1);
  const lift=sector('lift');
  lift.tick(1,lift.point('1'),true);run(lift,40,lift.point('3'));
  assert.equal(lift.s.action,'exit');
  const race=sector('pumps');
  race.tick(1,race.point('1'),true);run(race,race.s.remaining,race.s.spawn);
  assert.equal(race.s.action,'recharge');
 }
});
test('late-frame press on a visible pulse counts but an expired pulse cannot be banked',()=>{
 const {s,tick,point,game}=sector('turbine');
 tick(1.63,point('1'));assert.equal(s.prompt,'WAIT · 0.1s');
 tick(.86,point('1'));assert.equal(s.prompt,'TAP · NOW');
 tick(.03,point('1'),true);assert.equal(s.phase,1);
 game.restart();tick(2.49,point('1'));tick(.03,point('1'));tick(.03,point('1'),true);
 assert.equal(s.phase,0);assert.equal(s.windowOpen,false);
});
test('heat overrun prompts immediate release, and one let-go does not count as two misses',()=>{
 const {s,tick,point}=sector('kilns'),m=point('1');
 tick(2.4,m,true);assert.equal(s.prompt,'LET GO');assert.equal(s.progress,0);
 tick(.1,m);assert.equal(s.prompt,'HOLD · Heat');
 tick(1.5,m,true);assert.equal(s.phase,0);assert.equal(s.prompt,'RELEASE');
 tick(.1,m);assert.equal(s.phase,1);
});
test('the optional winch closes immediately on arrival, and the third beacon is named',()=>{
 const lift=sector('lift');
 lift.tick(1,lift.point('1'),true);lift.tick(40,lift.point('S'));
 assert.equal(lift.s.stationStates['2'],'locked');assert.equal(lift.s.stationId,'3');
 assert.match(lift.s.caption,/arrived/);
 const beacon=sector('beacon');
 beacon.tick(1,beacon.point('1'),true);beacon.tick(1,beacon.point('3'),true);
 beacon.tick(.1,beacon.point('S'));assert.match(beacon.s.caption,/east beacon/);
 assert.equal(beacon.s.stationId,'X');
});
test('a malformed tick cannot poison timers, progress, navigation or a fresh run',()=>{
 const {s,game,point,tick}=sector('glass');
 tick(.5,{...point('1'),heading:Math.PI/2});
 const before=structuredClone(s);
 for(const [dt,p] of [[NaN,s.spawn],[Infinity,s.spawn],[-1,s.spawn],[.1,{}],[.1,null],[.1,{x:0,z:Infinity}]])tick(dt,p);
 assert.deepEqual(s,before);
 game.restart();assert.equal(s.alignment,null);assert.equal(s.progress,0);assert.equal(s.remaining,0);
});
test('field record explains suspended and resumed circuit progress and identifies the restored checkpoint',()=>{
 const game=createMission(),s=game.state;
 const deliver=()=>{for(const a of s.actors)if(a.hp>0)game.hit(a.id,a.hp);};
 const relay={x:0,z:-14},shelter={x:3,z:-40};
 deliver();game.tick(0,relay);game.restart(true);
 assert.match(s.caption,/Back at the relay/);
 deliver();game.tick(1,shelter,true);game.tick(.1,shelter,true);deliver();
 game.tick(1,shelter);assert.match(s.objective,/7s$/);
 const saved=s.progress;
 game.tick(1,relay);assert.equal(s.progress,saved);assert.match(s.caption,/paused/);
 game.tick(1,shelter);assert.match(s.caption,/resumed/);assert.match(s.objective,/6s$/);
 for(let i=0;i<6;i++)game.tick(1,shelter);
 game.restart(true);assert.equal(s.checkpoint,2);assert.match(s.caption,/from the shelter/);
 assert.equal(s.progress,0);assert.equal(s.elapsed,0);
});
