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

test('District weather stays local, with no floor gusts in sheltered rooms',()=>{
 for(const sector of ['pumps','archive','glass','lift','reservoir','turbine','kilns','freight','relay','beacon']){
  const scene=new T.Scene(),x0=60,z0=-46;
  const world={ground:(x,z)=>x*.009+z*.013,open:(x,z)=>Math.abs(x-x0)<12&&Math.abs(z-z0)<12};
  const fx=createEffects(T,scene,world,{sector,mobile:true});
  const g=scene.children[0].geometry,c=g.getAttribute('centerKind');
  const indoor=['pumps','archive','glass','lift'].includes(sector);
  let visible=0;
  for(let f=0;f<210;f++){
   fx.update(1/60,{x:x0,z:z0,heading:.33});
   assert.equal(scene.children.length,1);
   assert.ok(g.instanceCount<=64);
   for(let i=0;i<g.instanceCount;i++){
    if(g.getAttribute('tint').getW(i)<=0)continue;
    assert.equal(c.getW(i),5);assert(world.open(c.getX(i),c.getZ(i)));
    assert.ok(c.getY(i)-world.ground(c.getX(i),c.getZ(i))<.32);
    visible++;
   }
  }
  assert.equal(visible===0,indoor,sector);
  fx.dispose();
 }
});

test('A live reduced-motion toggle clears moving effects and restores an active lamp before resuming',()=>{
 const scene=new T.Scene(),light=new T.PointLight(0x765540,.2,4);
 light.position.set(1,2,3);
 const fx=createEffects(T,scene,{ground:()=>0,open:()=>true},{light,sector:'relay',mobile:true});
 const mesh=scene.children[0],g=mesh.geometry,c=g.getAttribute('centerKind');
 fx.emit('metal',{x:4,y:1,z:-6},.8);
 fx.update(.025,{x:0,z:0});
 assert.ok(g.instanceCount>1);
 assert.notEqual(light.intensity,.2);
 fx.setQuiet(true);
 assert.equal(g.instanceCount,0);assert.equal(mesh.visible,false);
 assert.equal(light.intensity,.2);assert.deepEqual(light.position.toArray(),[1,2,3]);
 assert.equal(fx.emit('step',{x:2,z:-1}),false);
 fx.emit('metal',{x:4,y:1,z:-6},.8);fx.update(.02);
 assert.equal(g.instanceCount,1);assert.equal(c.getW(0),4);
 fx.setQuiet(false);
 fx.emit('metal',{x:4,y:1,z:-6},.8);fx.update(.02);
 assert.ok(g.instanceCount>1);assert.notEqual(light.intensity,.2);
 fx.dispose();assert.equal(light.intensity,.2);
});

test('Footstep material follows the sector rather than the quarry x coordinate',()=>{
 function firstPuff(sector,x){
  const scene=new T.Scene(),fx=createEffects(T,scene,{ground:()=>0},{sector,mobile:true});
  fx.emit('step',{x,z:0},1);fx.update(.02);
  const p=scene.children[0].geometry.getAttribute('tint');
  const rgb=[p.getX(0),p.getY(0),p.getZ(0)];
  fx.dispose();return rgb;
 }
 const pumps=firstPuff('pumps',7),ice=firstPuff('reservoir',.1),ash=firstPuff('kilns',3);
 assert.deepEqual(pumps,firstPuff('pumps',.1));
 assert.deepEqual(ice,firstPuff('reservoir',7));
 assert.ok(ash[0]<pumps[0]&&pumps[0]<ice[0]);
 assert.notDeepEqual(firstPuff(null,.1),firstPuff(null,7));
});
