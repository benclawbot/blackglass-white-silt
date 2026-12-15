import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {createEdgeBudget,createMobileEdges} from '../dist/mobile-edges.js';
import {createRenderBudget} from '../dist/render-budget.js';

function timerRig(){
 let active, now=1000, elapsedNs=6500000, available=true, queried=0, disjoint=false;
 const ext={TIME_ELAPSED_EXT:1,GPU_DISJOINT_EXT:2};
 const gl={
  QUERY_RESULT_AVAILABLE:3,QUERY_RESULT:4,
  getExtension:()=>ext,getParameter:()=>disjoint,
  createQuery:()=>({}),
  beginQuery(_,q){assert.equal(active,undefined);active=q;queried++},
  endQuery(){assert(active);active=undefined},
  deleteQuery(q){assert.notEqual(active,q);q.deleted=true},
  getQueryParameter(q,param){
   assert(!q.deleted);assert.notEqual(active,q);
   if(param===this.QUERY_RESULT_AVAILABLE)return available;assert(available);return elapsedNs;
  }
 };
 const b=createEdgeBudget(gl);
 function step(frames,ms=1000/60,eligible=true){
  let on;
  for(let j=0;j<frames;j++){
   on=b.begin(now+=ms,ms,eligible);b.end();
  }
  return on;
 }
 return {b,step,get queried(){return queried},
  set available(v){available=v},set disjoint(v){disjoint=v},set gpu(ms){elapsedNs=ms*1e6}};
}
test('Low never requests edges; Auto requires the highest sustained render scale',()=>{
 const b=createRenderBudget();
 assert.equal(b.edgeEligible(),false);
 for(let i=0;i<165;i++)b.sample(16.66);
 assert.equal(b.edgeEligible(),true);
 for(let i=0;i<100;i++)b.sample(30);
 assert.equal(b.edgeEligible(),false);
 for(const preset of ['low','medium','high']){
  b.setPreset(preset);
  assert.equal(b.edgeEligible(),preset!=='low');
 }
});
test('edges require great rAF cadence and generous measured GPU headroom',()=>{
 assert.equal(createEdgeBudget(undefined),null);
 assert.equal(createEdgeBudget({getExtension:()=>null}),null);
 const t=timerRig();
 assert.equal(t.step(320,16.66,false),false);assert.equal(t.queried,0);
 assert.equal(t.step(200),false);assert(t.queried>2&&t.queried<8);
 assert.equal(t.step(12),true);
 t.gpu=14;
 assert.equal(t.step(50),false);
 const q=t.queried;
 assert.equal(t.step(700),false);assert.equal(t.queried,q);
 t.gpu=6.8;
 assert.equal(t.step(420),true);
 t.b.reset();t.gpu=12;
 assert.equal(t.step(320),false);
});
test('an uncertain GPU and pressure remove the optional pass promptly',()=>{
 const t=timerRig();
 assert.equal(t.step(230),true);
 t.disjoint=true;
 assert.equal(t.step(40),false);
 const r=timerRig();
 r.gpu=4.5;
 assert.equal(r.step(470,1000/120),true);
 assert.equal(r.step(1,11),true);
 assert.equal(r.step(1,11),false);
 const s=timerRig();
 assert.equal(s.step(230),true);
 assert.equal(s.step(1,300),false);
 const p=timerRig();
 assert.equal(p.step(230),true);
 p.available=false;assert.equal(p.step(155),false);
});
test('single-buffer resolve preserves depth and settings, no second effect if AA or an FBO is already in use',()=>{
 let copies=0,deleted=0,draws=0,fault=false,target=null,source;
 const renderer={
  autoClear:true,domElement:{width:556,height:1203},
  getContextAttributes:()=>({antialias:false}),getRenderTarget:()=>target,
  copyFramebufferToTexture(texture){
   copies++;
   if(texture!==source){source=texture;texture.addEventListener('dispose',()=>deleted++)}
  },
  render(scene,camera){
   draws++;
   if(fault)throw Error('optional draw failure');
   assert.equal(this.autoClear,false);
   assert.equal(scene.children.length,1);
   const mesh=scene.children[0];
   assert.equal(mesh.material.uniforms.frameTex.value,source);
   assert.equal(mesh.material.depthWrite,false);
   assert.equal(mesh.material.depthTest,false);
   assert.equal(mesh.geometry.attributes.position.count,3);
   assert(camera.isOrthographicCamera);
  }
 };
 assert.equal(createMobileEdges(T,{}),null);
 assert.equal(createMobileEdges(T,{...renderer,getContextAttributes:()=>({antialias:true})}),null);
 const edges=createMobileEdges(T,renderer);
 assert.equal(edges.resolve(false),false);assert.equal(copies,0);
 assert.equal(edges.resolve(true),true);assert.equal(renderer.autoClear,true);
 const first=source;assert(first.isFramebufferTexture);
 assert.equal(edges.resolve(true),true);assert.equal(source,first);assert.equal(draws,2);
 renderer.domElement={width:1203,height:556};
 assert.equal(edges.resolve(true),true);assert.notEqual(source,first);assert.equal(deleted,1);
 assert.equal(edges.resolve(false),false);assert.equal(deleted,2);
 renderer.domElement={width:1600,height:900};
 assert.equal(edges.fits(),false);assert.equal(edges.resolve(true),false);assert.equal(copies,3);
 renderer.domElement={width:556,height:1203};target={};
 assert.equal(edges.resolve(true),false,'never resolve an active reflection target');
 target=null;fault=true;
 assert.equal(edges.resolve(true),false);assert.equal(renderer.autoClear,true);assert.equal(deleted,3);
 assert.equal(edges.resolve(true),false);assert.equal(draws,4,'failed pass stays off for the session');
});

test('a denied or interrupted optional timer never blocks mobile startup, draw, or recovery',()=>{
 const fail=()=>{throw Error('GPU timer unavailable')};
 assert.equal(createEdgeBudget({getExtension:fail}),null);
 let count=0;
 const b=createEdgeBudget({
  getExtension:()=>({TIME_ELAPSED_EXT:3}),createQuery:()=>({}),beginQuery(){count++},
  endQuery:fail,deleteQuery:fail
 });
 for(let i=1;i<=180;i++){
  assert.equal(b.begin(i*16,16,true),false);
  b.end();
 }
 assert.equal(count,1);b.reset();
});
