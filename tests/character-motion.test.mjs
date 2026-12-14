// Black-box rig checks. Inspect the actual bone transforms, not private targets.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {createCast} from '../dist/cast.js';
const roles=['runner','guard','heavy'], speeds=[2.8,2,1.5];
const pose=(mesh,name)=>new T.Vector3().setFromMatrixPosition(mesh.skeleton.getBoneByName(name).matrixWorld);
const feet=mesh=>[pose(mesh,'foot-1'),pose(mesh,'foot1')];
const terrain=(x,z)=>.083*Math.sin(.73*z)*Math.cos(.41*x)+.022*Math.sin(2.7*x+.69*z);
const make=()=>roles.map((kind,i)=>({id:i+1,kind,hp:3,x:i-1,z:0,alert:1,wake:1,entry:1,hit:0,down:0,pulse:0}));
test('a boot remains planted through straight, curved, start-stop, lateral and turning moves',()=>{
  const scene=new T.Scene(),cast=createCast(T,scene);
  for(const hz of [15,30,60,120]) for(let path=0;path<5;path++){
    cast.reset();
    const actors=make(),player={x:0,z:8},prev=[],steps=[0,0,0];
    for(let i=0;i<6*hz;i++){
      const t=i/hz;
      actors.forEach((a,k)=>{
        const v=speeds[k];
        if(path===0)a.z=-12+v*t;
        if(path===1){a.x=.6*Math.sin(t*1.7);a.z=Math.cos(t*1.7)*v*.53;player.x=2*Math.sin(t*.64)}
        if(path===2)a.z=v*Math.max(0,Math.min(t-1,1.85));
        if(path===3){a.x=1.8*Math.sin(t*v/1.8);a.z=-2;player.z=15}
        if(path===4){a.z=-1;player.x=6*Math.sin(t*2);player.z=6*Math.cos(t*2)}
      });
      cast.update(actors,1/hz,terrain,player);scene.updateMatrixWorld(true);
      for(const [k,mesh] of cast.hitMeshes.entries()){
        const boots=feet(mesh);
        if(prev[k]){
          const drift=Math.min(...boots.map((b,j)=>b.distanceTo(prev[k][j])));
          assert.ok(drift<.001,'lost support: '+[hz,path,i,k,drift].join('/'));
        }
        const step=mesh.userData.footstep;
        assert.ok(step>=steps[k] && step<=steps[k]+1);
        if(path===2 && t>4.5)assert.equal(step,steps[k],'stopped shoes must settle');
        steps[k]=step;prev[k]=boots;
      }
    }
    if(path===0)assert.ok(steps[0]>steps[1] && steps[1]>steps[2] && steps[2]>8);
  }
  cast.dispose();assert.equal(scene.children.length,0);
});
test('a staged entry rises and turns continuously, the body settles and a reset clears pose state',()=>{
  const scene=new T.Scene(),cast=createCast(T,scene),actors=make(),player={x:0,z:10};
  const start=[],end=[],previous=[];
  for(let i=0;i<=240;i++){
    const t=i/60;
    for(const [j,a] of actors.entries()){
      a.wake=Math.min(1,t/.75);a.entry=Math.min(1,t/1.6);a.entryYaw=j===1?-1.3:1.25;
      a.hp=t<2.1?3:0;a.down=Math.max(0,Math.min(1,(t-2.1)/.95));
    }
    cast.update(actors,1/60,terrain,player);scene.updateMatrixWorld(true);
    assert.equal(cast.hitMeshes.length,t<2.1?3:0);
    for(const [j,g] of scene.children.entries()){
      const b=g.children.find(o=>o.isSkinnedMesh),head=pose(b,'head');
      if(i===0)start.push(head);
      if(i===115)end.push(head);
      if(i>0)assert.ok(head.distanceTo(previous[j])<.17);
      if(i>210)assert.ok(head.distanceTo(previous[j])<.0001);
      previous[j]=head;
    }
  }
  for(let j=0;j<3;j++){
    assert.ok(end[j].y-start[j].y>.22);
    assert.ok(end[j].y-previous[j].y>1);
  }
  cast.reset();cast.update(make(),0,terrain,player);
  assert.ok(cast.hitMeshes.every(b=>b.userData.footstep===0));
  cast.dispose();assert.equal(scene.children.length,0);
});
test('tight changes of course replan the next foot before the body snaps up',()=>{
  const scene=new T.Scene(),cast=createCast(T,scene);
  for(let turn=35;turn<59;turn++){
    cast.reset();
    const a={id:5,x:-4.5,z:-27,entry:1,wake:1,hp:3,kind:'runner',alert:1};
    let old;
    for(let i=0;i<105;i++){
      const yaw=(Math.PI/2)*(1-Math.max(0,Math.min(1,(i-turn)/6)));
      a.x+=2.8/60*Math.sin(yaw);a.z+=2.8/60*Math.cos(yaw);
      cast.update([a],1/60,()=>0,{x:0,z:-14});scene.updateMatrixWorld(true);
      const y=pose(cast.hitMeshes[0],'hips').y;
      if(i>0)assert.ok(Math.abs(y-old)<.025,'abrupt vertical correction at '+[turn,i].join('/'));
      old=y;
    }
  }
  cast.dispose();
});
