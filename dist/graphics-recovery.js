// Three rebuilds its own GPU objects on raw context restoration. This gate
// prevents the game from reopening its controls until a new frame succeeds.
// A loss before the first successful frame intentionally keeps Reload.
export function installGraphicsRecovery(canvas, raf, {lost,restored,failed}){
 let ticket=0, recovering=false, snapshot=null, queued=false;
 canvas.addEventListener('webglcontextlost',event=>{
  event.preventDefault();
  ticket++;queued=false;
  if(!recovering){
   recovering=true;
   snapshot=lost()??null;
  }
 });
 canvas.addEventListener('webglcontextrestored',()=>{
  if(!recovering||queued||snapshot===null)return;
  queued=true;
  const revision=ticket;
  raf(ts=>{
   if(revision!==ticket)return;
   queued=false;
   try{
    restored(snapshot,ts);
    if(revision!==ticket)return;
    snapshot=null;
    recovering=false;
   }catch(error){
    if(revision===ticket)failed(error);
   }
  });
 });
}
