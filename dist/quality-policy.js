// Display-only settings. No changes to game time, camera, movement or input.
const STORAGE_KEY = 'blackglass:white-silt:display:1';
const PRESETS = ['auto', 'low', 'medium', 'high'];

export function preferences(value) {
  const exposure = value?.exposure;
  return {
    preset: PRESETS.includes(value?.preset) ? value.preset : 'auto',
    exposure: Number.isFinite(exposure) ? Math.round(Math.max(.7, Math.min(1.35, exposure))*20)/20 : 1,
    stats: value?.stats === true
  };
}

// Requested budget, not a claim that an optional pass was installed.
// The cinema / post pass reports what the backend could actually allocate.
export function qualityConfig(preset, mobile, exposure=1, pressured=false) {
  const high = preset==='high' || (preset==='auto' && !mobile && !pressured);
  return {preset, mobile, exposure, shadowSize:high ? 1024 : 0,
    bloom: high || preset==='medium', probe:preset!=='low' && !(preset==='auto' && pressured)};
}

// Refresh the readout at most twice a second. Use the rAF clock, not the
// simulation's bounded dt. Don't count frames before a resume / tab switch.
export function frameMeter() {
  let start, count;
  function reset() {start=undefined; count=0;}
  reset();
  function sample(now) {
    if (!Number.isFinite(now)) {reset(); return;}
    if (start===undefined || now<=start) {start=now; count=0; return;}
    const elapsed=now-start;
    count++;
    if (elapsed<500) return;
    const fps=count*1000/elapsed;
    start=now; count=0;
    return fps;
  }
  return {reset,sample};
}

export function createGraphicsControls({get, host, doc, mobile, budget, resize}) {
  let saved, sessionOnly=false;
  try { saved=JSON.parse(host.localStorage.getItem(STORAGE_KEY)); } catch {sessionOnly=true;}
  const prefs=preferences(saved);
  const meter=frameMeter();
  const panel=get('visuals'), select=get('quality'), toggle=get('statsToggle');
  const brightness=get('exposure'), output=get('frameStats'), status=get('renderStatus');
  let renderer, cinema, post, baseExposure, applied, lastPressure, edges=false, touchLens=false;

  function save() {
    try {host.localStorage.setItem(STORAGE_KEY,JSON.stringify(prefs)); sessionOnly=false;}
    catch {sessionOnly=true;}
    refresh();
  }
  function refresh() {
    if (!renderer || !applied) return;
    const {width,height}=renderer.domElement;
    const shadow=applied.shadowSize ? 'Soft shadows '+applied.shadowSize : 'Baked shadows';
    const passes=[applied.probe && 'Sky reflections', applied.bloom && 'Bloom', edges && 'Edge smoothing'].filter(Boolean);
    status.textContent=[prefs.preset==='auto'?'Adaptive':'Fixed', width+'×'+height,shadow,...passes,sessionOnly&&'This session'].filter(Boolean).join(' · ');
  }
  function exposure() {
    renderer.toneMappingExposure=baseExposure*prefs.exposure;
    const label=prefs.exposure.toFixed(2)+'×';
    get('exposureValue').textContent=label;
    brightness.setAttribute('aria-valuetext',label);
  }
  function apply() {
    lastPressure=budget.pressured?.()===true;
    const config=qualityConfig(prefs.preset,mobile,prefs.exposure,lastPressure);
    const light=cinema?.setQuality?.(config);
    const effects=post?.setQuality?.(config);
    applied={shadowSize:light?.shadowSize??0, probe:light?.probe===true, bloom:effects?.bloom===true};
    renderer.shadowMap.enabled=applied.shadowSize>0;
    if (Number.isFinite(light?.exposure)) baseExposure=light.exposure/prefs.exposure;
    exposure();
    refresh();
  }
  function resetMeter() {
    meter.reset();
    output.textContent='Measuring…';
  }
  function displayStats() {
    resetMeter();
    output.hidden=!prefs.stats;
    toggle.setAttribute('aria-pressed',String(prefs.stats));
    toggle.textContent=prefs.stats?'FPS ON':'FPS OFF';
    // By default Three resets counts between renders, dropping the world
    // when the separate foreground is rendered and omitting shadow calls.
    if (renderer.info) renderer.info.autoReset=!prefs.stats;
  }
  function toggleStats() {
    if (!renderer || panel.hidden) return;
    prefs.stats=!prefs.stats;
    displayStats();
    save();
  }
  function start(target, lighting, postPass) {
    renderer=target; cinema=lighting; post=postPass;
    baseExposure=renderer.toneMappingExposure;
    apply();
    displayStats();
    panel.hidden=false;
  }
  // The restored renderer can own a new shadowMap and info object.
  // Use the original scene exposure, not the already adjusted multiplier.
  function reapply(){
    edges=touchLens=false;
    apply();displayStats();
  }
  function beginFrame() {
    if (prefs.stats) renderer.info?.reset();
  }
  function endFrame(now) {
    if (!prefs.stats) return;
    const fps=meter.sample(now);
    if (fps===undefined) return;
    const calls=renderer.info?.render?.calls;
    const {width,height}=renderer.domElement;
    const triangles=renderer.info?.render?.triangles;
    output.textContent=fps.toFixed(1)+' FPS · '+(1000/fps).toFixed(1)+' ms · '+width+'×'+height+
      '\n'+(calls??'—')+' calls · '+(triangles??'—')+' tris · GPU mem n/a'+(touchLens?' · LENS':edges?' · AA':'');
  }
  budget.setPreset(prefs.preset);
  select.value=prefs.preset;
  brightness.value=String(prefs.exposure);
  select.addEventListener('change',()=>{
    if (!renderer) return;
    prefs.preset=preferences({preset:select.value}).preset;
    budget.setPreset(prefs.preset);
    resize(); apply(); resetMeter(); save();
  });
  brightness.addEventListener('input',()=>{
    if (!renderer) return;
    prefs.exposure=preferences({exposure:parseFloat(brightness.value)}).exposure;
    exposure();
  });
  brightness.addEventListener('change',save);
  toggle.addEventListener('click',toggleStats);
  doc.addEventListener('keydown',e=>{
    if (e.code!=='F3'||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey||!renderer||panel.hidden) return;
    e.preventDefault();
    if (!e.repeat) toggleStats();
  });
  doc.addEventListener('visibilitychange',resetMeter);
  function setEdges(active){
    if(edges!==active){edges=active;refresh()}
  }
  // Reflect the pass that actually ran, not the requested preset.
  function setLens(active){ touchLens=mobile&&active===true; }
  function pressure(){
    if(renderer && (budget.pressured?.()===true)!==lastPressure)apply();
  }
  return {start,reapply,refresh,beginFrame,endFrame,resetMeter,pressure,setEdges,setLens};
}
