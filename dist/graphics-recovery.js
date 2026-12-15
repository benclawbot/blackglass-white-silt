// Three rebuilds its own GPU objects on raw context restoration. Wait for a
// successful visible frame before reopening the game; some WebViews still
// deliver callbacks while hidden. A fatal cold startup keeps Reload.
export function installGraphicsRecovery(canvas, raf, {lost,restored,failed,visible=()=>true}){
 let ticket=0, recovering=false, snapshot=null, queued=false, pending=false;
 canvas.addEventListener('webglcontextlost',event=>{
  event.preventDefault();
  ticket++;queued=pending=false;
  if(!recovering){
   recovering=true;
   snapshot=lost()??null;
  }
 });
 function schedule(){
  if(!pending||queued||!visible())return;
  queued=true;
  const revision=ticket;
  raf(ts=>{
   if(revision!==ticket)return;
   queued=false;
   if(!visible())return;
   pending=false;
   try{
    restored(snapshot,ts);
    if(revision!==ticket)return;
    snapshot=null;
    recovering=false;
   }catch(error){
    if(revision===ticket)failed(error);
   }
  });
 }
 canvas.addEventListener('webglcontextrestored',()=>{
  if(!recovering||snapshot===null)return;
  pending=true;
  schedule();
 });
 return schedule;
}
