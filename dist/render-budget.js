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
  let long=false,recovery=5,trial=0;
  let level=4, count=0, sum=0, late=0, worst=0, slow=0, good=0, hard=0, severe=0;
  function restartWindow(){
    count=sum=late=worst=slow=good=hard=severe=0;
    long=false;
  }
  function reset(){restartWindow();trial=0;recovery=5;}
  function setPreset(next){
    preset=Object.hasOwn(BUDGETS,next)?next:'auto';
    reset();
  }
  function sample(ms){
    if(preset!=='auto')return false;
    // Exclude background tabs, live resize stalls and startup timestamps.
    if(!Number.isFinite(ms) || ms<3){reset();return false}
    // A true resume starts a clean window. Shorter visible hitches during
    // a pan must not erase *all* of the poor cadence that preceded them.
    // Bound their weight, then trim one outlier below.
    if(ms>1000&&!long){reset();long=true;return false}
    long=ms>1000;
    ms=Math.min(160,ms);
    count++;sum+=ms;worst=Math.max(worst,ms);if(ms>27)late++;
    if(sum<540)return false;
    // Ignore the single worst frame per window: one GC or texture upload
    // isn't sustained pressure. This estimates cadence, not temperature.
    const msPerFrame=(sum-worst)/(count-1);
    const struggling=msPerFrame>1000/55 || (late-(worst>27?1:0))/(count-1)>.22;
    const free=sum/count<17.7 && late===0;
    count=sum=late=worst=0;
    good=free?good+1:0;slow=struggling?slow+1:0;
    hard=msPerFrame>1000/45?hard+1:0;
    severe=msPerFrame>1000/30?severe+1:0;
    // Reserve the two smallest scales for continued overload (<45 / <30).
    // Keep presenting every frame; do not skip animations or input ticks.
    const floor=severe>=3?0:hard>=3?1:2;
    const target=slow>=2 && level>floor ? level-1 : good>=recovery ? Math.min(RATIOS.length-1,level+1) : level;
    // Repeated sprints across the same expensive view used to toggle the
    // surface size every few seconds. If a promotion fails quickly, wait
    // for longer sustained headroom; never delay a necessary downshift.
    if(target===level){
      if(trial>0&&--trial===0)recovery=5;
      return false;
    }
    if(target>level)trial=5;
    else{
      recovery=trial>0?Math.min(20,recovery*2):5;
      trial=0;
    }
    level=target;
    restartWindow();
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
  // Three's setPixelRatio calls setSize internally, using the *previous*
  // orientation. Allocate the new surface only once, and not at all when
  // the adaptive step is already clamped by the device or total pixel cap.
  let surface, cssWidth, cssHeight, pixelRatio;
  function invalidate(){
    surface=cssWidth=cssHeight=pixelRatio=undefined;
    reset();
  }
  function resize(renderer,dpr,width,height,touch){
    const next=ratio(dpr,width,height,touch);
    if(surface===renderer&&cssWidth===width&&cssHeight===height&&pixelRatio===next)return false;
    if(renderer.setDrawingBufferSize)renderer.setDrawingBufferSize(width,height,next);
    else{
      renderer.setPixelRatio(next);
      renderer.setSize(width,height,false);
    }
    surface=renderer;cssWidth=width;cssHeight=height;pixelRatio=next;
    return true;
  }
  return {sample,reset,ratio,resize,invalidate,setPreset,edgeEligible:()=>preset!=='low'&&(preset!=='auto'||level===RATIOS.length-1),pressured:()=>preset==="auto"&&level<=2};
}
