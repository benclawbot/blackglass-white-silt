// Deterministic Web Audio control/graph regressions. No audio device required.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSoundscape} from '../dist/soundscape.js';

function room(minimal=false,sector=null){
  const emitters=new Set(),filters=[],buffers=[];
  const node=()=>({outputs:[],connect(n){this.outputs.push(n);return n},disconnect(){this.outputs=[]}});
  const param=()=>({value:0,cancelScheduledValues(){},setTargetAtTime(target,time,decay){
    assert(Number.isFinite(target)&&Number.isFinite(time)&&decay>0);
    this.value=target;
  }});
  const ctx={
    currentTime:0,state:'running',sampleRate:44100,destination:node(),
    createGain:()=>({...node(),gain:param()}),
    createWaveShaper:node,createConvolver:minimal?undefined:node,
    createStereoPanner:minimal?undefined:()=>({...node(),pan:param()}),
    createBiquadFilter(){
      const f={...node(),frequency:param(),Q:param()};filters.push(f);return f;
    },
    createBuffer(channels,length,sampleRate){
      const c=Array.from({length:channels},()=>new Float32Array(length));
      buffers.push(c);return {getChannelData:i=>c[i],duration:length/sampleRate};
    },
    createBufferSource(){
      return {...node(),playbackRate:param(),start(){emitters.add(this)},
        stop(){emitters.delete(this);this.onended?.()}};
    }
  };
  const sound=createSoundscape({contextFactory:()=>ctx,sector});
  const state={phase:1,stage:'approach',progress:0,hp:100,maxHp:100};
  const sample=(x,z,heading=0)=>{
    ctx.currentTime+=.1;
    sound.update(.1,{x,z,heading},state);
    const active=[...emitters].filter(v=>v.loop);
    assert.equal(active.length,3);
    return active.map(src=>{
      const [filter]=src.outputs,[gain]=filter.outputs,[pan,body]=gain.outputs;
      return {gain:gain.gain.value,hz:filter.frequency.value,pan:pan.pan?.value,
        rate:src.playbackRate.value,body};
    });
  };
  assert(sound.start(true));
  return {sound,sample,state,buffers,emitters,filters};
}
test('opposite bearings at breaker: wind enters through lane, heater stays on its wall',()=>{
  const {sample,sound}=room();
  const [l,r,fan]=sample(3.9,-40);
  const [ll,rr,back]=sample(3.9,-40,Math.PI);
  assert(l.pan<r.pan&&r.pan<0&&fan.pan>.35);
  assert(0<ll.pan&&ll.pan<rr.pan&&back.pan<-.35);
  assert(Math.abs(fan.pan+back.pan)<1e-6);
  assert.equal(fan.body.type,'bandpass');
  assert.equal(back.body,fan.body);
  sound.dispose();
});
test('crossing apron narrows/softens wind and opens up blower; exiting restores outside air',()=>{
  const {sample,sound}=room();
  const [outside,wide,distant]=sample(.3,-40);
  const [threshold,,middle]=sample(2.6,-40);
  const [inside,narrow,close]=sample(3.9,-40);
  const [back,,far]=sample(.3,-40);
  assert(inside.hz<threshold.hz&&threshold.hz<outside.hz&&back.hz>inside.hz*6);
  assert(inside.gain<outside.gain*.34&&back.gain>inside.gain*3);
  assert(narrow.pan-inside.pan<(wide.pan-outside.pan)*.5);
  assert(distant.hz<middle.hz&&middle.hz<close.hz&&far.hz===distant.hz);
  assert(distant.gain<middle.gain&&middle.gain<close.gain&&far.gain===distant.gain);
  sound.dispose();
});
test('equal distances: solid ends attenuate fan, open side does not; charge increases pitch',()=>{
  const {sample,sound,state}=room();
  for(const z of [-36.10,-44.04]){
    const d=Math.hypot(4.4-5.38,z+38.44);
    const blocked=sample(4.4,z)[2],clear=sample(5.38-d,-38.44)[2];
    assert(blocked.gain<clear.gain*.4&&blocked.hz<clear.hz*.4);
  }
  const motor=()=>sample(3.9,-40)[2];
  const idle=motor();
  state.stage='charge';state.progress=.5;const half=motor();
  state.phase=2;state.stage='cross';state.progress=0;const full=motor();
  assert(idle.rate<half.rate&&half.rate<full.rate);
  assert(idle.gain<half.gain&&half.gain<full.gain);
  sound.dispose();
});
test('muting and pausing retire all loops; no new buffers or resonators on resume or mono fallback',()=>{
  for(const minimal of [false,true]){
    const {sound,sample,buffers,filters,emitters}=room(minimal);
    const budget=minimal?2:4; // Two decoded loops plus the pre-existing pair of IRs.
    for(let i=0;i<4;i++){
      sample(3.9,-40);
      assert.equal(buffers.length,budget);
      assert.equal(filters.filter(f=>f.type==='bandpass').length,minimal?0:1);
      sound.setMuted(true);assert.equal(emitters.size,0);
      sound.setMuted(false);assert.equal(emitters.size,3);
      sound.stop('pause');assert.equal(emitters.size,0);
      sound.start();
    }
    sound.dispose();assert.equal(emitters.size,0);
  }
});


test('ten sector mixes diverge at the same location using at most three continuous emitters',()=>{
  const profiles=['relay','pumps','kilns','glass','freight','turbine','reservoir','archive','lift','beacon'];
  const mixes=profiles.map(key=>{
    const {sample,sound,emitters,state}=room(false,key);
    state.station={x:3,z:-10};
    const out=sample(0,6);
    assert.equal([...emitters].filter(x=>x.loop).length,3);
    sound.dispose();
    return out;
  });
  const distinct=new Set(mixes.map(([wind,,motor])=>[wind.gain,wind.hz,motor.gain,motor.hz,motor.rate].join()));
  assert.equal(distinct.size,profiles.length);
  assert(mixes[1][0].gain < mixes[6][0].gain*.5);
  assert(mixes[8][2].gain > mixes[0][2].gain);
});
