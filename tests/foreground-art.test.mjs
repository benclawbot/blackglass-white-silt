import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {makeViewProp} from '../dist/viewprop.js';

test('replacement first-person art keeps one opaque mesh and a lightweight clear pane and retains the scene update interface',()=>{
 const scene=new T.Scene(),p=makeViewProp(T,scene);
 assert.equal(scene.children[0],p.root);
 const meshes=[];p.root.traverse(o=>{if(o.isMesh)meshes.push(o)});
 assert.equal(meshes.length,2);
 const [m,lens]=meshes;
 assert.equal(m.material.transparent,false);
 assert.equal(lens.material.transparent,true);
 assert.equal(lens.material.depthTest,true);
 assert.equal(lens.material.depthWrite,false);
 assert.equal(lens.geometry.index.count,6);
 assert.match(lens.material.fragmentShader,/cover\*\(\.058\+/);
 assert.equal(lens.geometry.getAttribute('position').array.every(Number.isFinite),true);
 const passTriangles=m.geometry.index.count/3+lens.geometry.index.count/3+2; // includes pulse sprite
 assert.ok(passTriangles<=15000,`foreground: ${passTriangles} triangles`);
 for(const field of ['position','normal','tint','finish']){
   const attr=m.geometry.getAttribute(field);
   assert.ok(attr.array.every(Number.isFinite));
   assert.equal(attr.count,m.geometry.getAttribute('position').count);
 }
 assert.ok(m.geometry.getAttribute('finish').array.every((v,i)=>i%4!==3||v===0));
 assert.equal(p.alpha.opacity,0);
 p.setCharge(.375);
 assert.equal(m.material.uniforms.charge.value,.375);
});
