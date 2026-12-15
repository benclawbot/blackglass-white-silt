import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as Three from '../dist/vendor/three.module.min.js';
import {CAMPAIGN_LEVELS} from '../dist/campaign-levels.js';
import {buildCampaignWorld} from '../dist/campaign-world.js';

function create(theme){
  const files=new Set(),scene=new Three.Scene();
  const T={...Three,TextureLoader:class{
    load(url){
      files.add(new URL(url).pathname.split('/').pop());
      return new Three.Texture();
    }
  }};
  const plan=CAMPAIGN_LEVELS.find(p=>p.theme===theme);
  return {scene,files,world:buildCampaignWorld(T,scene,plan)};
}

test('sector surface programs, skylines and silhouettes are distinct',()=>{
  const variants=new Set(),air=new Set(),height=new Set();
  for(const {theme} of CAMPAIGN_LEVELS){
    const {scene,world,files}=create(theme);
    const floor=scene.getObjectByName('Works / frozen aggregate').material;
    const m=new Three.Matrix4();
    scene.getObjectByName('Works / slab').getMatrixAt(0,m);
    height.add(m.elements[5]);
    variants.add(floor.customProgramCacheKey());
    air.add(scene.fog.color.getHex());
    const inside=['pumps','archive','lift'].includes(theme);
    assert.equal(!!scene.getObjectByName('Works / winter rim'),!inside);
    assert.equal(files.has('overcast.webp'),!inside);
    assert.equal(files.has('spruce.webp'),['glass','relay'].includes(theme));
    assert.equal(files.has('bracken.webp'),['glass','turbine'].includes(theme));
    assert.equal(!!scene.getObjectByName('Works / crag'),theme==='reservoir');
    assert.equal(!!scene.getObjectByName('Works / rotor'),theme==='turbine');
    world.dispose();
  }
  assert.equal(variants.size,10);
  assert.equal(air.size,10);
  assert.ok(height.size>=8);
});

test('optional, completed and active station indicators are independent of numeric order',()=>{
  const {scene,world}=create('relay');
  const ring=tile=>scene.getObjectByName('Station '+tile+' / inlay').material.color.getHex();
  world.update(.01,1,{stationStates:{1:'available',2:'active',3:'locked',X:'locked'}});
  assert.equal(ring('2'),0xffa630);
  assert.notEqual(ring('1'),ring('3'));
  assert.notEqual(ring('1'),ring('2'));
  world.update(.01,2,{stationStates:{1:'active',2:'done',3:'locked',X:'locked'}});
  assert.equal(ring('2'),0x68a5bd);
  assert.equal(ring('1'),0xffa630);
  world.dispose();
});

test('wind rotors move, respect reduced motion and never move floor collision',()=>{
  const saved=globalThis.matchMedia;
  try{
    for(const quiet of [false,true]){
      globalThis.matchMedia=()=>({matches:quiet});
      const {world,scene}=create('turbine');
      const batch=scene.getObjectByName('Works / rotor'),prior=batch.instanceMatrix.array.slice();
      const start=world.ground(0,6);
      world.update(.016,1,{});
      assert.equal(batch.instanceMatrix.array.every((t,i)=>t===prior[i]),quiet);
      assert.equal(world.ground(0,6),start);assert.ok(world.open(0,6));
      world.dispose();
    }
  }finally{
    if(saved===undefined)delete globalThis.matchMedia;
    else globalThis.matchMedia=saved;
  }
});

test('Live reduced motion freezes the current rotor pose and rejoins without a time jump',()=>{
  const {world,scene}=create('turbine');
  const data=scene.getObjectByName('Works / rotor').instanceMatrix.array;
  world.update(.01,6,{},false);
  const running=data.slice();
  for(const t of [6.016,7,42])world.update(.016,t,{},true);
  assert.deepEqual(data,running);
  world.update(.016,42.016,{},false);
  assert.deepEqual(data,running);
  world.update(.016,42.032,{},false);
  assert.notDeepEqual(data,running);
  world.dispose();
});
