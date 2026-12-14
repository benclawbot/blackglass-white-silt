import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {createCast} from '../dist/cast.js';

const crew=['runner','guard','heavy','storm'].map((kind,i)=>
  Object.freeze({kind,id:[7,1,8,3][i],x:0,z:0,hp:3,wake:1,alert:1,entry:1}));
const flat=()=>0;

// Reconstruct connected pieces from the actual index buffer. The pockets
// must have sides that reach the coat, not just a front face hovering over it.
function panels(m){
  const {index,attributes:{position,skinIndex}}=m.geometry;
  const body=m.skeleton.bones.findIndex(b=>b.name==='body');
  const graph=new Map();
  for(let j=0;j<index.count;j+=3){
    const tri=[index.getX(j),index.getX(j+1),index.getX(j+2)];
    if(skinIndex.getX(tri[0])!==body)continue;
    for(const i of tri){
      if(!graph.has(i))graph.set(i,[]);
      graph.get(i).push(tri);
    }
  }
  const parts=[];
  for(const first of graph.keys()){
    const points=new Set([first]),triangles=new Set(),bounds=new T.Box3();
    for(const i of points){
      bounds.expandByPoint(new T.Vector3().fromBufferAttribute(position,i));
      for(const tri of graph.get(i)){
        triangles.add(tri);
        for(const j of tri)points.add(j);
      }
      graph.delete(i);
    }
    parts.push({points,triangles,bounds});
  }
  return parts.sort((a,b)=>b.points.size-a.points.size);
}

function attachments(m){
  const [shell,...parts]=panels(m);
  const {position}=m.geometry.attributes;
  const vertex=i=>new T.Vector3().fromBufferAttribute(position,i);
  const cloth=[...shell.triangles].map(ids=>({ids,tri:new T.Triangle(...ids.map(vertex))}));
  const seams=[];
  // Both waist pouches and the longer webbing run independently of the
  // zip; the belt, collar and pack are outside these three ranges.
  const detail=parts.filter(({bounds:b})=>b.min.z>-.08&&(
    b.min.y<.95&&b.min.z<.045&&b.max.y>1.085&&b.max.y<1.18&&b.max.x-b.min.x>.045||
    b.min.y>1.05&&b.min.y<1.12&&b.max.y>1.42));
  assert.equal(detail.length,3,'missing folded panel or disconnected flap');
  for(const {points,triangles} of detail){
    const edges=new Set();
    for(const [a,b,c] of triangles)for(const [i,j] of [[a,b],[b,c],[c,a]]){
      const key=Math.min(i,j)*position.count+Math.max(i,j);
      if(!edges.delete(key))edges.add(key);
    }
    const rim=new Set();
    for(const e of edges){rim.add(Math.floor(e/position.count));rim.add(e%position.count)}
    let depth=0;
    for(const i of points){
      const p=vertex(i),q=new T.Vector3(),closest=new T.Vector3();
      let d=Infinity,panel;
      for(const f of cloth){
        f.tri.closestPointToPoint(p,q);
        const dist=q.distanceToSquared(p);
        if(dist<d){d=dist;panel=f;closest.copy(q)}
      }
      if(rim.has(i)){
        assert.ok(d<.009**2,'floating edge in bind pose');
        const weights=panel.tri.getBarycoord(closest,new T.Vector3());
        seams.push({i,ids:panel.ids,weights});
      }else depth=Math.max(depth,Math.sqrt(d));
    }
    assert.ok(depth>.012,'flattened the detail instead of stitching its sides');
  }
  return seams;
}

test('waist bellows and carry straps remain attached through turns and long strides',()=>{
  const scene=new T.Scene(),cast=createCast(T,scene);
  cast.update(crew,1/60,flat,{x:0,z:4});
  const stitches=cast.hitMeshes.map(attachments);
  for(let frame=1;frame<=135;frame++){
    const z=Math.min(frame,96)/22,x=.68*Math.sin(z*1.7);
    cast.update(crew.map(a=>Object.freeze({...a,x,z})),1/60,flat,{x:x+Math.sin(z)*2,z:z+2});
    if(frame%5)continue;
    scene.updateMatrixWorld(true);
    for(const [k,m] of cast.hitMeshes.entries()){
      const at=i=>m.applyBoneTransform(i,new T.Vector3().fromBufferAttribute(m.geometry.attributes.position,i));
      for(const {i,ids:[a,b,c],weights:w} of stitches[k]){
        const surface=at(a).multiplyScalar(w.x).addScaledVector(at(b),w.y).addScaledVector(at(c),w.z);
        assert.ok(at(i).distanceTo(surface)<.014,'seam escaped a moving panel');
      }
    }
  }
  cast.dispose();
});

test('boot cuffs follow the shin, the leather flexes and the sole stays unweighted',()=>{
  const cast=createCast(T,new T.Scene());
  cast.update(crew,1/60,flat,{x:0,z:4});
  for(const m of cast.hitMeshes)for(const s of [-1,1]){
    const {position:p,skinIndex:si,skinWeight:sw}=m.geometry.attributes;
    const bone=name=>m.skeleton.bones.findIndex(b=>b.name===name+s);
    const foot=bone('foot'),shin=bone('shin');
    let collar=0,flex=0,sole=0;
    for(let i=0;i<p.count;i++)if(si.getX(i)===foot){
      const y=p.getY(i),w=sw.getY(i);
      if(w>0)assert.equal(si.getY(i),shin);
      if(y>.216){collar++;assert.equal(w,1)}
      if(y>.123&&y<.188&&w>.05&&w<.95)flex++;
      if(y<.052){sole++;assert.equal(w,0)}
    }
    assert.ok(collar>10&&flex>10&&sole>20);
  }
  cast.dispose();
});
