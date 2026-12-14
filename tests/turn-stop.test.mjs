import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {createCast} from '../dist/cast.js';

// Exercise the final skin transforms, not the interpolator internals.
function sample(hz,path,check) {
  const scene=new T.Scene(), cast=createCast(T,scene);
  const crew=['runner','guard','heavy'].map((kind,id)=>({
    id:id+1, kind, x:0, z:0, hp:3, wake:1, entry:1, alert:0, pulse:0
  }));
  const old=[];
  for(let i=0;i<5*hz;i++){
    const t=i/hz, [x,z,yaw]=path(t);
    for(const a of crew){a.x=x;a.z=z}
    cast.update(crew,1/hz,()=>0,{x:x+3*Math.sin(yaw),z:z+3*Math.cos(yaw)});
    scene.updateMatrixWorld(true);
    for(const [j,mesh] of cast.hitMeshes.entries()){
      const bone=name=>mesh.skeleton.getBoneByName(name);
      const angle=name=>{
        const m=bone(name).matrixWorld.elements;
        return Math.atan2(m[8],m[10]);
      };
      const foot=s=>mesh.parent.worldToLocal(bone('foot'+s).getWorldPosition(new T.Vector3())).x;
      const point={head:angle('head'),pelvis:angle('hips'),width:foot(1)-foot(-1),
        step:mesh.userData.footstep,y:bone('head').matrixWorld.elements[13]};
      if(old[j])check(point,old[j],t,j);
      old[j]=point;
    }
  }
  cast.dispose();
}
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
test('a sudden turn leads with the head, steps around, and settles without spinning',()=>{
  for(const hz of [15,24,60,120]){
    const lead=[0,0,0];
    sample(hz,t=>[0,0,t<.6?0:t<2.8?1.95:-.35],(a,prev,t,j)=>{
      assert.ok(Math.abs(wrap(a.head-prev.head))*hz<7.5,'head snapped');
      if(t>.65&&t<.91)lead[j]=Math.max(lead[j],wrap(a.head-a.pelvis));
      assert.ok(a.width>.1,'pivot step crossed the other ankle');
      if(t>4.35){
        assert.ok(Math.abs(wrap(a.head+.35))<.32);
        assert.equal(a.step,prev.step,'unnecessary extra step');
      }
    });
    assert.ok(lead.every(angle=>angle>.46),'neck never leads the belt');
  }
});
test('sideways walk ends with a balanced stop, no crossed boots or head pop',()=>{
  for(const hz of [15,24,60,120]){
    sample(hz,t=>{
      const x=1.9*Math.min(1.6,Math.max(0,t-.5));
      return [x,-.6*x,0];
    },(a,prev,t)=>{
      assert.ok(a.width>.075,'crossed ankles');
      assert.ok(hz*Math.abs(a.y-prev.y)<1.15,'abrupt vertical snap');
      if(t>3.6)assert.equal(a.step,prev.step);
    });
  }
});
test('turning a few degrees across the yaw boundary does not cause a half-turn',()=>{
  sample(60,t=>[0,0,t<1?-3.05:3.05],(a,prev)=>{
    assert.ok(Math.abs(wrap(a.head-prev.head))<.065);
    assert.equal(a.step,0);
  });
});
