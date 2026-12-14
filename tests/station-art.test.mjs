import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {CAMPAIGN_LEVELS} from '../dist/campaign-levels.js';
import {buildCampaignWorld,campaignCells} from '../dist/campaign-world.js';
import {stationArt} from '../dist/station-art.js';

test('all station carriers clear the route, read from four sides and use the same two draws',()=>{
  const profiles=new Set();
  for(const plan of CAMPAIGN_LEVELS){
    const scene=new T.Scene(),parts=[],work={part:(...p)=>parts.push(p)};
    const ground=(x,z)=>.042*Math.cos(x+z);
    const c=campaignCells(plan).find(o=>o.tile==='1');
    const {ring}=stationArt(T,scene,work,plan.theme,c,plan.objectives[0].label,ground,true);
    assert.equal(scene.children.length,2);
    assert.ok(parts.length>0&&parts.length<36);
    for(const [kind,,x,y,z,w,h,d,yaw,tilt] of parts){
      assert.equal(kind,'beam');
      assert.ok([x,y,z,w,h,d,yaw,tilt].every(Number.isFinite));
      assert.ok(y-(Math.abs(w*Math.sin(tilt))+Math.abs(h*Math.cos(tilt)))/2>2.13);
    }
    const sign=scene.children.find(m=>m!==ring);
    assert.ok(!ring.material.transparent&&!sign.material.transparent);
    sign.geometry.computeBoundingBox();
    const box=sign.geometry.boundingBox;
    profiles.add(box.getSize(new T.Vector3()).toArray().join(','));
    assert.ok(box.min.y+sign.position.y>2.13);
    assert.ok(box.max.y+sign.position.y<4.1);
    scene.updateMatrixWorld();
    for(const [dx,dz] of [[1,0],[0,1],[-1,0],[0,-1]]){
      const eye=new T.Vector3(c.x+dx*4,sign.position.y,c.z+dz*4);
      const hit=new T.Raycaster(eye,new T.Vector3(-dx,0,-dz)).intersectObject(sign)[0];
      assert.ok(hit&&hit.uv.y>.2&&hit.uv.y<.84,plan.id+' missing approach');
      assert.ok(hit.uv.x>.3&&hit.uv.x<.7,plan.id+' reversed or offset face');
    }
    const p=ring.geometry.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i),d=Math.hypot(x-c.x,z-c.z);
      assert.ok(Math.abs(p.getY(i)-ground(x,z)-.014)<.00001);
      assert.ok(d>=.895&&d<=1.221);
    }
    assert.ok((ring.geometry.index.count+sign.geometry.index.count)/3<500);
  }
  assert.equal(profiles.size,CAMPAIGN_LEVELS.length);
});

test('the printed live label and paint inlay track non-sequential states without repaints',()=>{
  const old=globalThis.document,texts=[];
  try{
    globalThis.document={createElement:()=>({getContext:()=>({
      fillRect(){},fillText(s){texts.push(s)}
    })})};
    const scene=new T.Scene(),lib={...T,TextureLoader:class{load(){return new T.Texture()}}};
    const plan=CAMPAIGN_LEVELS.find(p=>p.id==='archive');
    const world=buildCampaignWorld(lib,scene,plan);
    const sign=scene.getObjectByName('Station 1 / '+plan.objectives[0].label);
    const ring=scene.getObjectByName('Station 1 / inlay');
    const tex=sign.material.map,revision=tex.version;
    assert.deepEqual([tex.image.width,tex.image.height],[384,288]);
    for(const word of ['ACTIVE','OPEN','DONE','LOCKED','EXIT'])assert.ok(texts.includes(word));
    const n=texts.length,uv=sign.geometry.attributes.uv;
    const slots=new Set();
    for(const [key,tint] of [['active',0xffa630],['available',0xf9d06c],['done',0x68a5bd],['locked',0x67727a]]){
      const state={stationStates:{1:key,2:'active',3:'locked',X:'locked'}};
      world.update(0,1,state);
      assert.equal(ring.material.color.getHex(),tint);
      const coords=[];
      for(let i=0;i<uv.count;i++){
        const y=288*(1-uv.getY(i));
        if(y>242&&y<280)coords.push(Math.floor(uv.getX(i)*4));
      }
      assert.equal(coords.length,16);
      assert.equal(new Set(coords).size,1);
      slots.add(coords[0]);
      const v=uv.version;
      world.update(.016,1.1,state);assert.equal(uv.version,v);
    }
    assert.equal(slots.size,4);assert.equal(tex.version,revision);assert.equal(texts.length,n);
    let freed=0;tex.addEventListener('dispose',()=>freed++);
    world.dispose();world.dispose();assert.equal(freed,1);
  }finally{if(old===undefined)delete globalThis.document;else globalThis.document=old}
});
