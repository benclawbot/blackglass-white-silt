import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {allowLens, allowMobileLens, createPresentationLens, lensUV} from '../dist/presentation-lens.js';
import {createCapturePressure} from '../dist/bodycam-pipeline.js';
import {createGraphicsControls} from '../dist/quality-policy.js';
import {createRenderBudget} from '../dist/render-budget.js';

const base={mobile:true,width:657,height:1291,strength:.86};
test('touch curvature needs active capture, allows phone buffers and never runs the full desktop lens',()=>{
  for(const [width,height] of [[390,844],[844,390],[657,1291],[1000,1300]]){
    const b={...base,width,height};
    assert.equal(allowLens(b),false);
    assert.equal(allowMobileLens(b),true);
    assert.deepEqual(lensUV(0,0,width/height,.86),[.5,.5]);
    // A straight line away from centre becomes curved; focus eases it back.
    const x=y=>lensUV(.75,y,width/height,.86)[0];
    assert.ok(x(.9)>x(0));
    assert.ok(lensUV(.75,0,width/height,.86,1)[0]>x(0));
  }
  for(const overrides of [{mobile:false},{quiet:true},{low:true},{preset:'low'},
    {pressured:true},{strength:0},{strength:NaN},{width:0},{width:1.5},
    {width:1000,height:1301}]){
    assert.equal(allowMobileLens({...base,...overrides}),false);
  }
});

test('one reused touch texture, no plate or CPU readback, bounded resize and fail-safe reset',()=>{
  let draws=0,copies=0,releases=0,texture,target=null,disabled=false;
  const size={...base};
  const render={
    autoClear:true,getDrawingBufferSize:v=>v.set(size.width,size.height),
    getRenderTarget:()=>target,
    copyFramebufferToTexture(t){
      if(disabled)throw Error('copy unavailable');
      copies++;
      if(t!==texture){
        texture=t;t.addEventListener('dispose',()=>releases++);
      }
    },
    render(scene){
      const mesh=scene.children[0],mat=mesh.material;
      draws++;assert.equal(this.autoClear,false);
      assert.equal(scene.children.length,1);
      assert.equal(mesh.geometry.attributes.position.count,3);
      assert.equal(mat.uniforms.source.value,texture);
      assert.equal(mat.uniforms.plate.value,null);
      assert.equal(mat.depthTest,false);assert.equal(mat.toneMapped,false);
      assert.doesNotMatch(mat.fragmentShader,/plate|sensorFrame|practical/);
      assert.equal(mat.uniforms.ratio.value,size.width/size.height);
      assert.equal(mat.uniforms.economy.value,draws===2);
      assert.ok(Math.abs(mat.uniforms.warp.value-(draws===2?.86*.22:.86))<1e-6);
    }
  };
  const lens=createPresentationLens(T,render);
  assert.equal(lens.resolve(0,{...base,quiet:true}),false);
  assert.equal(copies,0);
  assert.equal(lens.resolve(0,base),true);
  const first=texture;
  assert.equal(lens.resolve(0,{...base,economy:true,focus:1}),true);
  assert.equal(first,texture);
  [size.width,size.height]=[size.height,size.width];
  assert.equal(lens.resolve(0,base),true);
  assert.notEqual(first,texture);assert.equal(releases,1);
  target={};assert.equal(lens.resolve(0,base),false);assert.equal(releases,2);
  target=null;disabled=true;
  assert.equal(lens.resolve(0,base),false);
  disabled=false;assert.equal(lens.resolve(0,base),false);
  assert.equal(draws,3);assert.equal(copies,3);
  assert.equal(render.autoClear,true);lens.dispose();
});

test('touch pressure uses cadence without GPU queries and resists rapid oscillation',()=>{
  const b=createCapturePressure(true);
  const step=(n,t)=>{for(let i=0;i<n;i++)b.sample(t);return b.tier;};
  assert.equal(step(1,240),2);
  assert.equal(step(80,16.66),2);
  assert.equal(step(50,24.5),1);
  assert.equal(step(55,24.5),0);
  assert.equal(step(300,16.66),0);
  assert.equal(step(390,16.66),1);
  assert.equal(step(700,16.66),2);
  assert.equal(step(40,250),0);
  b.reset();assert.equal(b.tier,2);
});

test('phone statistics distinguish resolved optics from Lite and AA fallback',()=>{
  const nodes=new Map();
  function get(id){
    if(!nodes.has(id))nodes.set(id,{setAttribute(){},addEventListener(){}});
    return nodes.get(id);
  }
  const api=createGraphicsControls({get,doc:get('doc'),mobile:true,budget:createRenderBudget(),
    host:{localStorage:{getItem:()=>'{"stats":true}'}}});
  api.start({shadowMap:{},domElement:base,toneMappingExposure:1,info:{render:{calls:5,triangles:10}}});
  api.endFrame(0);api.setLens(true);api.endFrame(500);
  assert.match(get('frameStats').textContent,/ · LENS$/);
  api.setLens(false);api.endFrame(1000);
  assert.doesNotMatch(get('frameStats').textContent,/ · LENS$/);
});
