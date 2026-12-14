import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {createEffects} from '../dist/effects.js';

test('powder gusts stay in a bounded batch on the terrain and are deterministic',()=>{
 const sample=()=>{
  const scene=new T.Scene(),ground=(x,z)=>x*.10+z*.03;
  const fx=createEffects(T,scene,{ground,open:()=>true},{mobile:true});
  let snapshots=[];
  for(let i=0;i<300;i++){
   fx.update(1/60,{x:0,z:-16,heading:i%2?0:Math.PI});
   const mesh=scene.children[0],g=mesh.geometry, attr=g.getAttribute('centerKind');
   assert.equal(scene.children.length,1);
   assert.ok(g.instanceCount<=64);
   for(let j=0;j<g.instanceCount;j++){
    if(attr.getW(j)!==5)continue;
    const x=attr.getX(j),y=attr.getY(j),z=attr.getZ(j);
    assert.ok(y-ground(x,z)<.34&&y-ground(x,z)>=.03);
    if(i%15===0)snapshots.push([x,y,z]);
   }
  }
  fx.dispose();
  assert.equal(scene.children.length,0);
  assert.ok(snapshots.length>8);
  return snapshots;
 };
 assert.deepEqual(sample(),sample());
});

test('reduced-motion mode never creates gusts and preserves stationary cues',()=>{
 const scene=new T.Scene(),fx=createEffects(T,scene,{ground:()=>0},{quiet:true,mobile:true});
 for(let i=0;i<140;i++)fx.update(1/24,{x:0,z:-22,heading:0});
 assert.equal(scene.children[0].geometry.instanceCount,0);
 assert.ok(fx.emit('snow',{x:0,z:0}));
 fx.update(.02,{x:0,z:-22,heading:0});
 assert.equal(scene.children[0].geometry.getAttribute('centerKind').getW(0),4);
});
