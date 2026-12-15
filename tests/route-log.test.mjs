import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRouteLog,stopsFor,routeClock,runReadout,nextSector} from '../dist/route-log.js';
import {CAMPAIGN_LEVELS as levels} from '../dist/campaign-levels.js';
import {createCampaignMission,sectorGrid} from '../dist/campaign-mission.js';

test('unfinished sector navigation skips clears, wraps after the last sector and stops on a full directory',()=>{
 const cleared=new Set(['relay','pumps']);
 assert.equal(nextSector(levels,cleared,-1).id,'kilns');
 assert.equal(nextSector(levels,cleared,0).id,'kilns');
 assert.equal(nextSector(levels,cleared,9).id,'kilns');
 for(const plan of levels)cleared.add(plan.id);
 assert.equal(nextSector(levels,cleared,9),null);
});

test('route log distinguishes field checkpoints, optional stations, and the true exit',()=>{
 assert.deepEqual(stopsFor(null,{phase:1}).map(item=>item.status),['done','active','locked']);
 assert.deepEqual(stopsFor(null,{phase:2,screen:'win'}).map(item=>item.status),['done','done','done']);
 const relay=levels[0],m=createCampaignMission(relay),grid=sectorGrid(relay);
 m.restart();
 const at=grid.locate('2');
 for(let i=0;i<60;i++)m.tick(1/60,at,true);
 const stations=stopsFor(relay,m.state);
 assert.deepEqual(stations.map(s=>s.status),['active','done','locked','locked']);
 assert.equal(stations[1].label,'Dish array');
 const finale=levels.at(-1);
 const optional={stationStates:{'1':'done','2':'done','3':'available',X:'active'},screen:'win'};
 assert.deepEqual(stopsFor(finale,optional).map(s=>s.status),['done','done','skipped','done']);
 assert.equal(stopsFor(finale,optional).at(-1).label,'Return to hub');
 assert.equal(optional.stationStates['3'],'available');
});

test('a long walk cannot grow the trail, pause time is ignored and retry adds the previous attempt',()=>{
 const log=createRouteLog(null),p={x:0,z:6};
 log.start(p);
 for(let i=0;i<300;i++)log.sample(p);
 assert.equal(log.length,1);
 for(let i=0;i<2000;i++)log.sample({x:i,z:6});
 assert.equal(log.length,512);
 log.start(p,67.8);
 assert.equal(log.length,1);
 assert.equal(routeClock(log.elapsed({elapsed:7.5})),'1:15');
 log.start(p,32);
 assert.equal(routeClock(log.elapsed({elapsed:.4})),'1:40');
 log.start(p);
 assert.equal(routeClock(log.elapsed({elapsed:2.2})),'0:02');
});

test('all ten static surveys project the authored landmarks, not actors, and only sample the wash once',()=>{
 for(const plan of [null,...levels]){
  const log=createRouteLog(plan),p={x:0,z:6},state=plan?createCampaignMission(plan).restart():{phase:0};
  const seen=[],calls=[];
  let openCount=0;
  const open=()=>{openCount++;return true};
  const ctx=new Proxy({fillText:(key,x,y)=>{seen.push(key);assert.ok(x>18&&x<282&&y>18&&y<282)}},
   {get:(target,key)=>target[key]??((...args)=>calls.push([key,...args]))});
  const canvas={getContext:()=>ctx};
  const stops=stopsFor(plan,state);
  log.start(p);log.draw(canvas,stops,p,open);
  assert.deepEqual(seen,plan?['1','2','3','X']:['1','2','3']);
  assert.ok(calls.some(([op,x,y])=>op==='lineTo'&&x>0&&x<300&&y>0&&y<300));
  assert.ok(!plan?openCount>0:openCount===0);
  const count=openCount;
  log.draw(canvas,stops,p,open);assert.equal(openCount,count);
  log.draw({getContext:()=>null},stops,p,open);
 }
});

test('same-device debrief compares whole clocks and never invents a time difference at first clear',()=>{
 assert.equal(runReadout(82,undefined,true),'1:22');
 assert.equal(runReadout(81,82,false),'1:21 · Best 1:22');
 assert.equal(runReadout(81,82,true),'1:21 · New best −0:01');
 assert.equal(runReadout(82,82,true),'1:22 · Best tied');
 assert.equal(runReadout(173,82,true),'2:53 · +1:31 vs best');
});

test('reading-size and thumbnail share one high density route, with no accumulating transform',()=>{
 const plan=levels[0],log=createRouteLog(plan),p={x:0,z:6};
 const marks=stopsFor(plan,createCampaignMission(plan).restart());
 const transforms=[];
 const ctx=new Proxy({setTransform:(...args)=>transforms.push(args)},{get:(target,key)=>target[key]??(()=>{})});
 const canvas={width:600,getContext:()=>ctx};
 log.start(p);
 for(let step=0;step<3;step++)log.draw(canvas,marks,p);
 assert.deepEqual(transforms,Array.from({length:3},()=>[2,0,0,2,0,0]));
 assert.equal(log.length,1);
});

test('survey never snaps a trail endpoint onto a nearby landmark or buries it under a label',()=>{
 for(const plan of levels){
  const grid=sectorGrid(plan),log=createRouteLog(plan),mission=createCampaignMission(plan);
  mission.restart();const stops=stopsFor(plan,mission.state);
  const arcs=[],points=[];
  const ctx=new Proxy({arc:(x,y,r)=>arcs.push([x,y,r]),lineTo:(x,y)=>points.push([x,y])},{get:(t,key)=>t[key]??(()=>{})});
  const canvas={width:600,getContext:()=>ctx};
  for(const mark of '123X')for(const [dx,dz] of [[0,0],[1.9,0],[-1.9,0],[0,-2.3],[0,2.8],[1.45,-1.45],[-1.45,1.45],[1.17,2.02]]){
   const origin=grid.locate(mark),p={x:origin.x+dx,z:origin.z+dz};
   arcs.length=points.length=0;log.start(p);log.draw(canvas,stops,p);
   const [px,py,r]=arcs.pop();
   assert.equal(r,8);assert.deepEqual([px,py],points[1]);
   assert.equal(arcs.length,4);
   for(const [x,y] of arcs){
    assert.ok(Math.hypot(x-px,y-py)>=28.9,[plan.id,mark,dx,dz,x,y,px,py].join(' '));
    assert.ok(x>=18&&x<=282&&y>=18&&y<=282);
   }
  }
 }
});
