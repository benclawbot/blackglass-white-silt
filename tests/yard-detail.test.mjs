import test from 'node:test';
import assert from 'node:assert/strict';
import * as Three from '../dist/vendor/three.module.min.js';
import {CAMPAIGN_LEVELS} from '../dist/campaign-levels.js';
import {buildCampaignWorld} from '../dist/campaign-world.js';
import {worksAtlas} from '../dist/works-patina.js';
import {glassRoof,foliageFinish} from '../dist/yard-detail.js';

const T={...Three,TextureLoader:class{load(){return new Three.Texture()}}};
function create(theme){
  const scene=new T.Scene(), plan=CAMPAIGN_LEVELS.find(p=>p.theme===theme);
  const world=buildCampaignWorld(T,scene,plan);
  return {scene,world,mesh:key=>scene.getObjectByName('Works / '+key)};
}

test('the glass roof and leaf blades use the existing opaque sky and vegetation batches only',()=>{
  const {world,mesh}=create('glass');
  const roof=mesh('winter rim').material, blades=mesh('seam grass');
  assert.ok(roof.fragmentShader.includes(glassRoof));
  assert.ok(roof.uniforms.roofOrigin.value.toArray().every(Number.isFinite));
  assert.doesNotMatch(glassRoof+foliageFinish,/texture(?:2D|Grad)?\s*\(|yardTime/);
  const s={fragmentShader:'#include <map_fragment>'};
  blades.material.onBeforeCompile(s);
  assert.ok(s.fragmentShader.includes(foliageFinish));
  assert.equal(blades.material.transparent,false);
  assert.equal(blades.material.alphaTest,.35);
  const {uv,position}=blades.geometry.attributes;
  let leaves=0;
  for(let i=0;i<uv.count;i+=4)if(uv.getX(i)<0){
    leaves++;
    for(let j=i;j<i+4;++j){
      assert.ok(position.getY(j)>2.13,'hanging plants leave the route clear');
      assert.ok(uv.getX(j)<=-1&&uv.getX(j)>=-2);
    }
  }
  assert.equal(leaves,10*(7+6)*2);
  world.dispose();
  const turbine=create('turbine');
  assert.ok(!turbine.mesh('winter rim').material.fragmentShader.includes(glassRoof));
  assert.ok(!turbine.mesh('seam grass').geometry.attributes.uv.array.some(n=>n<0));
  turbine.world.dispose();
});

test('Relay sector edges coincide around the entire rim and do not lose mobile compaction',()=>{
  const {mesh,world}=create('relay');
  const batch=mesh('drum'),geo=batch.geometry,point=new T.Vector3(),matrix=new T.Matrix4();
  assert.equal(batch.count,30);
  assert.equal(batch.material.map,null);
  assert.ok(batch.material.vertexColors);
  assert.ok(geo.index.count/3<=64);
  const {position,normal}=geo.attributes;
  for(let i=0;i<position.count;i++){
    assert.ok(Math.abs(point.fromBufferAttribute(normal,i).length()-1)<1e-5);
  }
  // Boundary samples on each rolled lip meet their neighbour exactly
  // even when the assembly is pitched and mounted to the opposite side.
  const bounds=[];
  for(let i=0;i<position.count;i++){
    point.fromBufferAttribute(position,i);
    if(Math.abs(point.y-.123)<1e-5&&normal.getY(i)>.5)bounds.push(i);
  }
  assert.equal(bounds.length,7);
  for(let mast=0;mast<batch.count;mast+=3){
    const edges=[];
    for(let sector=0;sector<3;sector++){
      batch.getMatrixAt(mast+sector,matrix);
      const ends=[bounds.at(0),bounds.at(-1)].map(i=>new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(matrix));
      assert.ok(ends.every(p=>p.y>2.13));
      edges.push(ends);
    }
    for(const [a] of edges)
      assert.ok(edges.filter(([,b])=>a.distanceTo(b)<1e-5).length===1);
  }
  world.dispose();
});

test('freight stencils stay above the latch rail; seals and codes sit below it',()=>{
  const saved=globalThis.document,draws=[];
  try{
    globalThis.document={createElement:()=>({getContext:()=>({
      fillRect(){},fillText(text,x,y,w){draws.push({text,x:x%512,y:y%512,w});}
    })})};
    const map=worksAtlas(T,'freight');
    assert.equal(map.image.width,1024);assert.equal(map.image.height,1024);
    const marks=draws.filter(({text})=>['SILT','NORTH','P-09','R-16'].includes(text));
    assert.equal(marks.length,4);
    for(const {x,y,w} of marks)assert.ok(y<140&&x+w<360);
    assert.equal(draws.filter(({text,y})=>text.startsWith('SEAL ')&&y>340).length,4);
    assert.equal(draws.filter(({text,y})=>text.startsWith('WSU ')&&y>340).length,4);
    map.dispose();
  }finally{
    if(saved===undefined)delete globalThis.document;
    else globalThis.document=saved;
  }
});

test('visible-detail kits do not add artwork batches or exceed their per-scene budgets',()=>{
  for(const [theme,expected,limit] of [['glass',8,39402],['freight',7,41664],['relay',8,28600]]){
    const {scene,world}=create(theme);
    let calls=0,tris=0;
    scene.traverse(o=>{
      if(!o.isMesh||!o.name.startsWith('Works / '))return;
      calls++;tris+=o.geometry.index.count*o.count/3;
    });
    assert.equal(calls,expected,theme);
    assert.ok(tris<=limit,theme+' triangles: '+tris);
    world.dispose();
  }
});
