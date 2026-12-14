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
// A route table is baked once per sign. Entries carry both the next turn and
// length to the destination. Choosing a different branch never invalidates it.
function routes(grid,destination){
 const {r,c}=destination;
 const table=new Map([[grid.key(r,c),{r,c,steps:0}]]), queue=[[r,c]];
 for(let i=0;i<queue.length;i++){
  const [r,c]=queue[i],steps=1+table.get(grid.key(r,c)).steps;
  for(const [dr,dc] of [[0,1],[1,0],[0,-1],[-1,0]]){
   const u=r+dr,v=c+dc,k=grid.key(u,v);
   if(!grid.walkable(u,v)||table.has(k))continue;
   table.set(k,{r,c,steps});queue.push([u,v]);
  }
 }
 return table;
}

const HOLD='hold',PASS='pass',EXIT='X',RADIUS=1.38;
const step=(kind,choices,hint='')=>({kind,choices,hint});
const leave=()=>step('exit',EXIT,'Follow the arrows to the exit.');
const instructions={
 relay:()=>[step(HOLD,'12','Both aerials are open. Choose either first.'),
            step(HOLD,'12','One aerial left. Then we can reach the crew.'),step(HOLD,'3'),leave()],
 pumps:()=>[step(HOLD,'1'),step('race','2'),step('race','3'),leave()],
 kilns:()=>[step('heat','1'),step('heat','2'),step(PASS,'3'),leave()],
 glass:()=>[step('align','1'),step('align','2'),step(HOLD,'3'),leave()],
 freight:()=>[step('pickup','12'),step('unload','3'),step('pickup','12'),step('unload','3'),leave()],
 turbine:()=>[step('pulse','1'),step('pulse','2'),step('pulse','3'),leave()],
 reservoir:()=>[step('still','123'),step('still','123'),leave()],
 archive:()=>[step(HOLD,'1'),step('deduce','23'),leave()],
 lift:()=>[step(HOLD,'1'),step('lift','32'),leave()],
 beacon:()=>[step(HOLD,'123','Light any two beacons.'),step(HOLD,'123','One more beacon will open the hub.'),step('finale','X123')]
};
const groundDistance=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
const orientationDelta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));

export function createCampaignMission(plan,{random=Math.random}={}){
 const grid=sectorGrid(plan), origin=grid.locate('S');
 const items=plan.objectives.map((m,i)=>({...m,symbol:m.symbol??String(i+1)}));
 if(!items.length)throw Error('Missing sector marker');
 const byId={};
 for(const item of [...items,{symbol:EXIT,label:'Reach the exit'}]){
  const pos=grid.locate(item.symbol);
  if(!pos)throw Error('Missing sector marker '+item.symbol);
  byId[item.symbol]={...item,...pos,routes:routes(grid,pos)};
 }
 const steps=Object.hasOwn(instructions,plan.id)?instructions[plan.id]():
  [...items.map(m=>step(HOLD,m.symbol)),leave()];
 const s={}, done=new Set();
 let phase, stage, available, at, optionsKey, active, memo, memoUntil;
 let countdown, retryCount, cargo, missed, mustRelease, heating, pulseClock, earlyUntil;
 let stillOrigin, elapsedNear, earlierUse, archiveAnswer;

 function note(message,seconds=4){
  memo=message; memoUntil=s.elapsed+seconds;
 }
 function clearGesture(){
  elapsedNear=heating=pulseClock=0;
  stillOrigin=null;mustRelease=earlierUse=false;earlyUntil=0;
  s.prompt='';s.progress=0;s.alignment=null;s.windowOpen=false;
 }
 function distance(p,m){
  const [r,c]=grid.cell(p.x,p.z);
  const route=m.routes.get(grid.key(r,c));
  if(!route||!route.steps)return groundDistance(p,m);
  return (route.steps-1)*SECTOR_SIZE+groundDistance(p,grid.point(route.r,route.c));
 }
 function transition(index,p,report=''){
  phase=index;stage=steps[phase];clearGesture();
  s.phase=s.checkpoint=s.cleared=index;s.action=stage.kind;
  at=null;optionsKey='';active='';
  available=[...stage.choices].filter(k=>!done.has(k));
  if(!available.length)throw Error('No active destination');
  // Promote the nearest current choice; once a route is chosen it stays
  // legible, even where two routes happen to be the same length.
  if(!['lift','finale'].includes(stage.kind))
   available.sort((a,b)=>distance(p,byId[a])-distance(p,byId[b]));
  if(stage.kind==='race'){
   countdown=Math.ceil(distance(p,byId[available[0]])/2.6)+6+retryCount*10;
  }else if(stage.kind==='lift'){
   countdown=40;
  }else if(stage.kind!=='recharge')countdown=0;
  s.remaining=countdown;
  note(report||stage.hint);
  guide(p);
 }
 function guide(p){
  const targetId=available.find(id=>groundDistance(p,byId[id])<=RADIUS)||available[0];
  const m=byId[targetId],isNear=groundDistance(p,m)<=RADIUS;
  if(active!==targetId||isNear!==Boolean(at)){
   clearGesture();active=targetId;at=isNear?targetId:null;
  }
  const key=active+available.join('');
  if(key!==optionsKey){
   optionsKey=key;
   const paint={};
   for(const id of Object.keys(byId))paint[id]=id===active?'active':
    available.includes(id)?'available':done.has(id)?'done':'locked';
   s.stationStates=paint;
  }
  const [r,c]=grid.cell(p.x,p.z);
  const route=m.routes.get(grid.key(r,c));
  s.stationId=targetId;
  if(s.station?.x!==m.x||s.station?.z!==m.z)s.station={x:m.x,z:m.z};
  s.target=route?.steps?grid.point(route.r,route.c):s.station;
  s.routeDistance=groundDistance(p,s.target)+Math.max(0,(route?.steps??0)-1)*SECTOR_SIZE;
  s.objective=m.label;
  s.caption=s.elapsed<memoUntil?memo:stage.hint;
  s.prompt='';s.progress=0;
  return m;
 }
 function advance(m,p,report=m.done){
  if(stage.kind!=='unload'||phase===3)done.add(m.symbol);
  missed=0;retryCount=0;
  transition(phase+1,p,report);
 }
 function finish(ending){
  s.screen='win';s.progress=1;s.ending=ending||plan.ending;
  s.caption='';s.prompt='';s.remaining=0;
 }
 function restart(){
  done.clear();retryCount=missed=0;cargo='';countdown=0;
  archiveAnswer=plan.id==='archive'?(random()<.5?'2':'3'):null;
  Object.assign(s,{phaseCount:steps.length,stage:'sector',screen:'',actors:[],shots:[],
    hp:100,maxHp:100,elapsed:0,total:steps.length-1,ending:'',carrying:'',bonus:false});
  transition(0,origin,plan.brief||'Follow the marker.');
  const first=byId[s.stationId].routes.get(grid.key(origin.r,origin.c));
  // Prefer a long opening vista; choose the first destination on ties.
  const headings=[[1,0],[-1,0],[0,1],[0,-1]].map(([dr,dc])=>{
   let n=0;
   while(grid.walkable(origin.r+(n+1)*dr,origin.c+(n+1)*dc))n++;
   const leads=first?.r===origin.r+dr&&first?.c===origin.c+dc;
   return {angle:Math.atan2(-dc,dr),score:Math.min(n,8)+(leads ? .5 : 0)};
  }).sort((a,b)=>b.score-a.score);
  s.spawn={x:0,z:6,heading:headings[0].angle};
  return s;
 }
 function hold(dt,use,verb,seconds=.85){
  s.prompt='HOLD · '+verb;
  elapsedNear=use?elapsedNear+dt:0;
  s.progress=Math.min(1,elapsedNear/seconds);
  return elapsedNear+1e-7>=seconds;
 }
 function tick(dt,p,use=false){
  if(s.screen)return s;
  s.elapsed+=dt;
  const m=guide(p);
  const pressed=use&&!earlierUse, released=!use&&earlierUse;
  earlierUse=use;
  switch(stage.kind){
   case 'exit':
    if(at)finish();
    break;
   case PASS:
    if(at)advance(m,p);
    break;
   case HOLD:
    if(at&&hold(dt,use,m.verb))advance(m,p);
    break;
   case 'race':{
    countdown=Math.max(0,countdown-dt);s.remaining=countdown;
    s.objective=m.label+' · '+Math.ceil(countdown)+'s';
    s.caption='Run through the lit ring. No button needed.';
    if(at){advance(m,p);break;}
    if(!countdown){
     // Missed leg only: no teleport, no repeated opening, unlimited grace.
     const retryAt=steps[phase-1].choices[0];retryCount++;
     stage=step('recharge',retryAt,'Return to the last ring to restart this leg.');
     available=[retryAt];s.action=stage.kind;clearGesture();
     note('The water caught up. Recharge for 10 extra seconds.');
     guide(p);
    }
    break;
   }
   case 'recharge':
    s.objective='Recharge · '+m.label;
    if(at&&hold(dt,use,'Recharge',.6))transition(phase,p,'Pressure restored.');
    break;
   case 'heat':{
    if(!at){if(s.elapsed>=memoUntil)s.caption='Hold and release between 50% and 85%.';break;}
    if(mustRelease){s.prompt='LET GO';s.caption='Too hot. Let go and try again.';if(!use)mustRelease=false;break;}
    const assisted=missed>=2;
    if(use)heating+=dt;
    const amount=heating/2.8, inBand=amount>=.5&&amount<=.85;
    s.progress=Math.min(1,amount);
    s.caption=assisted?'Assisted heat: hold to 50%.':inBand?'Release now to lock the heat.':'Let go between 50% and 85%.';
    s.prompt=inBand?'RELEASE':'HOLD · Heat';
    if((released&&inBand)||(assisted&&amount>=.5)){advance(m,p);break;}
    if(amount>.85||released){
     missed++;mustRelease=use;heating=0;s.progress=0;
     if(released)earlyUntil=s.elapsed+1.5;
    }
    if(s.elapsed<earlyUntil&&!use&&!assisted)s.caption='Too soon. Hold to at least 50%.';
    break;
   }
   case 'align':{
    if(!at){if(s.elapsed>=memoUntil)s.caption='Enter the mirror ring. Drag to find the signal.';break;}
    const angle=phase===0?Math.PI/2:-Math.PI/2;
    const delta=orientationDelta(angle,p.heading??0);
    s.alignment=delta;s.routeDistance=0;
    s.target={x:p.x-2*Math.sin(angle),z:p.z-2*Math.cos(angle)};
    const aligned=Math.abs(delta)<.22;
    elapsedNear=aligned?elapsedNear+dt:0;
    s.progress=Math.min(1,elapsedNear/1.15);
    s.caption=aligned?'Reflection aligned. Stay still.':('Drag '+(delta>0?'left':'right')+' to align · '+Math.round(Math.abs(delta)*180/Math.PI)+'°');
    s.objective=aligned?'Lock · '+Math.floor(s.progress*100)+'%':'Find the reflection';
    if(s.progress===1)advance(m,p);
    break;
   }
   case 'pickup':
    if(s.elapsed>=memoUntil)s.caption=phase===0?'Walk through either supply ring.':'One more crate. Bring it to the same car.';
    if(at){cargo=m.label;s.carrying=cargo;advance(m,p,cargo+' collected. Head to the freight car.');}
    break;
   case 'unload':
    s.objective='Deliver '+cargo.toLowerCase();
    if(s.elapsed>=memoUntil)s.caption='Carrying one crate. Unload at 03.';
    if(at&&hold(dt,use,'Unload',.65)){
     s.carrying='';advance(m,p,phase===1?'First crate aboard. Go back for the other.':m.done);
    }
    break;
   case 'pulse':{
    if(!at){if(s.elapsed>=memoUntil)s.caption='Enter a rotor ring to catch its pulse.';break;}
    pulseClock+=dt;
    const period=2.5-.2*phase, left=period-pulseClock%period;
    s.windowOpen=left<=.85;
    s.prompt=use?'HOLD · Assist':s.windowOpen?'TAP · NOW':'WAIT · '+(left-.85).toFixed(1)+'s';
    s.caption=use?'Keep holding to finish automatically.':'Tap on NOW, or hold for 4 seconds to sync.';
    elapsedNear=use?elapsedNear+dt:0;s.progress=Math.min(1,elapsedNear/4);
    if((pressed&&s.windowOpen)||s.progress===1)advance(m,p);
    break;
   }
   case 'still':{
    if(!at){if(s.elapsed>=memoUntil)s.caption=phase===0?'Choose any two rings. Stop inside to take a reading.':'One more reading, then find the exit.';break;}
    if(!stillOrigin||groundDistance(p,stillOrigin)>.12){
     stillOrigin={x:p.x,z:p.z};elapsedNear=0;
    }else elapsedNear+=dt;
    s.progress=Math.min(1,elapsedNear/2.5);
    s.caption='Release the stick. Motion restarts this reading.';
    s.objective='Settling · '+Math.floor(s.progress*100)+'%';
    if(s.progress===1)advance(m,p,phase===1?'Two readings in. The lift route is safe.':m.done);
    break;
   }
   case 'deduce':{
    const present=archiveAnswer==='2'?'09':'04';
    s.objective=at?m.label:'Find missing badge';
    s.caption='Shift: 04, 07, 09. Gate: 07, '+present+'. Report at 02 Vale (04) or 03 Lin (09).';
    if(available.length===1)s.caption='That worker checked out. Report at the other desk.';
    else if(!at)s.caption+=' Arrow: desk 0'+active+'.';
    if(at&&hold(dt,use,m.label,.7)){
     if(m.symbol===archiveAnswer)advance(m,p,m.done);
     else{available=available.filter(k=>k!==m.symbol);clearGesture();guide(p);}
    }
    break;
   }
   case 'lift':{
    countdown=Math.max(0,countdown-dt);s.remaining=countdown;
    if(!countdown&&available.length>1){available=['3'];guide(p);}
    if(countdown){
     s.objective='Cage · '+Math.ceil(countdown)+'s';
     s.caption='Wait at 03, or take the west path to 02 for a faster ride.';
     if(at==='2'&&hold(dt,use,'Boost',.7)){
      countdown=s.remaining=0;done.add('2');s.bonus=true;
      available=['3'];note('Fast winch engaged. Meet the cage at 03.');guide(p);
     }
    }else{
     s.objective='Board at 03';
     if(s.elapsed>=memoUntil)s.caption='The cage has arrived. Enter the upper ring.';
     if(at==='3')advance(byId['3'],p);
    }
    break;
   }
   case 'finale':
    if(at===EXIT){
     finish(s.bonus?'All three beams cut through the storm. Twelve out of twelve, home at first light.':
      'The crew found the hub. The last shuttle waits for daylight.');
    }else if(at&&hold(dt,use,'Light')){
     done.add(m.symbol);s.bonus=true;available=[EXIT];s.cleared=s.total=3;
     note('All three beams are lit. Meet everyone at the hub.');guide(p);
    }else{
     s.objective=at?m.label:'Return to hub';
     s.caption=s.bonus?'All three beacons lit. Bring everyone home.':'Enter the hub now or light the last beacon for the dawn ending.';
    }
    break;
  }
  return s;
 }
 restart();
 return {state:s,restart,tick,hit:()=>false};
}
