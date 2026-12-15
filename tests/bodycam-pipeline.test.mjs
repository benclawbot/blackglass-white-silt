import {test} from 'node:test';
import assert from 'node:assert/strict';
import {captureStrength,captureFov,createCapturePressure,createCaptureGpuMeter,updateMeter,captureClock} from '../dist/bodycam-pipeline.js';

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

function meterTest(){
 const readings=[];
 let issued=0,closed=0,reads=0,deleted=0,active=false;
 const gl={
  QUERY_RESULT_AVAILABLE:1,QUERY_RESULT:2,
  getExtension:()=>({TIME_ELAPSED_EXT:3,GPU_DISJOINT_EXT:4}),
  getParameter:()=>false,
  createQuery:()=>({id:++issued}),
  deleteQuery(){deleted++},
  beginQuery(){active=true},
  endQuery(){closed++;active=false},
  getQueryParameter(q,what){
   if(what===this.QUERY_RESULT_AVAILABLE)return true;
   reads++;return q.id%2?5000:600;
  }
 };
 const m=createCaptureGpuMeter(gl,x=>readings.push(x));
 function advance(n){
  for(let i=0;i<n;i++)if(m.prime())return true;
  return false;
 }
 return {m,gl,readings,advance,count:()=>({issued,closed,reads,deleted,active})};
}
test('paired GPU diagnostics reject interrupted, disjoint and stale samples without a blocking read',()=>{
 const {m,gl,readings,advance,count}=meterTest();
 assert.ok(advance(35));m.reset();
 assert.deepEqual(count(),{issued:2,closed:1,reads:0,deleted:2,active:false});
 assert.ok(advance(35));m.endWorld();m.startOptic();m.finish(true);
 assert.ok(advance(50));assert.deepEqual(readings,[.12]);
 gl.getParameter=()=>true;
 m.endWorld();m.startOptic();m.finish(true);
 assert.ok(advance(50));assert.equal(count().reads,2);
 let polls=0;
 gl.getQueryParameter=()=>{polls++;return false};
 m.endWorld();m.startOptic();m.finish(true);
 assert.equal(advance(600),false);
 assert.equal(polls,120);assert.equal(count().deleted,8);
 assert.deepEqual(readings,[.12]);
});
test('a lost optional timer extension cannot interrupt the foreground or lens drawing sequence',()=>{
 const fail=()=>{throw Error('Timer unavailable')};
 assert.equal(createCaptureGpuMeter({getExtension:fail}),null);
 for(const stage of ['endWorld','startOptic','finish','reset']){
  const {gl,m,advance,count}=meterTest();
  assert.ok(advance(35));
  if(stage==='endWorld')gl.endQuery=fail;
  m.endWorld();
  if(stage==='startOptic')gl.beginQuery=fail;
  m.startOptic();
  if(stage==='finish')gl.endQuery=fail;
  m.finish(true);
  if(stage==='reset')gl.deleteQuery=fail;
  m.reset();
  assert.equal(advance(100),false);
  assert.equal(count().issued,2);
 }
});
