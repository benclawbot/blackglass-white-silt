import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {createCast} from '../dist/cast.js';

const up = new T.Vector3(0,1,0);
const flat = ()=>0;
const actor = (kind,id=3)=>({id,kind,x:0,z:0,hp:3,wake:1,entry:1,alert:1});
const bone = (mesh,name)=>mesh.skeleton.getBoneByName(name);
const position = (mesh,name)=>new T.Vector3().setFromMatrixPosition(bone(mesh,name).matrixWorld);

test('stationary soles hold the local cross-slope, even as the hips turn',()=>{
  const scene=new T.Scene(), cast=createCast(T,scene);
  const crew=['guard','heavy','runner'].map((kind,i)=>actor(kind,i+1));
  const ridge=(x,z)=>.32*x*x-.18*z*z+.03*z;
  const normals=[];
  for(let i=0;i<42;i++){
    const yaw=.36+.21*Math.sin(i/14);
    cast.update(crew,1/60,ridge,{x:Math.sin(yaw),z:Math.cos(yaw)});
    scene.updateMatrixWorld(true);
    for(const [k,mesh] of cast.hitMeshes.entries())for(const s of [-1,1]){
      const boot=bone(mesh,'foot'+s),{x,z}=position(mesh,'foot'+s);
      const normal=up.clone().applyMatrix3(new T.Matrix3().getNormalMatrix(boot.matrixWorld)).normalize();
      const measured=new T.Vector3(-.64*x,1,.36*z-.03).normalize();
      assert.ok(normal.distanceTo(measured)<.0001,'sole is tilted to the pelvis plane');
      const index=2*k+(s>0?1:0);
      if(!i)normals[index]=normal;
      assert.ok(normal.distanceTo(normals[index])<.0001,'foot rocked while planted');
    }
  }
  cast.dispose();
});

test('a short gesture reaches the forearm after the shoulder and recovers smoothly',()=>{
  // Compare two identically clocked casts to remove idle motion.
  const scene=new T.Scene(), cast=createCast(T,scene), base=createCast(T,scene);
  for(const hz of [30,60,120]){
    cast.reset();base.reset();
    const a=actor('guard'), other={...a};
    let old=0,max=0,armPeak=0,forePeak=0,foreMax=0;
    for(let i=-hz;i<=hz;i++){
      a.pulse=i<0?0:Math.max(0,1-i/hz/.16);
      cast.update([a],1/hz,flat,{x:0,z:1});
      base.update([other],1/hz,flat,{x:0,z:1});
      const delta=name=>Math.abs(bone(cast.hitMeshes[0],name).rotation.x-bone(base.hitMeshes[0],name).rotation.x);
      const arm=delta('upper1'), fore=delta('fore1');
      assert.ok(Math.abs(arm-old)*hz<13,'shoulder jumped in a frame');
      if(arm>max){armPeak=i;max=arm}
      if(fore>foreMax){forePeak=i;foreMax=fore}
      old=arm;
    }
    assert.ok(max>.25&&foreMax>.1&&forePeak>armPeak,'missing follow-through');
    assert.ok(old<.0001,'shoulder did not recover');
  }
  cast.dispose();base.dispose();
});

test('travel changes the settling pose, gloves reach the ground and the finished rig sleeps',()=>{
  const scene=new T.Scene(), cast=createCast(T,scene);
  let calls=0;
  const floor=()=>{calls++;return 0};
  for(const kind of ['guard','heavy','runner','storm']){
    const sides=[];
    for(const direction of [-1,1]){
      cast.reset();
      const a=actor(kind);
      let mesh,stamp,old;
      for(let i=-60;i<=90;i++){
        a.x=direction*Math.min(0,i/60)*2.4;
        a.hp=i<0?3:0;
        a.down=Math.max(0,Math.min(1,i/57));
        if(i===60)stamp=calls;
        cast.update([a],1/60,floor,{x:a.x,z:3});
        scene.updateMatrixWorld(true);
        mesh ||=cast.hitMeshes[0];
        if(i>=0)assert.equal(cast.hitMeshes.length,0);
        const point=position(mesh,'hand1');
        if(old)assert.ok(point.distanceTo(old)<.18,'hand snapped');
        old=point;
      }
      for(const s of [-1,1]){
        const y=position(mesh,'hand'+s).y;
        assert.ok(y>.045&&y<.18,'suspended or submerged glove: '+y);
      }
      assert.equal(calls,stamp,'settled actor still samples terrain');
      sides.push(mesh.parent.worldToLocal(position(mesh,'hips')).x);
    }
    assert.ok(sides[1]-sides[0]>.16,'lost sideways momentum');
  }
  cast.dispose();
});
