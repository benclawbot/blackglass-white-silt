import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import { hasDistrictRim, bakeDistrictRim } from '../dist/sky-relief.js';
import { CAMPAIGN_LEVELS } from '../dist/campaign-levels.js';
import { buildCampaignWorld } from '../dist/campaign-world.js';

const themed=['reservoir','beacon','kilns','turbine'];
test('district skylines are deterministic, wrap cleanly and stay below one MiB',()=>{
  const silhouettes=new Set();
  for(const {theme} of CAMPAIGN_LEVELS)assert.equal(hasDistrictRim(theme),themed.includes(theme));
  for(const theme of themed){
    const a=bakeDistrictRim(T,theme),b=bakeDistrictRim(T,theme);
    const {data,width,height}=a.image;
    assert.equal(a.wrapS,T.RepeatWrapping);
    assert.equal(a.magFilter,T.LinearFilter);
    assert.equal(a.minFilter,T.LinearFilter);
    assert.equal(a.generateMipmaps,false);
    assert.ok(data.byteLength<=1024*1024);
    assert.deepEqual(data,b.image.data);
    const elevations=[];
    for(let x=0;x<width;x++){
      const i=x*4;
      assert.equal(data[(height-1)*width*4+i+3],0,'top edge blends to sky');
      for(let c=0;c<4;c++)assert.equal(data[i+c],data[c],'uniform lower clamp');
      let y=height-1;
      while(y>0&&data[(y*width+x)*4+3]<140)y--;
      elevations.push(y);
    }
    assert.ok(Math.abs(elevations[0]-elevations.at(-1))<=3);
    assert.ok(Math.max(...elevations)-Math.min(...elevations)>=24);
    silhouettes.add(elevations.join(','));
    a.dispose();b.dispose();
  }
  assert.equal(silhouettes.size,themed.length);
});

test('sky uses one existing sampler with frozen motion and no per-frame rebuild',()=>{
  const media=globalThis.matchMedia;
  try{
    globalThis.matchMedia=()=>({matches:true});
    for(const theme of themed){
      const scene=new T.Scene(),plan=CAMPAIGN_LEVELS.find(p=>p.theme===theme);
      const world=buildCampaignWorld({...T,TextureLoader:class{load(){return new T.Texture();}}},scene,plan);
      const sky=scene.getObjectByName('Works / winter rim'),shader=sky.material;
      assert.equal(shader.fragmentShader.match(/texture2D\(profile,/g)?.length,1);
      const {profile,yardTime}=shader.uniforms,original=profile.value,version=original.version;
      let disposed=0;
      original.addEventListener('dispose',()=>disposed++);
      for(const t of [1,20,555])world.update(.016,t,{});
      assert.equal(yardTime.value,0);
      assert.equal(profile.value,original);
      assert.equal(original.version,version);
      world.dispose();world.dispose();
      assert.equal(disposed,1);
    }
  }finally{
    if(media===undefined)delete globalThis.matchMedia;
    else globalThis.matchMedia=media;
  }
});
