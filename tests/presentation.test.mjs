import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {createPresentationRig} from '../dist/presentation-rig.js';
import {allowLens,createPresentationLens} from '../dist/presentation-lens.js';

test('spring settles after focusing and returns precisely to neutral on reset',()=>{
 const rig=createPresentationRig();
 rig.impulse('shot',.66);
 for(let i=0;i<32;i++)rig.update(1/60,{focused:true,slim:true});
 assert.ok(rig.pose.focus>.999);
 assert.ok(rig.pose.x<0&&rig.pose.y>0);
 for(let i=0;i<60;i++)rig.update(1/60);
 assert.ok(rig.pose.focus<.000001);
 assert.ok(Object.values(rig.reset()).every(v=>v===0));
});

test('isolated impulses are independent of refresh rates',()=>{
 const sample=hz=>{
   const r=createPresentationRig();
   r.impulse('damage',.5);r.impulse('shot',.8);
   for(let i=0;i<hz*.25;i++)r.update(1/hz,{focused:true});
   return {...r.pose};
 };
 const s=sample(120);
 for(const hz of [24,60,120,144])
    for(const [key,n] of Object.entries(sample(hz)))assert.ok(Math.abs(n-s[key])<1e-10,key);
});

test('the adjustable bodycam lag is bounded and reduced motion removes impulses',()=>{
 const off=createPresentationRig(),on=createPresentationRig();
 const input={bodycam:true,yawRate:3.2,pitchRate:-2,lean:.6,gait:1,beat:.85};
 for(let i=0;i<80;i++){
   off.update(1/60,{...input,deadzone:0});
   on.update(1/60,{...input,deadzone:1});
 }
 assert.ok(Math.abs(on.pose.ry)>Math.abs(off.pose.ry)+.06);
 assert.ok(Math.abs(on.pose.ry)<.14);
 on.impulse('blast');
 on.update(1/30,{...input,quiet:true,focused:true});
 for(const k of ['shakeX','shakeY','shakeRoll'])assert.equal(on.pose[k],0);
 assert.equal(on.pose.focus,1);
});

test('the optical pass is off on touch and reduced-motion, and fits a bounded desktop buffer',()=>{
 assert.equal(allowLens({mobile:true,width:390,height:844}),false);
 assert.equal(allowLens({quiet:true,width:1280,height:720}),false);
 assert.equal(allowLens({width:2560,height:1440}),false);
 assert.equal(allowLens({width:1920,height:1080}),true);
 assert.equal(allowLens({width:0,height:720}),false);
});

test('lens caches one copy, restores render state and fails safely',()=>{
 let w=1280,attempt=0,draw=0;
 const renderer={autoClear:true,getDrawingBufferSize(v){v.set(w,720)},
  copyFramebufferToTexture(){if(++attempt===3)throw Error('lost copy')},render(){++draw;assert.equal(this.autoClear,false)}};
 const lens=createPresentationLens(T,renderer);
 assert.equal(lens.resolve(.3),true);
 assert.equal(renderer.autoClear,true);
 assert.equal(lens.resolve(999),true);
 assert.equal(lens.resolve(.5),false);
 assert.equal(renderer.autoClear,true);
 assert.equal(lens.resolve(0),false);
 w=3400;assert.equal(lens.resolve(0),false);
 assert.equal(draw,2);
});
