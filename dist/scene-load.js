// A dedicated manager for base terrain: the optional outcrops have their
// own loader and must never move this gate or change its denominator.
export function createSceneLoad(T, get, raf, visible=()=>true) {
  const button=get('start'), meter=get('load'), state=get('state'), retry=get('loadRetry');
  const manager=new T.LoadingManager();
  let pending=false, stopped=false, queued=false, paused=false, tasks;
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
    if(stopped||paused||queued||pending||!tasks||!visible())return;
    queued=true;
    state.textContent='Rendering first frame…';
    raf(ts=>{
      queued=false;
      if(stopped||paused||!visible())return;
      try {
        tasks.render(ts);
        if(stopped||paused)return;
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
    if(done<total&&!paused)state.textContent='Loading terrain · '+done+' / '+total;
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
      if(!paused)state.textContent='Loading terrain…';
    }else{
      // Synchronous loaders have no asynchronous image queue: preserve
      // preloading for the standalone offline renderer in this case.
      optional(detail);
      tasks={render,playable,detail:()=>{}};
      firstFrame();
    }
  }
  function suspendContext() {
    if(stopped)return false;
    paused=true;
    state.textContent='Graphics paused. Waiting to recover…';
    if(retry)retry.hidden=false;
    return true;
  }
  function resumeContext() {
    if(stopped||!paused)return false;
    paused=false;
    if(queued)state.textContent='Rendering first frame…';
    else if(pending||!tasks)state.textContent=pending?'Loading terrain…':'Building scene…';
    else firstFrame();
    // Keep Reload available until the first successful frame.
    return true;
  }
  return {manager,prepared,fail,suspendContext,resumeContext,visibleAgain:firstFrame};
}
