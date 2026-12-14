import {test} from 'node:test';
import assert from 'node:assert/strict';
import {captureStrength,captureFov,createCapturePressure,updateMeter,captureClock} from '../dist/bodycam-pipeline.js';

test('FIELD CAM and reduced motion bypass capture presentation',()=>{
 assert.equal(captureStrength(false,false,1),0);
 assert.equal(captureStrength(true,true,1),0);
 assert.equal(captureStrength(true,false,2),1);
 assert.equal(captureStrength(true,false,NaN),0);
 assert.equal(captureFov(60,16/9,0,1,1),60);
});

test('capture framing remains bounded by orientation; focus narrows and sprint opens',()=>{
 for(const aspect of [.44,.7,1,1.7778,2.4]){
  const wide=captureFov(60,aspect,1,0,0);
  assert.ok(wide>60&&wide<108);
  assert.ok(captureFov(60,aspect,1,1,0)<wide);
  assert.ok(captureFov(60,aspect,1,0,1)>wide);
  assert.ok(captureFov(60,aspect,1,0,0,true)<=wide);
 }
});

test('sustained pressure lowers capture quality and recovery uses hysteresis',()=>{
 const budget=createCapturePressure();
 for(let i=0;i<8;i++)budget.sample(50);
 assert.equal(budget.tier,2);
 for(let i=0;i<110;i++)budget.sample(25);
 assert.equal(budget.tier,0);
 for(let i=0;i<90;i++)budget.sample(16);
 assert.equal(budget.tier,0);
 for(let i=0;i<1000;i++)budget.sample(16);
 assert.equal(budget.tier,2);
 budget.reset();assert.equal(budget.tier,2);
});

test('exposure and white balance approach their targets with lag',()=>{
 const m={exposure:1,whiteBalance:0};
 updateMeter(m,.03,0,-1);
 assert.ok(m.exposure>1&&m.exposure<1.04);
 assert.ok(m.whiteBalance<0&&m.whiteBalance>-.04);
 for(let i=0;i<400;i++)updateMeter(m,.025,2,1);
 assert.ok(m.exposure>.78&&m.exposure<.81&&m.whiteBalance>.43);
 assert.equal(captureClock(3666.6),'01:01:06');
});
test('two repeated GPU overhead samples above five percent step the lens down',()=>{
 const budget=createCapturePressure();
 budget.overhead(.052);budget.overhead(.038);budget.overhead(.067);
 assert.equal(budget.tier,2);
 budget.overhead(.073);assert.equal(budget.tier,1);
 budget.overhead(.062);budget.overhead(.061);assert.equal(budget.tier,0);
});

test('menu and rotation breaks do not promote a struggling lens or credit paused time as headroom',()=>{
 const budget=createCapturePressure(true);
 for(let i=0;i<60;i++)budget.sample(45);
 assert.equal(budget.tier,0);
 for(let i=0;i<5;i++){
  for(let n=0;n<360;n++)budget.sample(16.6);
  budget.rebase();
  assert.equal(budget.tier,0);
 }
 for(let n=0;n<660;n++)budget.sample(16.6);
 assert.equal(budget.tier,1);
 budget.reset();assert.equal(budget.tier,2);
});
