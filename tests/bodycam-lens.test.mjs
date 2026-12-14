import {test} from 'node:test';
import assert from 'node:assert/strict';
import {allowLens,lensUV,lensScale} from '../dist/presentation-lens.js';
test('wide lens is symmetric, monotone and stays within the render buffer',()=>{
 for(const a of [.43,1,16/9,2.4,3.2])for(const s of [0,.35,1])for(const f of [0,1]){
  assert.deepEqual(lensUV(0,0,a,s,f),[.5,.5]);
  let radial=0;
  for(let i=0;i<=300;i++){
   const r=i/300;
   const [u,v]=lensUV(r,r,a,s,f);
   const [x,y]=lensUV(-r,-r,a,s,f);
   assert.ok(u>=.5&&u<=1&&v>=.5&&v<=1);
   assert.ok(Math.abs(x+u-1)<1e-9&&Math.abs(y+v-1)<1e-9);
   assert.ok(u>=radial);radial=u;
   assert.ok(Number.isFinite(lensScale(r*r,s,f)));
  }
 }
});
test('desktop lens fails closed on touch, low, frame pressure, disabled strength or reduced motion',()=>{
 const b={width:1920,height:1080,strength:1};
 assert.equal(allowLens(b),true);
 for(const o of [{mobile:true},{quiet:true},{low:true},{strength:0},{pressured:true},{width:2048,height:1152}]){
   assert.equal(allowLens({...b,...o}),false);
 }
});
