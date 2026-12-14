import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import { installWater } from '../dist/water.js';

function fixture() {
  const scene=new T.Scene(), prev={name:'original'};
  let active=prev,calls=0,bad=false;
  const viewport=new T.PerspectiveCamera(62,16/9,.05,160);
  viewport.position.set(-1.55,1.5,3.6);
  viewport.lookAt(-1.55,0,1.05);viewport.updateMatrixWorld();
  const renderer={
    autoClear:false,getRenderTarget(){return active},
    setRenderTarget(x){active=x},
    render(){calls++;assert.notEqual(active,prev);assert.equal(scene.children[0].visible,false);
      if(bad)throw Error('render error')}
  };
  const water=installWater(T,scene,renderer,{ground:()=>0});
  return {scene,prev,renderer,viewport,water,count:()=>calls,fail(){bad=true;}};
}
test('water uses one local reflection pass, without sampling an uninitialized texture',()=>{
  const {scene,prev,renderer,viewport,water,count}=fixture();
  const uniforms=scene.children[0].material.uniforms;
  assert.equal(uniforms.mirrorReady.value,0);
  water.update(viewport,1,false);
  assert.equal(count(),1);
  assert.equal(uniforms.mirrorReady.value,1);
  assert.equal(renderer.getRenderTarget(),prev);
  assert.equal(renderer.autoClear,false);
  water.update(viewport,1.2,true,true);
  assert.equal(count(),1);
  assert.equal(uniforms.clock.value,0);
  viewport.position.set(0,2,60);viewport.updateMatrixWorld();
  water.update(viewport,3,false);
  assert.equal(count(),1);
});
test('failed reflection restores the renderer and keeps a newly allocated texture unready',()=>{
  const {scene,prev,renderer,viewport,water,fail}=fixture();
  fail();
  assert.throws(()=>water.update(viewport,1,false),/render error/);
  assert.equal(renderer.autoClear,false);
  assert.equal(renderer.getRenderTarget(),prev);
  assert.equal(scene.children[0].visible,true);
  assert.equal(scene.children[0].material.uniforms.mirrorReady.value,0);
});
