// A dedicated manager for base terrain: the optional outcrops have their
// own loader and must never move this gate or change its denominator.
export function createSceneLoad(T, get, raf) {
  const button=get('start'), meter=get('load'), state=get('state'), retry=get('loadRetry');
  const manager=new T.LoadingManager();
  let pending=false, stopped=false, queued=false, tasks;
  button.disabled=true;
  state.textContent='Building scene…';

  function fail(message) {
    stopped=true;
    button.disabled=true;
    meter.hidden=get('visuals').hidden=true;
    state.textContent=message;
    if(retry)retry.hidden=false;
  }
  function firstFrame() {
    if(stopped||queued)return;
    queued=true;
    state.textContent='Rendering first frame…';
    raf(ts=>{
      if(stopped)return;
      try {
        tasks.render(ts);
        if(stopped)return;
        tasks.playable();
      } catch(error) {
        fail('Graphics unavailable. Reload to retry.');
        console.error(error);
        return;
      }
      stopped=true;
      meter.value=meter.max;
      meter.hidden=true;
      state.textContent='MISSION READY';
      button.disabled=false;
      if(retry)retry.hidden=true;
      optional(tasks.detail);
    });
  }
  manager.onStart=()=>{pending=true};
  manager.onProgress=(_url,done,total)=>{
    if(stopped)return;
    // Engine + images + first frame. These are jobs, not a byte estimate.
    meter.max=total+2;
    meter.value=done+1;
    if(done<total)state.textContent='Loading terrain · '+done+' / '+total;
  };
  manager.onLoad=()=>{
    pending=false;
    if(tasks)firstFrame();
  };
  manager.onError=()=>{if(!stopped)fail('Terrain unavailable. Reload to retry.')};
  function optional(fn){
    // Optional scenery must not affect whether the campaign can be played.
    try{fn?.()?.catch?.(()=>{});}catch{}
  }
  function prepared({render,playable,detail}) {
    if(stopped||tasks)return;
    if(pending){
      tasks={render,playable,detail};
      state.textContent='Loading terrain…';
    }else{
      // Synchronous loaders have no asynchronous image queue: preserve
      // preloading for the standalone offline renderer in this case.
      optional(detail);
      tasks={render,playable,detail:()=>{}};
      firstFrame();
    }
  }
  return {manager,prepared,fail};
}
