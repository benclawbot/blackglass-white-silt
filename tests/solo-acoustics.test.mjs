// Deterministic signal routing and animation-event checks. No audio device needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSoundscape} from '../dist/soundscape.js';
import {CAMPAIGN_LEVELS} from '../dist/campaign-levels.js';
import {sectorGrid} from '../dist/campaign-mission.js';

function stage({sector,open,mic=0}={}){
  const sources=[],sends=[];
  const param=()=>({value:0,setTargetAtTime(v,t,k){
    assert(Number.isFinite(v+t)&&k>0);this.value=v;
  },cancelScheduledValues(){}});
  const node=()=>({outputs:[],connect(n){this.outputs.push(n);return n;},disconnect(){this.outputs=[];}});
  const ctx={state:'running',currentTime:0,sampleRate:44100,destination:node(),
    createGain:()=>({...node(),gain:param()}),
    createWaveShaper:node,createStereoPanner:()=>({...node(),pan:param()}),
    createBiquadFilter:()=>({...node(),frequency:param(),Q:param()}),
    createConvolver:()=>{const n=node();sends.push(n);return n;},
    createBuffer(n,length,rate){
      const data=Array.from({length:n},()=>new Float32Array(length));
      return {duration:length/rate,getChannelData:i=>data[i]};
    },
    createBufferSource:()=>({...node(),playbackRate:param(),
      start(at){this.time=at;sources.push(this);},stop(){this.onended?.();this.stopped=true;}})
  };
  const audio=createSoundscape({contextFactory:()=>ctx,sector,open});
  const p={x:0,z:0,heading:0},s={hp:100,maxHp:100,cleared:0,phase:0,actors:[],shots:[]};
  const tick=(dt=.1,remaining=0,focus=0,plant=false)=>{
    ctx.currentTime+=dt;audio.update(dt,p,s,null,plant,remaining,focus);
  };
  audio.setBodycam(mic);
  assert(audio.start(true));
  const voices=()=>sources.filter(v=>!v.loop);
  const beds=()=>sources.filter(v=>v.loop&&!v.stopped);
  return {ctx,p,s,audio,tick,voices,beds,sends};
}

test('the same source behind a solid surface is quieter, darker and more diffuse without a new voice',()=>{
  let width=0,count=0;
  const a=stage({open:(x,z)=>{count++;return Math.abs(x-4)>=width;}});
  a.tick();
  function place(x=8){
    count=0;
    a.audio.cue('hit',{x,z:0});
    assert(count<=64);
    const [tone]=a.voices().at(-1).outputs;
    const [volume]=tone.outputs,[panner,wash]=volume.outputs;
    return {gain:volume.gain.value,cutoff:tone.frequency.value,pan:panner.pan.value,wash};
  }
  const clear=place();width=.25;const divider=place();
  width=1.6;const solid=place();
  assert.equal(a.voices().length,3);
  assert.equal(a.sends.length,2);
  assert.equal(clear.wash,undefined);
  assert.equal(solid.wash.outputs.length,2);
  assert(solid.gain<divider.gain&&divider.gain<clear.gain&&solid.gain<.3*clear.gain);
  assert(solid.cutoff<divider.cutoff&&divider.cutoff<clear.cutoff);
  assert(solid.pan<divider.pan&&divider.pan<clear.pan);
  place(88);
  a.audio.dispose();
  assert.deepEqual(solid.wash.outputs,[]);
});

test('the same location mixes a shorter tail near walls while keeping three ambience loops',()=>{
  let room=false,probes=0;
  const a=stage({open:(x,z)=>{probes++;return !room||Math.hypot(x,z)<1.7;}});
  a.tick();assert(probes<=24);
  const wind=a.beds()[0].outputs[0];
  const outside=wind.frequency.value;
  room=true;probes=0;a.tick(.02);assert.equal(probes,0);
  a.tick(.1);assert(wind.frequency.value<outside*.4);
  a.audio.cue('hit',{x:7,z:0});
  const wash=a.voices()[0].outputs[0].outputs[0].outputs[1];
  const [yard,small]=wash.outputs;
  assert(small.gain.value>yard.gain.value);
  room=false;a.tick();
  assert(small.gain.value<yard.gain.value&&wind.frequency.value>outside*.86);
  assert.equal(a.beds().length,3);assert.equal(a.sends.length,2);
  a.audio.dispose();
});

test('campaign station motor uses the level footprint between rooms',()=>{
  const grid=sectorGrid(CAMPAIGN_LEVELS.find(c=>c.theme==='pumps'));
  const source=grid.point(5,9),listener=grid.point(5,14);
  assert(grid.walkable(5,9)&&grid.walkable(5,14)&&!grid.walkable(5,12));
  let wall=true;
  const a=stage({sector:'pumps',open:(x,z)=>!wall||grid.walkable(...grid.cell(x,z))});
  Object.assign(a.p,listener);a.s.station=source;
  const motor=()=>{
    a.tick();
    const tone=a.beds()[2].outputs[0];
    return [tone.frequency.value,tone.outputs[0].gain.value];
  };
  const [hz,level]=motor();wall=false;
  const [openHz,openLevel]=motor();
  assert(hz<openHz*.4&&level<openLevel*.45);
  a.audio.dispose();
});

test('movement sounds follow render progress across frame rates and pause without replay',()=>{
  for(const hz of [24,30,60,120]){
    const a=stage({mic:1}),dt=1/hz;
    a.tick(dt);const start=a.ctx.currentTime;
    for(let i=1;i<.8*hz;i++){
      a.tick(dt,.8-i*dt);
      if(i===Math.round(.42*hz)){
        a.audio.stop('pause');a.tick(0,.8-i*dt);a.audio.start();
      }
    }
    a.audio.cue('reset');a.tick(dt);
    const v=a.voices();
    assert.deepEqual(v.map(src=>src.buffer.duration),[.288,.288,.12,.387]);
    for(const [i,t] of [.064,.304,.56].entries()){
      assert(Math.abs(v[i].time-start-t)<=dt+1e-6);
    }
    a.tick(.1,0,.5);a.tick(.1,0,1);a.tick(.1,0,1);a.tick(.1,0,.5);a.tick(.1,0,0);
    assert.equal(a.voices().length,6);
    a.audio.dispose();
  }
});

test('quiet motion stays quiet, foot plant leads the strap and mute drops pending events',()=>{
  const a=stage({mic:.86});
  a.tick();a.p.z=-.15;a.tick(.04);
  assert.equal(a.voices().length,0);
  a.p.z=-.3;a.tick(.04,0,0,true);
  assert.equal(a.voices().length,2);
  const [step,strap]=a.voices();
  assert.equal(step.time,a.ctx.currentTime);
  assert(strap.time>step.time&&strap.time<step.time+.08);
  a.audio.setMuted(true);
  assert(step.stopped&&strap.stopped);
  for(let n=8;n>=0;n--)a.tick(.1,n/10,1);
  a.audio.setMuted(false);a.tick(.1,0,1);
  assert.equal(a.voices().length,2);
  a.audio.dispose();
});
