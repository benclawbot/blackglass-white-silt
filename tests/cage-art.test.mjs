import test from 'node:test';
import assert from 'node:assert/strict';
import * as Three from '../dist/vendor/three.module.min.js';
import {CAMPAIGN_LEVELS} from '../dist/campaign-levels.js';
import {buildCampaignWorld,campaignCells} from '../dist/campaign-world.js';
import {liftArtwork,wheelQuarter} from '../dist/cage-art.js';

const T={...Three,TextureLoader:class{load(){return new Three.Texture()}}};
const plan=CAMPAIGN_LEVELS.find(p=>p.theme==='lift'),cells=campaignCells(plan);
const almost=(a,b)=>Math.abs(a-b)<1e-5;

test('Cage Nine / relief, spokes and open spaces are present on both sides of the rim',()=>{
  const geometry=wheelQuarter(T);
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial());
  assert.ok(geometry.index.count/3<=96);
  const {position,normal,color}=geometry.attributes, v=new T.Vector3();
  assert.equal(color.count,position.count);
  for(let i=0;i<position.count;i++)assert.ok(almost(v.fromBufferAttribute(normal,i).length(),1));
  for(const side of [-1,1]){
    function depth(radius,angle){
      const origin=new T.Vector3(radius*Math.cos(angle),side,radius*Math.sin(angle));
      const ray=new T.Raycaster(origin,new T.Vector3(0,-side,0));
      return ray.intersectObject(mesh).map(hit=>side*hit.point.y);
    }
    assert.deepEqual(depth(.5,Math.PI/4),[]);
    const [hub]=depth(.05,Math.PI/6),[spoke]=depth(.4,Math.PI/8),[rim]=depth(.765,Math.PI/5);
    assert.ok(hub>rim&&rim>spoke&&spoke>0);
  }
  geometry.dispose();mesh.material.dispose();
});

test('Cage Nine / ceiling furniture keeps its original clearance and all fifty light anchors',()=>{
  const obj=new T.Object3D(),box=new T.Box3(),half=new T.Vector3(.5,.5,.5);
  const overhead=[],lamps=[],wheels=[];
  liftArtwork((kind,colour,x,y,z,w,h,d,yaw=0,roll=0,pitch=0,spin=0)=>{
    if(kind==='drum'){
      assert.ok(y-.856>3.3235);
      wheels.push({x,z,spin});
      return;
    }
    obj.position.set(x,y,z);obj.rotation.set(pitch,yaw,roll,'YXZ');obj.scale.set(w,h,d);
    obj.updateMatrix();
    box.min.copy(half).negate();box.max.copy(half);box.applyMatrix4(obj.matrix);
    assert.ok(box.min.y>3.32349);
    if(kind==='light'&&almost(y,3.37))overhead.push({x,z});
    if(kind==='light'&&almost(y,4.52))lamps.push({x,z});
  },cells);
  assert.equal(overhead.length,35);
  assert.equal(lamps.length,15);
  assert.equal(wheels.length,48);
  for(let k=-3;k<=3;k++)for(let j=-4;j<=0;j++){
    const match=p=>almost(p.x,-13.6+k*13.6)&&almost(p.z,6+j*13.6);
    assert.equal(overhead.filter(match).length,1);
    const sectors=wheels.filter(match).map(o=>o.spin);
    assert.deepEqual(sectors,cells.some(match)?[0,Math.PI/2,Math.PI,3*Math.PI/2]:[]);
  }
  for(const {row,col,x,z} of cells)if(row%4===2&&col%4===2)
    assert.equal(lamps.filter(p=>almost(p.x,x)&&almost(p.z,z)).length,1);
});

test('Cage Nine / no additional art batches, textures or animation work',()=>{
  const scene=new T.Scene(),world=buildCampaignWorld(T,scene,plan);
  const drum=scene.getObjectByName('Works / drum');
  assert.ok(drum.material.vertexColors&&!drum.material.transparent);
  assert.equal(drum.material.map,null);
  assert.equal(drum.count,48);
  const matrices=drum.instanceMatrix.array.slice();
  world.update(3,0,6,false);world.update(5,0,6,true);
  assert.deepEqual(drum.instanceMatrix.array,matrices);
  let batches=0,triangles=0;
  scene.traverse(o=>{
    if(o.isMesh&&o.name.startsWith('Works / ')){
      batches++;
      triangles+=o.count*o.geometry.index.count/3;
    }
  });
  assert.equal(batches,6);
  assert.ok(triangles<=46100,'Cage Nine shell budget: '+triangles);
  world.dispose();
});
