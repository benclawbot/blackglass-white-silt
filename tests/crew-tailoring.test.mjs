import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {createCast} from '../dist/cast.js';

const roles=['runner','guard','heavy','storm'];
const crew=roles.map((kind,i)=>({id:i+1,kind,x:0,hp:3,wake:1,entry:1,alert:1}));
const plane=()=>0;
const joint=(m,name)=>m.skeleton.getBoneByName(name);

test('the coat lifts with the corresponding thigh and the inside sleeve remains on the yoke',()=>{
  const scene=new T.Scene(),cast=createCast(T,scene);
  cast.update(crew.map(a=>({...a,z:0})),1/60,plane,{x:0,z:3});
  scene.updateMatrixWorld(true);
  for(const mesh of cast.hitMeshes){
    const {position,skinIndex,skinWeight}=mesh.geometry.attributes;
    const toIndex=name=>mesh.skeleton.bones.indexOf(joint(mesh,name));
    const torso=toIndex('body');
    for(const side of [-1,1]){
      const leg=toIndex('thigh'+side),arm=toIndex('upper'+side);
      let hem=0,yoke=0;
      for(let i=0;i<position.count;i++){
        const s=skinWeight.array.subarray(i*4,i*4+4);
        assert.ok(Math.abs(s[0]+s[1]+s[2]+s[3]-1)<1e-6&&s.every(w=>w>=0));
        if(skinIndex.getX(i)===arm&&skinIndex.getZ(i)===torso&&s[2]>.36)yoke++;
        if(skinIndex.getX(i)!==torso || (s[2]+s[3])===0)continue;
        assert.ok(position.getY(i)<1.027,'waist or collar driven by thigh');
        if(side*position.getX(i)>.075){
          const channel=side<0?2:3;
          assert.equal(skinIndex.array[i*4+channel],leg);
          assert.equal(s[5-channel],0,'crossed the seam');
          if(s[channel]>.18)hem++;
        }
      }
      assert.ok(hem>10&&yoke>5,'missing articulated cloth: '+mesh.name);
    }
  }
  cast.dispose();
});

test('a swing rolls off the toe and returns heel-first, with the reverse order backing up',()=>{
  const scene=new T.Scene(),cast=createCast(T,scene);
  for(const hz of [15,30,60,120])for(const sign of [-1,1]){
    cast.reset();
    const spans=crew.map(()=>({high:0,rolls:0}));
    for(let frame=0;frame<2*hz;frame++){
      const z=frame/hz*2.3*sign;
      cast.update(crew.map(a=>Object.freeze({...a,z})),1/hz,plane,{x:0,z:z+4});
      scene.updateMatrixWorld(true);
      for(const [k,m] of cast.hitMeshes.entries()){
        const span=spans[k],foot=joint(m,'foot1').matrixWorld;
        const heel=new T.Vector3(0,-.095,-.065).applyMatrix4(foot);
        const toe=new T.Vector3(0,-.095,.205).applyMatrix4(foot);
        assert.ok(heel.y>=0&&toe.y>=0,'boot submerged');
        const tilt=sign*(heel.y-toe.y);
        if(tilt>.042)span.high=1;
        if(tilt<-.042&&span.high){span.rolls++;span.high=0}
      }
    }
    assert.ok(spans.every(s=>s.rolls>1),'missing roll at '+[hz,sign]);
  }
  cast.dispose();
});

test('one asymmetric recovery per stop, shoulder before hand, with no repeated idle shrug',()=>{
  const scene=new T.Scene(),cast=createCast(T,scene);
  for(const hz of [15,30,60,120]){
    cast.reset();
    const seen=crew.map(()=>({height:0,flex:0,hand:0,shoulder:0}));
    for(let frame=-2*hz;frame<=2*hz;frame++){
      const t=frame/hz,z=Math.min(0,t)*2.3;
      cast.update(crew.map(a=>Object.freeze({...a,z})),1/hz,plane,{x:0,z:z+4});
      if(t<0)continue;
      for(const [k,m] of cast.hitMeshes.entries()){
        const record=seen[k];
        const lift=joint(m,'upper1').position.y-joint(m,'upper-1').position.y;
        if(Math.abs(lift)>Math.abs(record.height)){record.height=lift;record.shoulder=t}
        for(const s of [-1,1]){
          const angle=-joint(m,'fore'+s).rotation.x;
          if(angle>record.flex){record.flex=angle;record.hand=t;record.side=s}
          if(t>1.1)assert.ok(angle<1.6&&Math.abs(lift)<1e-5,'repeated catch after settling');
        }
      }
    }
    assert.equal(new Set(seen.map(x=>x.side)).size,2,'identical stop poses');
    for(const r of seen){
      assert.ok(r.height*r.side>.023&&r.flex>1.85,'insufficient travel');
      assert.ok(r.shoulder<r.hand&&r.hand<.65,'lost follow-through at '+hz);
    }
  }
  cast.dispose();
});

test('resuming midway through recovery releases the pose without a snap or a second hitch',()=>{
  const scene=new T.Scene(),cast=createCast(T,scene);
  for(const hz of [15,30,60,120]){
    cast.reset();
    const last=new Map();
    let lift=0;
    for(let i=-hz*2;i<hz*2;i++){
      const t=i/hz,z=2.3*(Math.min(t,0)+Math.max(0,t-.38));
      cast.update(crew.map(a=>Object.freeze({...a,z})),1/hz,plane,{x:0,z:z+4});
      if(t<0)continue;
      scene.updateMatrixWorld(true);
      for(const m of cast.hitMeshes){
        const shift=Math.abs(joint(m,'upper1').position.y-joint(m,'upper-1').position.y);
        if(t<.38)lift=Math.max(lift,shift);
        if(t>.95)assert.ok(shift<.0001);
        for(const s of [-1,1]){
          const palm=joint(m,'hand'+s);
          const p=new T.Vector3().setFromMatrixPosition(palm.matrixWorld);
          if(last.has(palm))assert.ok(p.distanceTo(last.get(palm))*hz<7.2,'interrupted wrist jumped');
          last.set(palm,p);
        }
      }
    }
    assert.ok(lift>.019);
  }
  cast.dispose();
});
