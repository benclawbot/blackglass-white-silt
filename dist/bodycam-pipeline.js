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
  // Interrupted frames are not samples, nor evidence of recovered headroom.
  function rebase(){sum=count=bad=good=expensive=0;}
  function reset(){tier=2;rebase();}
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
    if(bad>=2){
      tier=mobile&&avg>33?0:Math.max(0,tier-1);bad=0;
    }
    // Don't probe the costly tier during a scene where full capture is slow.
    if(good>=(mobile?22:12)){tier=Math.min(2,tier+1);good=0}
    return tier;
  }
  function overhead(ratio){
    if(!Number.isFinite(ratio))return;
    expensive=ratio>.05?expensive+1:0;
    if(expensive>=2){
      tier=Math.max(0,tier-1);expensive=good=0;
    }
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
  const extension=gl?.getExtension?.('EXT_disjoint_timer_query_webgl2');
  if(!extension||!gl.createQuery)return null;
  const target=extension.TIME_ELAPSED_EXT;
  let world=null,optic=null,active=false,enabled=true,countdown=35;
  let baseOutput=0,endPair=false;
  function clear(){
    if(world)gl.deleteQuery(world);
    if(optic)gl.deleteQuery(optic);
    world=optic=null;baseOutput=0;active=endPair=false;
  }
  function prime(){
    if(!enabled)return false;
    try{
      if(endPair){
        if(!gl.getQueryParameter(optic,gl.QUERY_RESULT_AVAILABLE)||
           !gl.getQueryParameter(world,gl.QUERY_RESULT_AVAILABLE))return false;
        const disjoint=gl.getParameter(extension.GPU_DISJOINT_EXT);
        const base=gl.getQueryParameter(world,gl.QUERY_RESULT);
        const extra=gl.getQueryParameter(optic,gl.QUERY_RESULT);
        if(!disjoint&&base>0&&extra>=0)onSample(extra/base);
        clear();
      }
      if(--countdown>0)return false;
      countdown=50;
      world=gl.createQuery();optic=gl.createQuery();
      if(!world||!optic){clear();enabled=false;return false;}
      gl.beginQuery(target,world);active=true;return true;
    }catch{clear();enabled=false;return false;}
  }
  function endWorld(){
    if(!active)return false;
    gl.endQuery(target);active=false;baseOutput=1;return true;
  }
  function startOptic(){
    if(!baseOutput)return false;
    gl.beginQuery(target,optic);active=true;return true;
  }
  function finish(valid){
    if(!active)return;
    gl.endQuery(target);active=false;
    if(valid)endPair=true;
    else clear();
  }
  return {prime,endWorld,startOptic,finish,reset(){clear();countdown=35;}};
}
