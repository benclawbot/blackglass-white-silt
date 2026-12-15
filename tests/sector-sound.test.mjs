// Local PCM, mission ticks and transport cursors. No hardware or network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSoundscape} from '../dist/soundscape.js';
import {CAMPAIGN_LEVELS} from '../dist/campaign-levels.js';
import {createCampaignMission,sectorGrid} from '../dist/campaign-mission.js';

function fixture(id,{open,mono=false}={}){
  const sources=[];
  const param=()=>({value:0,setTargetAtTime(v,t,k){assert(Number.isFinite(v+t)&&k>0);this.value=v},cancelScheduledValues(){}});
  const bus=()=>({connect(to){this.out=to},disconnect(){}});
  const ctx={state:'running',currentTime:0,sampleRate:48000,destination:bus(),
    createGain:()=>({...bus(),gain:param()}),createWaveShaper:bus,
    createStereoPanner:mono?undefined:()=>({...bus(),pan:param()}),
    createBiquadFilter:()=>({...bus(),frequency:param(),Q:param()}),
    createBuffer(n,length,sampleRate){
      const pcm=Array.from({length:n},()=>new Float32Array(length));
      return {duration:length/sampleRate,sampleRate,getChannelData:i=>pcm[i]};
    },
    createBufferSource:()=>({...bus(),playbackRate:param(),
      start(time,offset=0){this.time=time;this.offset=offset;sources.push(this)},
      stop(){this.onended?.();this.ended=true}})
  };
  const sound=createSoundscape({sector:id,contextFactory:()=>ctx,open});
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

test('Cage Nine answers the lower bell twice from one position and never repeats it after a pause',()=>{
  for(const mono of [false,true]){
    const {at,s,tick,beds,cues,sound,ctx}=fixture('lift',{mono});
    at('1');const lower={...s.station,heading:0};
    at('1',.85,true);
    assert.equal(s.action,'lift');assert.equal(cues().length,1);
    const bell=cues()[0],pcm=bell.buffer.getChannelData(0),rate=bell.buffer.sampleRate;
    assert(pcm.every(v=>Number.isFinite(v)&&Math.abs(v)<1));assert.equal(pcm.at(-1),0);
    const energy=t=>{
      const start=Math.round(t*rate);
      let n=0;
      for(let i=start;i<start+.08*rate;i++)n+=pcm[i]**2;
      return n;
    };
    const first=energy(0),gap=energy(.33),last=energy(.42);
    assert(first>last&&last>gap*8&&last>energy(.92)*30);
    assert.equal(bell.time,ctx.currentTime);
    tick({...lower,x:lower.x+1});
    if(!mono)assert(bell.out.out.pan.value<-.8);
    assert.equal(beds().length,3);
    sound.stop('pause');assert(bell.ended);
    ctx.currentTime+=120;sound.start();at('1');
    assert.equal(cues().length,1);
    sound.dispose();
  }
});

test('the existing hoist motor runs only under load and brakes with the real cage countdown or boost',()=>{
  for(const boost of [false,true]){
    const {at,s,sound,beds,cues}=fixture('lift');
    sound.setBodycam(boost?1:0);
    at('1');
    const [,,motor]=beds(),rate=()=>motor.playbackRate.value,cut=()=>motor.out.frequency.value;
    const idle=rate(),low=cut();
    at('1',.85,true);assert.equal(s.remaining,40);
    assert(rate()>idle+.28&&cut()>low*1.7);
    if(boost){
      at('2',.1);assert(rate()>idle+.28);
      at('2',.7,true);assert(s.bonus);
    }else{
      at('1',38.6);assert(Math.abs(s.remaining-1.4)<1e-5);
      assert(rate()>idle+.12&&rate()<idle+.24);
      assert(cut()>low&&cut()<low*1.7);
      at('3',1.4);
    }
    assert.equal(s.remaining,0);
    assert(rate()<idle+.05);assert.equal(cut(),low);
    assert.equal(cues(.212).length,1);
    assert.equal(beds().length,3);assert.equal(beds()[2],motor);
    sound.dispose();
  }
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

test('openings shape the wind in real indoor and outdoor maps with no extra probes or loop',()=>{
  for(const id of ['relay','pumps']){
    const grid=sectorGrid(CAMPAIGN_LEVELS.find(l=>l.id===id));
    let calls=0;
    const open=(x,z)=>{calls++;return grid.walkable(...grid.cell(x,z))};
    const {s,beds,tick,sound}=fixture(id,{open});
    const p={...grid.point(5,1),heading:0};
    s.station={...p}; // no obstruction query to a distant station
    const side=()=>{
      calls=0;tick(p);assert(calls>0&&calls<=24);
      const [l,r]=beds().map(src=>src.out.out.out.pan.value);
      assert(l>=-1&&r<=1&&l<r);
      return (l+r)/2;
    };
    const gap=side();assert(gap>.3);
    calls=0;tick(p,.02);assert.equal(calls,0);
    p.heading=Math.PI;
    assert(Math.abs(side()+gap)<1e-6);
    sound.setBodycam(1);assert(Math.abs(side())<gap);
    assert.equal(beds().length,3);
    sound.dispose();
  }
});

test('symmetrical shelter leaves a centred wind bed, including when facing sideways',()=>{
  const {s,beds,tick,sound}=fixture('pumps',{open:(x,z)=>Math.abs(x)<2});
  const p={x:0,z:0,heading:0};s.station=p;
  for(const yaw of [0,1.4,-1.4,Math.PI,0]){
    p.heading=yaw;tick(p);
    const [l,r]=beds().map(src=>src.out.out.out.pan.value);
    assert(Math.abs(l+r)<1e-6);
  }
  sound.dispose();
});

test('long location cues retain their world position across a turn, recede and stop on pause',()=>{
  for(const mono of [false,true]){
    const {s,tick,cues,beds,sound}=fixture('glass',{mono});
    const p={x:0,z:0,heading:0};
    s.station={x:1.2,z:0};tick(p);s.cleared=1;tick(p);
    const source=cues(1.078)[0],gain=source.out.gain,pos=source.out.out.pan;
    const before=gain.value;
    if(!mono)assert(pos.value>.8);
    s.station.x=-30; // subsequent pointer mutation cannot move this event
    p.heading=Math.PI;tick(p);
    assert.equal(gain.value,before);
    if(!mono)assert(pos.value<-.8);
    p.x=-3;tick(p);assert(gain.value<before*.85);
    p.x=1.1;tick(p);assert(gain.value<=before);
    if(!mono)assert(Math.abs(pos.value)<.2);
    assert.equal(cues(1.078).length,1);assert.equal(beds().length,3);
    sound.stop('pause');assert(source.ended);
    sound.start();tick(p);assert.equal(cues(1.078).length,1);
    sound.dispose();
  }
});

test('every station keeps its local receipt without stacking a radio burst on top',()=>{
  for(const {id} of CAMPAIGN_LEVELS){
    const {sound,s,tick,cues}=fixture(id);
    const p={x:0,z:6,heading:0};
    sound.setBodycam(1);
    s.station={x:1.1,z:6};s.caption='Brief';tick(p);
    assert.equal(cues(.146).length,1);
    for(let n=0;n<16;n++)tick(p);
    const prior=cues().length;
    s.caption='Done';s.cleared++;tick(p);
    assert.equal(cues().length,prior+1,id);
    assert.notEqual(cues().at(-1).buffer.duration,.146);
    for(let n=0;n<5;n++)tick(p);
    assert.equal(cues(.146).length,1);
    sound.dispose();
  }
});

test('a timed cue beats an ambient accent on the same frame; only the accent may wait',()=>{
  const {sound,tick,s,cues,beds}=fixture('turbine');
  const p={x:0,z:6,heading:0};
  s.action='pulse';s.windowOpen=false;
  for(let i=0;i<13;i++)tick(p,.25);
  assert.equal(cues().length,0);
  s.windowOpen=true;tick(p);
  assert.equal(cues().length,1);assert.equal(cues()[0].buffer.duration,.212);
  tick(p,.22);assert.equal(cues().length,1);
  tick(p,.12);assert.equal(cues().length,2);
  assert.notEqual(cues()[1].buffer.duration,.212);
  assert.equal(beds().length,3);
  sound.dispose();
});

test('a pump remains where it was heard while the HUD changes rooms, then hands off below the dip',()=>{
  const grid=sectorGrid(CAMPAIGN_LEVELS.find(level=>level.id==='pumps'));
  const one=grid.locate('1'),two=grid.locate('2');
  const open=(x,z)=>grid.walkable(...grid.cell(x,z));
  for(const mic of [0,1]){
    const {sound,s,beds,tick,ctx}=fixture('pumps',{open});
    const p={x:one.x-1.15,z:one.z,heading:0};
    sound.setBodycam(mic);
    s.station={...one};tick(p);
    const motor=()=>beds()[2],side=()=>motor().out.out.out.pan.value;
    const first=side();assert(first>.45);
    Object.assign(s.station,two);s.cleared++;
    for(let i=0;i<9;i++){tick(p);assert.equal(side(),first)}
    sound.stop('pause');ctx.currentTime+=180;sound.start();tick(p);
    assert.equal(side(),first);
    p.heading=Math.PI;tick(p);assert(Math.abs(side()+first)<1e-6);
    p.heading=0;p.x=one.x-6.75;tick(p);assert(side()>0);
    const calls=[];
    for(const param of [motor().out.out.gain,motor().out.out.out.pan]){
      param.setTargetAtTime=function(v,t,k){this.value=v;calls.push({v,t,k})};
    }
    p.x=one.x-6.9;tick(p);
    const [dip,rise,turn]=calls;
    assert.equal(dip.v,0);assert(rise.v>0);assert(turn.v<0);
    assert(dip.t+2*dip.k<turn.t&&turn.t+3*turn.k<rise.t);
    assert(rise.t<dip.t+.082);
    const after=motor();
    p.x=one.x-6.75;tick(p);
    assert(side()<0);assert.equal(motor(),after);
    assert.equal(calls.filter(c=>c.v===0).length,1);
    assert.equal(beds().length,3);
    sound.dispose();
  }
});

test('long shifts still receive on-time local signals and retain all three loop cursors',()=>{
  const {tick,s,sound,cues,beds,ctx}=fixture('kilns');
  s.action='heat';s.progress=0;
  const p={x:0,z:6,heading:0};
  for(let i=0;i<7200;i++){
    if(i%1200===0)sound.setBodycam((i/1200)%2);
    tick(p,.25);
  }
  const before=cues(.212).length,initial=beds();
  s.progress=.5;tick(p);
  assert.equal(cues(.212).length,before+1);
  assert.equal(cues(.212).at(-1).time,ctx.currentTime);
  assert.deepEqual(beds(),initial);
  sound.stop('pause');ctx.currentTime+=60;sound.start();tick(p);
  assert.equal(cues(.212).length,before+1);
  for(const [i,src] of beds().entries()){
    assert.equal(src.buffer,initial[i].buffer);
    assert(src.offset>=src.loopStart&&src.offset<src.buffer.duration);
  }
  sound.dispose();
});

test('timed windows gently clear the loudest beds, leave direct sound alone and cancel on pause',()=>{
  for(const mic of [0,1]){
    const amounts={};
    for(const id of ['turbine','kilns','lift']){
      const {at,sound,beds,cues,ctx}=fixture(id);
      sound.setBodycam(mic);
      if(id==='turbine')at('1',1.625);
      if(id==='kilns')at('1',1.38,true);
      if(id==='lift'){at('1',1,true);at('1',39.98)}
      const original=beds(),bus=original[0].out.out.out.out.gain,events=[];
      bus.setTargetAtTime=(v,t,k)=>events.push({v,t,k});
      bus.cancelScheduledValues=t=>{while(events.at(-1)?.t>=t)events.pop()};
      at('1',.04,id==='kilns');
      const tones=cues(.212);assert.equal(tones.length,1);
      const source=tones[0];
      assert.equal(source.time,ctx.currentTime);
      assert.equal(source.out.gain.value,id==='lift'?.155:.159);
      assert.equal(events.length,2);
      const [soft,restore]=events;
      assert(soft.v>=.37&&soft.v<1&&soft.k>0&&soft.k<.02);
      assert.equal(soft.t,source.time);
      assert.equal(restore.v,1);assert(restore.k>.08);
      const end=(restore.t-soft.t)*source.playbackRate.value;
      assert(end>.1&&end<.2);
      amounts[id]=soft.v;
      if(id==='turbine'){
        at('1',.85);at('1',1.65);
        assert.equal(cues(.212).length,2);
        assert.equal(events.length,4);
      }
      assert.deepEqual(beds(),original);
      sound.setBodycam(0);sound.stop('pause');
      assert(events.every(ev=>ev.t<=ctx.currentTime));
      assert.equal(events.at(-1).v,1);
      ctx.currentTime+=75;sound.start();at('1',.01);
      assert.equal(cues(.212).length,id==='turbine'?2:1);
      sound.dispose();
    }
    assert(amounts.turbine<amounts.kilns&&amounts.kilns<amounts.lift);
  }
});

test('air accents and centred replies stay at their machine after the HUD selects another room',()=>{
  for(const mono of [false,true]){
    const {sound,at,tick,cues,beds,s}=fixture('pumps',{mono});
    at('1',.1);
    const pump={...s.station,heading:0};
    at('1',.9,true);
    assert.equal(s.stationId,'2');
    const receipt=cues(.89)[0],gain=receipt.out.gain.value;
    if(!mono)assert.equal(receipt.out.out.pan.value,0);
    tick({...pump,x:pump.x+1.1});
    if(!mono)assert(receipt.out.out.pan.value<-.8);
    assert(receipt.out.gain.value<gain);
    for(let i=0;i<13;i++)at('1',.25);
    const drips=cues(.8);
    assert.equal(drips.length,1);
    const drip=drips[0],volume=drip.out.gain.value;
    if(!mono)assert.equal(drip.out.out.pan.value,0);
    tick({...pump,x:pump.x-1.1});
    assert(drip.out.gain.value<volume);
    if(!mono){
      assert(drip.out.out.pan.value>.8);
      assert(beds()[2].out.out.out.pan.value>.6);
    }
    assert.equal(beds().length,3);
    sound.dispose();
  }
});
