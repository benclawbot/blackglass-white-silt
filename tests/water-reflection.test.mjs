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
  assert.doesNotThrow(()=>water.update(viewport,1,false));
  assert.equal(renderer.autoClear,false);
  assert.equal(renderer.getRenderTarget(),prev);
  assert.equal(scene.children[0].visible,true);
  assert.equal(scene.children[0].material.uniforms.mirrorReady.value,0);
});

test('mobile pressure fades the old reflection without submitting a second scene and recovers when free',()=>{
  const {scene,viewport,water,count}=fixture();
  const ready=scene.children[0].material.uniforms.mirrorReady;
  water.update(viewport,1,false,true);
  assert.equal(count(),1);
  for(let i=0;i<15;i++)water.update(viewport,1.2+i/30,false,true,true);
  assert.equal(count(),1);
  assert.equal(ready.value,0);
  water.update(viewport,2,false,true,false);
  assert.equal(count(),2);
  assert(ready.value>0);
});
test('offscreen puddle or no-motion stationary view needs no continuous mirror render',()=>{
  const {viewport,water,count}=fixture();
  viewport.lookAt(0,1.5,9);viewport.updateMatrixWorld();
  water.update(viewport,1,true,true);
  assert.equal(count(),0);
  viewport.lookAt(-1.55,0,1.05);viewport.updateMatrixWorld();
  water.update(viewport,2,true,true);
  assert.equal(count(),1);
  water.update(viewport,20,true,true);
  assert.equal(count(),1);
});

test('phone mirror bounds the patch plus all sample taps and refreshes after a quiet rotation',()=>{
  const {scene,renderer,viewport,water,count}=fixture();
  const draw=renderer.render;
  let target,mirror;
  renderer.render=(_,eye)=>{target=renderer.getRenderTarget();mirror=eye;draw()};
  const mesh=scene.children[0];mesh.updateMatrixWorld();
  for(const [i,aspect] of [16/9,9/16].entries()){
    viewport.aspect=aspect;viewport.updateProjectionMatrix();
    water.update(viewport,1+i,true,true);
    assert.equal(count(),i+1); // stationary lens, but not the same projection
    assert.equal(mirror.userData.siltReflection,target);
    assert.equal(target.scissorTest,true);
    const s=target.scissor;
    assert.ok(s.z*s.w<target.width*target.height);
    for(let j=0;j<4;j++){
      const p=new T.Vector3().fromBufferAttribute(mesh.geometry.attributes.position,j)
        .applyMatrix4(mesh.matrixWorld).applyMatrix4(mesh.material.uniforms.mapCoord.value);
      const x=Math.max(.007,Math.min(.993,p.x))*target.width;
      const y=Math.max(.007,Math.min(.993,p.y))*target.height;
      // Two filtered shoulder taps plus a subpixel wave on the mirror.
      assert.ok(s.x<=Math.max(0,x-1.5)&&s.x+s.z>=Math.min(target.width,x+1.5));
      assert.ok(s.y<=Math.max(0,y-1)&&s.y+s.w>=Math.min(target.height,y+1));
    }
  }
  viewport.position.x+=.4;viewport.updateMatrixWorld();
  water.update(viewport,3,false,false);
  assert.equal(count(),3);assert.equal(target.scissorTest,false);
});

test('mirror reset drops stale contents, invalidates quiet cadence and permits recovery from a failed copy',()=>{
  const {scene,viewport,renderer,water,count}=fixture();
  const ready=scene.children[0].material.uniforms.mirrorReady;
  const draw=renderer.render;
  water.update(viewport,1,true,true);
  assert.equal(ready.value,1);
  water.invalidate();assert.equal(ready.value,0);
  renderer.render=()=>{throw Error('GPU interrupted')};
  water.update(viewport,1.01,true,true);
  renderer.render=draw;
  water.update(viewport,2,true,true);assert.equal(count(),1);
  assert.equal(ready.value,0);
  water.invalidate();water.update(viewport,2.01,true,true);
  assert.equal(ready.value,1);assert.equal(count(),2);
});
