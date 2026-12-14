import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import { createCast } from '../dist/cast.js';
import { installCinema } from '../dist/cinema.js';
import { makeViewProp } from '../dist/viewprop.js';

function rig(){
  const scene=new T.Scene(), wash=new T.Group();
  wash.name='White Silt / the wash';
  scene.add(wash);
  const road=new T.Mesh(new T.PlaneGeometry(8,8),new T.MeshStandardMaterial());
  road.name='Wet aggregate, silt and slush';
  road.rotation.x=-Math.PI/2;
  road.position.z=-4;
  const wall=new T.Mesh(new T.BoxGeometry(.4,2,2),new T.MeshStandardMaterial());
  wall.position.set(-1,1,-4);
  const sprite=new T.Sprite();
  sprite.position.set(-2+.17,1,-4+.14);
  sprite.scale.setScalar(1.5);
  const light=new T.PointLight(0xff9b48,15);
  light.position.set(4.89,2.56,-39.4);
  wash.add(road,wall,sprite,light);
  const ground=()=>0;
  const film=installCinema(T,scene,null,{ground});
  return {scene,ground,film,road,light};
}
function compile(m){
  const shader={...T.ShaderLib.standard,uniforms:{}};
  m.onBeforeCompile(shader);
  return shader;
}

test('new wardrobe groups reuse the road probes after respawn without wrapping the shared cloth twice',()=>{
  const {scene,ground,road}=rig(), cast=createCast(T,scene);
  const base=compile(road.material).uniforms;
  const people=[{id:1,kind:'runner',x:-1.5,z:-4,hp:2},{id:2,kind:'heavy',x:.5,z:-4,hp:3}];
  for(let i=0;i<2;i++){
    cast.update(people,.016,ground,{x:0,z:0});
    const expressions=[];
    for(const body of cast.hitMeshes){
      const [cloth,rubber,face,light]=body.material;
      const shaders=[cloth,rubber,face].map(compile);
      for(const s of shaders){
        assert.equal(s.uniforms.wsCineProbes.value,base.wsCineProbes.value);
        assert.equal(s.uniforms.wsCineLamp.value,base.wsCineLamp.value);
        assert.equal(s.fragmentShader.match(/uniform sampler2D wsCineProbes/g).length,1);
        assert.ok(!s.uniforms.wsCineCasters);
      }
      assert.match(shaders[0].fragmentShader,/clothSample/);
      assert.match(shaders[2].fragmentShader,/wetEye/);
      expressions.push(shaders[2].uniforms.expression.value);
      assert.ok(!compile(light).uniforms.wsCineProbes);
    }
    assert.equal(expressions.length,2);
    assert.notEqual(expressions[0],expressions[1]);
    cast.reset();
  }
  cast.dispose();
});

test('direct light is occluded behind a wall; soft caster positions follow people and clear on restart',()=>{
  const {film,road}=rig();
  const {wsCineProbes,wsCineCasters}=compile(road.material).uniforms;
  const {data,width}=wsCineProbes.value.image;
  const blocked=x=>{
    const row=5*(-4+80), col=5*(x+8)+15*80; // slice 15: y = 1.1 m
    return data[2*(row*width+col)+1];
  };
  assert.equal(blocked(-3),0);
  assert.equal(blocked(0),255);
  const actors=[{x:-1.5,z:-4,kind:'runner'}];
  const tick=()=>film.update(.016,.5,{}, {actors},true);
  tick();
  const [body,end]=wsCineCasters.value;
  assert.equal(body.x,-1.5);assert.equal(body.z,-4);assert.equal(end.w,0);
  const height=body.w;
  actors[0].z+=.6;actors[0].down=.5;
  tick();assert.equal(body.z,-3.4);assert.ok(body.w>0 && body.w<height);
  actors.length=0;tick();assert.equal(body.w,0);
});

test('the near pass reads the live eye transform and practicals without adding draws or duplicating the shader',()=>{
  const {film,road,light}=rig();
  const camera=new T.PerspectiveCamera(), prop=makeViewProp(T,new T.Scene());
  const mesh=prop.root.children.find(o=>o.isMesh), original=mesh.geometry;
  const count=prop.root.children.length;
  film.bindForeground(prop,camera);
  const {fragmentShader,uniforms}=mesh.material;
  assert.equal(uniforms.wsCineProbes.value,compile(road.material).uniforms.wsCineProbes.value);
  assert.equal(uniforms.wsEye.value,camera.matrixWorld);
  camera.position.set(2,.8,-39.5);
  camera.rotation.y=-.66;
  camera.updateMatrixWorld();
  assert.equal(uniforms.wsEye.value.elements[14],-39.5);
  light.intensity=12;
  film.update(.016,10,{}, {phase:2},true);
  assert.equal(uniforms.wsCeiling.value.w,12);
  assert.equal(uniforms.wsFurnace.value.w,37);
  film.bindForeground(prop,camera);
  assert.equal(mesh.material.fragmentShader,fragmentShader);
  assert.equal(mesh.geometry,original);
  assert.equal(prop.root.children.length,count);
});
