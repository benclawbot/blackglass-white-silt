// V28 presentation only: inspect skinned vertices and joint transforms,
// not internal cue timers. All simulation inputs are immutable.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {createCast} from '../dist/cast.js';

const crew=['runner','guard','heavy','storm'].map((kind,id)=>
  Object.freeze({kind,id:id+1,x:0,z:0,hp:3,alert:.88,entry:1,wake:1}));
const flat=()=>0;
const pose=(m,n)=>m.skeleton.getBoneByName(n);
const position=(m,n)=>new T.Vector3().setFromMatrixPosition(pose(m,n).matrixWorld);

test('each cut spreads the load across the belt and both shoulders while the raised cuffs stay attached',()=>{
  const scene=new T.Scene(),cast=createCast(T,scene);
  cast.update(crew,1/60,flat,{x:0,z:4});
  const samples=cast.hitMeshes.map(m=>{
    const {position:p,skinIndex:si,skinWeight:sw}=m.geometry.attributes;
    const n=name=>m.skeleton.bones.indexOf(pose(m,name));
    const chest=n('body'),hips=n('hips'),left=n('upper-1'),right=n('upper1');
    const pack=[],pins=new Set(),cuffs=new Set();
    for(let i=0;i<p.count;i++){
      const a=si.getX(i),b=si.getY(i);
      for(const side of [-1,1]){
        if(a===n('hand'+side)&&b===n('fore'+side)&&sw.getY(i)>.7)cuffs.add(side);
      }
      if(a!==chest||p.getY(i)<1.057||p.getZ(i)>-.16||sw.getY(i)<.005)continue;
      assert.ok([hips,left,right].includes(b),'pack driven by unrelated joint');
      pins.add(b);pack.push(i);
    }
    assert.equal(pins.size,3);
    assert.equal(cuffs.size,2);
    return {pack,hips,maxLower:0,maxUpper:0};
  });
  for(let frame=1;frame<=140;frame++){
    const z=Math.min(frame,90)/24;
    cast.update(crew.map(a=>Object.freeze({...a,z})),1/60,flat,{x:0,z:z+4});
    scene.updateMatrixWorld(true);
    for(const [j,m] of cast.hitMeshes.entries()){
      const r=samples[j],inv=pose(m,'body').matrixWorld.clone().invert();
      const {position:p,skinIndex:si}=m.geometry.attributes;
      const bind=m.skeleton.boneInverses[m.skeleton.bones.indexOf(pose(m,'body'))];
      for(const i of r.pack){
        const v=new T.Vector3().fromBufferAttribute(p,i);
        const local=m.applyBoneTransform(i,v.clone()).applyMatrix4(m.matrixWorld).applyMatrix4(inv);
        const distance=local.distanceTo(v.applyMatrix4(bind));
        assert.ok(distance<.045,'load separated from coat');
        const key=si.getY(i)===r.hips?'maxLower':'maxUpper';
        r[key]=Math.max(r[key],distance);
      }
    }
  }
  for(const r of samples)assert.ok(r.maxLower>.005&&r.maxUpper>.005,'rigid pack');
  assert.ok(samples[2].maxLower>samples[0].maxLower*1.5,'same load on runner and heavy');
  cast.dispose();
});

test('independent resting cycles change silhouettes without extra steps, stutter or drift',()=>{
  const scene=new T.Scene(),cast=createCast(T,scene);
  for(const hz of [15,30,60,120]){
    cast.reset();
    const gestures=crew.map(()=>new Set()),last=new Map();
    for(let i=0;i<19*hz;i++){
      cast.update(crew,1/hz,flat,{x:0,z:4});
      scene.updateMatrixWorld(true);
      for(const [k,m] of cast.hitMeshes.entries()){
        assert.equal(m.userData.footstep,0);
        const l=position(m,'hand-1'),r=position(m,'hand1');
        if(r.y>1.20&&l.y<1.09)gestures[k].add('cuff');
        if(Math.min(l.y,r.y)>1.09)gestures[k].add('warm');
        if(Math.max(pose(m,'upper1').rotation.x,pose(m,'upper-1').rotation.x)>.05)
          gestures[k].add('relax');
        const prior=last.get(m);
        if(prior&&i>hz){
          assert.ok(prior.l.distanceTo(l)*hz<1.5);
          assert.ok(prior.r.distanceTo(r)*hz<1.5);
        }
        last.set(m,{l,r});
      }
    }
    for(const set of gestures)assert.equal(set.size,3,'missing rest cue at '+hz+' Hz');
  }
  cast.dispose();
});
