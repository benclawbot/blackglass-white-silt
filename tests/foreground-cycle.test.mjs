import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {makeViewProp} from '../dist/viewprop.js';

function fixture(aspect) {
  const prop=makeViewProp(T,new T.Scene());
  const camera=new T.PerspectiveCamera(63,aspect,.035,9);
  const mesh=prop.root.children.find(child=>child.isMesh&&!child.material.transparent);
  const {swap,drift,liftPose,focusShape}=mesh.material.uniforms;
  const sample=(t,focus=0,quiet=false)=>{
    const slim=aspect<.85;
    prop.root.scale.setScalar(slim?.765:.88);
    prop.root.position.set(slim?.106:.255,slim?-.259:-.246,-.535);
    prop.root.rotation.set(-.083,.038,.018);
    prop.frameFocus(focus,camera);
    prop.animateCycle(.80*(1-t),quiet,focus,camera);
    const center=prop.projectWindow(camera,new T.Vector3());
    return {
      center:center.toArray(), transform:prop.root.matrix.toArray(),
      swap:swap.value.toArray(), drift:drift.value.toArray(),
      tilt:liftPose.value, shape:focusShape.value,
    };
  };
  return {mesh,sample};
}

test('foreground uses four disjoint art channels in one static indexed draw',()=>{
  const {mesh,sample}=fixture(.51);
  const geo=mesh.geometry, bands=geo.getAttribute('bandID'), idx=geo.index.array;
  assert.equal(bands.count,geo.getAttribute('position').count);
  assert.ok(bands.array instanceof Uint8Array);
  assert.deepEqual(new Set(bands.array),new Set([0,1,2,3]));
  for(let i=0;i<idx.length;i+=3){
    assert.equal(bands.getX(idx[i]),bands.getX(idx[i+1]));
    assert.equal(bands.getX(idx[i]),bands.getX(idx[i+2]));
  }
  const coords=geo.getAttribute('position').array.slice();
  sample(.52);
  assert.deepEqual(geo.getAttribute('position').array,coords);
});

for(const aspect of [.45,.83,.85,1.78,2.2])test('cycle follows the solo clock and returns to Focus, aspect '+aspect,()=>{
  const {sample}=fixture(aspect);
  const neutral=sample(0,1);
  assert.ok(Math.hypot(...neutral.center.slice(0,2))<1e-9);
  const reach=sample(.31,1),middle=sample(.52,1);
  assert.ok(reach.tilt>.99&&reach.swap[3]>.8&&reach.swap[1]===0);
  assert.ok(middle.swap[1]<-100&&middle.swap[3]===1);
  assert.ok(middle.shape===0&&middle.center[1]<-.1);
  assert.ok(sample(.70,1).swap[1]>0);
  assert.deepEqual(sample(.52,1),middle,'resampling while paused is deterministic');
  assert.deepEqual(sample(1,1),neutral,'uninterrupted return');
  assert.deepEqual(sample(.5,1,true),neutral,'reduced motion');
  for(const focus of [0,.46,1]){
    const initial=sample(0,focus);
    for(let i=1;i<48;i++){
      const frame=sample(i/48,focus);
      assert.ok(Object.values(frame).flat().every(Number.isFinite));
      assert.ok(Math.abs(frame.center[2])<1);
    }
    assert.deepEqual(sample(1,focus),initial);
    assert.deepEqual(sample(NaN,focus),initial);
  }
});
