import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createGraphicsControls, frameMeter, preferences, qualityConfig} from '../dist/quality-policy.js';
import {createRenderBudget} from '../dist/render-budget.js';

const run=(b,n,ms)=>{for(let j=0;j<n;j++)b.sample(ms)};

test('invalid display preferences fail safely and graphics capability is not assumed',()=>{
 assert.deepEqual(preferences(null),{preset:'auto',exposure:1,stats:false});
 assert.deepEqual(preferences({preset:'constructor',exposure:-8,stats:'1'}),{preset:'auto',exposure:.7,stats:false});
 assert.equal(preferences({exposure:40}).exposure,1.35);
 assert.equal(qualityConfig('auto',true).shadowSize,0);
 assert.equal(qualityConfig('medium',false).shadowSize,0);
 assert.equal(qualityConfig('high',true).shadowSize,1024);
 assert.equal(qualityConfig('low',true).probe,false);
 assert.equal(qualityConfig('auto',true,1,true).probe,false);
 assert.equal(qualityConfig('auto',false,1,true).shadowSize,0);
});
test('fixed presets cap pixels on dense and 1x displays and ignore cadence',()=>{
 const b=createRenderBudget();
 for(const [w,h,dpr,touch] of [[390,844,3,true],[390,844,1,true],[3840,2160,3,true],[1280,720,1,false],[3840,2160,3,false]]){
   let last=0;
   for(const p of ['low','medium','high']){
     b.setPreset(p);
     const scale=b.ratio(dpr,w,h,touch);
     assert.ok(scale>last&&scale<=dpr);
     assert.ok(scale*scale*w*h<=(touch?2100001:4800001));
     run(b,480,40);
     assert.equal(b.ratio(dpr,w,h,touch),scale);
     last=scale;
   }
 }
});
test('Auto ignores a stray slow frame per window then eases off in 55/45/30 pressure bands',()=>{
 const b=createRenderBudget(), scale=()=>b.ratio(1,390,844,true);
 for(let i=0;i<5;i++){b.sample(97);run(b,27,16.6)}
 assert.equal(scale(),1);
 run(b,120,20); assert.equal(scale(),.70);
 run(b,120,24); assert.equal(scale(),.62);
 run(b,120,35); assert.equal(scale(),.56);
 b.reset(); // Start a clean observation window without changing the floor.
 run(b,120,16.6); assert.equal(scale(),.56);
 run(b,70,16.6); assert.equal(scale(),.62);
});
test('frame readout counts actual presented intervals and restarts after visibility changes',()=>{
 const meter=frameMeter();
 assert.equal(meter.sample(0),undefined);
 for(let n=1;n<30;n++)assert.equal(meter.sample(n*1000/60),undefined);
 assert.equal(meter.sample(500),60);
 meter.reset();
 assert.equal(meter.sample(91000),undefined);
 assert.equal(meter.sample(92000),1);
});
function rig(storage,cinema){
 const nodes={};
 function get(id){
   return nodes[id]??={listeners:{},setAttribute(k,v){this[k]=v},addEventListener(k,fn){this.listeners[k]=fn},emit(k,event){this.listeners[k](event)}};
 }
 const doc=get('document'), host={localStorage:storage}, budget=createRenderBudget();
 const renderer={toneMappingExposure:1.05,shadowMap:{},domElement:{width:390,height:844},
   info:{render:{calls:0,triangles:0},reset(){this.render.calls=this.render.triangles=0}}};
 const changes=[];
 const api=createGraphicsControls({get,doc,host,mobile:true,budget,resize:()=>changes.push(budget.ratio(3,390,844,true))});
 api.start(renderer,cinema);
 return {get,renderer,api,changes,doc};
}
test('blocked storage and missing shadow pass do not break menu, metrics or exposure',()=>{
 const denied={getItem(){throw Error('denied')},setItem(){throw Error('denied')}};
 const {get,renderer,doc,api}=rig(denied);
 get('quality').value='high';
 get('quality').emit('change');
 assert.match(get('renderStatus').textContent,/Baked shadows.*This session/);
 assert.equal(renderer.shadowMap.enabled,false);
 get('exposure').value='1.1';
 get('exposure').emit('input');get('exposure').emit('change');
 assert.equal(renderer.toneMappingExposure,1.05*1.1);
 get('statsToggle').emit('click');
 assert.equal(renderer.info.autoReset,false);
 api.beginFrame(); api.endFrame(0);
 api.beginFrame();
 renderer.info.render.calls+=30;renderer.info.render.calls+=21;
 renderer.info.render.triangles=60021;
 api.endFrame(500);
 assert.match(get('frameStats').textContent,/2.0 FPS · 500.0 ms · 390×844\n51 calls · 60021 tris · GPU mem n\/a/);
 doc.emit('keydown',{code:'F3',preventDefault(){}});
 assert.equal(renderer.info.autoReset,true);
 assert.equal(get('frameStats').hidden,true);
});
test('graphics settings persist, exposure slider is independent of reallocating shadows',()=>{
 let raw='{broken';
 const storage={getItem(){return raw},setItem(k,v){raw=v}};
 const passes=[];
 const cinema={setQuality(c){passes.push(c.shadowSize);return {shadowSize:c.shadowSize,exposure:c.exposure*1.05}}};
 const {get,changes}=rig(storage,cinema);
 get('quality').value='high';
 get('quality').emit('change');
 assert.deepEqual(changes,[1.6]);
 assert.match(get('renderStatus').textContent,/Soft shadows 1024/);
 get('exposure').value='1.2';get('exposure').emit('input');get('exposure').emit('change');
 get('statsToggle').emit('click');
 assert.deepEqual(passes,[0,1024]);
 const reloaded=rig(storage,cinema);
 assert.equal(reloaded.get('quality').value,'high');
 assert.equal(reloaded.get('frameStats').hidden,false);
 assert.equal(reloaded.renderer.toneMappingExposure,1.2*1.05);
 assert.equal(reloaded.renderer.shadowMap.enabled,true);
});

test('display adds the edge pass marker only when a resolve really rendered',()=>{
 const store={getItem:()=>null,setItem(){}};
 const {get,api,renderer}=rig(store);
 get('statsToggle').emit('click');
 api.beginFrame();api.endFrame(0);
 api.setEdges(true);
 assert.match(get('renderStatus').textContent,/Edge smoothing/);
 api.beginFrame();
 renderer.info.render.calls=79;
 renderer.info.render.triangles=215897;
 api.endFrame(500);
 assert.match(get('frameStats').textContent,/79 calls · 215897 tris · GPU mem n\/a · AA$/);
 api.setEdges(false);
 assert.doesNotMatch(get('renderStatus').textContent,/Edge smoothing/);
 api.endFrame(1000);
 assert.doesNotMatch(get('frameStats').textContent,/· AA$/);
});

test('context restore rebinds quality and statistics without applying brightness twice',()=>{
  const store={getItem:()=>JSON.stringify({preset:'high',exposure:1.2,stats:true})};
  const {get,renderer,api}=rig(store,{setQuality:cfg=>({shadowSize:cfg.shadowSize})});
  const saved=renderer.toneMappingExposure;
  api.setEdges(true);api.setLens(true);
  renderer.shadowMap={enabled:false};renderer.info={autoReset:true};
  api.reapply();api.reapply();
  assert.equal(renderer.shadowMap.enabled,true);assert.equal(renderer.info.autoReset,false);
  assert.equal(renderer.toneMappingExposure,saved);assert.equal(saved,1.05*1.2);
  assert.doesNotMatch(get('renderStatus').textContent,/Edge smoothing/);
  api.endFrame(0);api.endFrame(500);
  assert.doesNotMatch(get('frameStats').textContent,/LENS|AA/);
});
