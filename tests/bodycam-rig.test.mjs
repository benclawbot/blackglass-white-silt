import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createPresentationRig} from '../dist/presentation-rig.js';

const chestKeys = ['chestX','chestY','chestZ','chestPitch','chestYaw','chestRoll','heartbeat','sprint','exertion'];
const idle = {bodycam:true,strength:1};
const moving = {...idle,speed:5.25,sprinting:true,gait:1,lean:.6,beat:1.3,yawRate:2,pitchRate:-.5};
function sample(rig, input, seconds, hz=60) {
  for(let i=0;i<Math.round(seconds*hz);i++)rig.update(1/hz,input);
  return {...rig.pose};
}

test('chest drops vertically, breathes on a five-second cycle and recovers after sprint',()=>{
  const r=createPresentationRig();
  assert.equal(r.update(0,idle).chestY,-.19);
  const inhale=sample(r,idle,1.25);
  assert.ok(inhale.chestY>-.19);
  const exhale=sample(r,idle,2.5);
  assert.ok(exhale.chestY<-.19);
  assert.ok(Math.abs(sample(r,idle,1.25).chestY+.19)<1e-9);
  const effort=sample(r,moving,3);
  assert.ok(effort.exertion>.90 && effort.sprint>.98);
  const coast=sample(r,idle,.9);
  assert.ok(coast.exertion>.5 && coast.exertion<effort.exertion && coast.sprint<.01);
  assert.equal(sample(r,idle,25).exertion,0);
});

test('an impact drives a temporary double pulse, then rejoins the idle clock',()=>{
 const hit=createPresentationRig(),base=createPresentationRig();
 hit.impulse('damage',.8);
 const delta=frames=>{
   const a=sample(hit,idle,frames/60),b=sample(base,idle,frames/60);
   return a.chestY-b.chestY;
 };
 assert.ok(delta(4)>.001);
 assert.ok(hit.pose.heartbeat>.6);
 assert.ok(delta(9)<-.0002);
 assert.equal(delta(360),0);
 assert.equal(hit.pose.heartbeat,0);
 hit.update(.02,{...idle,harm:.73});
 assert.equal(hit.pose.heartbeat,.73);
 assert.equal(sample(hit,idle,6).heartbeat,0);
});

test('mount uses the shared step/landing pulse and tightens during focus',()=>{
 const r=createPresentationRig(), reference=createPresentationRig();
 r.impulse('step',.7);
 const a=sample(r,idle,.05),b=sample(reference,idle,.05);
 assert.ok(a.chestY<b.chestY-.01);
 assert.notEqual(a.chestRoll,b.chestRoll);
 r.impulse('land');
 assert.ok(sample(r,idle,.05).chestY<-.2);
 const steady=sample(r,moving,2);
 const focused=sample(r,{...moving,focused:true},1);
 assert.ok(Math.abs(focused.chestRoll)<Math.abs(steady.chestRoll)*.3);
 assert.ok(Math.abs(focused.chestYaw)<Math.abs(steady.chestYaw)*.3);
 assert.ok(focused.focus>.99);
});

test('FIELD, zero strength, and reduced motion suppress chest clocks and offsets',()=>{
 const r=createPresentationRig();
 for(const input of [{...moving,bodycam:false},{...moving,strength:0},{...moving,quiet:true}]){
   sample(r,moving,1);r.impulse('damage');r.impulse('step',.7);
   const p=r.update(.02,input);
   for(const k of chestKeys)assert.equal(p[k],0,k);
   if(input.quiet)for(const k of ['shakeX','shakeY','shakeRoll','x','y','z','rx','ry','rz'])assert.equal(p[k],0,k);
 }
 assert.ok(Object.values(r.reset()).every(n=>n===0));
});

test('chest envelopes are stable across refresh rates, hitches and paused time',()=>{
 const reference=sample(createPresentationRig(),moving,1,120);
 for(const hz of [15,24,30,60,90,120,144]){
   const r=createPresentationRig();
   const p=sample(r,moving,1,hz);
   assert.ok(Math.abs(p.chestY-reference.chestY)<1e-9);
   assert.ok(Math.abs(p.exertion-reference.exertion)<1e-9);
   const hold=r.update(0,moving);
   assert.equal(hold.exertion,p.exertion);
   assert.equal(hold.chestY,p.chestY);
   for(let i=0;i<100;i++){
     r.impulse('damage'); r.impulse('land');r.impulse('step');
     const q=r.update(i%25===0?.8:1/hz,{...moving,yawRate:i%2?-100:100});
     assert.ok(Object.values(q).every(Number.isFinite));
     assert.ok(q.chestY>-.26 && q.chestY<-.12);
     assert.ok(Math.abs(q.chestRoll)<.05);
   }
 }
});
