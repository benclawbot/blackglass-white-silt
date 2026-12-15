import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import * as Base from '../dist/vendor/three.module.min.js';
import {installScans} from '../dist/scanfield.js';
const meshAsset=()=>new Uint8Array(readFileSync(new URL('../dist/assets/terrain/bank.bin',import.meta.url))).buffer;
function setup({rejectNormals=false}={}){
 let fetches=0,disposed=0,stamps=0,loads=0;
 class Loader{
  async loadAsync(url){
   loads++;
   if(rejectNormals&&url.includes('bank_n'))throw Error('optional normal not available');
   const tex=new Base.Texture();
   tex.addEventListener('dispose',()=>disposed++);
   return tex;
  }
 }
 const T={...Base,TextureLoader:Loader},scene=new T.Scene(),world={shadeOutcrop(){stamps++}};
 const loader=async()=>{fetches++;return meshAsset()};
 return {T,scene,world,loader,counts:()=>({fetches,disposed,loads,stamps})};
}
test('Concurrent and repeated scene detail requests share one mesh and one set of textures',async()=>{
 const f=setup();
 const a=installScans(f.T,f.scene,f.world,f.loader);
 const b=installScans(f.T,f.scene,f.world,f.loader);
 assert.equal(a,b);
 const object=await a;
 assert.equal(f.scene.children.length,1);
 assert.equal(object.children.length,3);
 assert.equal(f.counts().fetches,1);
 assert.equal(f.counts().loads,2);
 assert.equal(await installScans(f.T,f.scene,f.world,f.loader),object);
 assert.equal(f.counts().fetches,1);
 assert.equal(f.counts().disposed,0);
});
test('Optional terrain remains intact after partial failure; a later request can finish',async()=>{
 const f=setup({rejectNormals:true});
 await assert.rejects(installScans(f.T,f.scene,f.world,f.loader),/optional normal/);
 assert.equal(f.counts().disposed,1);
 assert.equal(f.counts().stamps,0);
 assert.equal(f.scene.children.length,0);
 const healthy=setup();
 assert((await installScans(healthy.T,f.scene,f.world,healthy.loader)).isGroup);
});
test('Malformed optional indices are rejected before geometry or ambient stamps enter the scene',async()=>{
 const f=setup(),asset=meshAsset();
 new DataView(asset).setUint16(8+5001*4,65535,true);
 await assert.rejects(installScans(f.T,f.scene,f.world,async()=>asset),/Invalid outcrop index/);
 assert.equal(f.scene.children.length,0);
 assert.equal(f.counts().disposed,2);
 assert.equal(f.counts().stamps,0);
});

test('outcrop geometry keeps one shared UV/index stream without pinning the decoded transport packet',async()=>{
 const f=setup(),packet=meshAsset();
 const group=await installScans(f.T,f.scene,f.world,async()=>packet);
 const {index,attributes:{uv}}=group.children[0].geometry;
 assert.equal(uv.array.buffer.byteLength,5001*4);
 assert.equal(index.array.buffer.byteLength,24300*2);
 assert.notEqual(uv.array.buffer,packet);
 assert.notEqual(index.array.buffer,packet);
 for(const {geometry} of group.children){
   assert.equal(geometry.index,index);assert.equal(geometry.attributes.uv,uv);
 }
 const expectedUV=new Uint16Array(packet,8,5001*2).slice();
 const expectedIndex=new Uint16Array(packet,8+5001*4,24300).slice();
 // A fresh GPU upload on restore must not depend on the original response.
 structuredClone(packet,{transfer:[packet]});
 assert.equal(packet.byteLength,0);
 assert.deepEqual(uv.array,expectedUV);assert.deepEqual(index.array,expectedIndex);
});
