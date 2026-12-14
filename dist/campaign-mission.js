// Original fictional route and utility objectives. Same small interface as
// the field record, no combat or mission-state coupling between the modes.
export const SECTOR_SIZE=3.4;
export function sectorGrid(plan) {
 const rows=plan.rows, i=rows.findIndex(row=>row.includes('S')), j=rows[i].indexOf('S');
 const point=(r,c)=>({x:(c-j)*SECTOR_SIZE,z:6-(r-i)*SECTOR_SIZE});
 const cell=(x,z)=>[i+Math.round((6-z)/SECTOR_SIZE),j+Math.round(x/SECTOR_SIZE)];
 const key=(r,c)=>r*rows[0].length+c;
 function walkable(r,c){return r>=0&&r<rows.length&&c>=0&&c<rows[0].length&&rows[r][c]!=='#'}
 function locate(symbol){
  for(let r=0;r<rows.length;r++){
   const c=rows[r].indexOf(symbol);if(c>=0)return {r,c,...point(r,c)};
  }
  return null;
 }
 return {rows,point,cell,key,walkable,locate};
}
function arrows(grid,t){
 const seen=new Map(),queue=[[t.r,t.c]];
 seen.set(grid.key(t.r,t.c),[t.r,t.c]);
 for(let i=0;i<queue.length;i++){
  const [r,c]=queue[i];
  for(const [dr,dc] of [[0,1],[1,0],[0,-1],[-1,0]]){
   const u=r+dr,v=c+dc,k=grid.key(u,v);
   if(!grid.walkable(u,v)||seen.has(k))continue;
   seen.set(k,[r,c]);queue.push([u,v]);
  }
 }
 return seen;
}
export function createCampaignMission(plan) {
 const grid=sectorGrid(plan);
 const list=plan.objectives.map((m,i)=>{
  const at=grid.locate(m.symbol??String(i+1));
  if(!at)throw Error('Missing sector marker');
  return {...m,...at,times:arrows(grid,at)};
 });
 const exit=grid.locate('X');
 if(!exit||!list.length)throw Error('Missing sector exit');
 exit.times=arrows(grid,exit);
 const origin=grid.locate('S'), first=list[0].times.get(grid.key(origin.r,origin.c));
 const headings=[[1,0],[-1,0],[0,1],[0,-1]].map(([dr,dc])=>{
  let steps=0;
  while(grid.walkable(origin.r+(steps+1)*dr,origin.c+(steps+1)*dc))steps++;
  return {angle:Math.atan2(-dc,dr),score:Math.min(steps,8)+(first?.[0]===origin.r+dr&&first?.[1]===origin.c+dc?0.5:0)};
 }).sort((a,b)=>b.score-a.score);
 const s={};
 let next=0,hold=0,cap=0;
 function note(msg,duration=4){s.caption=msg;cap=duration;}
 function restart(){
  next=0;hold=0;cap=0;
  Object.assign(s,{phase:0,phaseCount:list.length+1,stage:'sector',checkpoint:0,
   spawn:{x:0,z:6,heading:headings[0].angle},objective:list[0].label,target:{x:list[0].x,z:list[0].z},station:{x:list[0].x,z:list[0].z},progress:0,caption:'',
   prompt:'',screen:'',actors:[],shots:[],hp:100,maxHp:100,elapsed:0,cleared:0,total:list.length});
  note(plan.brief||'Follow the marker through the yard.');
  return s;
 }
 function tick(dt,p,use){
  if(s.screen)return s;
  s.elapsed+=dt;
  if(cap>0&&(cap-=dt)<=0)s.caption='';
  const m=list[next]||exit;
  const [r,c]=grid.cell(p.x,p.z);
  const near=Math.hypot(p.x-m.x,p.z-m.z)<=1.38;
  const same=r===m.r&&c===m.c;
  const waypoint=!same&&grid.walkable(r,c)&&m.times.get(grid.key(r,c));
  s.station={x:m.x,z:m.z};
  s.target=waypoint?grid.point(...waypoint):{x:m.x,z:m.z};
  s.objective=next<list.length?m.label:'Reach the exit';
  s.prompt=near&&next<list.length?'HOLD · '+(m.verb||'ACTIVATE'):'';
  if(near&&next===list.length){
    s.target={x:m.x,z:m.z};s.screen='win';s.caption='';s.progress=1;return s;
  }
  hold=near&&use?hold+dt:0;
  s.progress=Math.min(1,hold/0.85);
  if(next<list.length&&hold+1e-7>=0.85){
   next++;hold=0;s.progress=0;s.checkpoint=s.phase=next;s.cleared=next;
   s.prompt='';
   note(m.done || (list[next]?'Done. Follow the marker to the next station.':'All stations ready. Take either route to the exit.'));
   s.objective=list[next]?.label||'Reach the exit';
   const a=list[next]||exit;s.target=s.station={x:a.x,z:a.z};
  }
  return s;
 }
 restart();
 return {state:s,restart,tick,hit:()=>false};
}
