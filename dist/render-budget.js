// White Silt: dynamic framebuffer resolution. Input and simulation stay in CSS
// pixels and seconds. Only the render buffer changes, never the FOV or layout.
const RATIOS=[.56,.62,.70,.84,1,1.15];
// Fixed presets cap both the size per CSS pixel and total surface area.
// Touch and desktop are capped independently even on very dense displays.
const BUDGETS={
  low:   {scale:.70, touch:.86, wide:.90, touchPixels:700000,  widePixels:1300000},
  medium:{scale:.90, touch:1.2, wide:1.3, touchPixels:1400000, widePixels:2600000},
  high:  {scale:1.0, touch:1.6, wide:1.7, touchPixels:2100000, widePixels:4800000},
};
export function createRenderBudget(){
  let preset="auto";
  let long=false;
  let level=4, count=0, sum=0, late=0, worst=0, slow=0, good=0, hard=0, severe=0;
  function reset(){
    count=sum=late=worst=slow=good=hard=severe=0;
    long=false;
  }
  function setPreset(next){
    preset=Object.hasOwn(BUDGETS,next)?next:'auto';
    reset();
  }
  function sample(ms){
    if(preset!=='auto')return false;
    // Exclude background tabs, live resize stalls and startup timestamps.
    if(!Number.isFinite(ms) || ms<3){reset();return false}
    // A one-off wake-up or shader compile should not trigger a drop.
    // Persistent stalls still count, with bounded weight per sample.
    if(ms>160){
      if(!long){reset();long=true;return false}
      ms=160;
    }else long=false;
    count++;sum+=ms;worst=Math.max(worst,ms);if(ms>27)late++;
    if(sum<540)return false;
    // Ignore the single worst frame per window: one GC or texture upload
    // isn't sustained pressure. This estimates cadence, not temperature.
    const msPerFrame=(sum-worst)/(count-1);
    const struggling=msPerFrame>1000/55 || late/count>.22;
    const free=sum/count<17.7 && late===0;
    count=sum=late=worst=0;
    good=free?good+1:0;slow=struggling?slow+1:0;
    hard=msPerFrame>1000/45?hard+1:0;
    severe=msPerFrame>1000/30?severe+1:0;
    // Reserve the two smallest scales for continued overload (<45 / <30).
    // Keep presenting every frame; do not skip animations or input ticks.
    const floor=severe>=3?0:hard>=3?1:2;
    const target=slow>=2 && level>floor ? level-1 : good>=5 ? Math.min(RATIOS.length-1,level+1) : level;
    if(target===level)return false;
    level=target;
    reset();
    return true;
  }
  function ratio(dpr,width,height,touch){
    const device=Number.isFinite(dpr)&&dpr>0?dpr:1;
    const fixed=BUDGETS[preset];
    if(fixed){
      const cap=touch?fixed.touch:fixed.wide;
      const pixels=touch?fixed.touchPixels:fixed.widePixels;
      return Math.min(device*fixed.scale,cap,Math.sqrt(pixels/Math.max(1,width*height)));
    }
    const base=Math.min(width<height?1.24:1.52,touch?1.28:1.65);
    const pixelCap=Math.sqrt((touch ? 2100000 : 4800000)/Math.max(1,width*height));
    // Scale the *capped* surface. A 1x or pixel-limited display must be
    // able to back off too, without supersampling the hardware ceiling.
    return Math.min(device,pixelCap,Math.min(device,base,pixelCap)*RATIOS[level]);
  }
  return {sample,reset,ratio,setPreset,edgeEligible:()=>preset!=='low'&&(preset!=='auto'||level===RATIOS.length-1),pressured:()=>preset==="auto"&&level<=2};
}
