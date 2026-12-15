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

test('High compacts cached sun frames and restores all casters on rebake, late light and reflection',()=>{
  const {scene,world,camera,frame}=setup();
  const mesh=boxes(world,'Works / beam'),sun=new T.DirectionalLight();
  sun.castShadow=true;scene.add(sun);
  const original=mesh.instanceMatrix.array.slice();
  function high(){frame(camera,null,true)}
  function full(){
    assert.equal(mesh.count,140);
    assert.deepEqual(mesh.instanceMatrix.array,original);
  }
  installMobileVisibility(T,scene,camera);
  sun.shadow.autoUpdate=false;
  high();full(); // missing map
  sun.shadow.map={};sun.shadow.needsUpdate=true;
  high();full(); // first bake
  sun.shadow.needsUpdate=false;
  high();const n=mesh.count;
  assert.ok(n>0&&n<140);
  const front=mesh.instanceMatrix.array.slice(0,n*16);
  function clipped(){
    high();assert.equal(mesh.count,n);
    assert.deepEqual(mesh.instanceMatrix.array.slice(0,n*16),front);
  }
  frame(camera,{},true);full();clipped();
  sun.shadow.needsUpdate=true;high();full();
  sun.shadow.needsUpdate=false;clipped();
  const other=new T.PointLight();
  other.castShadow=true;
  world.add(other);high();full();
  other.shadow.map={};high();full(); // live, auto-updating light
  world.remove(other);clipped();
  frame();assert.equal(mesh.count,n);
});

test('nonindexed trunks and printed surfaces retain original vertices, winding and every visible triangle',()=>{
  for(const name of ['Rime-blackened trunks','Works / field notes','Ground traces / archive']){
    const {scene,world,camera,frame}=setup();
    let geo=new T.PlaneGeometry(12,50,3,45).rotateX(-Math.PI/2);
    if(name==='Rime-blackened trunks'){
      world.name='White Silt / the wash';
      geo=geo.toNonIndexed();
    }
    const mesh=new T.Mesh(geo,new T.MeshBasicMaterial());mesh.name=name;world.add(mesh);
    const xyz=geo.attributes.position.array.slice();
    const expected=geo.index?.array.slice()??Uint16Array.from({length:xyz.length/3},(_,i)=>i);
    installMobileVisibility(T,scene,camera);
    let reduced=false;
    for(let i=0;i<16;i++){
      camera.rotation.set(-.22,i*Math.PI/8,0);
      camera.aspect=i%2?.46:2.15;
      const frustum=frame();
      const visible=geo.index.array.subarray(0,geo.drawRange.count);
      reduced||=visible.length<expected.length;
      let next=0;
      for(let j=0;j<expected.length;j+=3){
        const tri=expected.subarray(j,j+3);
        if(tri.every((k,n)=>visible[next+n]===k)){next+=3;continue}
        const box=new T.Box3();
        for(const k of tri)box.expandByPoint(new T.Vector3().fromBufferAttribute(geo.attributes.position,k).applyMatrix4(mesh.matrixWorld));
        assert.equal(frustum.intersectsBox(box),false,name+' removed a visible triangle');
      }
      assert.equal(next,visible.length);
    }
    assert.ok(reduced,name);
    frame(camera,{});
    assert.deepEqual(geo.index.array,expected);assert.deepEqual(geo.attributes.position.array,xyz);
  }
});

test('only the marked mirror can crop geometry, and only within its own padded scissor volume',()=>{
  const {scene,world,camera,frame}=setup();
  const mesh=boxes(world,'Works / beam'),src=mesh.instanceMatrix.array.slice();
  const mirror=camera.clone();mirror.aspect=4/3;
  const target={width:192,height:144,scissor:new T.Vector4(18,20,91,79),scissorTest:true};
  mirror.userData.siltReflection=target;
  installMobileVisibility(T,scene,camera);
  frame();const mainCount=mesh.count,main=mesh.instanceMatrix.array.slice(0,mainCount*16);
  for(let i=0;i<8;i++){
    mirror.rotation.y=i*.78;target.scissor.x=12+i*9;
    frame(mirror,target);
    const sub=mirror.clone();
    sub.setViewOffset(192,144,target.scissor.x,144-20-79,91,79);sub.updateMatrixWorld();
    const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(sub.projectionMatrix,sub.matrixWorldInverse));
    let n=0;
    for(let k=0;k<140;k++){
      const transform=new T.Matrix4().fromArray(src,16*k).premultiply(world.matrixWorld);
      const box=mesh.geometry.boundingBox.clone().applyMatrix4(transform).expandByScalar(.09);
      if(!frustum.intersectsBox(box))continue;
      assert.deepEqual(mesh.instanceMatrix.array.slice(16*n,16*n+16),src.slice(16*k,16*k+16));n++;
    }
    assert.equal(mesh.count,n);
    frame();assert.equal(mesh.count,mainCount);
    assert.deepEqual(mesh.instanceMatrix.array.slice(0,mainCount*16),main);
  }
  frame(mirror,{});assert.equal(mesh.count,140);
  frame(mirror,target,true);assert.equal(mesh.count,140);
});

function room({rotate=false}={}){
  const {scene,world,camera,frame}=setup();
  world.rotation.y=0;world.position.set(0,0,0);
  camera.aspect=1.7;camera.position.set(0,1.5,0);
  const slab=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial(),1);
  slab.name='Works / slab';
  const transform=new T.Matrix4().makeScale(3.4,3.4,3.4);
  if(rotate)transform.makeRotationY(.3).scale(new T.Vector3(3.4,3.4,3.4));
  slab.setMatrixAt(0,transform.setPosition(0,1.5,-5));world.add(slab);
  const parts=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial(),40);
  parts.name='Works / beam';
  for(let i=0;i<40;i++){
    // A row safely behind masonry, foreground trim, trim peeking around
    // an edge, and long beams whose near end sticks out of the cone.
    const x=[0,0,4.8,4][i%4];
    const z=i%4===1?-2:-9;
    const m=new T.Matrix4().makeScale(.4,.4,i%4===3?6:.4);
    parts.setMatrixAt(i,m.setPosition(x,1.4+i*.006,z));
    parts.setColorAt(i,new T.Color(i/40,1,0));
  }
  world.add(parts);
  const original=parts.instanceMatrix.array.slice();
  installMobileVisibility(T,scene,camera);
  const ids=()=>Array.from({length:parts.count},(_,i)=>Math.round(parts.instanceColor.array[3*i]*40));
  return {scene,slab,parts,original,camera,frame,ids};
}

test('solid yard walls omit only fully hidden detail, not door trim, edge slivers or long beams',()=>{
  const {frame,camera,parts,original,ids,slab}=room();
  const all=Array.from({length:40},(_,i)=>i);
  const clipped=all.filter(i=>i%4!==0);
  frame();assert.deepEqual(ids(),clipped);
  for(const [object,property,value] of [[slab,'visible',false],[slab.material,'transparent',true],
    [slab.material,'wireframe',true],[slab.material,'alphaTest',.3],[slab.material,'depthWrite',false]]){
    const prev=object[property];object[property]=value;
    frame();assert.deepEqual(ids(),all);assert.deepEqual(parts.instanceMatrix.array,original);
    object[property]=prev;frame();assert.deepEqual(ids(),clipped);
  }
  frame(camera,null,true);assert.deepEqual(ids(),all);
  const mirror=camera.clone(),target={};mirror.userData.siltReflection=target;
  frame(mirror,target);assert.deepEqual(ids(),all);
  camera.near=3.4;frame();
  assert.ok(ids().includes(0),'near-plane cuts through the wall: no masking');
  const oblique=room({rotate:true});oblique.frame();assert.deepEqual(oblique.ids(),all);
});

test('occlusion matches independent corner rays from all four sides, including tilted mobile views',()=>{
  const {frame,camera,parts,original,ids}=room();
  const wall=new T.Box3(new T.Vector3(-1.7,-.2,-6.7),new T.Vector3(1.7,3.2,-3.3));
  const ray=new T.Ray(),v=new T.Vector3(),hit=new T.Vector3();
  let hidden=0;
  for(let i=0;i<64;i++){
    const a=i*Math.PI/32;
    camera.position.set(7*Math.sin(a),1.7+.5*Math.cos(a*3),-5+7*Math.cos(a));
    camera.lookAt(0,1.4,-5);camera.rotateZ(.05*Math.sin(a));camera.aspect=i%2?2.16:.51;
    const frustum=frame(),kept=new Set(ids());
    for(let k=0;k<40;k++){
      if(kept.has(k))continue;
      const box=parts.geometry.boundingBox.clone().applyMatrix4(new T.Matrix4().fromArray(original,16*k)).expandByScalar(.09);
      if(!frustum.intersectsBox(box))continue;
      hidden++;
      for(let j=0;j<8;j++){
        v.set(j&1?box.max.x:box.min.x,j&2?box.max.y:box.min.y,j&4?box.max.z:box.min.z);
        ray.origin.copy(camera.position);ray.direction.subVectors(v,ray.origin).normalize();
        assert.ok(ray.intersectBox(wall,hit),'an omitted corner can see the camera');
        assert.ok(hit.distanceTo(ray.origin)<v.distanceTo(ray.origin),'the wall is behind the corner');
      }
    }
  }
  assert.ok(hidden>30);
});

// The terrain uses a different shading normal than the actual triangles.
// Deliberately point every shading normal at the viewer: only the winding
// of the positions tells us whether the GPU could display the triangle.
function foldedBank(side=T.FrontSide){
  const {scene,world,camera,frame}=setup();
  world.rotation.y=0;world.position.set(0,0,0);
  world.name='White Silt / the wash';
  camera.aspect=1.8;camera.position.set(0,1.5,0);
  const geo=new T.BufferGeometry(),xyz=[],idx=[],normals=[];
  for(let i=0;i<24*14+3;i++){
    const x=(Math.floor(i/14)-11.5)*.32, z=-6-.023*(i%14);
    xyz.push(x,1,z, x+.08,2,z, x-.07,1.7,z);
    normals.push(0,0,1,0,0,1,0,0,1);
    if(i%4===0)idx.push(3*i,3*i+1,3*i+2);
    else idx.push(3*i,3*i+2,3*i+1);
  }
  geo.setIndex(idx);
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({side}));
  mesh.name='Wet aggregate, silt and slush';world.add(mesh);
  installMobileVisibility(T,scene,camera);
  return {frame,camera,idx,geo,view:()=>Array.from(geo.index.array.subarray(0,geo.drawRange.count))};
}

test('back-facing ground masks survive wider mirror strips, identical projections and shadow restoration',()=>{
 const {frame,camera,idx,view}=foldedBank();
 const front=idx.filter((v,i)=>Math.floor(i/3)%4===0);
 frame();assert.deepEqual(view(),front);
 const mirror=camera.clone(),target={};
 mirror.userData.siltReflection=target;
 for(const aspect of [.45,.86,1.8,.72,1.8,.22]){
   mirror.aspect=aspect;frame(mirror,target);
   if(aspect===1.8)assert.deepEqual(view(),idx,'mirror must not inherit main masks');
   else assert.ok(view().length>0&&view().length<idx.length);
   frame();assert.deepEqual(view(),front,'mirror overwrote a cached index slot');
   frame(camera,null,true);assert.deepEqual(view(),idx,'shadow pass requires complete topology');
   frame();assert.deepEqual(view(),front);
 }
 camera.position.set(0,1.5,-12);camera.rotation.y=Math.PI;frame();
 assert.deepEqual(view(),idx.filter((v,i)=>Math.floor(i/3)%4!==0));
 const two=foldedBank(T.DoubleSide);two.frame();assert.deepEqual(two.view(),two.idx);
});

test('translated and rotated mobile cameras retain every in-frustum front face of folded ground',()=>{
 const {frame,camera,idx,geo,view}=foldedBank();
 const p=geo.attributes.position,box=new T.Box3(),tri=new T.Triangle();
 const normal=new T.Vector3(),eye=new T.Vector3();
 for(let i=0;i<80;i++){
   const a=.1*i;
   camera.position.set(4.5*Math.sin(a),1.6+.2*Math.sin(2*a),-6+3.6*Math.cos(a));
   camera.lookAt(0,1.5,-6);camera.aspect=i%3===2?2.01:.48;
   const f=frame(),actual=view();let next=0;
   for(let t=0;t<idx.length;t+=3){
     if(actual[next]===idx[t]){assert.deepEqual(actual.slice(next,next+3),idx.slice(t,t+3));next+=3;continue}
     tri.a.fromBufferAttribute(p,idx[t]);tri.b.fromBufferAttribute(p,idx[t+1]);tri.c.fromBufferAttribute(p,idx[t+2]);
     box.setFromPoints([tri.a,tri.b,tri.c]);
     if(f.intersectsBox(box)){
       const d=tri.getNormal(normal).dot(eye.subVectors(camera.position,tri.a));
       assert.ok(d<-.089,'missing front-facing or silhouette triangle');
     }
   }
   assert.equal(next,actual.length);
 }
});

test('Wash: only intact axis-aligned masonry in a mixed draw may occlude detail',()=>{
  const {scene,world,camera,frame}=setup();
  world.rotation.y=0;world.position.set(0,0,0);world.name='White Silt / the wash';
  camera.position.set(0,1.5,0);camera.aspect=1.9;
  const slab=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial(),3);
  slab.name='Wash / fixed masonry';
  slab.setMatrixAt(0,new T.Matrix4().makeRotationY(.42).scale(new T.Vector3(1.1,3,.5)).setPosition(-2.5,1.5,-5));
  slab.setMatrixAt(1,new T.Matrix4().makeScale(1.5,3.5,.45).setPosition(0,1.5,-5));
  slab.setMatrixAt(2,new T.Matrix4().makeScale(1.5,3,.1).setPosition(2.5,1.5,-5));
  const parts=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial(),40);
  for(let i=0;i<parts.count;i++){
    parts.setMatrixAt(i,new T.Matrix4().makeScale(.1,.1,.1).setPosition([-5,0,5,0][i%4],1.5,i%4===3?-2:-10));
    parts.setColorAt(i,new T.Color(i/40,0,0));
  }
  world.add(slab,parts);
  const original=parts.instanceMatrix.array.slice();
  installMobileVisibility(T,scene,camera);
  function check(){
    frame();assert.equal(slab.count,3);assert.equal(parts.count,30);
    let n=0;
    for(let i=0;i<40;i++)if(i%4!==1){
      assert.equal(Math.round(parts.instanceColor.getX(n)*40),i);
      assert.deepEqual(parts.instanceMatrix.array.slice(n*16,n*16+16),original.slice(i*16,i*16+16));
      n++;
    }
  }
  check();
  slab.visible=false;frame();assert.equal(parts.count,40);
  slab.visible=true;check();
  slab.material.depthWrite=false;frame();assert.equal(parts.count,40);
  slab.material.depthWrite=true;check();
  camera.near=5.1;frame();assert.equal(parts.count,30); // foreground disappears, detail behind clipped wall returns
  assert.equal(Math.round(parts.instanceColor.getX(1)*40),1);
  camera.near=.05;check();
  frame(camera,null,true);assert.deepEqual(parts.instanceMatrix.array,original);
});

test('Wash opening actually uses opaque masonry, retaining all original instances for non-game views',async()=>{
  const {buildWorld}=await import('../dist/world.js');
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(66,390/766,.04,160);
  const saved=globalThis.document;
  let world;
  try{
    globalThis.document={createElement:()=>({getContext:()=>({createRadialGradient:()=>({addColorStop(){}}),fillRect(){}})})};
    world=buildWorld({...T,TextureLoader:class {load(){return new T.Texture()}}},scene);
  }finally{
    if(saved===undefined)delete globalThis.document;else globalThis.document=saved;
  }
  const walls=scene.getObjectByName('Wash / fixed masonry');
  assert.ok(walls?.isInstancedMesh);
  camera.position.set(0,world.ground(0,6)+1.54,6);camera.updateMatrixWorld();
  const counts=()=>{
    let count=0;
    scene.traverse(m=>{if(m.isInstancedMesh)count+=m.count});
    return count;
  };
  const all=counts();
  installMobileVisibility(T,scene,camera);
  scene.onBeforeRender({},scene,camera,null);const visible=counts();
  walls.material.depthWrite=false;
  scene.onBeforeRender({},scene,camera,null);const inFrustum=counts();
  assert.ok(visible<inFrustum&&inFrustum<all);
  scene.onBeforeRender({},scene,camera,{});assert.equal(counts(),all);
});
