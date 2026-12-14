import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../dist/vendor/three.module.min.js';
import {createCast} from '../dist/cast.js';

const roles=['runner','heavy','guard','storm'];
const people=roles.map((kind,i)=>({kind,id:[7,8,1,3][i],x:i,z:-4,hp:1}));
const pose=cast=>cast.update(people,1/60,()=>0,{x:0,z:1});
test('four civilian outfits stay below 12k tris including contacts with the same rig and sampler budgets',()=>{
 const scene=new T.Scene(),cast=createCast(T,scene);
 pose(cast);
 const triangles=[10898,11858,10552,10552], maps=new Set();
 const source=readFileSync(new URL('../dist/cast.js',import.meta.url),'utf8');
 const baked=Object.fromEntries([...source.matchAll(/^\s*(runner|heavy|guard|storm):'([+/a-z0-9=]+)'/gim)]
   .map(([,role,data])=>[role,Buffer.from(data,'base64')]));
 for(const [j,mesh] of cast.hitMeshes.entries()){
   const g=mesh.geometry,role=roles[j];
   assert.equal(g.index.count,triangles[j]*3,role);
   const contact=mesh.parent.children.find(o=>o.name==='Contact');
   assert.equal(contact.geometry.index.count,18);
   assert.ok((g.index.count+contact.geometry.index.count)/3<=12000,role);
   assert.equal(g.groups.length,4);
   assert.equal(g.groups.reduce((n,b)=>n+b.count,0),g.index.count);
   assert.ok(g.index.array.every(i=>i<g.attributes.position.count));
   assert.ok(g.attributes.normal.array.every(Number.isFinite));
   const bytes=g.index.array.byteLength+Object.values(g.attributes).reduce((n,b)=>n+b.array.byteLength,0);
   assert.ok(bytes<600000,role);
   assert.equal(mesh.skeleton.bones.length,15);
   for(const mat of mesh.material){
     assert.equal(mat.transparent,false);
     if(mat.map)maps.add(mat.map);
     if(mat.bumpMap)maps.add(mat.bumpMap);
     if(mat.normalMap)maps.add(mat.normalMap);
   }
   assert.ok(g.attributes.color.array.every(v=>Number.isFinite(v)&&v>=0));
   assert.equal(baked[role].length,Math.ceil(g.attributes.position.count/2),role);
   assert.ok(new Set(baked[role]).size>80,role);
   const group=g.groups[2],face=g.index.array.slice(group.start,group.start+group.count);
   const u=Array.from(face,k=>g.attributes.uv.getX(k));
   if(j<2)assert.ok(u.every(x=>x>0&&x<1));
   else assert.ok(u.every(x=>x>=(j-1)*2&&x<=(j-1)*2+1));
 }
 assert.equal(maps.size,2);
 assert.notDeepEqual(baked.guard,baked.storm);
 cast.dispose();
});
test('eyes still blink independently under the visor and the weathering stays fixed on moving fabric',()=>{
 const scene=new T.Scene(),cast=createCast(T,scene);
 pose(cast);
 const records=cast.hitMeshes.map(mesh=>{
   const shader={uniforms:{},fragmentShader:T.ShaderLib.standard.fragmentShader};
   mesh.material[2].onBeforeCompile(shader);
   const attr=mesh.geometry.attributes.color;
   return {eye:shader.uniforms.expression.value,min:1,max:0,colors:attr.array.slice(),attr};
 });
 assert.equal(new Set(records.map(r=>r.eye)).size,4);
 for(let i=0;i<300;i++){
   for(const p of people)p.z+=.01;
   pose(cast);
   for(const r of records){
     r.min=Math.min(r.min,r.eye.x);r.max=Math.max(r.max,r.eye.x);
   }
 }
 for(const r of records){
   assert.equal(r.min,0);assert.ok(r.max>.99);assert.deepEqual(r.attr.array,r.colors);
 }
 cast.dispose();
});


test('slope and dye share one mipmapped tile; cloth and rubber reuse one sample on the lit path',()=>{
 const scene=new T.Scene(),cast=createCast(T,scene);
 pose(cast);
 const cloth=cast.hitMeshes[0].material[0],map=cloth.map;
 for(const mesh of cast.hitMeshes){
   const [fabric,hardware]=mesh.material;
   assert.ok(fabric.normalScale.x>hardware.normalScale.x);
   for(const mat of [fabric,hardware]){
     assert.equal(mat.normalMap,map);assert.equal(mat.map,map);
     assert.equal(mat.bumpMap,null);
     const shader={uniforms:{},fragmentShader:T.ShaderLib.standard.fragmentShader};
     mat.onBeforeCompile(shader);
     assert.match(shader.fragmentShader,/tbn\s*\*\s*vec3\(slope/);
     assert.doesNotMatch(shader.fragmentShader,/#include <normal_fragment_maps>/);
   }
 }
 assert.equal(map.generateMipmaps,true);
 assert.equal(map.minFilter,T.LinearMipmapLinearFilter);
 assert.equal(map.wrapS,T.RepeatWrapping);
 assert.equal(map.wrapT,T.RepeatWrapping);
 const {width,height,data}=map.image;
 assert.equal(width,256);assert.equal(height,256);
 for(const ch of [0,1]){
   let sum=0,sq=0;
   for(let k=ch;k<data.length;k+=4){
     const slope=data[k]-128;
     sum+=slope;sq+=slope*slope;
   }
   assert.ok(Math.abs(sum)/(width*height)<1,'flat mean at distance');
   assert.ok(sq/(width*height)>100,'resolves folds nearby');
 }
 cast.dispose();
});
