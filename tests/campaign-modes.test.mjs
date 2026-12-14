// Exercise optional routes, error recovery, releases and both outcomes.
import test from 'node:test';
import assert from 'node:assert/strict';
import {sectorGrid,createCampaignMission} from '../dist/campaign-mission.js';
import {CAMPAIGN_LEVELS as levels} from '../dist/campaign-levels.js';

function fixture(id,seed=.2){
 const plan=levels.find(l=>l.id===id), grid=sectorGrid(plan);
 const game=createCampaignMission(plan,{random:()=>seed});
 const s=game.state;
 const at=(symbol,time=.1,use=false,heading=0,offset=0)=>{
  const pos=grid.locate(symbol);
  return game.tick(time,{...pos,x:pos.x+offset,heading},use);
 };
 const finish=()=>assert.equal(at('X').screen,'win');
 return {s,at,finish,game};
}

test('each sector advertises a different mission mechanic and is restartable',()=>{
 assert.equal(new Set(levels.map(l=>l.modeTitle)).size,10);
 for(const {id} of levels){
  const {s,game,at}=fixture(id);
  const initial=s.action;
  assert.equal(at('X').screen,'');
  at('1',1,true);game.restart();
  assert.equal(s.elapsed,0);assert.equal(s.action,initial);
  assert.equal(s.phase,0);assert.equal(s.carrying,'');
  assert.equal(s.ending,'');assert.equal(s.bonus,false);
  assert.equal(s.stationStates.X,'locked');
  assert(Number.isFinite(s.routeDistance));
 }
});
test('aerials can be powered in reverse; dispatch stays locked',()=>{
 const {s,at,finish}=fixture('relay');
 assert.notEqual(s.stationStates['2'],'locked');
 at('3',1,true);assert.equal(s.phase,0);
 at('2',1,true);assert.equal(s.stationStates['2'],'done');
 at('1',1,true);assert.equal(s.stationId,'3');
 at('3',1,true);finish();
});
test('flood relay: timeout on second leg only restarts that leg and adds grace',()=>{
 const {s,at,finish}=fixture('pumps');
 at('1',1,true);assert.equal(s.action,'race');
 at('2');const old=s.remaining;assert.equal(s.stationId,'3');
 at('S',old+.1);assert.equal(s.phase,2);assert.equal(s.action,'recharge');
 assert.equal(s.stationId,'2');
 at('3');assert.equal(s.action,'recharge');
 at('2',.7,true);assert.equal(s.action,'race');assert.equal(s.remaining,old+10);
 at('3');finish();
});
test('heat band: release inside window, reject early/overheat; retry assist',()=>{
 const {at,s,finish}=fixture('kilns');
 at('1',.4,true);at('1');assert.equal(s.phase,0);
 at('1',1.65,true);assert.equal(s.prompt,'RELEASE');at('1');assert.equal(s.phase,1);
 at('2',2.7,true);assert.equal(s.phase,1);
 at('2');at('2',.25,true);at('2');assert.equal(s.phase,1);
 at('2',1.5,true);assert.equal(s.phase,2);
 at('3');finish();
});
test('glass: mirror must face the right way without pressing; turning away resets drift',()=>{
 const {at,s,finish}=fixture('glass');
 at('1',3,true);assert.equal(s.phase,0);assert.equal(s.prompt,'');
 at('1',.7,false,Math.PI/2);assert.ok(s.progress>.4);
 at('1',.1,false,0);assert.equal(s.progress,0);
 at('1',1.2,false,Math.PI/2+2*Math.PI);assert.equal(s.phase,1);
 at('2',1.2,false,-Math.PI/2);at('3',1,true);finish();
});
test('freight: collect any crate without input, never carry both, return twice',()=>{
 const {s,at,finish}=fixture('freight');
 at('2');assert.equal(s.carrying,'Medical kits');
 at('1');assert.equal(s.carrying,'Medical kits');
 at('3',1,true);assert.equal(s.carrying,'');
 assert.equal(s.stationId,'1');at('1');assert.equal(s.carrying,'Blankets');
 at('3',1,true);assert.equal(s.phase,4);finish();
});
test('turbine: tap outside pulse has no effect; timed taps and hold assist both work',()=>{
 const {s,at,finish}=fixture('turbine');
 at('1',.05,true);at('1',.05);assert.equal(s.phase,0);
 at('1',1.7);assert.equal(s.windowOpen,true);at('1',.1,true);assert.equal(s.phase,1);
 at('2',.2,true);at('2',3.85,true);assert.equal(s.phase,2);
 at('3',1.5);at('3',.1,true);finish();
});
test('ice survey: steady reading, movement reset, no double credit, choose any two',()=>{
 const {s,at,finish}=fixture('reservoir');
 at('3');at('3',2);assert(s.progress>.6);
 at('3',.05,false,0,.25);assert.equal(s.progress,0);
 at('3');at('3',2.6);assert.equal(s.phase,1);
 at('3',6);assert.equal(s.phase,1);at('2');at('2',2.6);finish();
});
test('archive: both badge puzzles are solvable and a wrong filing can be corrected',()=>{
 for(const seed of [.2,.7]){
  const {s,at,finish}=fixture('archive',seed);
  at('1',1,true);at('1');
  const answer=s.caption.includes('Gate: 07, 09')?'2':'3';
  at(answer==='2'?'3':'2',1,true);assert.equal(s.phase,1);
  assert.equal(s.stationId,answer);at(answer,1,true);finish();
 }
});
test('cage: waiting or detouring to the fast winch both work',()=>{
 for(const bonus of [true,false]){
  const {s,at,finish}=fixture('lift');
  at('1',1,true);at('3',10);assert.equal(s.phase,1);
  if(bonus)at('2',1,true);else at('3',31);
  at('3');assert.equal(s.bonus,bonus);finish();
 }
});
test('beacons: two lights open the hub; third gives a different ending',()=>{
 const endings=new Set();
 for(const bonus of [true,false]){
  const {s,at,finish}=fixture('beacon');
  at('2',1,true);at('X');assert.equal(s.screen,'');
  at('3',1,true);assert.equal(s.stationStates.X,'active');
  if(bonus)at('1',1,true);
  finish();assert.equal(s.bonus,bonus);endings.add(s.ending);
 }
 assert.equal(endings.size,2);
});
