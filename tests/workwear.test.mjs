import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../dist/vendor/three.module.min.js';
import {createCast} from '../dist/cast.js';

const roles=['runner','heavy','guard','storm'];
const people=roles.map((kind,i)=>({kind,id:[7,8,1,3][i],x:i,z:-4,hp:1}));
const pose=cast=>cast.update(people,1/60,()=>0,{x:0,z:1});
test('four civilian outfits keep their V8 triangle, skeleton and sampler budgets',()=>{
 const scene=new T.Scene(),cast=createCast(T,scene);
 pose(cast);
 const triangles=[16444,17702,15812,15812], maps=new Set();
 const source=readFileSync(new URL('../dist/cast.js',import.meta.url),'utf8');
 const baked=Object.fromEntries([...source.matchAll(/^\s*(runner|heavy|guard|storm):'([+/a-z0-9=]+)'/gim)]
   .map(([,role,data])=>[role,Buffer.from(data,'base64')]));
 for(const [j,mesh] of cast.hitMeshes.entries()){
   const g=mesh.geometry,role=roles[j];
   assert.equal(g.index.count,triangles[j]*3,role);
   assert.equal(g.groups.length,4);
   assert.equal(mesh.skeleton.bones.length,15);
   for(const mat of mesh.material){
     assert.equal(mat.transparent,false);
     if(mat.map)maps.add(mat.map);
     if(mat.bumpMap)maps.add(mat.bumpMap);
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

