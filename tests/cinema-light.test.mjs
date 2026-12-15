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

test('light bake keeps clipped and rotated instances, matching interleaved triangle meshes byte-for-byte',()=>{
 function fixture(useBatch, includeEdges=true) {
  const scene=new T.Scene(),wash=new T.Group(),plant=new T.Group();
  wash.name='White Silt / the wash';plant.name='Wash plant • service stations';
  scene.add(wash,plant);
  for(const z of [-4,-65]){
   const lamp=new T.Sprite();
   lamp.position.set(-2+.17,1,z+.14);wash.add(lamp);
  }
  const light=new T.PointLight(0xff9b48,15,3.68,1.9);
  light.position.set(4.89,2.56,-39.4);wash.add(light);
  const base=new T.BoxGeometry(1,1,1),material=new T.MeshStandardMaterial();
  const transforms=[
   // Slanted, non-uniform, mirrored and translated fixtures. The last
   // three lie entirely outside the bake and must not change either atlas.
   [4.1,1.45,-39.4,.22,2.95,2.8,-.35],
   [-1.6,1,-65,.25,2,6,.1],
   [-1.35,1,-4,.25,2,4.5,-.1],
   [19,0,-40,1,4,5,.5],[1,18,-4,9,3,7,.7],[0,0,-88,6,2,2,-.35]
  ];
  if(includeEdges)transforms.push([8.5,1,-26,-4,2,1,.4],[1,1,16.5,1,2,5,-.3],[-1,5,-5,3,4,1,-.2]);
  const batch=new T.InstancedMesh(base,material,transforms.length);
  transforms.forEach(([x,y,z,w,h,d,r],i)=>{
   const matrix=new T.Matrix4().makeRotationY(r).scale(new T.Vector3(w,h,d)).setPosition(x,y,z);
   batch.setMatrixAt(i,matrix);
  });
  if(useBatch)plant.add(batch);
  else {
   // No indexed geometry, no packed path, no instance bounds rejection.
   const pos=base.toNonIndexed().attributes.position,points=new Float32Array(pos.count*4);
   for(let i=0;i<pos.count;i++)points.set([123,pos.getX(i),pos.getY(i),pos.getZ(i)],i*4);
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.InterleavedBufferAttribute(new T.InterleavedBuffer(points,4),3,1));
   for(let i=0;i<batch.count;i++){
    const mesh=new T.Mesh(g,material);mesh.matrixAutoUpdate=false;
    batch.getMatrixAt(i,mesh.matrix);plant.add(mesh);
   }
  }
  installCinema(T,scene,null,{ground:()=>0});
  assert.equal(base.boundingBox,null,'baking must not modify geometry or enable other culling');
  const u=compile(material).uniforms;
  return [u.wsCineProbes.value.image.data,u.wsBayMap.value.image.data];
 }
 const actual=fixture(true),reference=fixture(false);
 assert.ok(actual[0].some((v,k)=>k%2===1&&v>0));
 assert.ok(actual[1].some(v=>v>0));
 for(let i=0;i<2;i++)assert.ok(Buffer.from(actual[i]).equals(reference[i]));
 assert.ok(!Buffer.from(actual[0]).equals(fixture(true,false)[0]),'partly visible edge fixtures were retained');
});
