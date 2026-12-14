// Short location cues supplement the authored mission brief. Previews are
// stills from this game's own environment pass, not a second WebGL scene.
const places={
 field:'Quarry wash · Snowstorm',
 relay:'Radio forest · Fresh snow',
 pumps:'Pump hall · Rising water',
 kilns:'Furnace yard · Hot ash',
 glass:'Winter house · Glass roof',
 freight:'Container port · Crosswind',
 turbine:'Wind farm · Low sun',
 reservoir:'Ice sheet · Aurora',
 archive:'Records hall · Lamplight',
 lift:'Hoist works · Dusk',
 beacon:'Coastal rim · Dawn'
};

export function briefFor(levels,index,opening){
 const level=levels[index];
 const number=level?String(index+1).padStart(2,'0'):'FR';
 const id=level?.id||'field';
 return {
  number, location:places[id]||level?.title,
  name:level?.title||'Field Record',
  task:level?.modeTitle||'Crew evacuation',
  description:level?.brief||opening,
  picture:level?'./assets/briefing/'+level.id+'.webp':'./assets/quarry-preview.webp'
 };
}
export function stepBrief(levels,selection,delta){
 const current=levels.findIndex(level=>level.id===selection);
 const count=levels.length+1;
 return levels[(current+1+delta+count)%count-1]?.id||'';
}

// The currently requested image is the only one allowed to reveal itself.
// The label and objective remain available immediately, even offline.
export function posterSurface(node,makeImage){
 let pending=null,source='';
 return next=>{
  if(source===next)return;
  source=next;
  pending?.removeAttribute?.('src');
  pending=null;
  node.style.backgroundImage='none';
  if(!source)return;
  const image=makeImage();
  pending=image;
  image.addEventListener('load',()=>{
   if(image!==pending)return;
   node.style.backgroundImage='url("'+source+'")';
   pending=null;
  });
  image.addEventListener('error',()=>{
   if(image===pending){pending=null;source=''}
  });
  image.src=source;
 };
}
