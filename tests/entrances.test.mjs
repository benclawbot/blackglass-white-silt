// Real Three geometry and quarry collision, with an inert canvas/texture loader.
// These tests inspect staging, not rendered pixels or physical device performance.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as Three from '../dist/vendor/three.module.min.js';
import {buildWorld} from '../dist/world.js';
import {createMission} from '../dist/mission.js';
const scene = new Three.Scene();
const T = {...Three, TextureLoader:class { load(){return new Three.Texture()} }};
globalThis.document = {createElement:()=>({getContext:()=>({
  createRadialGradient:()=>({addColorStop(){}}),fillRect(){}
})})};
const {open,ground}=buildWorld(T,scene);
delete globalThis.document;
scene.updateMatrixWorld(true);
const solids=[];
scene.traverse(o=>{if (o.isInstancedMesh && o.geometry.type==='BoxGeometry') solids.push(o)});
const live=m=>m.state.actors.filter(a=>a.hp>0);
const clear=m=>live(m).forEach(a=>m.hit(a.id,10));
const half=(w,h)=>Math.atan(Math.tan(Math.PI*(w<h ? 66:60)/360)*w/h);
function sample(heading,halfFov,check) {
  const m=createMission(open);
  function station(x,z,charge=false) {
    const p={x,z,heading,halfFov};
    m.tick(0,p);
    if(charge){m.tick(1,p,true);m.tick(.10,p,true)}
    const group=live(m);
    assert.equal(group.length,3);
    check(m,p,group);
    clear(m);
    if(charge) for(let i=0;i<8;i++)m.tick(1,p);
  }
  clear(m);
  station(0,-14.06);
  station(1.5,-38,true);
  station(1,-44.08);
  station(0,-55.12);
  m.tick(0,{x:0,z:-71.4});
  assert.equal(m.state.screen,'win');
  assert.equal(m.state.cleared,15);
}
function offCamera(p,a){
  const bearing=Math.atan2(p.x-a.x,p.z-a.z)-p.heading;
  return Math.abs(Math.atan2(Math.sin(bearing), Math.cos(bearing)))>
    p.halfFov+Math.asin(.48/Math.hypot(p.x-a.x,p.z-a.z));
}
test('a phone looking forward sees no new group blink directly into view',()=>{
  let count=0, walls=0;
  sample(0,half(390,844),(_,p,group)=>{
    for(const a of group) {
      ++count;
      if(a.entrance==='wall'){
        ++walls;
        // Verify the real opaque pump-house wall across the figure, not just at its toes.
        const eye=new T.Vector3(p.x,ground(p.x,p.z)+1.54,p.z);
        for(const side of [-.34,0,.34]) {
          const delta=new T.Vector3(a.x+side,ground(a.x,a.z)+1.58,a.z).sub(eye);
          const ray=new T.Raycaster(eye,delta.clone().normalize(),.1,delta.length()-.1);
          assert.ok(ray.intersectObjects(solids,false).length>0);
        }
      } else assert.ok(offCamera(p,a));
    }
  });
  assert.equal(count,12);
  assert.ok(walls>0);
});
test('camera headings and screen rotations never choose the player, a wall or the exit as a starting mark',()=>{
  for(const hf of [half(390,844),half(844,390),half(1366,768)])
    for(let k=0;k<24;k++)sample(k*Math.PI/12,hf,(_,p,group)=>{
      for(const a of group) {
        assert.ok(open(a.x,a.z));
        assert.ok(a.z> -70 && a.z<p.z);
        assert.ok(Math.hypot(a.x-p.x,a.z-p.z)>=4.3);
        assert.ok(group.every(b=>a===b||Math.hypot(a.x-b.x,a.z-b.z)>=1.64));
        if(a.entrance==='edge')assert.ok(offCamera(p,a));
        if(a.entrance==='rise')assert.ok(Math.abs(a.x)>2);
      }
    });
});
for(const fps of [15,24,30,60,120])test('bounded, smooth settling, no early pulses at '+fps+' Hz',()=>{
  sample(0,half(844,390),(m,p,group)=>{
    const original=group.map(a=>({x:a.x,z:a.z,entry:a.entry}));
    for(let i=0;i<3*fps;i++){
      m.tick(1/fps,p);
      for (const s of m.state.shots) assert.equal(group.find(a=>a.id===s.id).entry,1);
      group.forEach((a,j)=>{
        const before=original[j];
        assert.ok(open(a.x,a.z));
        assert.ok(Math.hypot(a.x-before.x,a.z-before.z)<2.81/fps);
        assert.ok(a.entry>=before.entry && a.entry<=1 && Number.isFinite(a.entryYaw));
        Object.assign(before,{x:a.x,z:a.z,entry:a.entry});
      });
    }
    assert.ok(group.every(a=>a.entry===1 && a.wake===1));
  });
});
