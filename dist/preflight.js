// Runs independently of the module graph. Slow terrain can still recover;
// the button is only a user-controlled escape hatch, never a reload loop.
(()=>{
  const byId=id=>document.getElementById(id);
  const retry=byId('loadRetry');
  function engineFailed(){
    byId('load').hidden=true;
    byId('state').textContent='Engine unavailable. Reload to retry.';
    if(retry)retry.hidden=false;
  }
  const engine=byId('engine');
  if(engine)engine.addEventListener('error',engineFailed);
  if(!retry)return;
  retry.addEventListener('click',()=>window.location.reload());
  window.setTimeout(()=>{
    const start=byId('start'), meter=byId('load');
    if(start.disabled&&!meter.hidden){
      retry.hidden=false;
      retry.title='Loading is taking longer than usual. You can wait or reload.';
    }
  },9000);
})();
