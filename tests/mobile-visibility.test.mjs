import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {installMobileVisibility} from '../dist/mobile-visibility.js';

function setup(){
  const scene=new T.Scene(), world=new T.Group(), camera=new T.PerspectiveCamera(60,.46,.05,100);
  world.name='Outer works / test';
  world.rotation.y=.27;world.position.set(3,0,-1);
  scene.add(world);camera.position.y=2;
  function frame(eye=camera,target=null,shadows=false){
    eye.updateProjectionMatrix();eye.updateMatrixWorld();
    scene.onBeforeRender({shadowMap:{enabled:shadows}},scene,eye,target);
    return new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse));
  }
  return {scene,world,camera,frame};
}

function boxes(world,name){
  const batch=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial(),140);
  batch.name=name;
  for(let i=0;i<batch.count;i++){
    const t=i*Math.PI/70;
    const m=new T.Matrix4().makeRotationY(-3*t).scale(new T.Vector3(.2+i%3,.8,.5+i%2));
    m.setPosition(10*Math.cos(t),1,10*Math.sin(t));
    batch.setMatrixAt(i,m);batch.setColorAt(i,new T.Color(i/140,1,0));
  }
  world.add(batch);return batch;
}

test('mobile compaction matches expanded world boxes, keeps order and color, and leaves animated or blended batches alone',()=>{
  const {scene,world,camera,frame}=setup();
  const mesh=boxes(world,'Works / crag'),rotor=boxes(world,'Works / rotor'),glass=boxes(world,'Works / glass');
  glass.material.transparent=true;
  const src=mesh.instanceMatrix.array.slice(),colors=mesh.instanceColor.array.slice();
  let calls=0;scene.onBeforeRender=()=>{calls++};
  installMobileVisibility(T,scene,camera);
  for(let i=0;i<32;i++){
    camera.rotation.y=i*Math.PI/16;
    camera.position.x=Math.cos(i)*4;camera.aspect=i%2?.46:2.16;
    const frustum=frame();
    let n=0;
    for(let k=0;k<140;k++){
      const transform=new T.Matrix4().fromArray(src,16*k).premultiply(world.matrixWorld);
      const box=mesh.geometry.boundingBox.clone().applyMatrix4(transform).expandByScalar(.09);
      if(!frustum.intersectsBox(box))continue;
      assert.deepEqual(mesh.instanceMatrix.array.slice(16*n,16*n+16),src.slice(16*k,16*k+16));
      assert.deepEqual(mesh.instanceColor.array.slice(3*n,3*n+3),colors.slice(3*k,3*k+3));n++;
    }
    assert.equal(mesh.count,n);assert.ok(n>0&&n<140);
    assert.equal(rotor.count,140);assert.equal(glass.count,140);
    const v=mesh.instanceMatrix.version; frame();assert.equal(mesh.instanceMatrix.version,v);
  }
  assert.equal(calls,64);
  for(const restore of [()=>frame(camera.clone()),()=>frame(camera,{}),()=>frame(camera,null,true)]){
    restore();
    assert.equal(mesh.count,140);assert.deepEqual(mesh.instanceMatrix.array,src);assert.deepEqual(mesh.instanceColor.array,colors);
    frame();assert.ok(mesh.count<140);
  }
});

test('ground culling preserves every potentially visible triangle through camera motion, then restores full mesh',()=>{
  const {scene,world,camera,frame}=setup();
  world.name='White Silt / the wash';
  const geo=new T.PlaneGeometry(75,90,57,40).rotateX(-Math.PI/2);
  const floor=new T.Mesh(geo,new T.MeshStandardMaterial());floor.name='Wet aggregate, silt and slush';
  const src=geo.index.array.slice();world.add(floor);
  installMobileVisibility(T,scene,camera);
  for(let i=0;i<8;i++){
    camera.rotation.y=i*Math.PI/4;
    camera.rotation.x=-.3;camera.position.x=i*1.7;
    const view=frame();assert.ok(geo.drawRange.count>0&&geo.drawRange.count<src.length);
    let next=0;
    for(let j=0;j<src.length;j+=3){
      const indices=src.slice(j,j+3);
      const box=new T.Box3();
      for(const k of indices)box.expandByPoint(new T.Vector3().fromBufferAttribute(geo.attributes.position,k).applyMatrix4(floor.matrixWorld));
      if(next<geo.drawRange.count&&indices.every((x,k)=>x===geo.index.array[next+k]))next+=3;
      else assert.ok(!view.intersectsBox(box),'removed visible triangle at '+j);
    }
    assert.equal(next,geo.drawRange.count);
  }
  frame(camera,{});assert.equal(geo.drawRange.count,src.length);assert.deepEqual(geo.index.array,src);
});

test('only far-depth sky is deferred; transparent and foreground shaders are untouched',()=>{
  const {scene,world,camera}=setup();
  function make(v,transparent){
    const m=new T.Mesh(new T.BoxGeometry(),new T.ShaderMaterial({vertexShader:v,transparent,depthTest:false,depthWrite:false}));
    m.renderOrder=-100;world.add(m);return m;
  }
  const sky=make('gl_Position=p.xyww;',false),film=make('gl_Position=p.xyww;',true),ordinary=make('gl_Position=p;',false);
  installMobileVisibility(T,scene,camera);
  assert.equal(sky.renderOrder,100);assert.equal(sky.material.depthTest,true);
  assert.equal(sky.material.depthFunc,T.LessEqualDepth);assert.equal(sky.material.depthWrite,false);
  for(const m of [film,ordinary]){assert.equal(m.renderOrder,-100);assert.equal(m.material.depthTest,false);}
});
