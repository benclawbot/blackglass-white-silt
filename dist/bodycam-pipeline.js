const R=Math.PI/180;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function captureStrength(on,reduced,strength){
  return on&&!reduced&&Number.isFinite(strength)?clamp(strength,0,1):0;
}

// Policy is stated in diagonal degrees, so rotating a phone does not turn
// a wide lens into an extreme one. Gameplay keeps its own unchanged FOV.
export function captureFov(base,aspect,strength,focus,sprint,fallback=false){
  if(strength<=0)return base;
  const diagonal=fallback?98:111;
  const target=2*Math.atan(Math.tan(diagonal*R/2)/Math.hypot(1,aspect))/R;
  const wide=Math.max(base+(fallback?3:6),target);
  return clamp(base+(wide-base)*strength-9*strength*focus+4*strength*sprint,35,108);
}

export function createCapturePressure(mobile=false){
  let tier=2,sum=0,count=0,bad=0,good=0,expensive=0;
  // Probe each step separately. A fast Lite view alone doesn't prove
  // the phone can afford a new framebuffer copy every frame. Back off
  // only after a promoted tier fails, and retry even after repeated dips.
  const wait=mobile?22:12,penalty=[0,1,1];
  let trial=0;
  // Interrupted frames are not samples, nor evidence of recovered headroom.
  function rebase(){sum=count=bad=good=expensive=trial=0;}
  function reset(){tier=2;penalty[1]=penalty[2]=1;rebase();}
  function stepDown(next){
    if(trial>0)penalty[tier]=Math.min(4,penalty[tier]*2);
    tier=next;rebase();
  }
  function sample(ms){
    if(!Number.isFinite(ms)||ms<2)return tier;
    if(ms>160&&!mobile)return tier;
    // A single shader compilation must not permanently shed the lens. A
    // series of very long frames, however, must not evade the touch guard.
    if(mobile)ms=Math.min(ms,90);
    sum+=ms;count++;
    if(sum<(mobile?470:570)||count<8)return tier;
    const avg=sum/count;sum=count=0;
    if(avg>(mobile?1000/55:19.1)){bad++;good=0}
    else if(avg<16.95){good++;bad=0}
    else{bad=good=0}
    if(bad>=2)stepDown(mobile&&avg>33?0:Math.max(0,tier-1));
    else if(trial>0&&--trial===0)penalty[tier]=1;
    if(tier<2&&good>=wait*penalty[tier+1]){
      tier++;rebase();trial=6;
    }
    return tier;
  }
  function overhead(ratio){
    if(!Number.isFinite(ratio))return;
    expensive=ratio>.05?expensive+1:0;
    if(expensive>=2)stepDown(Math.max(0,tier-1));
  }
  return {sample,overhead,reset,rebase,get tier(){return tier}};
}

// Exposure follows the stage and its practicals rather than forcing a
// GPU-to-CPU pixel readback. Both adjustments apply to display-referred
// values only inside the capture shader.
export function updateMeter(meter,dt,light,warm){
  const e=clamp(1.18-light*.34,.79,1.20);
  const w=clamp(warm,-1,1)*.44;
  meter.exposure+=(e-meter.exposure)*-Math.expm1(-dt*(e<meter.exposure?3.2:1.25));
  meter.whiteBalance+=(w-meter.whiteBalance)*-Math.expm1(-dt*.76);
  return meter;
}

export function captureClock(seconds){
  const s=Math.max(0,Math.floor(Number.isFinite(seconds)?seconds:0));
  return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,'0')).join(':');
}

// Optional GPU timing samples both parts of the same frame, in consecutive
// queries. The queries are rare and are read only after becoming available.
export function createCaptureGpuMeter(gl,onSample){
  let extension;
  try{extension=gl?.getExtension?.('EXT_disjoint_timer_query_webgl2')}catch{return null}
  if(!extension||typeof gl.createQuery!=='function')return null;
  const target=extension.TIME_ELAPSED_EXT;
  let world=null,optic=null,active=false,enabled=true,countdown=35;
  let baseOutput=false,endPair=false,waiting=0;
  // Timer instrumentation is optional. A reset can interrupt either half,
  // and a lost context may reject even the cleanup calls.
  function end(){
    if(!active)return false;
    active=false;
    try{gl.endQuery(target);return true}catch{enabled=false;return false}
  }
  function release(query){
    if(!query)return;
    try{gl.deleteQuery(query)}catch{enabled=false}
  }
  function clear(){
    end();release(world);release(optic);
    world=optic=null;baseOutput=endPair=false;waiting=0;
  }
  function disable(){
    enabled=false;clear();return false;
  }
  function prime(){
    if(!enabled||active||baseOutput)return false;
    try{
      if(endPair){
        // Some drivers never publish results after a GPU reset. Stop
        // polling after 120 eligible frames; cadence adaptation still runs.
        if(++waiting>120)return disable();
        if(!gl.getQueryParameter(optic,gl.QUERY_RESULT_AVAILABLE)||
           !gl.getQueryParameter(world,gl.QUERY_RESULT_AVAILABLE))return false;
        if(!gl.getParameter(extension.GPU_DISJOINT_EXT)){
          const base=gl.getQueryParameter(world,gl.QUERY_RESULT);
          const extra=gl.getQueryParameter(optic,gl.QUERY_RESULT);
          if(base>0&&extra>=0)onSample(extra/base);
        }
        clear();
      }
      if(!enabled||--countdown>0)return false;
      countdown=50;
      world=gl.createQuery();optic=gl.createQuery();
      if(!world||!optic)return disable();
      gl.beginQuery(target,world);active=true;return true;
    }catch{return disable()}
  }
  function endWorld(){
    if(!active)return false;
    if(!end())return disable();
    baseOutput=true;return true;
  }
  function startOptic(){
    if(!baseOutput)return false;
    baseOutput=false;
    try{gl.beginQuery(target,optic);active=true;return true}
    catch{return disable()}
  }
  function finish(valid){
    if(!active)return;
    if(!end())return disable();
    if(valid)endPair=true;
    else clear();
  }
  return {prime,endWorld,startOptic,finish,reset(){clear();countdown=35;}};
}
