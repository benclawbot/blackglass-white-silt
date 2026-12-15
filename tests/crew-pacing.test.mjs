// V33. Exercise whole repeated passes, including the isolated late-cycle
// snap. Measure the displayed boots, not the solver's intended step times.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {createCast} from '../dist/cast.js';

const actors=['runner','guard','heavy','storm'].map((kind,j)=>Object.freeze({
  kind,id:[7,1,8,3][j],hp:3,wake:1,entry:1,alert:.88
}));
const flat=()=>0;
function cycle(path,seconds,limits){
  const world=new T.Scene(),cast=createCast(T,world);
  try {
    for(const hz of [15,30,60,120]){
      cast.reset();
      const prev=[];
      for(let i=0;i<seconds*hz;i++){
        const [x,z,yaw]=path(i/hz);
        cast.update(actors.map(a=>Object.freeze({...a,x,z})),1/hz,flat,
          {x:x+3*Math.sin(yaw),z:z+3*Math.cos(yaw)});
        world.updateMatrixWorld(true);
        for(const [j,m] of cast.hitMeshes.entries()){
          const sample=name=>m.skeleton.getBoneByName(name).matrixWorld;
          const boots=[-1,1].map(s=>{
            const b=sample('foot'+s);
            const p=new T.Vector3(),q=new T.Quaternion();
            b.decompose(p,q,new T.Vector3());
            return {p,q};
          });
          const y=sample('head').elements[13],prior=prev[j];
          if(prior){
            const distance=boots.map(({p},k)=>p.distanceTo(prior.boots[k].p));
            const tag=[hz,i,m.name].join('/');
            assert.ok(Math.min(...distance)<.001,'no support '+tag);
            assert.ok(Math.max(...distance)*hz<limits.travel,'skipped swing '+tag);
            assert.ok(Math.abs(y-prior.y)*hz<1.65,'head height jumped '+tag);
            for(let k=0;k<2;k++){
              const angle=boots[k].q.angleTo(prior.boots[k].q);
              assert.ok(angle*hz<limits.rate,'toe twisted '+tag);
            }
          }
          prev[j]={boots,y};
        }
      }
      for(const m of cast.hitMeshes)assert.ok(m.userData.footstep>seconds*1.5,'frozen gait');
    }
  } finally { cast.dispose() }
}

test('alternating turns steer both toes into contact instead of reversing at touchdown',()=>{
  cycle(t=>[0,0,(Math.floor(t/.92)%2)*3.045],8,{rate:18,travel:3.1});
});

test('pacing and lateral direction changes retain an airborne swing, even on the third reversal',()=>{
  cycle(t=>[0,Math.sin(t*1.05)*2.5,0],12,{rate:15,travel:12.5});
  cycle(t=>[Math.sin(t*1.28)*1.78,Math.cos(t*1.28)*1.78,4.36-t*1.28],5,{rate:24,travel:14.5});
});
