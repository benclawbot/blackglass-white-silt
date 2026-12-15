// WHITE SILT / The wash, heard from inside the suit.
// One small local bank avoids codec delays, network fetching and loop padding.
// Credits for the location recordings are in assets/sfx/CREDITS.txt.
// Audio isn't a dependency of the first drawable frame. In the browser,
// warm the optional bank alongside terrain only for an unmuted title. The
// headless renderer has no loading screen and needs deterministic frame zero.
let clips,loadingBank,bankAttempts=0;
function warmBank(){
  if(!loadingBank){
    // Browsers may cache an unsuccessful module request. Give the next
    // deliberate attempt one fresh URL, never a new fetch on every input.
    const pending=bankAttempts++ ? import('./assets/sfx/bank.js?retry=1') : import('./assets/sfx/bank.js');
    loadingBank=pending.then(bank=>{clips=bank.clips;return !!clips;},()=>false);
  }
  return loadingBank;
}
if(typeof document==='undefined')await warmBank();

const clamp=(x,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x));
const STEPS=[7,8,9,10,11,12,13,14,16,17,19,21,23,25,28,31,34,37,41,45,50,55,60,66,73,80,88,97,107,118,130,143,157,173,190,209,230,253,279,307,337,371,408,449,494,544,598,658,724,796,876,963,1060,1166,1282,1411,1552,1707,1878,2066,2272,2499,2749,3024,3327,3660,4026,4428,4871,5358,5894,6484,7132,7845,8630,9493,10442,11487,12635,13899,15289,16818,18500,20350,22385,24623,27086,29794,32767];
const INDEX_SHIFT=[-1,-1,-1,-1,2,4,6,8];
const MAX_ONESHOTS=12;
const relay={x:-2.2,z:-14}, breaker={x:3.9,z:-40}, lift={x:0,z:-71};
// Same hot plenum as the furnace light in cinema.js, NOT the breaker.
const heater={x:5.38,z:-38.44};
function smooth(a,b,x){
  const u=clamp((x-a)/(b-a));
  return u*u*(3-2*u);
}
// The long wall opens onto the wash. The two concrete end caps start at
// x=3.4, z=-40±3.04. Fade around a corner rather than gating at a boundary.
function blockedByEnd({x,z}){
  if(Math.abs(z+40)<2.92)return 0;
  const wall=-40+Math.sign(z+40)*3.04;
  const along=clamp((wall-heater.z)/(z-heater.z));
  const atWall=heater.x+(x-heater.x)*along;
  return smooth(2.92,3.65,Math.abs(z+40))*smooth(2.65,4.1,atWall);
}
// Reuse the level's 2D footprint, not a scene raycaster or a second map.
// The source can sit ON a wall, so leave a small margin at each end.
// Limit probes even for a distant landmark on the other side of a sector.
function obstruction(open,p,q,d){
  if(!open||!(d>.7))return 0;
  const span=d-.6,steps=Math.min(64,Math.ceil(span/.36));
  const length=span/steps;
  let thickness=0;
  for(let i=0;i<steps;i++){
    const f=(.3+(i+.5)*length)/d;
    if(!open(p.x+(q.x-p.x)*f,p.z+(q.z-p.z)*f)){
      thickness+=length;
      if(thickness>=2.4)return 1;
    }
  }
  return thickness>0?.5+.5*smooth(.1,2.4,thickness):0;
}
const spokes=[[1,0],[-1,0],[0,1],[0,-1],[.707,.707],[-.707,.707],[.707,-.707],[-.707,-.707]];
// Sum the same eight probes two ways: nearby walls shorten the return,
// and their opposite vector points toward a gap. Project it onto the
// listener's right axis. Equal walls cancel even in a narrow corridor.
function enclosure(open,p,roof,room){
  room.opening=0;
  if(!open)return roof;
  let walls=0,shelterX=0,shelterZ=0;
  for(let i=0;i<spokes.length;i++){
    const x=spokes[i][0],z=spokes[i][1];
    let wall=0;
    if(!open(p.x+1.25*x,p.z+1.25*z))wall=1;
    else if(!open(p.x+2.85*x,p.z+2.85*z))wall=.76;
    else if(!open(p.x+5.4*x,p.z+5.4*z))wall=.36;
    walls+=wall;shelterX+=x*wall;shelterZ+=z*wall;
  }
  const yaw=p.heading||0;
  room.opening=clamp(.19*(shelterZ*Math.sin(yaw)-shelterX*Math.cos(yaw)),-.42,.42);
  return clamp(.83*roof+(.93-.6*roof)*walls/spokes.length);
}
const falloff=d=>1/(1+.075*d+.003*d*d);
function bearingPan(dx,dz,yaw,range=Math.hypot(dx,dz)){
  return .94*(dx*Math.cos(yaw)-dz*Math.sin(yaw))/Math.max(.75,range);
}
function decodePCM(data,out){
  let sample=0,k=16;
  for(let i=0;i<out.length;i++){
    const bits=(data.charCodeAt(i>>1)>>(4*(i&1)))&15;
    const step=STEPS[k];
    const diff=(step>>3)+(bits&4?step:0)+(bits&2?step>>1:0)+(bits&1?step>>2:0);
    sample=clamp(sample+(bits&8?-diff:diff),-32768,32767);
    k=clamp(k+INDEX_SHIFT[bits&7],0,88);
    out[i]=sample/32768;
  }
  return out;
}

// Neither field recording ends on the sample it starts with. Blend the last
// ~80 ms towards the *intro*, then loop into the untouched next sample. Only
// the first play includes that intro. A complementary fade cannot add gain.
function joinLoop(pcm,rate){
  let n=Math.round(.08*rate);
  for(let i=n-128,end=n+128;i<=end;i++){
    if(Math.abs(pcm[i]-pcm[i-1])<Math.abs(pcm[n]-pcm[n-1]))n=i;
  }
  for(let i=0;i<n;i++){
    const j=pcm.length-n+i;
    pcm[j]+=(pcm[i]-pcm[j])*smooth(0,n-1,i);
  }
  return n/rate;
}

// Bake three layers together once per local arc variant. One foreground voice
// per event leaves the remaining slots for dialogue-free cues and movement.
// The fourth layer (a position-dependent return) stays live on the two sends.
function stampArc(out,rate,action,index){
  const latch=Math.round(rate*(.044+.011*index));
  const attack=Math.round(rate*.022),end=Math.round(rate*.19);
  let slow=0,peak=0,energy=0;
  for(let i=0;i<out.length;i++){
    const raw=out[i],t=i/rate;
    slow+=(raw-slow)*.29;
    const transient=i<attack?(raw-slow)*.32*(1-i/attack):0;
    const j=i-latch;
    const snap=j>=0&&j<action.length?action[j]*(.34+.026*index):0;
    // A short downward chord; the upper partial carries on small speakers.
    let weight=0;
    if(i<end){
      const a=2*Math.PI*t*(102+4*index-124*t);
      weight=(Math.sin(a)+.48*Math.sin(a*2.01))*.26*Math.exp(-t*23)*Math.min(1,t*320,1-i/end);
    }
    out[i]=.86*raw+transient+snap+weight;
    peak=Math.max(peak,Math.abs(out[i]));energy+=out[i]*out[i];
  }
  const gain=Math.min(.88/Math.max(peak,.01),.121/Math.sqrt(Math.max(energy/out.length,.0001)));
  for(let i=0;i<out.length;i++)out[i]*=gain;
}
// A short hard-walled reflection vs a spacious, darker double return off
// the quarry. Both are shared across voices, never rebuilt by a shot.
function impulse(ctx,small){
  const sr=ctx.sampleRate;
  const b=ctx.createBuffer(2,Math.round((small?.182:.612)*sr),sr);
  let seed=small?8723:8341;
  for(let ch=0;ch<2;ch++){
    const d=b.getChannelData(ch);
    let lp=0,rms=0;
    const onset=Math.round((small?.009:.053)*sr);
    for(let i=onset;i<d.length;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      lp+=(seed/2147483648-1-lp)*(small?.44:.25);
      const t=(i-onset)/sr;
      const a=lp*Math.exp(-t/(small?.04:.134))*Math.min(1,t*100);
      d[i]=a;rms+=a*a;
    }
    const scale=(small?.50:.39)/Math.sqrt(rms);
    for(let i=onset;i<d.length;i++)d[i]*=scale;
    for(const [ms,g] of (small?[[8,.35],[17,-.26],[31,.20]]:[[68,.27],[114,-.15],[167,.095]]))
      d[Math.round((ms+ch*(small?2.9:9.8))*.001*sr)]+=g;
  }
  return b;
}

function surface({x,z}){
  if((x>2.1&&Math.abs(z+40)<3.12)||(z<-70.3&&Math.abs(x)<2.12))return 'floor';
  // Follow the bent tyre ruts in world.js and the melt pool in water.js.
  const rut=Math.abs(x-.39*Math.sin(z*.18)-.19*Math.cos(z*.26));
  if(Math.abs(rut-.86)<.296||((x+1.55)/.55)**2+((z-1.05)/.87)**2<1)return 'slush';
  if(rut>1.68||Math.cos(z*.83+x*1.6)+Math.sin(z*.29)>.85)return 'frost';
  return 'rock';
}
// Mix snapshots for the authored locations. The same local sample bank and
// three voices stay resident; rooms change width, timbre and landmarks.
const sectorMix={
  relay:{damp:.02,motor:.00,rate:.68,cut:850,floor:'frost',air:1.26,accents:['squelch','strain','wire'],reply:'relay',pitch:1.04},
  pumps:{damp:.74,motor:.089,rate:.68,cut:1200,floor:'slush',air:.59,accents:['drip','spray0','hiss'],reply:'prime',pitch:.96},
  kilns:{damp:.38,motor:.095,rate:.56,cut:1720,floor:'rock',air:.69,accents:['hiss','strain','clatter'],reply:'hiss',pitch:1.11},
  glass:{damp:.81,motor:.007,rate:1.19,cut:4300,floor:'floor',air:.66,accents:['wire','drip','clatter'],reply:'online',pitch:1.21},
  freight:{damp:.17,motor:.025,rate:.77,cut:2150,floor:'floor',air:1.00,accents:['clatter','strain','lever'],reply:'clatter',pitch:.93},
  turbine:{damp:.01,motor:.12,rate:.82,cut:1660,floor:'rock',air:1.19,accents:['strain','hiss','wire'],reply:'online',pitch:.87},
  reservoir:{damp:.066,motor:.006,rate:.49,cut:390,floor:'frost',air:1.36,accents:['ice','strain','spray1'],reply:'relay',pitch:.88},
  archive:{damp:.91,motor:.016,rate:.97,cut:1900,floor:'floor',air:.40,accents:['lever','cloth2','squelch'],reply:'lever',pitch:1.09},
  lift:{damp:.93,motor:.108,rate:.43,cut:720,floor:'floor',air:.46,accents:['strain','clatter','hiss'],reply:'prime',pitch:.79},
  beacon:{damp:.027,motor:.013,rate:1.05,cut:1300,floor:'slush',air:1.51,accents:['squelch','wire','ice'],reply:'relay',pitch:1.19}
};
// Resonances missing from the small location bank. Each partial is
// [delay, initial Hz, Hz/second, level, decay]. Bake on first use only.
const resonance={
  bell:[[0,426,-2,.31,5],[0,432,-3,.11,6],[.002,718,-7,.14,9],
        [.001,1148,-4,.11,7],[0,1883,-29,.12,19],[0,3128,-72,.14,57]],
  drip:[[0,583,2810,.55,31],[.018,935,1875,.18,36],[.173,773,3030,.37,33],[.49,539,2860,.19,29]],
  wire:[[0,1091,0,.35,6],[0,1095,0,.17,5],[.012,2217,-4,.19,13],[.071,763,-3,.21,6]],
  ice:[[0,238,-320,.31,7],[.01,570,-701,.38,9],[.075,957,-1240,.27,11],[.22,370,-355,.21,12]]
};
function createGraph(ctx,initialStrength){
  let strength=0,mic=null;
  const buffer=new Map(),joins=new Map();
  let action=null;
  function actionLayer(){
    if(!action){
      const raw=atob(clips.click[1]);
      action=decodePCM(raw,new Float32Array(raw.length*2));
    }
    return action;
  }
  function audio(key){
    if(buffer.has(key))return buffer.get(key);
    if(resonance[key]){
      // Cage Nine promises two answering rings. Bake the softer return
      // into the same mono voice, so it cannot wander or fire after pause.
      const rate=12000,repeat=key==='bell'?rate*.42:0,length=rate*.8;
      const b=ctx.createBuffer(1,length+repeat,rate),d=b.getChannelData(0);
      for(const [delay,hz,sweep,level,decay] of resonance[key]){
        for(let i=Math.round(delay*rate);i<length;i++){
          const t=i/rate-delay,fade=Math.min(1,t*300,(length-1-i)/360);
          d[i]+=level*Math.sin(2*Math.PI*t*(hz+.5*sweep*t))*Math.exp(-decay*t)*fade;
        }
      }
      if(repeat)for(let i=length-1;i>=0;i--)d[i+repeat]+=.89*d[i];
      buffer.set(key,b);return b;
    }
    if(key==='signal'){
      // Two ceramic notes in one short mono buffer. Clearly pitched on phone
      // speakers and distinct from the dull clicks during a hold.
      const rate=24000,b=ctx.createBuffer(1,Math.round(rate*.212),rate),d=b.getChannelData(0);
      for(let i=0;i<d.length;i++){
        const t=i/rate,first=t<.083,dt=first?t:t-.083,phase=2*Math.PI*dt*(first?660:990);
        const tail=first?.083-t:.212-t;
        d[i]=(.66*Math.sin(phase)+.17*Math.sin(phase*2.026))*Math.exp(-21*dt)*Math.min(1,dt*230,tail*140);
      }
      buffer.set(key,b);return b;
    }
    if(key==='squelch'){
      // A radio gate closing on a short burst of band-limited static.
      // Bake once; this is a normal, low-priority voice, not a fourth loop.
      const rate=clips.click[0],snap=actionLayer();
      const b=ctx.createBuffer(1,Math.round(.146*rate),rate),d=b.getChannelData(0);
      let seed=7351,low=0,high=0;
      for(let i=0;i<d.length;i++){
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        high+=.56*(seed/2147483648-1-high);
        low+=.18*(high-low);
        const t=i/rate,gate=Math.min(1,t*400,Math.max(0,(.105-t)*100));
        const snapAt=i-Math.round(.084*rate);
        const click=snapAt>=0&&snapAt<snap.length?snap[snapAt]:0;
        d[i]=((high-low)*gate+.56*click)*Math.min(1,(d.length-i-1)/120);
      }
      buffer.set(key,b);return b;
    }
    const [rate,code]=clips[key];
    if(key==='click'){
      const layer=actionLayer(),b=ctx.createBuffer(1,layer.length,rate);
      b.getChannelData(0).set(layer);buffer.set(key,b);return b;
    }
    const data=atob(code),b=ctx.createBuffer(1,data.length*2,rate);
    const pcm=decodePCM(data,b.getChannelData(0));
    if(key==='drift'||key==='fan')joins.set(key,joinLoop(pcm,rate));
    if(key.startsWith('arc'))stampArc(pcm,rate,actionLayer(),Number(key.slice(3)));
    buffer.set(key,b);
    return b;
  }
  const now=()=>ctx.currentTime;
  function volume(value,to){
    const node=ctx.createGain();node.gain.value=value;
    if(to)node.connect(to);
    return node;
  }
  function pan(x){
    if(!ctx.createStereoPanner)return volume(1);
    const node=ctx.createStereoPanner();node.pan.value=x;return node;
  }
  const main=volume(0,ctx.destination);
  // Linear below the knee; a bounded ceiling even on simultaneous events.
  const ceiling=ctx.createWaveShaper(),curve=new Float32Array(2049);
  for(let i=0;i<curve.length;i++){
    const x=i/1024-1,mag=Math.abs(x);
    curve[i]=Math.sign(x)*(mag<.56?mag:.56+.30*Math.tanh((mag-.56)/.30));
  }
  ceiling.curve=curve;ceiling.connect(main);
  // All dry voices and both environment returns share one simulated chest
  // microphone. Field starts on the original path at unity; no mic DSP is
  // allocated until first use. The safety ceiling remains after the blend.
  const sum=volume(1),dry=volume(1,ceiling);
  sum.connect(dry);
  // Keep a direct path for orientation and accessibility. In critical
  // condition only, soften transients without muting their direction.
  const direct=volume(1,sum),fx=volume(1,direct),ambience=volume(1,sum);
  let fatigue=0,hush,bedLevel=0,signalUntil=0;
  function condition(hp){
    const amount=smooth(.35,.08,hp);
    if(amount===fatigue)return;
    if(!hush){
      const low=ctx.createBiquadFilter();
      low.type='lowpass';low.frequency.value=1130;low.Q.value=-2;
      hush=volume(0,sum);
      fx.connect(low);low.connect(hush);
    }
    // Crossfade only the direct effects path. Keep early reflections and
    // ambience separate; never magnify the peak to announce low health.
    fatigue=amount;
    gainTo(direct.gain,1-.68*amount,.075);
    gainTo(hush.gain,.63*amount,.075);
  }
  function setBodycam(amount){
    if(strength===amount)return;
    if(!mic){
      const low=ctx.createBiquadFilter(),sat=ctx.createWaveShaper();
      low.type='lowpass';low.frequency.value=4300;low.Q.value=-2.5;
      const response=new Float32Array(1025);
      for(let i=0;i<response.length;i++)response[i]=.52*Math.tanh(2.34*(i/512-1));
      sat.curve=response;
      mic=volume(0,ceiling);
      sum.connect(low);low.connect(sat);sat.connect(mic);
    }
    strength=amount;
    gainTo(dry.gain,1-strength,.017);gainTo(mic.gain,strength,.017);
    if(!strength&&now()>=signalUntil){
      ambience.gain.cancelScheduledValues(now());
      gainTo(ambience.gain,1,.023);
    }
  }
  function clearBed(duration,depth){
    // Keep both notes clear of wind and machinery, even on Field.
    // The current bed gains are already known. Don't boost the bell,
    // pump a quiet room, or run an analyser just to read those gains.
    const amount=depth*smooth(.005,.14,bedLevel);
    if(amount<.025)return;
    const at=now(),gain=ambience.gain;
    signalUntil=at+duration;
    gain.cancelScheduledValues(at);
    gain.setTargetAtTime(1-amount,at,.005);
    gain.setTargetAtTime(1,signalUntil,.108);
  }
  function signal(level,speed){
    if(clip('signal',level,0,speed,4))clearBed(.14/speed,.62);
  }
  function transient(){
    if(!strength||now()<signalUntil)return;
    const at=now(),gain=ambience.gain;
    // Fast attack and slower microphone gain recovery. Replace pending
    // releases on repeated transients instead of stacking timers.
    gain.cancelScheduledValues(at);
    gain.setTargetAtTime(1-.51*strength,at,.005);
    gain.setTargetAtTime(1,at+.046,.105);
  }
  // On a phone the audio clock can stop for minutes without advancing a
  // sample. Stopping the sources doesn't erase sound still inside either
  // convolver. Keep a light gate after each one, on that same audio clock.
  const returns=[];
  function send(small){
    const level=volume(small?0:.28);
    if(ctx.createConvolver){
      const ir=ctx.createConvolver();ir.normalize=false;ir.buffer=impulse(ctx,small);
      const gate=volume(1,sum);
      fx.connect(level);level.connect(ir);ir.connect(gate);
      returns.push({gain:gate.gain,length:ir.buffer.duration});
    }
    return level;
  }
  const yard=send(false),room=send(true),voices=new Set(),loops=[];
  // Diffuse, low-mid return from the metal enclosure. Reuse the short room
  // impulse and a single resonator for the life of the graph, even on resume.
  const body=ctx.createConvolver?ctx.createBiquadFilter():null;
  if(body){
    body.type='bandpass';body.frequency.value=209;body.Q.value=.82;
    body.connect(room);
  }
  function gainTo(param,target,time=.056){
    param.setTargetAtTime(target,now(),time);
  }
  function silence(node){
    const time=now();
    node.gain.cancelScheduledValues(time);
    node.gain.setTargetAtTime(0,time,.005);
  }
  function retire(rec,hard=false){
    const time=now();
    // A delayed or frozen voice must never begin after a resume. Fade only
    // sounds already playing; otherwise a whole stolen batch could leak out.
    if(hard||rec.at>=time){
      rec.vol.gain.cancelScheduledValues(time);
      rec.vol.gain.value=0;
      rec.src.stop(time);
    }else{
      silence(rec.vol);rec.src.stop(time+.021);
    }
    voices.delete(rec);
  }
  function clip(key,level,panAt=0,speed=1,priority=1,delay=0,lowpass=0,endPan=null,blocked=0,origin=null,range=0){
    const time=now();
    if(level<.003)return;
    if(voices.size>=MAX_ONESHOTS){
      let oldest;
      for(const v of voices){
        if(!oldest||v.priority<oldest.priority)oldest=v;
      }
      if(oldest.priority>priority||(oldest.priority===priority&&oldest.at===time))return;
      retire(oldest);
    }
    const width=1-.36*strength;
    panAt*=width;
    if(endPan!=null)endPan*=width;
    const src=ctx.createBufferSource(),vol=volume(level),pos=pan(panAt);
    src.buffer=audio(key);src.playbackRate.value=speed;
    const at=time+delay;
    let filter;
    if(lowpass>0){
      filter=ctx.createBiquadFilter();filter.type='lowpass';
      filter.frequency.value=lowpass;filter.Q.value=-2;
      src.connect(filter);filter.connect(vol);
    }else src.connect(vol);
    vol.connect(pos);pos.connect(fx);
    // A muffled source has a less localised tail. Feed the filtered mono
    // signal to the existing room/yard sends; no new voice or convolver.
    let wash;
    if(blocked>0&&ctx.createConvolver){
      wash=volume(1.55*blocked);
      vol.connect(wash);wash.connect(yard);wash.connect(room);
    }
    if(pos.pan&&endPan!=null){
      pos.pan.setValueAtTime(panAt,at);
      pos.pan.linearRampToValueAtTime(endPan,at+.165);
    }
    const rec={src,vol,priority,at};voices.add(rec);
    // Keep extended location sounds in the room, not in the listener's
    // headphones. Copy the event position: task markers change on pickup.
    // UI taps, centred acknowledgements and short transients stay untouched.
    if(origin&&src.buffer.duration/speed>=.6){
      rec.place={x:origin.x,z:origin.z,pan:pos.pan,width:1-.57*blocked,
        ceiling:level,base:level/falloff(range)};
    }
    src.onended=()=>{
      voices.delete(rec);src.disconnect();filter?.disconnect();vol.disconnect();pos.disconnect();wash?.disconnect();
    };
    src.start(at);
    if(key==='bell')clearBed(.54,.41);
    return true;
  }
  function orient(p){
    // Use the existing voice set and ambience clock. No additional room
    // probes, filters, nodes or per-frame scene queries for a moving sound.
    for(const v of voices){
      const a=v.place;
      if(!a)continue;
      const x=a.x-p.x,z=a.z-p.z,d=Math.hypot(x,z),yaw=p.heading||0;
      if(a.pan)gainTo(a.pan,bearingPan(x,z,yaw,d)*a.width*(1-.36*strength),.038);
      gainTo(v.vol.gain,Math.min(a.ceiling,a.base*falloff(d)),.067);
    }
  }
  // Accumulate buffer time, not page time. Track the fan's exponential rate
  // changes at the existing low-frequency ambience tick. Pause, mute and
  // interrupted devices freeze these cursors without keeping sources alive.
  const cursors=[],motorTau=.23;
  function advance(cursor,at){
    const dt=Math.max(0,at-cursor.at),delta=cursor.speed-cursor.target;
    const decay=Math.exp(-dt/motorTau);
    cursor.offset+=cursor.target*dt+delta*motorTau*(1-decay);
    cursor.speed=cursor.target+delta*decay;cursor.at=at;
  }
  function loop(key,speed,panAt,offset,sendTo=null){
    const src=ctx.createBufferSource(),vol=volume(0),pos=pan(panAt),tone=ctx.createBiquadFilter();
    tone.type='lowpass';tone.frequency.value=3500;tone.Q.value=-2;
    src.buffer=audio(key);src.loop=true;src.loopStart=joins.get(key);
    const cursor=(cursors[loops.length]??={speed,target:speed,offset});
    const end=src.buffer.duration;
    if(cursor.offset>=end)cursor.offset=src.loopStart+(cursor.offset-end)%(end-src.loopStart);
    src.playbackRate.value=cursor.speed;
    src.connect(tone);tone.connect(vol);vol.connect(pos);pos.connect(ambience);
    if(sendTo)vol.connect(sendTo);
    src.onended=()=>{src.disconnect();tone.disconnect();vol.disconnect();pos.disconnect()};
    cursor.at=now();
    src.start(cursor.at,cursor.offset);
    if(cursor.target!==cursor.speed)gainTo(src.playbackRate,cursor.target,motorTau);
    loops.push({src,vol,pos,tone,cursor});
  }
  let freshBeds=false;
  function start(){
    if(loops.length)return;
    freshBeds=true;
    loop('drift',.961,-.69,0);loop('drift',1.036,.69,5.7);
    loop('fan',.91,0,0,body);
  }
  let fadeEnd=0;
  function stop(hard=false,reset=false){
    const ringing=loops.length||voices.size;
    for(const v of voices)retire(v,hard);
    const at=now();
    if(ringing){
      fadeEnd=at+(hard?0:.026);
      if(strength||signalUntil){
        signalUntil=0;
        ambience.gain.cancelScheduledValues(at);
        gainTo(ambience.gain,1,.018);
      }
      // Only the wet paths wait for the old signal to drain. Dry cues
      // and ambient sound are immediately available on a fresh gesture.
      for(const {gain,length} of returns){
        gain.cancelScheduledValues(at);
        if(hard&&gain.setValueAtTime)gain.setValueAtTime(0,at);
        else gain.setTargetAtTime(0,at,.003);
        gain.setTargetAtTime(1,fadeEnd+length+.01,.028);
      }
    }
    for(const L of loops){advance(L.cursor,at);silence(L.vol);L.src.stop(at+(hard?0:.026))}
    loops.length=0;
    if(reset)cursors.length=0;
    condition(1);
  }
  function placeBed(param,value,time){
    // New nodes start silent. Seed their real bearing and colour before
    // fading in; a resumed room must not swing in from a default pose.
    if(!freshBeds)gainTo(param,value,time);
    else if(param.setValueAtTime)param.setValueAtTime(value,now());
    else param.value=value;
  }
  function beds(t,indoors,generator,pitch,bearing,opening,cutoff,wind=1,drive=0,handoff=false){
    if(!loops.length)return;
    const [l,r,m]=loops;
    // Roll off the top octave first. Outside the wind is wide; under the
    // roof its remaining presence comes from the open side of the bay.
    const front=.5+.27*Math.sin(t*.71+.56*Math.sin(t*.33))+.23*Math.cos(t*1.18);
    const sweep=.13*Math.sin(t*.91)+.061*Math.cos(t*1.89);
    // Leave air between movement accents; wind rises with exertion, rather
    // than filling the quiet moments at a constant elevated level.
    const gust=1+strength*(-.21+drive*(.81+.19*Math.sin(t*7.23)));
    const wet=(1-.75*indoors)*(.78+.36*front)*wind*gust;
    const tone=(.82+.31*front)*Math.pow(.117,indoors);
    bedLevel=generator+.070*wet;
    gainTo(l.vol.gain,.072*wet*(1+sweep)*(1-.5*Math.max(0,opening)),.135);
    gainTo(r.vol.gain,.068*wet*(1-sweep)*(1+.5*Math.min(0,opening)),.16);
    placeBed(l.tone.frequency,5620*tone,.10);placeBed(r.tone.frequency,5090*tone,.10);
    if(l.pos.pan){
      const width=(.69-.415*indoors)*(1-.46*strength);
      const side=clamp(opening*(1-.26*strength),width-1,1-width);
      placeBed(l.pos.pan,side-width,.108);placeBed(r.pos.pan,side+width,.108);
    }
    // A new location is not a moving machine. Change the bearing in a
    // short dip rather than sweeping the audible motor across both ears.
    if(handoff&&!freshBeds){
      const at=now();
      m.vol.gain.setTargetAtTime(0,at,.014);
      m.vol.gain.setTargetAtTime(generator,at+.072,.131);
    }else gainTo(m.vol.gain,generator,.131);
    advance(m.cursor,now());m.cursor.target=pitch;
    gainTo(m.src.playbackRate,pitch,motorTau);
    placeBed(m.tone.frequency,cutoff,.096);
    if(m.pos.pan){
      const side=bearing*(1-.36*strength);
      if(handoff&&!freshBeds)m.pos.pan.setTargetAtTime(side,now()+.032,.012);
      else placeBed(m.pos.pan,side,.108);
    }
    freshBeds=false;
    gainTo(yard.gain,.29-indoors*.251,.088);gainTo(room.gain,.47*indoors,.076);
  }
  function audible(active){
    const at=now(),gain=main.gain;
    gain.cancelScheduledValues(at);
    if(active){
      // Retrying during a terminal cue can land mid-wave. Fade down
      // inside the existing stop window instead of chopping that sample.
      // A frozen clock has no live tail and must start at zero.
      if(fadeEnd>at)gain.setTargetAtTime(0,at,.002);
      else if(gain.setValueAtTime)gain.setValueAtTime(0,at);
      gain.setTargetAtTime(.94,Math.max(at,fadeEnd),.015);
    }else gain.setTargetAtTime(0,at,.008);
  }
  setBodycam(initialStrength);
  return {clip,start,stop,beds,orient,audible,setBodycam,transient,condition,signal};
}

export function createSoundscape({muted=false,contextFactory=null,sector=null,open=null,onStatus=null}={}){
  const mix=Object.hasOwn(sectorMix,sector)?sectorMix[sector]:null;
  const room={opening:0};
  let ctx,graph,active=false,playing=false,disposed=false,hidden=false;
  let localMotor=null,prev=null,actors=new Map(),nextStep=.36,foot=-1,lastSpeed=0,sinceTick=0;
  let nextAir=3.3,effort=0,breath=0,elapsed=0,listener={x:0,z:6,heading:0};
  let nextTurn=0,fabricCooldown=0,lastPass=0;
  let micStrength=0,nextRadio=0,nextPose=0,nextTick=0,lastAccent=-1;
  function setBodycam(amount=0){
    micStrength=Number.isFinite(amount)?clamp(amount):0;
    graph?.setBodycam(micStrength);
  }
  const variants=new Map();
  const doc=globalThis.document;
  let observer=false,lastStatus,waiting=false,bankFailed=false,pendingResume=0,resumeSince=0;
  if(!muted&&!clips)prepareBank();
  function prepareBank(){
    if(waiting||clips||disposed)return;
    if(bankFailed&&bankAttempts<2)loadingBank=null;
    if(bankFailed&&bankAttempts>=2)return;
    waiting=true;
    warmBank().then(ok=>{
      waiting=false;bankFailed=!ok;
      if(disposed)return;
      if(ok&&wanted()&&running())activate();
      report();
    });
  }
  function choose(kind,n=3){
    let v=Math.floor(Math.random()*n);
    if(variants.get(kind)===v)v=(v+1+Math.floor(Math.random()*(n-1)))%n;
    variants.set(kind,v);
    return kind+v;
  }
  function wanted(){return playing&&!hidden&&!muted&&!disposed}
  function running(){return !!ctx&&(ctx.state==null||ctx.state==='running')}
  function audible(){return active&&wanted()&&running()}
  function status(){
    if(muted)return 'muted';
    if(!wanted())return 'idle';
    if(waiting&&ctx)return 'loading';
    return audible()?'ready':'blocked';
  }
  function report(){
    const value=status();
    if(lastStatus===value)return;
    lastStatus=value;onStatus?.(value);
  }
  function silence(){
    active=false;graph?.audible(false);graph?.stop(!running());
    // An interrupted stride must not land, rustle or gust after resume.
    actors.clear();sinceTick=lastSpeed=nextTurn=0;
  }
  function release(){
    const old=ctx;
    ctx=graph=null;active=false;pendingResume=0;
    actors.clear();sinceTick=lastSpeed=nextTurn=0;
    old?.removeEventListener?.('statechange',device);
    if(old&&old.state!=='closed')try{old.close?.()?.catch?.(()=>{})}catch{}
  }
  function activate(){
    if(active||!wanted()||!running()||!clips)return;
    try{
      if(!graph)graph=createGraph(ctx,micStrength);
      graph.start();graph.audible(true);active=true;
    }catch{release()}
  }
  function device(){
    if(disposed||!ctx)return;
    if(ctx.state==='closed')release();
    else if(!running())silence();
    else activate();
    report();
  }
  function visibility(){
    hidden=!!doc?.hidden;
    if(hidden)silence();
    else if(wanted()&&ctx)unlock(false);
    report();
  }
  function retry(event){
    if(!wanted()||audible()||event.repeat)return;
    unlock();
  }
  function observe(){
    if(observer||!doc?.addEventListener)return;
    observer=true;
    doc.addEventListener('visibilitychange',visibility);
    doc.addEventListener('pointerup',retry,true);
    doc.addEventListener('keydown',retry,true);
  }
  function unlock(gesture=true){
    // The user gesture must activate the device now, not in a .then() after
    // the download. No clip sources are scheduled on a non-running clock.
    try{
      if(ctx?.state==='closed')release();
      // A lost device can leave both resume promises pending forever.
      // Retry on a later explicit gesture, never on visibility or a timer.
      // Use wall time only for this guard: the device clock is stopped.
      if(ctx&&gesture&&!running()&&pendingResume>=2&&Date.now()-resumeSince>=4000)release();
      if(!ctx){
        const AC=globalThis.AudioContext||globalThis.webkitAudioContext;
        if(contextFactory||AC){
          ctx=contextFactory?contextFactory():new AC();
          ctx.addEventListener?.('statechange',device);
        }
      }
      if(ctx&&!running()&&pendingResume<2){
        const owner=ctx;
        const ready=owner.resume?.();
        if(ready?.then){
          if(!pendingResume)resumeSince=Date.now();
          pendingResume++;
          const settled=()=>{
            if(ctx!==owner||disposed)return;
            pendingResume--;
            activate();
            report();
          };
          ready.then(settled,settled);
        }
      }
      prepareBank();activate();
    }catch{
      // A disabled audio device must never block starting a mission.
      release();
    }
    report();return audible();
  }
  function start(reset=false){
    if(disposed)return false;
    if(reset){
      localMotor=prev=null;actors.clear();variants.clear();nextStep=.36;foot=-1;
      sinceTick=elapsed=lastSpeed=effort=breath=nextTurn=fabricCooldown=lastPass=0;
      nextAir=3.3;nextRadio=nextPose=nextTick=0;lastAccent=-1;active=false;graph?.stop(!running(),true);
    }
    hidden=!!doc?.hidden;playing=true;observe();
    if(wanted())return unlock();
    report();return false;
  }
  function stop(reason){
    if(disposed)return;
    const terminal=audible()&&(reason==='win'||reason==='fail');
    playing=active=false;
    if(terminal){
      graph.stop();
      graph.clip(reason==='win'?'lift':'lost',.61,0,1,6);
    }else silence();
    report();
  }
  function setMuted(on){
    if(disposed)return;
    muted=!!on;
    if(muted)silence();
    else if(wanted())unlock();
    else prepareBank();
    report();
  }
  function dispose(){
    if(disposed)return;
    stop();disposed=true;
    if(observer){
      doc.removeEventListener?.('visibilitychange',visibility);
      doc.removeEventListener?.('pointerup',retry,true);
      doc.removeEventListener?.('keydown',retry,true);
    }
    release();actors.clear();variants.clear();
  }
  function pan(x,z){
    return bearingPan(x-listener.x,z-listener.z,listener.heading||0);
  }
  function distance(p){return Math.hypot(listener.x-p.x,listener.z-p.z)}
  function spatial(key,at,gain,speed=1,priority=1,delay=0){
    const d=distance(at);
    const rolloff=falloff(d);
    const dark=d<2.6?0:Math.max(1560,9400/(1+d*.156));
    const wall=obstruction(open,listener,at,d);
    const cutoff=wall?Math.min(dark||12000,9700*Math.exp(-2.58*wall)):dark;
    graph.clip(key,gain*rolloff*(1-.72*wall),pan(at.x,at.z)*(1-.57*wall),
      speed,priority,delay,cutoff,null,wall,at,d);
  }
  function cue(kind='shot',placed){
    if(!audible())return;
    if(kind==='shot'){
      graph.transient();
      graph.clip(choose('arc'),.76+Math.random()*.070,.045,.957+Math.random()*.086,5);
    }
    if(kind==='hit'){
      if(placed)spatial(choose('chip'),placed,.57,.94+Math.random()*.15,4,.036);
      else graph.clip(choose('chip'),.30,0,1,4,.035);
    }
    if(kind==='surface'&&placed){
      const {material}=placed;
      if(material==='metal'){
        spatial(choose('chip'),placed,.38,1.04+Math.random()*.17,2,.037);
        return;
      }
      const ice=material==='frozen'||(material!=='stone'&&placed.surface==='ground'&&(mix
        ? mix.floor==='slush'||mix.floor==='frost'
        : Math.abs(placed.x)>1.42||surface(placed)==='slush'));
      spatial(choose(ice?'spray':'talus',2),placed,ice?.37:.45,.91+Math.random()*.16,2,.05);
    }
    if(kind==='reset')graph.clip('reset',.30,.165,.935+Math.random()*.073,3);
  }
  function movementSounds(remaining,focus){
    // Follow render progress, not wall time. Pause/resume, mute and tab
    // changes cannot queue a burst of overdue events. The final settle is
    // the existing 'reset' cue, emitted by the game exactly at completion.
    const before=prev?.remaining||0;
    const close=1+.5*micStrength;
    if(remaining>0){
      const from=before>0?1-before/.8:0,to=1-remaining/.8;
      if(from<.08&&to>=.08)graph.clip(choose('cloth'),.19*close,.14,.94,3);
      if(from<.38&&to>=.38)graph.clip(choose('cloth'),.155*close,-.22,1.24,3,0,4200);
      if(from<.70&&to>=.70)graph.clip('click',.23*close,-.07,.82+.06*Math.random(),3);
      return;
    }
    if(before||elapsed<nextPose)return;
    const last=prev?.focus||0;
    const lift=last<.32&&focus>=.32,lower=last>.68&&focus<=.68;
    if(!lift&&!lower)return;
    graph.clip(choose('cloth'),(lift?.116:.081)*close,lift?.16:-.08,lift?1.12:.88,2);
    nextPose=elapsed+.12;
  }
  function foley(dt,p,s,stepPulse){
    if(!prev)return;
    const d=Math.hypot(p.x-prev.x,p.z-prev.z);
    // A checkpoint relocation is not a stride or a sudden stop.
    if(d>=.8){lastSpeed=nextTurn=0;nextStep=.36;return}
    const speed=d/Math.max(dt,.001);
    if(speed>.08){
      // Match the camera jolt exactly in body mode. Advance the original
      // distance clock in parallel for a clean switch back to Field.
      nextStep-=d;
      const planted=nextStep<=0;
      if(planted)nextStep+=1.185;
      const synced=micStrength>0&&typeof stepPulse==='boolean';
      if(synced?stepPulse:planted){
        foot*=-1;
        const ground=mix?.floor||surface(p);
        const material=ground==='slush'?.88:ground==='floor'?.89:1;
        const drive=clamp(speed/5.25);
        const level=(.093+drive*.15)*material*(.934+.104*Math.random());
        const pitch=ground==='frost'?.93:ground==='floor'?1.04:ground==='slush'?.96:1;
        graph.clip(choose(ground,4),level,foot*.135,pitch*(.896+.092*drive+Math.random()*.078),2);
        // Strap movement trails the planted foot. One moving layer per stride,
        // never triggered by idle input, blocked motion or a checkpoint jump.
        if(fabricCooldown<=0&&speed>.58){
          const buckle=foot>0&&speed>2.5;
          const hard=ground==='floor'||ground==='rock';
          const gear=(.022+.060*drive)*(hard?1:.82)*(1+.66*micStrength);
          graph.clip(buckle?'click':choose('cloth'),gear,-foot*.16,
            (.77+.22*drive+Math.random()*.067)*(buckle?.86:1),1,
            .074-.031*drive,buckle?(hard?4500:2800):0);
          fabricCooldown=.15;
        }
      }
    }else if(speed<=.08&&lastSpeed>2){
      if(fabricCooldown<=0)graph.clip(choose('cloth'),.105*(1+.4*micStrength),foot*.17,.91,1);
      fabricCooldown=.38;nextStep=Math.min(nextStep,.55);
    }
    const yaw=(p.heading||0)-prev.heading;
    const angle=Math.atan2(Math.sin(yaw),Math.cos(yaw));
    // A sustained turn tensions the strap. Opposite look jitter
    // cancels out and a blocked accent must not sound once at rest.
    nextTurn=nextTurn*Math.max(0,1-2.2*dt)+angle;
    fabricCooldown-=dt;
    if(Math.abs(nextTurn)>.74&&nextTurn*angle>0&&fabricCooldown<=0){
      graph.clip(choose('cloth'),.085*(1+.45*micStrength),nextTurn>0?-.17:.17,.8+Math.random()*.12,1);
      nextTurn=0;fabricCooldown=.59;
    }
    lastSpeed=speed;
    const tired=clamp((speed-2.5)/2.6)+clamp(.52-(s.hp??100)/Math.max(s.maxHp??100,1));
    effort=clamp(effort+(tired>.2?tired*.38:-.24)*dt);
    breath-=dt;
    if(breath<=0&&(effort>.5||(micStrength>.01&&elapsed>2.7))){
      const level=effort>.5?.067+.040*effort+.03*micStrength:(.042+.07*effort)*micStrength;
      graph.clip(choose('breath'),level,.06,.94+.09*effort,1);
      breath=3.7-1.46*effort+Math.random()*.84;
    }
  }
  function castSounds(s,cast){
    for(const a of s.actors||[]){
      let old=actors.get(a.id),step;
      if(cast?.hitMeshes)for(const m of cast.hitMeshes){
        if(m.userData?.id===a.id){step=m.userData.footstep;break}
      }
      if(!old){
        old={x:a.x,z:a.z,stamp:step,moved:0,wake:a.wake??1,landed:a.hp<=0&&a.fallen>=.77};
        actors.set(a.id,old);
      }
      const d=distance(a);
      if(a.hp>0){
        if(old.wake<.3&&a.wake>=.3&&d<23){
          spatial(choose('cloth'),a,.30,.90+Math.random()*.18);
          if(a.entrance==='rise')spatial(choose('frost',4),a,.215,.91,1,.085);
        }
        const heavy=a.kind==='heavy',speed=heavy?.82:a.kind==='runner'?1.085:.985;
        const dx=Math.hypot(a.x-old.x,a.z-old.z);
        old.moved+=Math.min(.27,dx);
        const planted=Number.isFinite(step)
          ? Number.isFinite(old.stamp)&&step>old.stamp
          : old.moved>=(heavy?.585:a.kind==='runner'?.672:.64);
        if(planted){
          if(d<16&&a.wake>.22)
            spatial(choose(surface(a),4),a,heavy?.18:.131,speed+Math.random()*.06,0);
          old.moved=0;
        }
      }else if(!old.landed&&a.fallen>=.77){
        old.landed=true;
        if(d<25)spatial(choose('fall',2),a,.55,a.kind==='heavy'?.86:1.01,3);
      }
      old.stamp=step;old.x=a.x;old.z=a.z;old.wake=a.wake??1;
    }
    for(const pending of s.shots||[]){
      spatial(choose('reply'),pending,.66,.928+Math.random()*.117,3);
      const bearing=pan(pending.x,pending.z);
      if(pending.hit){
        graph.clip(choose('impact',2),.45,bearing*.43,.97+Math.random()*.074,4,.032);
      }else if(elapsed-lastPass>.136){
        lastPass=elapsed;
        const dir=bearing<0?-1:1;
        graph.clip(choose('pass',2),.263,dir*.89,.89+.14*Math.random(),3,.006,0,-dir*.67);
      }
    }
  }
  // Give local acknowledgements first claim on the same instant. The
  // caption still appears immediately; a competing radio squelch is
  // dropped, not replayed later. Only incidental room accents may wait.
  function clearSpace(seconds){
    nextAir=Math.max(nextAir,elapsed+seconds);
    nextRadio=Math.max(nextRadio,elapsed+Math.min(.32,seconds));
  }
  function setpieces(s){
    if(prev){
      const opens=!prev.open&&s.total>0&&s.cleared>=s.total&&(s.stage==='gate'||s.stage==='done');
      if(s.phase!==prev.phase||opens||s.stage!==prev.stage&&(s.stage==='charge'||s.stage==='gate'))
        clearSpace(.62);
      if(s.phase===1&&prev.phase===0)spatial('relay',relay,.59,1,5);
      if(s.stage==='approach'){
        if(s.progress>0&&!prev.progress)spatial('lever',breaker,.43,.96,4);
        if(!s.progress&&prev.progress>0)spatial('lever',breaker,.235,.81,3);
      }
      if(s.stage==='charge'){
        if(prev.stage!=='charge')spatial('prime',breaker,.68,1,5);
        else if(Math.floor(s.progress*8)>Math.floor(prev.progress*8))
          spatial('click',breaker,.145+.046*Math.random(),.817+s.progress*.30+Math.random()*.036,3);
      }
      if(prev.phase<2&&s.phase===2)spatial('online',breaker,.71,1,5);
      if(s.stage==='gate'&&prev.stage!=='gate')spatial('clatter',lift,.60,.77,4);
      if(opens)spatial('gate',lift,.91,1,6);
    }
    if(elapsed>=nextAir){
      // Changing distance, pitch and side keep the wash from sounding like a
      // short ambience loop. Nothing is emitted on a wall-clock interval.
      const r=Math.random();
      if(distance(heater)<7.3)spatial('hiss',heater,.156*(1-.84*blockedByEnd(listener)),.94+Math.random()*.15);
      else if(distance(lift)<10.2)spatial('strain',lift,.13,.84+Math.random()*.19);
      else{
        const side=r>.5?1:-1;
        const point={x:side*5,z:listener.z+Math.random()*11-7};
        spatial(r>.32?'strain':'clatter',point,.125,.73+Math.random()*.29);
      }
      nextAir=elapsed+5.4+Math.random()*5.9;
    }
  }
  function sectorSounds(s,p){
    if(!prev||s.screen)return;
    // Boarding on arrival can advance directly to 'exit' in the same
    // simulation tick. Give the arrival priority over a second receipt.
    if(prev.action==='lift'&&prev.countdown>0&&s.remaining===0){
      clearSpace(.4);graph.signal(.155,.73);
      return;
    }
    if(s.cleared>prev.cleared){
      const call=prev.action==='hold'&&s.action==='lift';
      clearSpace(call?.93:.56);
      // Free-order pickups can complete before the new target has ever
      // been painted. Don't send that receipt to a ring across the map.
      const at=prev.station&&distance(prev.station)<1.7?prev.station:p;
      const pickup=prev.action==='pickup';
      if(call)spatial('bell',at,.295,1,4);
      else spatial(pickup?'lever':mix.reply,at,.295,pickup?1.16:mix.pitch,4);
      return;
    }
    if(prev.action==='race'&&s.action==='recharge'){
      clearSpace(.42);graph.clip('lever',.16,0,.76,4);return;
    }
    if(prev.action==='recharge'&&s.action==='race'){
      clearSpace(.56);graph.clip('prime',.21,0,1.14,4);return;
    }
    if(s.action==='deduce'&&prev.action==='deduce'&&prev.stationId!==s.stationId&&
        s.stationStates?.[prev.stationId]==='locked'){
      clearSpace(.42);graph.clip('lever',.16,0,.76,4);return;
    }
    if(s.stationId!==prev.stationId||s.action!==prev.action)return;
    // React to the simulation's actual window edges, never a changing
    // caption or a wall-clock timeout. Muted frames consume the edges too.
    const heat=s.action==='heat'&&prev.progress<.5&&s.progress>=.5&&s.progress<=.85;
    const pulse=s.action==='pulse'&&s.windowOpen&&!prev.windowOpen;
    if(heat||pulse){clearSpace(.32);graph.signal(.159,heat?.86:1);return}
    if(s.action==='race'){
      const urgent=prev.countdown>2&&s.remaining<=2;
      if(urgent||(prev.countdown>5&&s.remaining<=5)){
        clearSpace(.22);
        graph.clip('click',urgent?.15:.13,0,urgent?1.37:.97,3);
      }
      return;
    }
    // Short, separated tactile cues. Direction helps on headphones, with
    // pitch and timing still readable in mono. Don't beep per degree or
    // for rapid finger jitter. Never replace a timed signal with a tick.
    if(elapsed<nextTick||s.action==='pulse')return;
    const angle=s.alignment;
    if(s.action==='align'&&Number.isFinite(angle)&&!s.progress&&
        (!Number.isFinite(prev.alignment)||(Math.abs(angle)<.72&&Math.abs(prev.alignment)>=.72))){
      graph.clip('click',.108,-.58*Math.sign(angle),Math.abs(angle)<.72?1.15:.87,2);
    }else if(prev.progress>=.25&&s.progress===0){
      graph.clip('click',.125,0,.68,3,0,1700);
    }else if(prev.progress<.15&&s.progress>=.15){
      graph.clip('click',.105,0,.95,2);
    }else if((s.action==='still'||s.action==='align')&&prev.progress<.64&&s.progress>=.64){
      graph.clip('click',.106,0,1.28,2);
    }else return;
    clearSpace(.18);nextTick=elapsed+.24;
  }
  function sectorAir(p){
    // These are occasional one-shots, never another continuous emitter.
    // First use the room's signature. Then cycle among its other sounds
    // without repeating the last one, localising nearby station sounds.
    const n=mix.accents.length;
    lastAccent=lastAccent<0?0:(lastAccent+1+Math.floor(Math.random()*(n-1)))%n;
    const key=mix.accents[lastAccent],side=nextAir%2<1?1:-1;
    // A drip or wire hum belongs to the same machine, not the next
    // destination just painted on the HUD after a successful interaction.
    const at=localMotor&&distance(localMotor)<6.8?localMotor:{x:p.x+3.9*side,z:p.z-2.1};
    const rate=(resonance[key]?1:mix.rate+.22)*(.925+.15*Math.random());
    spatial(key,at,.053+mix.motor*.14,rate,1);
    nextAir=elapsed+7.4+3.4*Math.random();
  }
  function update(dt,p,s,cast,stepPulse,remaining=0,focus=0){
    if(!playing||disposed||!s||!p||!Number.isFinite(dt))return;
    listener=p;dt=clamp(dt,0,.25);
    if(audible()){
      elapsed+=dt;sinceTick-=dt;
      graph.condition(Number.isFinite(s.hp)&&s.maxHp>0?s.hp/s.maxHp:1);
      if(!prev||sinceTick<=0){
        graph.orient(p);
        if(mix){
          // A new objective may be 40 m behind us. Keep the running
          // machinery here until we leave its two-tile neighbourhood
          // or actually reach the next station. Snapshot the coordinates
          // rather than following a reused HUD pointer.
          const target=s.station;
          let handoff=false;
          if(!localMotor)localMotor={x:target?.x??0,z:target?.z??-8};
          else if(target&&(target.x!==localMotor.x||target.z!==localMotor.z)&&
                  (distance(localMotor)>6.8||distance(target)<1.5)){
            localMotor.x=target.x;localMotor.z=target.z;handoff=true;
          }
          const at=localMotor;
          const range=distance(at),wall=obstruction(open,p,at,range);
          const distanceBlend=1/(1+.027*range);
          const pulse=.86+.14*Math.sin(elapsed*.73);
          const indoors=enclosure(open,p,mix.damp,room);
          // Reuse the room motor and its rate ramp. The real countdown,
          // not a second timer, brakes it into the gate on either route.
          const hoist=s.action==='lift'&&s.remaining>0?smooth(0,2.8,s.remaining):0;
          const speed=mix.rate+.042*Math.sin(elapsed*.45)+.36*hoist;
          graph.beds(elapsed,indoors,mix.motor*(.26+.74*distanceBlend)*pulse*(1-.65*wall),
            speed,pan(at.x,at.z)*.77*(1-.57*wall),room.opening,
            (mix.cut+740*hoist)*(1-.7*wall),mix.air,clamp(lastSpeed/5.25),handoff);
        }else{
          const bay=smooth(1.48,3.72,p.x)*(1-smooth(2.82,3.37,Math.abs(p.z+40)));
          const cage=clamp((-p.z-68.8)*.54)*clamp(2.8-Math.abs(p.x));
          const machine=distance(lift)<distance(heater)?lift:heater;
          const power=s.phase>=2?1:s.stage==='charge'?clamp(s.progress||0):0;
          const near=clamp(1-distance(machine)/13);
          const furnace=machine===heater;
          const blocked=Math.max(furnace?blockedByEnd(p):0,near>0?obstruction(open,p,machine,distance(machine)):0);
          const direct=pan(machine.x,machine.z);
          const level=((furnace?.113:.062)+.079*power)*(1-.69*blocked);
          const cutoff=furnace?340+(1-blocked)*near*near*(4380+940*power):3500*(1-.72*blocked);
          const indoors=enclosure(open,p,Math.max(bay,cage*.84),room);
          const opening=bay*.58*pan(1.58,-40)+(1-bay)*room.opening;
          graph.beds(elapsed,indoors,level*near**1.48,
            .79+.25*power,direct*.74*(1-.6*blocked),opening,cutoff,1,clamp(lastSpeed/5.25));
        }
        sinceTick=.082;
      }
      foley(dt,p,s,stepPulse);
      movementSounds(remaining,focus);
      if(mix){
        sectorSounds(s,p);
        if(elapsed>=nextAir&&!s.screen)sectorAir(p);
      }else{castSounds(s,cast);setpieces(s)}
      // The sector intro is radio; station replies come from each room.
      // Numeric directions and timers are visual hints, not transmissions.
      if(micStrength&&s.caption&&!s.screen&&elapsed>=nextRadio&&
          (mix?!prev:s.caption!==prev?.caption)){
        graph.clip('squelch',.17*micStrength,-.105,1,1);
        nextRadio=elapsed+1.2;
      }
    }else actors.clear();
    if(!prev)prev={};
    prev.x=p.x;prev.z=p.z;prev.heading=p.heading||0;
    prev.remaining=remaining;prev.focus=focus;
    prev.windowOpen=s.windowOpen;prev.countdown=s.remaining;prev.action=s.action;prev.stationId=s.stationId;prev.alignment=s.alignment;
    prev.caption=s.caption;prev.cleared=s.cleared;prev.station=s.station;prev.phase=s.phase;prev.stage=s.stage;prev.progress=s.progress;
    prev.open=s.total>0&&s.cleared>=s.total&&(s.stage==='gate'||s.stage==='done');
  }
  return {start,stop,cue,update,setBodycam,setMuted,get muted(){return muted},get status(){return status()},dispose};
}
