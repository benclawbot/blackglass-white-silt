// Offline checks of real decoded buffers, cue timing and control flow.
// No simulated gain graph can certify sound on a physical phone.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSoundscape} from '../dist/soundscape.js';
import {clips} from '../dist/assets/sfx/bank.js';

function session(opts={}){
  const starts=[],cache=new Set(),nodes=[];
  let boots=0,closes=0,resumes=0;
  const param=()=>({value:0,setValueAtTime(x){this.value=x},setTargetAtTime(x){assert(Number.isFinite(x));this.value=x},
    linearRampToValueAtTime(x){this.value=x},cancelScheduledValues(){}});
  const node=()=>{
    const n={connect(v){this.to=v;return v},disconnect(){this.to=null}};
    nodes.push(n);return n;
  };
  const ctx={
    sampleRate:48000,destination:node(),currentTime:0,state:'suspended',
    resume(){resumes++;this.state='running';return Promise.resolve()},
    close(){closes++;this.state='closed';return Promise.resolve()},
    createGain(){return {...node(),gain:param()}},
    createStereoPanner(){return {...node(),pan:param()}},
    createBiquadFilter(){return {...node(),frequency:param(),Q:param()}},
    createConvolver:node,createWaveShaper:node,
    createBuffer(n,length,sr){
      const chans=Array.from({length:n},()=>new Float32Array(length));
      const buffer={getChannelData:k=>chans[k],length,sampleRate:sr,duration:length/sr,numberOfChannels:n};
      if(n===1)cache.add(buffer);
      return buffer;
    },
    createBufferSource(){
      return {...node(),playbackRate:param(),start(at,offset=0){
        assert(this.buffer);
        assert(at>=ctx.currentTime&&offset<this.buffer.duration);
        assert(this.playbackRate.value>0);
        starts.push(this);
      },stop(){this.stopped=true;this.onended?.()}};
    }
  };
  const mix=createSoundscape({...opts,contextFactory(){boots++;return ctx}});
  const s={phase:0,stage:'relay',shots:[],actors:[],progress:0,cleared:0,total:15,hp:100,maxHp:100};
  const p={x:0,z:6,heading:0};
  const cast={hitMeshes:[]};
  const tick=(n=1)=>{
    for(let i=0;i<n;i++){ctx.currentTime+=1/60;mix.update(1/60,p,s,cast);s.shots.length=0}
  };
  const shots=()=>starts.filter(v=>!v.loop);
  const active=()=>starts.filter(v=>!v.stopped);
  return {mix,tick,s,p,cast,shots,active,cache,ctx,stats:()=>({boots,closes,resumes})};
}
test('silent until gesture, muted and unavailable paths cannot block a restart',()=>{
  const {mix,tick,active,stats,shots}=session({muted:true});
  mix.cue('shot');tick();assert.equal(stats().boots,0);
  assert.equal(mix.start(true),false);tick();assert.equal(stats().boots,0);
  mix.setMuted(false);assert.equal(stats().boots,1);assert.equal(stats().resumes,1);assert.equal(active().length,3);
  mix.start();assert.equal(active().length,3);
  mix.setMuted(true);mix.cue('shot');tick();assert.equal(active().length,0);
  mix.stop('win');assert.equal(shots().length,0);
  mix.setMuted(false);assert.equal(active().length,0);
  mix.start(true);mix.dispose();mix.dispose();
  assert.equal(stats().closes,1);assert.equal(active().length,0);
  assert.equal(mix.start(),false);
  const broken=createSoundscape({contextFactory(){throw new Error('audio device unavailable')}});
  assert.equal(broken.start(true),false);broken.cue('shot');broken.stop('pause');broken.dispose();
});
test('onsets are distinct, cached, bounded, local, and do not cut the three ambience loops',()=>{
  const {mix,shots,active,cache}=session();
  mix.start(true);
  for(let i=0;i<85;i++)mix.cue('shot');
  assert.equal(active().filter(v=>!v.loop).length,12);
  assert.equal(active().filter(v=>v.loop).length,3);
  const order=shots().map(v=>v.buffer);
  assert.equal(new Set(order).size,3);
  assert.equal(cache.size,5);
  assert(order.every((b,i)=>!i||order[i-1]!==b));
  for(const b of cache){
    const x=b.getChannelData(0);
    const peak=x.reduce((v,f)=>Math.max(v,Math.abs(f)),0);
    assert(peak>.5&&peak<1);
    assert(x.every(Number.isFinite));
  }
  assert(Object.keys(clips).length>=55);
  mix.stop('pause');assert.equal(active().length,0);
  mix.cue('hit');assert.equal(active().length,0);
  mix.start();assert.equal(active().length,3);
  mix.dispose();
});
test('story sounds fire once on edges, not continuously at stage or checkpoint',()=>{
  const {mix,s,p,tick,shots}=session();
  mix.start(true);tick();p.z=-14;s.stage='approach';s.phase=1;tick(4);
  assert.deepEqual(shots().map(x=>x.buffer.duration),[.825]);
  p.x=3.8;p.z=-40;s.progress=.13;tick(4);s.stage='charge';s.progress=0;tick(4);s.progress=.13;tick(4);
  assert.deepEqual(shots().map(x=>x.buffer.duration),[.825,.356,.89,.12]);
  s.phase=2;s.stage='cross';s.progress=0;tick(4);p.x=0;p.z=-68;s.stage='gate';tick(4);s.cleared=15;tick(8);
  assert.deepEqual(shots().slice(-2).map(x=>+x.buffer.duration.toFixed(3)),[.906,1.782]);
  mix.stop('win');assert.equal(shots().at(-1).buffer.duration,1.892);
  const count=shots().length;
  mix.start(true);s.stage='cross';s.cleared=9;tick(2);
  assert.equal(shots().length,count);
  mix.stop('fail');assert.equal(shots().at(-1).buffer.duration,1.2);
});
test('incoming cues distinguish contact and pass; actor foot plants and landing sync to cast',()=>{
  const {mix,p,s,tick,shots,cast}=session();
  mix.start(true);
  const a={x:0,z:0,id:1,kind:'guard',hp:2,fallen:0,wake:0};
  s.actors=[a];cast.hitMeshes=[{userData:{id:1,footstep:0}}];
  tick();assert.equal(shots().length,0);
  a.wake=.33;tick(5);assert.equal(shots().length,1);
  cast.hitMeshes[0].userData.footstep=1;tick(4);assert.equal(shots().length,2);
  s.shots=[{id:1,x:-4,z:4,hit:false}];tick();
  assert.deepEqual(shots().slice(-2).map(x=>x.buffer.duration),[.431,.315]);
  s.shots=[{id:1,x:4,z:4,hit:true}];tick();
  assert.deepEqual(shots().slice(-2).map(x=>x.buffer.duration),[.431,.48]);
  a.hp=0;a.fallen=.62;tick(2);assert.equal(shots().length,6);
  a.fallen=.78;tick(6);assert.equal(shots().length,7);assert.equal(shots().at(-1).buffer.duration,.614);
  mix.cue('surface',{x:1.7,z:2,surface:'ground'});assert.equal(shots().at(-1).buffer.duration,.35);
  mix.cue('surface',{x:2,z:3,surface:'wall'});assert.equal(shots().at(-1).buffer.duration,.48);
  mix.cue('hit',a);assert.equal(shots().at(-1).buffer.duration,.317);
  mix.cue('reset');assert.equal(shots().at(-1).buffer.duration,.387);
  mix.dispose();
});
test('stepping follows distance, wheel ruts, snow, floor and wet aggregate; teleport is quiet',()=>{
  for(const [x,z,duration] of [[0,-2,.34],[3.6,-40,.264],[-1.55,1.05,.365],[2.6,-13,.352]]){
    const {mix,p,tick,shots}=session();
    mix.start(true);p.x=x;p.z=z+.4;tick();p.z=z;tick();
    assert.equal(shots()[0].buffer.duration,duration,JSON.stringify({x,z}));
    mix.dispose();
  }
});
test('body mic is optional, cached, gain-bounded and respects the playback cap',()=>{
  const {mix,tick,s,shots,active,ctx,stats}=session();
  const shapers=[],filters=[];
  const {createWaveShaper,createBiquadFilter}=ctx;
  ctx.createWaveShaper=()=>{const n=createWaveShaper();shapers.push(n);return n};
  ctx.createBiquadFilter=()=>{const n=createBiquadFilter();filters.push(n);return n};
  mix.setBodycam(5);
  assert.equal(stats().boots,0);
  mix.start(true);tick();
  assert.equal(shapers.length,2);
  const wet=shapers[1];
  assert.equal(wet.to.gain.value,1);
  assert(wet.curve.every(x=>Math.abs(x)<.53));
  assert(filters.some(f=>f.type==='lowpass'&&f.to===wet));
  for(let i=0;i<45;i++){
    mix.setBodycam(i%3===0?0:.4);
    assert.equal(wet.to.gain.value,i%3===0?0:.4);
  }
  assert.equal(shapers.length,2);
  mix.setBodycam(NaN);assert.equal(wet.to.gain.value,0);
  s.caption='field';tick(3);assert.equal(shots().length,0);
  mix.setBodycam(1);
  s.caption='gate';tick(3);assert.equal(shots().length,1);
  assert.equal(shots()[0].buffer.duration,.146);
  for(let i=0;i<40;i++)mix.cue('shot');
  assert.equal(active().filter(v=>v.loop).length,3);
  assert.equal(active().filter(v=>!v.loop).length,12);
  mix.dispose();
});
test('explicit Bodycam foot plants replace the distance clock but Field keeps it',()=>{
  const {mix,s,p,cast,shots}=session();
  mix.setBodycam(1);mix.start(true);
  const frame=pulse=>mix.update(1/60,p,s,cast,pulse);
  frame(false);
  for(let i=0;i<10;i++){p.z-=.05;frame(false)}
  assert.equal(shots().length,0);
  p.z-=.05;frame(true);
  assert.equal(shots().length,2);
  mix.setBodycam(0);p.z-=.05;frame(true);
  assert.equal(shots().length,2);
  for(let i=0;i<20;i++){p.z-=.05;frame(false)}
  assert.equal(shots().length,4);
  mix.dispose();
});
