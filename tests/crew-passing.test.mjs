// V30. Compare the final head motion, face uniform and shoe contacts,
// independently of the turn solver's internal timers.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {createCast} from '../dist/cast.js';

const people=['runner','guard','heavy','storm'].map((kind,i)=>
  Object.freeze({kind,id:[7,1,8,3][i],x:0,z:0,hp:3,wake:1,entry:1,alert:.8}));
const flat=()=>0, wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const pose=(mesh,n)=>mesh.skeleton.getBoneByName(n);
const position=(mesh,n)=>new T.Vector3().setFromMatrixPosition(pose(mesh,n).matrixWorld);
function face(mesh) {
  const shader={...T.ShaderLib.standard,uniforms:{}};
  mesh.material[2].onBeforeCompile(shader);
  return shader.uniforms.expression.value;
}

test('eyes shift before the head swings, then recenter after a noisy pass across the rear seam',()=>{
  const scene=new T.Scene(),cast=createCast(T,scene);
  for(const hz of [15,30,60,120]){
    cast.reset();
    const previous=people.map(()=>({}));
    for(let i=0;i<3*hz;i++){
      const t=i/hz;
      cast.update(people,1/hz,flat,{x:.04*Math.sin(28*t),z:t<1?2:-2});
      scene.updateMatrixWorld(true);
      for(const [j,m] of cast.hitMeshes.entries()){
        const s=previous[j],matrix=pose(m,'head').matrixWorld.elements;
        const angle=Math.atan2(matrix[8],matrix[10]), velocity=wrap(angle-s.angle)*hz;
        const look=(s.face??=face(m)).y;
        if(i===hz){
          assert.ok(Math.abs(look-s.look)>.005,'eyes remained still');
          assert.ok(Math.abs(wrap(angle-s.angle))<.28,'instant half-turn');
        }
        if(i>=hz&&hz>=30)assert.ok(Math.abs(velocity-s.velocity)<4,'head speed jumped in one frame');
        if(t>2.6){
          assert.ok(Math.abs(wrap(angle-Math.PI))<.34,'gaze never settled');
          assert.ok(Math.abs(look)<.018,'eyes stuck at the edge');
        }
        s.angle=angle;s.velocity=velocity;s.look=look;
      }
    }
  }
  cast.dispose();
});

test('a slow walk has its own cadence and transfers shoulder load instead of holding an idle gesture',()=>{
  const scene=new T.Scene(),cast=createCast(T,scene);
  for(const hz of [15,60,120]){
    cast.reset();
    const history=people.map(()=>({min:Infinity,max:-Infinity}));
    for(let i=0;i<6*hz;i++){
      const z=.4*i/hz;
      cast.update(people.map(a=>Object.freeze({...a,z})),1/hz,flat,{x:0,z:15});
      scene.updateMatrixWorld(true);
      if(i<hz)continue;
      for(const [j,m] of cast.hitMeshes.entries()){
        const h=history[j],delta=pose(m,'upper1').position.y-pose(m,'upper-1').position.y;
        h.min=Math.min(h.min,delta);h.max=Math.max(h.max,delta);
        assert.ok(Math.max(position(m,'hand1').y,position(m,'hand-1').y)<1.21,'resting gesture while moving');
      }
    }
    for(const [j,m] of cast.hitMeshes.entries()){
      assert.ok(m.userData.footstep>=9&&m.userData.footstep<=14,'unexpected slow-walk cadence');
      assert.ok(history[j].min<-.011&&history[j].max>.011,'load not alternating');
    }
  }
  cast.dispose();
});

test('fast close passes leave room between the boots while preserving a planted foot',()=>{
  const scene=new T.Scene(),cast=createCast(T,scene);
  for(const hz of [15,60,120]){
    cast.reset();
    const last=[];
    for(let i=0;i<4*hz;i++){
      const t=i/hz;
      cast.update(people.map(a=>Object.freeze({...a,x:.23,z:(t-2.5)*2.4})),1/hz,flat,{x:0,z:(2.5-t)*3.4});
      scene.updateMatrixWorld(true);
      for(const [j,m] of cast.hitMeshes.entries()){
        const l=position(m,'foot-1'),r=position(m,'foot1');
        const width=m.parent.worldToLocal(r.clone()).x-m.parent.worldToLocal(l.clone()).x;
        assert.ok(width>.05,'feet crossed in the body frame');
        assert.ok(l.distanceTo(r)>.15,'ankle spacing collapsed');
        if(i)assert.ok(Math.min(l.distanceTo(last[j].l),r.distanceTo(last[j].r))<.001);
        last[j]={l,r};
      }
    }
  }
  cast.dispose();
});
