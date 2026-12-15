// Sample the displayed poses in chest space, across four different frame
// rates. The times are centers of the particular actors' recorded gestures.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {createCast} from '../dist/cast.js';

const crew=['runner','guard','heavy','storm'].map((kind,i)=>Object.freeze({
  kind,id:[7,1,8,3][i],x:0,z:0,hp:3,alert:.88,entry:1,wake:1
}));
const flat=()=>0, still={x:0,z:3};
function poses(times,check,finish) {
  const scene=new T.Scene(), cast=createCast(T,scene);
  try {
    for(const hz of [15,30,60,120]){
      const result=crew.map(()=>({samples:0,min:1,max:-1}));
      cast.reset();
      for(let i=0;i<=Math.ceil(Math.max(...times)*hz/60);i++){
        cast.update(crew,1/hz,flat,still);
        if(i/hz<Math.min(...times)/60-.30)continue;
        scene.updateMatrixWorld(true);
        for(const [j,m] of cast.hitMeshes.entries()){
          const age=i/hz-times[j]/60;
          if(age<-.30||age>0)continue;
          const bone=n=>m.skeleton.getBoneByName(n);
          const inv=bone('body').matrixWorld.clone().invert();
          const local=(name,x,y,z)=>new T.Vector3(x,y,z).applyMatrix4(bone(name).matrixWorld).applyMatrix4(inv);
          const sample=result[j];
          sample.samples++;
          assert.equal(m.userData.footstep,0);
          check(local,sample,m);
        }
      }
      for(const s of result){
        assert.ok(s.samples>=4);
        finish?.(s,hz);
      }
    }
  } finally { cast.dispose() }
}

test('a warming pause brushes the gloves past one another without swapping sides',()=>{
  poses([510,760,586,624],(local,record)=>{
    const l=local('hand-1',.012,-.081,0),r=local('hand1',-.012,-.081,0);
    assert.ok(r.x-l.x>.068 && r.x-l.x<.104,'palm separation');
    record.min=Math.min(record.min,r.z-l.z);
    record.max=Math.max(record.max,r.z-l.z);
  },(s,hz)=>assert.ok(s.max-s.min>.058,'gloves remained stacked at '+hz+' Hz'));
});

test('the face turns to the raised display, not past it, in every coat',()=>{
  poses([818,285,903,910],(local,record,m)=>{
    const eye=local('head',0,.103,.101);
    const forward=local('head',0,.103,1.101).sub(eye);
    const screen=local('fore1',.009,-.18,.083);
    const normal=local('fore1',.009,-.18,1.083).sub(screen);
    const line=screen.clone().sub(eye);
    assert.ok(forward.angleTo(line)<.14,'looking past the cuff');
    assert.ok(normal.angleTo(line.negate())<.13,'display faces away');
    if(!record.eye){
      const shader={...T.ShaderLib.standard,uniforms:{}};
      m.material[2].onBeforeCompile(shader);
      record.eye=shader.uniforms.expression.value;
    }
    assert.ok(record.eye.w>.008&&record.eye.w<.015,'missing downward eye movement');
  });
});
