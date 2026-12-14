import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {installCinema} from '../dist/cinema.js';

const ground=(x,z)=>.18*x-.035*z;

function rig(touch=false) {
  const scene=new T.Scene(), prior=globalThis.matchMedia;
  let film;
  try {
    globalThis.matchMedia=query=>({matches:touch&&query.includes('coarse')});
    film=installCinema(T,scene,null,{ground});
  } finally {
    if(prior)globalThis.matchMedia=prior;
    else delete globalThis.matchMedia;
  }
  const air=scene.getObjectByName('Weather • inversion in the wash');
  const mist=air.getObjectByName('Drifting spindrift and ore dust');
  return {air,mist,film};
}

test('continuous exhaust starts inside each lip; the two ribbons follow local grade',()=>{
  const {mist}=rig();
  const {position,form,info,uv}=mist.geometry.attributes;
  const sources=new Map(), terrain=new Set();
  for(let i=0;i<position.count;i+=2) {
    const x=position.getX(i), y=position.getY(i), z=position.getZ(i);
    assert.equal(position.getY(i+1),y);
    if(form.getZ(i)>0){
      // The material field must be continuous from throat to crest, with
      // all depths at a source traversing the same advective phase.
      if(!sources.has(z))sources.set(z,{depths:new Map(),phase:info.getY(i)});
      const {depths,phase}=sources.get(z);
      assert.equal(phase,info.getY(i));
      assert.ok(y>ground(x,z)+1&&y<ground(x,z)+1.75);
      const d=info.getX(i);
      if(!depths.has(d))depths.set(d,[]);
      depths.get(d).push(uv.getY(i));
      assert.ok(Math.abs(uv.getX(i)**2+d*d-1)<1e-6);
    } else {
      assert.ok(Math.abs(y-ground(x,z)+.061)<1e-5);
      terrain.add(info.getY(i));
    }
  }
  assert.equal(sources.size,3);
  assert.equal(terrain.size,28);
  for(const {depths} of sources.values()){
    assert.equal(depths.size,5);
    for(const samples of depths.values()){
      assert.equal(samples[0],0);
      assert.equal(samples.at(-1),1);
      assert.ok(samples.every((h,i)=>!i||h>samples[i-1]));
    }
  }
});

test('phone budget stays in two depth-tested batches; quiet air is time invariant',()=>{
  const {film,air,mist}=rig(true);
  const batches=air.children.filter(o=>o.material?.transparent);
  assert.equal(batches.length,2);
  assert.ok(mist.geometry.index.count/3<=680);
  assert.ok(batches.every(o=>o.material.forceSinglePass&&o.material.depthTest&&!o.material.depthWrite));
  const {weatherClock,flowMap}=mist.material.uniforms;
  const image=flowMap.value.image, version=flowMap.value.version;
  assert.ok(image.data.byteLength<=65536);
  for(const batch of batches){
    assert.equal(batch.material.uniforms.weatherClock,weatherClock);
    assert.equal(batch.material.uniforms.flowMap,flowMap);
  }
  film.update(.016,7,{},null,false);
  assert.equal(weatherClock.value,7);
  for(let i=0;i<60;i++){
    film.update(.016,i*.016,{},null,true);
    assert.equal(weatherClock.value,0);
    assert.equal(flowMap.value.version,version);
    assert.equal(mist.geometry.attributes.position.version,0);
  }
});
