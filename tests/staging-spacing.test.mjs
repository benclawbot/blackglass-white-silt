import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as Three from '../dist/vendor/three.module.min.js';
import {buildWorld} from '../dist/world.js';
import {createMission} from '../dist/mission.js';
const T = {...Three, TextureLoader:class { load(){return new Three.Texture()} }};
globalThis.document={createElement:()=>({getContext:()=>({createRadialGradient:()=>({addColorStop(){}}),fillRect(){}})})};
const {open}=buildWorld(T,new Three.Scene());
delete globalThis.document;
for(const fps of [24,60,120])test('cast walks past the checkpoint camera without intersecting at '+fps+' Hz',()=>{
  const m=createMission(open);
  const p={x:0,z:-14,heading:0,halfFov:.8};
  for(const a of m.state.actors) m.hit(a.id,9);
  m.tick(0,p);
  let gap=Infinity;
  for(let n=0;n<6*fps;n++){
    m.tick(1/fps,p);
    const group=m.state.actors.filter(a=>a.hp>0);
    assert.equal(group.length,3);
    for(let i=0;i<group.length;i++){
      const a=group[i];
      assert.ok(open(a.x,a.z));
      for(const b of group.slice(i+1)) gap=Math.min(gap,Math.hypot(a.x-b.x,a.z-b.z));
    }
  }
  assert.ok(gap>=.50,'Minimum spacing: '+gap.toFixed(3)+' m');
});
