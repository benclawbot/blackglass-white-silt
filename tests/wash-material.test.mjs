import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as Three from '../dist/vendor/three.module.min.js';
import {buildWorld} from '../dist/world.js';
import {installCinema} from '../dist/cinema.js';

test('thaw and relief field stays local and aligned on the same walkable mesh with or without cinematic lighting',()=>{
  const T={...Three, TextureLoader:class { load(url){const t=new Three.Texture(); t.name=url;return t;} }};
  const scene=new T.Scene(), saved=globalThis.document;
  let w;
  try {
    globalThis.document={createElement:()=>({getContext:()=>({createRadialGradient:()=>({addColorStop(){}}),fillRect(){}})})};
    w=buildWorld(T,scene);
  } finally {
    if(saved===undefined)delete globalThis.document;else globalThis.document=saved;
  }
  const road=scene.getObjectByName('Wet aggregate, silt and slush');
  const pos=road.geometry.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i);
    if(w.open(x,z))assert.ok(Math.abs(pos.getY(i)-w.ground(x,z))<.00005);
  }
  for(const cine of [false,true]){
    if(cine)installCinema(T,scene,null,w);
    const {vertexShader,fragmentShader}=T.ShaderLib.standard;
    const shader={vertexShader,fragmentShader,uniforms:{}};
    road.material.onBeforeCompile(shader);
    const depth=shader.uniforms.washDepth.value;
    assert.equal(depth.colorSpace,T.NoColorSpace);
    assert.equal(depth.wrapS,T.ClampToEdgeWrapping);
    assert.equal(depth.wrapT,T.ClampToEdgeWrapping);
    const data=readFileSync(new URL(depth.name));
    assert.equal(data.toString('ascii',8,16),'WEBPVP8 ');
    assert.equal(data.length,data.readUInt32LE(4)+8);
    assert.ok(data.length<256*1024);
    assert.equal(data.readUInt16LE(26)&0x3fff,256);
    assert.equal(data.readUInt16LE(28)&0x3fff,2048);
    assert.equal((shader.fragmentShader.match(/texture2D\(washDepth,/g)||[]).length,1);
    assert.match(shader.fragmentShader,/roughnessFactor=.*puddle/);
    assert.match(shader.fragmentShader,/vec2 slope=\(bed.gb/);
  }
});
