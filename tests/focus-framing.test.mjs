import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {makeViewProp} from '../dist/viewprop.js';
import {createPresentationRig} from '../dist/presentation-rig.js';

for(const ratio of [.43,.509,.83,.85,1.33,1.78,2.16])test('Focus solves to the real window center at aspect '+ratio,()=>{
  const prop=makeViewProp(T,new T.Scene()), camera=new T.PerspectiveCamera(63,ratio,.035,9);
  const measure=new T.Vector3();
  const setHip=()=>{
    const slim=ratio<.85;
    prop.root.scale.setScalar(slim?.765:.88);
    prop.root.position.set(slim?.106:.255,slim?-.259:-.246,-.535);
    prop.root.rotation.set(-.083,.038,.018);
  };
  const apply=f=>{setHip();prop.frameFocus(f,camera,.011);return prop.projectWindow(camera,measure).clone()};
  const start=apply(0);
  assert.ok(Math.hypot(start.x,start.y)>.35);
  for(const f of [.12,.43,.79,.95,1]){
    const pt=apply(f);
    assert.ok(Math.abs(pt.x-start.x*(1-f))<1e-10);
    assert.ok(Math.abs(pt.y-start.y*(1-f))<1e-10);
    assert.ok(pt.z>-1&&pt.z<1);
  }
  assert.ok(apply(0).distanceTo(start)<1e-9);
});
test('Focus animates both directions and reverses without jumping',()=>{
  const r=createPresentationRig();
  const options={focused:true,fitWindow:true};
  assert.equal(r.pose.focus,0);
  r.update(1/60,options);assert.ok(r.pose.focus>.03&&r.pose.focus<.17);
  for(let i=0;i<9;i++)r.update(1/60,options);
  assert.ok(r.pose.focus>.92&&r.pose.focus<1);
  const v=r.pose.focus;
  r.update(1/60,{fitWindow:true});
  assert.ok(r.pose.focus<v&&r.pose.focus>v-.10);
  for(let i=0;i<27;i++)r.update(1/60,{fitWindow:true});
  assert.ok(r.pose.focus<.0003);
  r.update(1/60,{focused:true,quiet:true,fitWindow:true});
  assert.equal(r.pose.focus,1);
});
