// Find the first visible art surface for a local game effect. This does not
// change the mission's interaction, hit scoring, input or camera ownership.
export function visibleContact(world,origin,dir,maxDistance){
 if(!world?.open||!world?.ground||!Number.isFinite(maxDistance)||maxDistance<=0)return null;
 const first=.22, stride=.31, eps=.035;
 const point=d=>({x:origin.x+dir.x*d,y:origin.y+dir.y*d,z:origin.z+dir.z*d});
 const surface=p=>p.y<=world.ground(p.x,p.z)+.008?'ground':(!world.open(p.x,p.z)?'wall':'');
 let a=first;
 for(let b=first;b<=maxDistance+stride;b+=stride){
  b=Math.min(b,maxDistance);
  const g=surface(point(b));
  if(g){
   let lo=a,hi=b;
   for(let i=0;i<5;i++){const m=(lo+hi)*.5;if(surface(point(m)))hi=m;else lo=m}
   const p=point(Math.max(first,lo-eps));
   p.distance=lo;
   p.surface=g;
   return p;
  }
  if(b===maxDistance)break;a=b;
 }
 return null;
}
