import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {createCast} from '../dist/cast.js';

const person=id=>({id,kind:'heavy',hp:3,x:0,z:0,alert:1,wake:1,entry:1});
const floor=()=>0;
const tick=(cast,people,hz)=>cast.update(people,1/hz,floor,{x:0,z:4});
const bone=(body,name)=>body.skeleton.getBoneByName(name);
function compile(material){
  const shader={...T.ShaderLib.standard,uniforms:{}};
  material.onBeforeCompile(shader);
  return shader;
}

test('dye lots survive a checkpoint and share mesh, program and texture without tinting eyes or lamps',()=>{
  const cast=createCast(T,new T.Scene());
  const people=[1,2,3,4,5].map(person);
  tick(cast,people,60);
  const actors=[...cast.hitMeshes],geo=actors[0].geometry;
  const mask=geo.attributes.coatDye;
  assert.ok(mask.normalized&&mask.array instanceof Int8Array);
  assert.ok(mask.array.includes(-127)&&mask.array.includes(127));
  for(const group of geo.groups.slice(1)){
    for(let i=group.start;i<group.start+group.count;i++)
      assert.equal(mask.getX(geo.index.getX(i)),0,'tinted non-textile surface');
  }
  const mats=actors.map(m=>m.material[0]);
  const shaders=mats.map(compile);
  assert.ok(actors.every(m=>m.geometry===geo));
  assert.equal(new Set(mats).size,4);
  assert.equal(new Set(mats.map(m=>m.map)).size,1);
  assert.equal(new Set(shaders.map(s=>s.vertexShader)).size,1);
  assert.equal(new Set(shaders.map(s=>s.uniforms.wsShell.value.toArray().join())).size,4);
  assert.ok(shaders.every(s=>s.vertexShader.includes('coatDye')&&!s.fragmentShader.includes('coatDye')));
  cast.reset();
  tick(cast,people,60);
  cast.hitMeshes.forEach((m,i)=>assert.equal(m.material[0],mats[i]));
  let released=0;
  for(const m of new Set(mats))m.addEventListener('dispose',()=>released++);
  cast.dispose();
  assert.equal(released,4);
});

test('a repeated gesture changes sides; eyes close before shoulder lift and wrist recovery',()=>{
  const cast=createCast(T,new T.Scene());
  for(const hz of [30,60,120]){
    cast.reset();
    const people=[person(2)],a=people[0];
    tick(cast,people,hz);
    const m=cast.hitMeshes[0],eye=compile(m.material[2]).uniforms.expression.value;
    const height=()=>bone(m,'upper1').position.y-bone(m,'upper-1').position.y;
    const palm=()=>bone(m,'hand1').rotation.z;
    let prev=0,close=-1,peak=0,wrist=0,max=0,high=0;
    for(let i=0;i<hz*2;i++){
      a.hit=Math.max(0,1-(i%hz)*3.6/hz);
      tick(cast,people,hz);
      const shoulder=height();
      assert.ok(Math.abs(shoulder-prev)*hz<.45,'pop at onset or reversal');
      prev=shoulder;
      if(i>=hz)continue;
      if(close<0&&eye.x>.9)close=i;
      if(Math.abs(shoulder)>Math.abs(max)){max=shoulder;peak=i}
      if(palm()>high){high=palm();wrist=i}
    }
    assert.ok(close>=0&&close<peak&&peak<wrist,'missing delay at '+hz);
    assert.ok(Math.abs(max)>.018&&high>.24);
    assert.ok(Math.abs(height())<.0001);
    assert.ok(Math.abs(palm()-.128)<.003);
    // Second impulse in a short burst also shifts weight before recovery.
    for(let i=0;i<Math.round(.15*hz);i++){a.hit=1-i/hz*3.6;tick(cast,people,hz)}
    const one=height();
    for(let i=0;i<Math.round(.15*hz);i++){a.hit=1-i/hz*3.6;tick(cast,people,hz)}
    assert.ok(one*height()<0);
  }
  cast.dispose();
});

test('after running, respiration settles into idle with no footstep or mission writes',()=>{
  const cast=createCast(T,new T.Scene());
  const a=person(2);
  let wind=0,idle=0,steps;
  for(let i=-180;i<=420;i++){
    const frame=Object.freeze({...a,z:Math.min(0,i/25)});
    tick(cast,[frame],60);
    const m=cast.hitMeshes[0],amplitude=Math.abs(bone(m,'body').scale.z-1);
    if(i>15&&i<100)wind=Math.max(wind,amplitude);
    if(i===180)steps=m.userData.footstep;
    if(i>300){
      idle=Math.max(idle,amplitude);
      assert.equal(m.userData.footstep,steps);
    }
  }
  assert.ok(wind>.018&&idle>.006&&idle<.008);
  cast.dispose();
});
