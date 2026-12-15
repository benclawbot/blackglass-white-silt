// A paper survey, not another scene. Nothing in this file controls a mission.
// Keep only the last ~300 m of a walk in memory. Draw once on pause/debrief.
import {sectorGrid, SECTOR_SIZE} from './campaign-mission.js';

const wash=[
 {symbol:'1',label:'Basin relay',x:0,z:-14},
 {symbol:'2',label:'Shelter breaker',x:3,z:-40},
 {symbol:'3',label:'Lift gate',x:0,z:-71.4}
];

export function routeClock(seconds){
 const elapsed=Math.max(0,Math.floor(seconds||0));
 return Math.floor(elapsed/60)+':'+String(elapsed%60).padStart(2,'0');
}
// Compare like-for-like whole seconds, just as they are stored locally.
export function runReadout(seconds,previous,win){
 const now=routeClock(seconds);
 if(!previous)return now;
 if(!win)return now+' · Best '+routeClock(previous);
 if(seconds===previous)return now+' · Best tied';
 const delta=seconds-previous;
 return now+' · '+(delta<0?'New best −':'+')+routeClock(Math.abs(delta))+(delta>0?' vs best':'');
}
export function nextSector(levels,completed,index){
 // After a jump into the finale, still offer a way back to unfinished work.
 for(let offset=1;offset<=levels.length;offset++){
  const item=levels[(index+offset)%levels.length];
  if(!completed.has(item.id))return item;
 }
 return null;
}
export function stopsFor(plan,s){
 const complete=s.screen==='win';
 const stops=plan?[...plan.objectives,{symbol:'X',label:plan.id==='beacon'?'Return to hub':'Exit'}]:wash;
 return stops.map(({symbol,label},index)=>{
  let status=plan?s.stationStates[symbol]:index<s.phase?'done':index===s.phase?'active':'locked';
  if(complete)status=(symbol==='X'||!plan||status==='done')?'done':'skipped';
  // The car is visited twice. Distinguish one load aboard from a fresh
  // locked platform without changing any mission flag or completion rule.
  if(plan?.id==='freight'&&symbol==='3'){
   const aboard=complete?2:Math.floor((s.phase||0)/2);
   label+=' · '+aboard+'/2';
  }
  return {symbol,label,status};
 });
}
export function createRouteLog(plan){
 const points=new Float32Array(1024);
 let cursor=0,count=0,priorSeconds=0,sheet;
 function sample(p){
  const last=(cursor+points.length-2)%points.length;
  if(count&&(p.x-points[last])**2+(p.z-points[last+1])**2<.36)return;
  points[cursor]=p.x;points[cursor+1]=p.z;
  cursor=(cursor+2)%points.length;
  count=Math.min(count+2,points.length);
 }
 function start(p,retriedSeconds=0){
  // A checkpoint timer starts again at zero. Don't count a final section
  // as a record for a whole level. A full restart clears the carry.
  priorSeconds=retriedSeconds>0?priorSeconds+retriedSeconds:0;
  cursor=count=0;
  sample(p);
 }
 function draw(canvas,stops,p,open){
  const ctx=canvas.getContext?.('2d');
  if(!ctx)return;
  // One sharp paper sheet at either scale. Reset rather than multiply
  // the transform when returning to a paused route repeatedly.
  const scale=(canvas.width||300)/300;
  ctx.setTransform?.(scale,0,0,scale,0,0);
  sheet??=survey(plan,open);
  const {x,y,markers}=sheet;
  ctx.fillStyle='#101d26';ctx.fillRect(0,0,300,300);
  ctx.fillStyle='#324651';
  for(let k=14;k<300;k+=34){ctx.fillRect(k,0,1,300);ctx.fillRect(0,k,300,1)}
  ctx.fillStyle='#55717d';
  for(const rect of sheet.floor)ctx.fillRect(...rect);
  ctx.beginPath();
  for(let n=0;n<count;n+=2){
   const i=(cursor-count+points.length+n)%points.length;
   ctx.lineTo(x(points[i]),y(points[i+1]));
  }
  ctx.lineTo(x(p.x),y(p.z));ctx.lineJoin=ctx.lineCap='round';
  ctx.lineWidth=11;ctx.strokeStyle='#0a1a23';ctx.stroke();
  ctx.lineWidth=5;ctx.strokeStyle='#ffcea2';ctx.stroke();
  // Plot only authored landmarks. No actors, objectives inferred from
  // hidden state, route recommendations, or continuously updating overlay.
  ctx.font='bold 28px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
  const px=x(p.x),py=y(p.z);
  for(const {symbol,status} of stops){
   const marker=markers[symbol],anchorX=x(marker.x),anchorY=y(marker.z);
   const current=status==='active',done=status==='done',choice=status==='available';
   let u=anchorX,v=anchorY;
   // At this map scale a badge spans several metres. Keep the actual
   // trail endpoint fixed and offset only the nearby label, with a leader.
   const dx=u-px,dy=v-py,d=Math.hypot(dx,dy);
   if(d<29){
    if(d>.1){u+=dx*(29-d)/d;v+=dy*(29-d)/d}
    if(d<=.1||u<22||u>278||v<22||v>278){
     // Near an edge use the closest safe alternative that also keeps
     // diagonal approaches clear of the player. Drawn only on pause.
     for(const [ox,oy] of [[0,29],[0,-29],[29,0],[-29,0]]){
      const a=anchorX+ox,b=anchorY+oy;
      if(a<22||a>278||b<22||b>278||Math.hypot(a-px,b-py)<29)continue;
      u=a;v=b;break;
     }
    }
    ctx.strokeStyle='#d4e1e7';ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(anchorX,anchorY);ctx.lineTo(u,v);ctx.stroke();
   }
   ctx.strokeStyle=current?'#171b20':choice||done?'#fff3db':'#889faa';
   ctx.fillStyle=current?'#ffb269':done?'#d0e3ec':'#121e26';
   ctx.lineWidth=choice?4:2.5;
   ctx.beginPath();ctx.arc(u,v,19,0,Math.PI*2);ctx.fill();ctx.stroke();
   ctx.fillStyle=current||done?'#101d26':'#fff9ed';
   ctx.fillText(symbol,u,v+1);
  }
  ctx.beginPath();
  ctx.arc(px,py,8,0,Math.PI*2);
  ctx.fillStyle='#fffaf2';ctx.strokeStyle='#10202b';ctx.lineWidth=4;ctx.fill();ctx.stroke();
 }
 return {start,sample,draw,elapsed:s=>priorSeconds+s.elapsed,get length(){return count/2}};
}

function survey(plan,open){
 const floor=[],markers={};
 if(plan){
  const grid=sectorGrid(plan),h=plan.rows.length,w=plan.rows[0].length;
  const step=274/Math.max(w,h),start=grid.locate('S');
  const x=pos=>150+(start.c+.5-w/2+pos/SECTOR_SIZE)*step;
  const y=pos=>150-(start.r+.5-h/2+(6-pos)/SECTOR_SIZE)*step;
  for(const key of '123X')markers[key]=grid.locate(key);
  for(let r=0;r<h;r++)for(const match of plan.rows[r].matchAll(/[^#]+/g)){
   const p=grid.point(r,match.index);
   floor.push([x(p.x)-step/2,y(p.z)-step/2,step*match[0].length+.5,step+.5]);
  }
  return {floor,x,y,markers};
 }
 // A compressed longitudinal section of the basin. Showing the two yards
 // side by side with the central wash is more readable than a 4:1 sliver.
 const x=pos=>156+pos*12.6, y=pos=>269+(pos-6)*3.05;
 for(const point of wash)markers[point.symbol]=point;
 for(let r=0;r<168;r++){
  const z=9.5-r*.5;
  let first=null;
  for(let c=0;c<=45;c++){
   const pos=-11+c*.5;
   if(c<45&&open(pos,z)){
    if(first===null)first=pos;
   }else if(first!==null){
    floor.push([x(first-.25),y(z-.25),x(pos)-x(first),2]);
    first=null;
   }
  }
 }
 return {floor,x,y,markers};
}
