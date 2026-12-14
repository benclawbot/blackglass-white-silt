import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as Three from '../dist/vendor/three.module.min.js';
import {CAMPAIGN_LEVELS} from '../dist/campaign-levels.js';
import {buildCampaignWorld} from '../dist/campaign-world.js';
import {fieldBays} from '../dist/fieldcraft.js';

const T={...Three,TextureLoader:class{load(){return new Three.Texture()}}};

test('field fittings mount to three approach faces and one real wall per station',()=>{
  for(const {rows,id} of CAMPAIGN_LEVELS){
    const bays=fieldBays(rows),targets=[];
    for(const [r,line] of rows.entries())for(let c=0;c<line.length;c++)
      for(const [dx,dz] of [[0,1],[1,0],[-1,0],[0,-1]]){
        const bay=bays.at(r,c,dx,dz);
        if(!bay)continue;
        assert.equal(rows[r][c],'#',id);
        assert.ok(rows[r-dz]?.[c+dx]&&rows[r-dz][c+dx]!=='#',id+' faces into a wall');
        assert.equal(bay.hero,bay.target==='S');
        assert.equal(bay.north,dz===1);
        targets.push(bay.target);
      }
    assert.equal(bays.count,7,id);
    assert.equal(targets.sort().join(''),'123SSSX',id);
  }
});

test('field signs stay opaque, inside a single print sheet, static, and released on level change',()=>{
  const old=globalThis.document;
  try{
    globalThis.document={createElement:()=>({getContext:()=>({fillText(){},fillRect(){}})})};
    for(const plan of CAMPAIGN_LEVELS){
      const scene=new T.Scene(),world=buildCampaignWorld(T,scene,plan);
      const plates=scene.getObjectsByProperty('name','Works / field notes');
      assert.equal(plates.length,1,plan.id);
      const {material,geometry}=plates[0],sheet=material.map;
      assert.equal(material.transparent,false);
      assert.equal(sheet.image.width,512);assert.equal(sheet.image.height,512);
      const {position,uv}=geometry.attributes;
      assert.ok(geometry.index.count>0);
      assert.equal(uv.count,position.count);
      assert.ok(uv.array.every(a=>a>=0&&a<=1));
      assert.ok(position.array.every(Number.isFinite));
      assert.ok(geometry.index.array.every(a=>a<position.count));
      const revision=sheet.version;
      world.update(.016,.25,{});world.update(.016,.85,{});
      assert.equal(revision,sheet.version);
      let disposed=0;sheet.addEventListener('dispose',()=>disposed++);
      world.dispose();world.dispose();
      assert.equal(disposed,1);
    }
  }finally{if(old===undefined)delete globalThis.document;else globalThis.document=old}
});
