// Local PCM, mission ticks and transport cursors. No hardware or network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSoundscape} from '../dist/soundscape.js';
import {CAMPAIGN_LEVELS} from '../dist/campaign-levels.js';
import {createCampaignMission,sectorGrid} from '../dist/campaign-mission.js';

function fixture(id){
  const sources=[];
  const param=()=>({value:0,setTargetAtTime(v,t,k){assert(Number.isFinite(v+t)&&k>0);this.value=v},cancelScheduledValues(){}});
  const bus=()=>({connect(to){this.out=to},disconnect(){}});
  const ctx={state:'running',currentTime:0,sampleRate:48000,destination:bus(),
    createGain:()=>({...bus(),gain:param()}),createWaveShaper:bus,
    createStereoPanner:()=>({...bus(),pan:param()}),
    createBiquadFilter:()=>({...bus(),frequency:param(),Q:param()}),
    createBuffer(n,length,sampleRate){
      const pcm=Array.from({length:n},()=>new Float32Array(length));
      return {duration:length/sampleRate,sampleRate,getChannelData:i=>pcm[i]};
    },
    createBufferSource:()=>({...bus(),playbackRate:param(),
      start(time,offset=0){this.time=time;this.offset=offset;sources.push(this)},
      stop(){this.onended?.();this.ended=true}})
  };
  const sound=createSoundscape({sector:id,contextFactory:()=>ctx});
  const plan=CAMPAIGN_LEVELS.find(l=>l.id===id),grid=sectorGrid(plan);
  const mission=createCampaignMission(plan,{random:()=>.2}),s=mission.state;
  const tick=(p,dt=.1)=>{ctx.currentTime+=dt;sound.update(dt,p,s)};
  function at(symbol,dt=.1,use=false,heading=0){
    const p={...grid.locate(symbol),heading};
    mission.tick(dt,p,use);tick(p,dt);
  }
  const beds=()=>sources.filter(src=>src.loop&&!src.ended);
  const cues=(duration)=>sources.filter(src=>!src.loop&&(!duration||src.buffer.duration===duration));
  assert(sound.start(true));
  return {sound,s,ctx,tick,at,beds,cues};
}

test('real drift and fan samples join smoothly; pause and mute preserve position while reset rewinds',()=>{
  const {sound,ctx,beds}=fixture('pumps');
  const initial=beds();
  for(const src of initial){
    const b=src.buffer,pcm=b.getChannelData(0),join=Math.round(b.sampleRate*src.loopStart);
    assert(join>0&&join/b.sampleRate<.1);
    assert(Math.abs(pcm[join]-pcm.at(-1))<.01);
  }
  ctx.currentTime=30;sound.stop('pause');ctx.currentTime+=180;sound.start();
  for(const [i,v] of beds().entries()){
    const b=initial[i],start=v.loopStart;
    const expected=start+(b.offset+30*b.playbackRate.value-b.buffer.duration)%(b.buffer.duration-start);
    assert.equal(v.buffer,b.buffer);
    assert(Math.abs(v.offset-expected)<1e-6);
  }
  const previous=beds();ctx.currentTime+=.1;
  sound.setMuted(true);ctx.currentTime+=150;sound.setMuted(false);
  for(const [i,v] of beds().entries())assert(Math.abs(v.offset-previous[i].offset-.1*v.playbackRate.value)<1e-6);
  sound.start(true);assert.deepEqual(beds().map(src=>src.offset),[0,5.7,0]);
  sound.dispose();
});

test('room signatures are not identical and changing accents never add a fourth bed',()=>{
  const receipts=new Set(),signatures=new Set();
  for(const {id} of CAMPAIGN_LEVELS){
    const {tick,s,cues,beds,sound}=fixture(id);
    const p={x:0,z:6,heading:0};
    tick(p);s.cleared=1;tick(p);
    assert.equal(cues().length,1);
    const src=cues()[0];receipts.add([src.buffer.duration,src.playbackRate.value].join());
    for(let i=0;i<120;i++)tick(p,.25);
    const accents=cues().slice(1);
    assert(accents.length>=3);
    assert.equal(beds().length,3);
    const first=accents[0].buffer.getChannelData(0);
    assert(first.every(v=>Number.isFinite(v)&&Math.abs(v)<1));
    assert(first.some(v=>Math.abs(v)>.1));
    signatures.add(first.slice(0,128).join());
    for(let i=1;i<accents.length;i++)assert.notEqual(accents[i].buffer,accents[i-1].buffer);
    sound.dispose();
  }
  assert.equal(receipts.size,10);assert(signatures.size>=7);
});

test('mirror ticks give opposite bearings, are not repeated for captions and can be consumed muted',()=>{
  const {at,sound,cues,s}=fixture('glass');
  at('S');at('1');
  const ticks=()=>cues(.12);
  assert(ticks()[0].out.out.pan.value<0);
  for(let i=0;i<6;i++)at('1',.1,false,i*.02);
  assert.equal(ticks().length,1);
  sound.setMuted(true);
  at('1',.4,false,Math.PI/2);
  sound.setMuted(false);at('1',.1,false,Math.PI/2);
  assert.equal(ticks().length,1);
  at('1',.7,false,Math.PI/2);assert.equal(s.phase,1);
  at('2');assert(ticks().at(-1).out.out.pan.value>0);
  sound.dispose();
});

test('a direct lift boarding tick receives exactly one arrival cue, including a long elapsed frame',()=>{
  const {at,sound,s,cues}=fixture('lift');
  at('S');at('1',1,true);
  assert.equal(s.action,'lift');
  at('3',40);
  assert.equal(s.action,'exit');
  at('3');assert.equal(cues(.212).length,1);
  assert.equal(cues().length,2);
  sound.dispose();
});

test('flood countdown, missed leg and successful recharge sound once each without changing mission state',()=>{
  const {at,sound,s,cues}=fixture('pumps');
  at('S');at('1',1,true);assert.equal(s.action,'race');
  at('S',s.remaining-4.93);at('S');at('S',3);at('S');
  assert.equal(cues(.12).length,2);
  at('S',2);at('S');assert.equal(s.action,'recharge');
  assert.equal(cues(.356).length,1);
  at('1',.65,true);at('S');assert.equal(s.action,'race');
  assert.equal(cues(.89).length,2);
  sound.dispose();
});

test('the motor cursor integrates its rate ramp instead of jumping to its target pitch on resume',()=>{
  const {sound,ctx,beds,at}=fixture('lift');
  const [,,fan]=beds(),startRate=fan.playbackRate.value;
  at('S');
  const goal=fan.playbackRate.value;
  assert(goal<startRate);
  ctx.currentTime+=.125;
  sound.stop('pause');ctx.currentTime+=30;sound.start();
  const expected=startRate*.1+goal*.125+(startRate-goal)*.23*(1-Math.exp(-.125/.23));
  assert(Math.abs(beds()[2].offset-expected)<1e-6);
  sound.dispose();
});

test('alternate pickup is acknowledged locally and the wrong archive desk has a distinct rejection',()=>{
  const freight=fixture('freight');
  freight.at('S');
  freight.at(freight.s.stationId==='2'?'1':'2');
  assert.equal(freight.s.action,'unload');
  assert.equal(freight.cues().length,1);
  const pickup=freight.cues()[0];
  assert(pickup.out.gain.value>.25);assert.equal(pickup.out.out.pan.value,0);
  freight.sound.dispose();

  const archive=fixture('archive');
  archive.at('S');archive.at('1',1,true);archive.at('3');archive.at('3',.75,true);
  assert.equal(archive.s.action,'deduce');assert.equal(archive.s.stationId,'2');
  const replies=archive.cues(.356);
  assert.equal(replies.length,2);assert(replies[1].playbackRate.value<replies[0].playbackRate.value);
  archive.sound.dispose();
});
