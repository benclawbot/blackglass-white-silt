// Real bank and mixer, with observable browser permissions / audio clock.
// No real speakers or external downloads are needed for these checks.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSoundscape} from '../dist/soundscape.js';
import {createCampaignMission,sectorGrid} from '../dist/campaign-mission.js';
import {CAMPAIGN_LEVELS} from '../dist/campaign-levels.js';
import {createMission} from '../dist/mission.js';

function device(state='running'){
  const ctx=new EventTarget(),sources=[],filters=[];
  const param=()=>({value:0,setTargetAtTime(n,t,k){assert.ok(Number.isFinite(n+t+k));this.value=n},
    cancelScheduledValues(){},setValueAtTime(v){this.value=v},linearRampToValueAtTime(v){this.value=v}});
  const node=()=>({edges:[],connect(n){this.edges.push(n)},disconnect(){this.edges=[]}});
  Object.assign(ctx,{sampleRate:44100,state,destination:node(),currentTime:0,
    change(mode){this.state=mode;this.dispatchEvent(new Event('statechange'))},
    createGain:()=>({...node(),gain:param()}),createStereoPanner:()=>({...node(),pan:param()}),
    createConvolver:node,createWaveShaper:node,
    createBiquadFilter(){const n={...node(),frequency:param(),Q:param()};filters.push(n);return n},
    createBuffer(ch,length,sr){
      const data=Array.from({length:ch},()=>new Float32Array(length));
      return {getChannelData:i=>data[i],duration:length/sr};
    },
    createBufferSource:()=>({...node(),playbackRate:param(),
      start(time){this.begin=time;sources.push(this)},stop(time){this.end=time;this.onended?.()}}),
    close(){this.change('closed')},
  });
  const loops=()=>sources.filter(s=>s.loop&&s.end===undefined);
  const cues=()=>sources.filter(s=>!s.loop);
  return {ctx,sources,filters,loops,cues};
}
function page(t){
  const doc=new EventTarget(),before=globalThis.document;
  globalThis.document=doc;
  t.after(()=>{if(before===undefined)delete globalThis.document;else globalThis.document=before});
  return name=>doc.dispatchEvent(new Event(name));
}
const player={x:0,z:6,heading:0};
test('gesture denial, retry and device interruption do not accumulate or replay sounds',async t=>{
  const emit=page(t),a=device('suspended'),statuses=[];
  let retries=0;
  a.ctx.resume=()=>{
    if(++retries===1)return Promise.reject(Error('No gesture'));
    a.ctx.change('running');return Promise.resolve();
  };
  const mix=createSoundscape({contextFactory:()=>a.ctx,onStatus:s=>statuses.push(s)});
  assert.equal(mix.start(),false);await Promise.resolve();
  assert.equal(mix.status,'blocked');
  for(let i=0;i<50;i++)mix.cue('reset');
  assert.equal(a.sources.length,0);
  emit('pointerup');await Promise.resolve();
  assert.equal(mix.status,'ready');assert.equal(a.loops().length,3);
  mix.cue('hit');const delayed=a.cues()[0];
  a.ctx.change('interrupted');
  assert.ok(delayed.end<delayed.begin);
  assert.equal(a.loops().length,0);
  mix.cue('hit');emit('keydown');
  assert.equal(a.cues().length,1);assert.equal(a.loops().length,3);
  globalThis.document.hidden=true;emit('visibilitychange');
  assert.equal(a.loops().length,0);emit('pointerup');assert.equal(a.loops().length,0);
  globalThis.document.hidden=false;emit('visibilitychange');
  assert.equal(a.loops().length,3);
  mix.dispose();emit('pointerup');
  assert.equal(a.loops().length,0);assert.equal(retries,3);
  assert.deepEqual(statuses,['blocked','ready','blocked','ready','idle','ready','idle']);
});
test('late device grant after pause cannot restart audio; closed devices are replaced on gesture',async t=>{
  const emit=page(t),a=device('suspended'),b=device();
  let grant,boots=0;
  a.ctx.resume=()=>new Promise(resolve=>{grant=resolve});
  const mix=createSoundscape({contextFactory:()=>++boots===1?a.ctx:b.ctx});
  mix.start();mix.stop('pause');a.ctx.change('running');grant();await Promise.resolve();
  assert.equal(a.sources.length,0);
  mix.start();assert.equal(a.loops().length,3);
  a.ctx.change('closed');
  assert.equal(mix.status,'blocked');assert.equal(boots,1);
  emit('pointerup');assert.equal(boots,2);assert.equal(b.loops().length,3);
  mix.dispose();
});
test('cold browser bank is optional, device opens inside gesture and loading emits no stale cues',async t=>{
  page(t);
  const cold=await import('../dist/soundscape.js?test-cold');
  const a=device(),statuses=[];
  let resolve,opens=0;
  const ready=new Promise(r=>{resolve=r});
  const mix=cold.createSoundscape({muted:true,contextFactory:()=>{opens++;return a.ctx},
    onStatus:s=>{statuses.push(s);if(s==='ready')resolve()}});
  mix.start();assert.equal(opens,0);
  mix.setMuted(false);assert.equal(opens,1);assert.equal(mix.status,'loading');
  mix.cue('hit');assert.equal(a.sources.length,0);
  await ready;
  assert.deepEqual(statuses,['muted','loading','ready']);
  assert.equal(a.loops().length,3);assert.equal(a.cues().length,0);
  mix.cue('reset');assert.equal(a.cues().length,1);
  mix.dispose();
});
test('burst traffic stays bounded, critical mix recovers without adding voices or losing stereo',()=>{
  const a=device(),mix=createSoundscape({contextFactory:()=>a.ctx});
  mix.start();
  for(let i=0;i<100;i++)mix.cue('shot');
  assert.equal(a.cues().length,12);
  mix.update(.1,player,{hp:100,maxHp:100});
  const before=a.filters.length;
  mix.update(.1,player,{hp:5,maxHp:100});
  const filter=a.filters.at(-1);
  assert.equal(filter.frequency.value,1130);assert.equal(a.filters.length,before+1);
  const wet=filter.edges[0],fx=a.cues()[0].edges[0].edges[0].edges[0];
  const dry=fx.edges[0];
  assert.ok(wet.gain.value>.6&&dry.gain.value>.3&&wet.gain.value+dry.gain.value<=1);
  for(let i=0;i<5;i++)mix.update(.1,player,{hp:50,maxHp:100});
  assert.equal(wet.gain.value,0);assert.equal(dry.gain.value,1);
  assert.equal(a.filters.length,before+1);assert.equal(a.cues().length,12);
  mix.dispose();
});
test('sector timing sounds follow real heat, rotor and lift transitions, not text changes or unmute',()=>{
  for(const [id,hz] of [['kilns',30],['turbine',60],['lift',24]]){
    const plan=CAMPAIGN_LEVELS.find(c=>c.id===id),grid=sectorGrid(plan);
    const mission=createCampaignMission(plan),a=device(),mix=createSoundscape({sector:id,contextFactory:()=>a.ctx});
    const dt=1/hz,s=mission.state;
    mix.start();
    function run(p,use,seconds){
      for(let i=0;i<Math.round(hz*seconds);i++){
        a.ctx.currentTime+=dt;mission.tick(dt,p,use);mix.update(dt,p,s);
      }
    }
    const signal=()=>a.cues().filter(v=>v.buffer.duration===.212);
    const first=grid.locate('1');
    run(first,id!=='turbine',1.2);assert.equal(signal().length,0);
    if(id==='lift'){run(grid.locate('2'),true,1)}
    else run(first,id==='kilns',.82);
    assert.equal(signal().length,1,id);
    mix.setMuted(true);mix.update(dt,first,s);mix.setMuted(false);mix.update(dt,first,s);
    assert.equal(signal().length,1);
    const samples=signal()[0].buffer.getChannelData(0);
    assert.ok(samples.every(v=>Number.isFinite(v)&&Math.abs(v)<.85));
    assert.ok(samples.some(v=>Math.abs(v)>.4));
    mix.dispose();
  }
});

test('reflection tails drain on the audio clock without allocating another room or blocking fresh cues',()=>{
  for(const hard of [false,true]){
    const a=device(),events=new Map(),returns=[];
    const gain=a.ctx.createGain;
    a.ctx.createGain=()=>{
      const node=gain(),g=node.gain,timeline=[];
      events.set(node,timeline);
      g.setValueAtTime=(value,at)=>timeline.push({value,at});
      g.setTargetAtTime=(value,at,k)=>timeline.push({value,at,k});
      g.cancelScheduledValues=at=>{while(timeline.at(-1)?.at>=at)timeline.pop()};
      return node;
    };
    a.ctx.createConvolver=()=>{
      const node={connect(out){returns.push({node,out})}};
      return node;
    };
    const sound=createSoundscape({contextFactory:()=>a.ctx});
    const p={x:-2.2,z:-14,heading:0};
    sound.start();
    sound.update(.1,p,{phase:0});
    a.ctx.currentTime=.3;sound.update(.1,p,{phase:1});
    a.ctx.currentTime=.5;
    if(hard){a.ctx.change('interrupted');a.ctx.change('running')}
    else {sound.stop('pause');a.ctx.currentTime+=.06;sound.start()}
    assert.equal(returns.length,2);
    for(const {node,out} of returns){
      const [close,open]=events.get(out);
      assert.equal(close.value,0);assert.equal(close.at,.5);
      assert.equal(open.value,1);
      assert(open.at>=.5+node.buffer.duration);
      assert(open.at<.5+node.buffer.duration+.05);
      assert(open.k>0);
    }
    assert.equal(a.cues().length,1);
    sound.update(.1,p,{phase:1});assert.equal(a.cues().length,1);
    sound.update(.1,p,{phase:2});assert.equal(a.cues().length,2);
    assert.equal(a.cues()[1].begin,a.ctx.currentTime);
    assert.equal(a.loops().length,3);
    sound.dispose();
  }
});

test('a lost device with two pending resume requests can recover on a later gesture, never by itself',async t=>{
  const emit=page(t),a=device('suspended'),b=device(),pending=[];
  let now=10000,boots=0;
  t.mock.method(Date,'now',()=>now);
  a.ctx.resume=()=>new Promise(resolve=>pending.push(resolve));
  const sound=createSoundscape({contextFactory:()=>++boots===1?a.ctx:b.ctx});
  sound.start();
  for(let i=0;i<20;i++)emit('pointerup');
  assert.equal(pending.length,2);assert.equal(boots,1);
  now+=6000;globalThis.document.hidden=true;emit('visibilitychange');
  globalThis.document.hidden=false;emit('visibilitychange');
  assert.equal(boots,1);
  emit('keydown');assert.equal(boots,2);
  assert.equal(a.ctx.state,'closed');
  assert.equal(sound.status,'ready');
  for(const grant of pending)grant();
  await Promise.resolve();
  assert.equal(a.sources.length,0);assert.equal(b.loops().length,3);
  sound.dispose();
});

test('interrupted movement does not produce a stale stopping sound; wrapped turns follow the short arc',()=>{
  const a=device(),sound=createSoundscape({contextFactory:()=>a.ctx});
  const p={x:0,z:0,heading:2.95},s={phase:0};
  const tick=()=>{a.ctx.currentTime+=.04;sound.update(.04,p,s)};
  sound.start();tick();
  p.x=.16;tick();assert.equal(a.cues().length,0);
  sound.stop('pause');sound.start();tick();
  assert.equal(a.cues().length,0);
  p.heading=-2.43;tick();
  assert.equal(a.cues().length,1);
  const pos=a.cues()[0].edges[0].edges[0];
  assert(pos.pan.value<0);
  sound.dispose();
});

test('a checkpoint retry fades an unfinished end cue; suspended clocks still reopen from zero',()=>{
  const a=device(),sound=createSoundscape({contextFactory:()=>a.ctx});
  const mission=createMission(),s=mission.state;
  const events=[];
  const create=a.ctx.createGain;
  a.ctx.createGain=()=>{
    const n=create(),connect=n.connect;
    n.connect=to=>{
      if(to===a.ctx.destination){
        n.gain.setValueAtTime=(v,t)=>events.push({v,t});
        n.gain.setTargetAtTime=(v,t,k)=>events.push({v,t,k});
      }
      connect.call(n,to);
    };
    return n;
  };
  s.checkpoint=2;mission.restart(true);
  sound.start(true);sound.update(.1,s.spawn,s);
  a.ctx.currentTime=.7;sound.stop('fail');
  const lost=a.cues().at(-1);assert.equal(lost.buffer.duration,1.2);
  a.ctx.currentTime=1.02;events.length=0;
  sound.start(true);mission.restart(true);sound.update(.1,s.spawn,s);
  assert.equal(s.phase,2);assert.equal(a.cues().length,1);
  const [fade,rise]=events;
  assert.equal(fade.v,0);assert.equal(fade.t,1.02);
  assert(fade.k>0&&fade.k<.005);
  assert(rise.v>0&&rise.t>=lost.end&&rise.t<=1.05);
  assert.equal(a.loops().length,3);
  a.ctx.currentTime=2;a.ctx.change('interrupted');
  events.length=0;a.ctx.change('running');
  assert.deepEqual(events[0],{v:0,t:2});
  sound.dispose();
});

test('recreated room beds start at actual bearings and cutoffs, then follow normal turn smoothing',()=>{
  for(const mic of [0,1]){
    const a=device(),sound=createSoundscape({contextFactory:()=>a.ctx});
    const mission=createMission(),s=mission.state;
    s.checkpoint=2;mission.restart(true);
    const p={...s.spawn,heading:0};
    sound.setBodycam(mic);sound.start(true);
    const tick=()=>{a.ctx.currentTime+=.1;sound.update(.1,p,s)};
    const params=()=>a.loops().flatMap(v=>{
      const filter=v.edges[0],pan=filter.edges[0].edges[0];
      return [filter.frequency,pan.pan];
    });
    tick();const original=params().map(v=>v.value);
    assert(original.at(-1)>.4);
    sound.stop('pause');a.ctx.currentTime+=120;sound.start();
    const writes=[];
    for(const param of params()){
      param.setValueAtTime=(v,t)=>writes.push({v,t});
      param.setTargetAtTime=(v,t,k)=>writes.push({v,t,k});
    }
    tick();
    assert.equal(writes.length,6);
    assert(writes.every(w=>w.t===a.ctx.currentTime&&w.k===undefined));
    assert.equal(writes.at(-1).v,original.at(-1));
    assert.equal(writes.at(-2).v,original.at(-2));
    writes.length=0;p.heading=Math.PI;tick();
    assert(writes.every(w=>w.k>0));
    assert(Math.abs(writes.at(-1).v+original.at(-1))<1e-6);
    assert.equal(a.loops().length,3);
    sound.dispose();
  }
});

test('small opposing look jitter and a turn masked by a strap cue cannot trigger delayed rustle',()=>{
  for(const rate of [24,60,120]){
    const a=device(),sound=createSoundscape({contextFactory:()=>a.ctx});
    const p={x:0,z:0,heading:0},s={phase:0};
    const tick=()=>{a.ctx.currentTime+=1/rate;sound.update(1/rate,p,s)};
    sound.start();tick();
    for(let i=0;i<rate;i++){p.heading=i%2?0:.044;tick()}
    assert.equal(a.cues().length,0);
    for(let i=0;i<rate/4;i++){p.heading-=4.8/rate;tick()}
    assert.equal(a.cues().length,1);
    const pan=a.cues()[0].edges[0].edges[0].pan.value;
    assert(pan>0);
    p.heading+=1.3;tick(); // still inside the previous rustle
    for(let i=0;i<rate;i++)tick();
    assert.equal(a.cues().length,1);
    sound.dispose();
  }
});
