import * as T from './vendor/three.module.min.js';
import { buildWorld } from './world.js';
import { createCast } from './cast.js';
import { createMission } from './mission.js';
import { CAMPAIGN_LEVELS } from './campaign-levels.js';
import { buildCampaignWorld } from './campaign-world.js';
import { createCampaignMission } from './campaign-mission.js';
import { makeViewProp } from './viewprop.js';
import { createSetpiece } from './setpiece.js';
import { installCinema } from './cinema.js';
import { installWater } from './water.js';
import { installScans } from './scanfield.js';
import { createEffects } from './effects.js';
import { visibleContact } from './visible_contact.js';
import { createSoundscape } from './soundscape.js';
import { createGraphicsControls } from './quality-policy.js';
import { createRenderBudget } from './render-budget.js';
import { installMobileVisibility } from './mobile-visibility.js';
import { createMobileEdges, createEdgeBudget } from './mobile-edges.js';
import { createSceneLoad } from './scene-load.js';
import { createPresentationRig } from './presentation-rig.js';
import { createPresentationLens, allowLens, allowMobileLens } from './presentation-lens.js';
import { captureFov, captureStrength, createCapturePressure, createCaptureGpuMeter, updateMeter, captureClock } from './bodycam-pipeline.js';
const $=id=>document.getElementById(id);
const chapterKey=(()=>{
 try{return new URL(window.location.href).searchParams.get('chapter')||''}catch{return ''}
})();
const chapterIndex=CAMPAIGN_LEVELS.findIndex(level=>level.id===chapterKey);
const chapter=CAMPAIGN_LEVELS[chapterIndex]||null;
function openChapter(id){
 if(!window.location?.href)return;
 const page=new URL(window.location.href);
 if(CAMPAIGN_LEVELS.some(level=>level.id===id))page.searchParams.set('chapter',id);
 else page.searchParams.delete('chapter');
 page.hash='';
 window.location.assign(page.href);
}
for(const picker of [$('chapterSelect'),$('pauseSelect')]){
 for(const [i,level] of CAMPAIGN_LEVELS.entries()){
  const row=document.createElement('option');
  row.value=level.id;row.textContent=(i+1)+'. '+level.title;
  picker.append(row);
 }
 picker.value=chapter?.id||'';
}
$('chapterGo').addEventListener('click',()=>openChapter($('chapterSelect').value));
$('pauseLoad').addEventListener('click',()=>openChapter($('pauseSelect').value));
$('campaignNext').addEventListener('click',()=>openChapter(CAMPAIGN_LEVELS[chapterIndex+1]?.id));
// Return to the title without unloading the live scene. Only a deliberate
// restart or level load should discard a paused run.
$('campaignMenu').addEventListener('click',()=>{
 const held=mode==='pause';
 slate('title');
 $('continueGame').hidden=!held;
 text('start',held?'RESTART':'BEGIN MISSION');
 $('chapterSelect').value=chapter?.id||'';
 cover.scrollTop=0;
 (held?$('continueGame'):$('chapterSelect')).focus?.({preventScroll:true});
});
$('continueGame').addEventListener('click',event=>{
 if(!ready||mode!=='title'||$('continueGame').hidden)return;
 cover.hidden=true;mode='pause';resume(event);
});
if(chapter){
 $('synopsis').textContent=chapter.brief;
 $('chapterBadge').hidden=false;
 $('chapterBadge').textContent=(chapter.modeTitle||'Recovery')+' · '+String(chapterIndex+1).padStart(2,'0')+' / 10 · '+chapter.title;
}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const canvasHost=$('world'), hud=$('hud'), cover=$('cover'), end=$('end');
const mobile=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0;
const quiet=matchMedia('(prefers-reduced-motion:reduce)').matches;
document.body.classList.toggle('touch',mobile);
const scene=new T.Scene();
const camera=new T.PerspectiveCamera(65,1,.065,185);
const viewScene=new T.Scene();
const viewCam=new T.PerspectiveCamera(63,1,.035,9);
const input={keys:new Set(),move:null,look:null,shoot:null,use:null,fire:false,fireEdge:0,working:false,mx:0,my:0};
const player={x:0,z:6,h:1.54,heading:0,tilt:0};
let sceneWorld, cast, mission, setpiece, cinema, water, fx, renderer, ready=false, mode='title', last=0, time=0, beat=0;
let energy=8, cooldown=0, reloading=0, kicked=0, hitFlash=0, harm=0, frame=0;
let gait=0, lean=0, headYaw=0, headPitch=0, followYaw=0, followPitch=0;
let dustStep=0, impactFrom=null;
const rig=createPresentationRig();
let bodycam=false,focusButton=false,focusMouse=null,deadzone=.57,bodycamStrength=.86,baseFov=65,travelSpeed=0,previousGround=null;
let lensDamage=0,stepPulse=false,recordHud=true,quietHud=false,recordSecond=-1;
const capturePressure=createCapturePressure(mobile);
let lensBlend=null;
const optical={strength:0,time:0,panX:0,panY:0,exposure:1,whiteBalance:0,focus:0,damage:0,wet:0,
  flareX:0,flareY:0,flarePower:0,economy:false};
const glints=[];
const projectedLight=new T.Vector3();
const captureTheme=({
 pumps:[.24,-.55,.95], archive:[.41,.68,.01],lift:[.37,.43,.30],
 kilns:[.65,.72,.08],glass:[.84,-.28,.32],relay:[.68,-.42,.15],
 freight:[.69,.16,.10],turbine:[.82,.31,.12],reservoir:[.22,-.61,.33],beacon:[.46,.58,.25]
})[chapter?.theme]||[.55,-.36,.38];
const activeCapture=()=>captureStrength(bodycam&&mode==='play',quiet,bodycamStrength);
const flashRestore=new T.Vector3(),flashAt=new T.Vector3();
let worldFlashUntil=-1;
let lens=null,captureGpu=null;
const lensSetting='blackglass:white-silt:bodycam:1';
try{
 const pref=JSON.parse(window.localStorage.getItem(lensSetting)||'{}');
 bodycam=pref.on===true;
 if(Number.isFinite(pref.deadzone))deadzone=clamp(pref.deadzone,0,1);
 if(Number.isFinite(pref.strength))bodycamStrength=clamp(pref.strength,0,1);
 recordHud=pref.hud!==false;
 quietHud=pref.minimalHud===true;
}catch{}
function syncPresentation(save=false){
 text('bodycam',bodycam?'BODYCAM':'FIELD CAM');
 $('bodycam').setAttribute('aria-pressed',String(bodycam));
 $('bodycamDeadzone').value=String(deadzone);
 $('bodycamDeadzone').disabled=!bodycam;
 $('bodycamStrength').value=String(bodycamStrength);
 $('bodycamStrength').disabled=!bodycam;
 text('bodycamStrengthValue',Math.round(bodycamStrength*100)+'%');
 $('bodycamHud').setAttribute('aria-pressed',String(recordHud));
 $('bodycamHud').disabled=!bodycam;
 text('bodycamHud',recordHud?'REC ON':'REC OFF');
 const strength=activeCapture();
 syncCaptureHud();
 document.body.classList.toggle('bodycam',strength>0);
 document.body.style?.setProperty?.('--capture-opacity',String(strength));
 $('captureHud').hidden=strength<=0||!recordHud;
 soundscape.setBodycam?.(strength);
 if(strength<=0)$('captureCrack').style.opacity='0';
 capturePressure.reset();
 if(!bodycam)lens?.reset();
 captureGpu?.reset();
 if(save)try{window.localStorage.setItem(lensSetting,JSON.stringify({on:bodycam,deadzone,strength:bodycamStrength,hud:recordHud,minimalHud:quietHud}));}catch{}
}
function syncCaptureHud(){
 const enabled=activeCapture()>0&&quietHud;
 $('bodycamQuietHud').disabled=!bodycam;
 $('bodycamQuietHud').setAttribute('aria-pressed',String(quietHud));
 text('bodycamQuietHud',quietHud?'HUD: MINIMAL':'HUD: STANDARD');
 document.body.classList.toggle('capture-minimal',enabled);
}
function syncFocus(){
 $('focus').setAttribute('aria-pressed',String(focusButton));
}
function text(id,s){const node=$(id);if(node.textContent!==s)node.textContent=s}

let prop;
const fxLight=new T.PointLight(0xffad6c,0,7);scene.add(fxLight);
const soundscape = createSoundscape({sector:chapter?.theme,open:(x,z)=>sceneWorld?.open?.(x,z)??true});
syncPresentation();syncFocus();
const renderBudget = createRenderBudget();
let mobileEdges=null, edgeBudget=null;
let staticSlate=null, slateExposure;
const graphics = createGraphicsControls({get:$,host:window,doc:document,mobile,budget:renderBudget,resize:zoomSize});
function zoomSize(){
 staticSlate=null;
 if(!renderer)return;
 edgeBudget?.reset();
 const w=innerWidth,h=innerHeight;
 renderer.setPixelRatio(renderBudget.ratio(devicePixelRatio||1,w,h,mobile));
 renderer.setSize(w,h,false);camera.aspect=w/h;baseFov=w<h?66:60;camera.fov=baseFov;camera.updateProjectionMatrix();viewCam.aspect=w/h;viewCam.updateProjectionMatrix();
 graphics.refresh();
}
// Touch look is independent of graphics quality and of any mouse or pen
// connected to a touch screen. Keep storage access out of pointer movement.
let touchLook=1;
if(mobile){
 const key='blackglass:white-silt:touch-look:1', slider=$('touchLook');
 function showLook(value){
  touchLook=Number.isFinite(value)&&value>=.6&&value<=1.6 ? Math.round(value*10)/10 : 1;
  slider.value=String(touchLook);
  const display=touchLook.toFixed(1);
  text('touchLookValue',display+'×');
  slider.setAttribute('aria-valuetext',display+' times'+(touchLook===1?' (default)':''));
 }
 let saved;
 try{saved=JSON.parse(window.localStorage.getItem(key))}catch{}
 showLook(saved);
 $('lookRow').hidden=false;
 slider.addEventListener('input',()=>showLook(Number(slider.value)));
 slider.addEventListener('change',()=>{
  try{window.localStorage.setItem(key,String(touchLook));$('lookNotice').hidden=true}
  catch{$('lookNotice').hidden=false}
 });
}
function aim(dx,dy,scale=1){
 player.heading-=dx*.0029*scale;player.tilt=clamp(player.tilt-dy*.00265*scale,-1.22,1.09);
}
function clearInput(){
 input.keys.clear();input.move=input.look=input.shoot=input.use=null;
 input.mx=input.my=0;input.fire=input.working=false;input.fireEdge=0;focusMouse=null;focusButton=false;syncFocus();
 const s=$('stick').querySelector('i');s.style.transform='translate(-50%,-50%)';$('fire').classList.remove('held');
}
function lockLook(event){
 if(event?.pointerType==="touch" || event?.pointerType==="pen" || !canvasHost.requestPointerLock)return;
 try{const p=canvasHost.requestPointerLock();if(p?.catch)p.catch(()=>{})}catch{}
}
// Keep location and mission blockers legible when the navigation line settles.
// The actual mission timer and inputs are never driven by UI transitions.
let shownObjective='', announcedAt=0, shownPhase=-1, shownHealth=-1;
function updateReadout(s, direction, impact, rounds, resetting){
 if(shownPhase!==s.phase){
  shownPhase=s.phase;
  text('phase','0'+(s.phase+1));
  $('phase').setAttribute('aria-label','Section '+(s.phase+1)+' of '+(s.phaseCount??3));
 }
 if(shownObjective!==s.objective || s.elapsed<announcedAt){
  shownObjective=s.objective;
  announcedAt=s.elapsed;
  text('objective',s.objective);
 }
 const urgent=!!s.prompt || s.stage==='charge' || s.objective.includes(' · ');
 $('task').classList.toggle('settled',!urgent && s.elapsed-announcedAt>=4);
 text('bearing',direction);
 text('radio',s.caption||'');
 text('impact',impact);
 const hp=Math.ceil(clamp(s.hp/s.maxHp,0,1)*100);
 if(shownHealth!==hp){
  shownHealth=hp;
  text('health',hp+'%');
  $('health').setAttribute('aria-label','Health '+hp+'%');
  $('healthFill').style.transform='scaleX('+hp/100+')';
  $('vitals').classList.toggle('critical',hp<=30);
 }
 text('rounds',resetting?'RESETTING':('0'+rounds));
 $('rounds').classList.toggle('resetting',resetting);
 $('capacity').hidden=resetting;
}
function begin(checkpoint=false,event){
 if(!ready)return;graphics.resetMeter();soundscape.start(true);renderBudget.reset();clearInput();mission.restart(checkpoint);
 const s=mission.state.spawn;player.x=s.x;player.z=s.z;player.heading=s.heading??0;player.tilt=0;player.h=sceneWorld.ground(player.x,player.z)+1.54;
 energy=8;cooldown=reloading=kicked=hitFlash=harm=0;
 gait=lean=beat=followYaw=followPitch=dustStep=0;impactFrom=null;fx.reset();
 headYaw=player.heading;headPitch=player.tilt;mode='play';
 previousGround=null;travelSpeed=0;worldFlashUntil=-1;lensDamage=0;stepPulse=false;recordSecond=-1;rig.reset();syncPresentation();
 cast.reset();cover.hidden=end.hidden=true;hud.hidden=false;
 shownObjective='';
 updateReadout(mission.state,bearing(mission.state.target),'',energy,false);
 if(!mobile||event?.pointerType==="mouse")lockLook(event);
}
function slate(next){
 if(mode===next)return;
 mode=next;syncPresentation();lens?.reset();clearInput();renderBudget.reset();fx?.reset();document.exitPointerLock?.();hud.hidden=true;$('fall').style.opacity='0';
 soundscape.stop(next);
 if(next==='title'){$('continueGame').hidden=true;cover.append($('visuals'));$('visuals').hidden=!ready;cover.hidden=false;end.hidden=true;return}
 end.append($('visuals'));
 cover.hidden=true;end.hidden=false;
 const c=mission.state;
 text('endTitle',next==='pause'?'PAUSED':next==='win'?(chapter?'SECTOR CLEAR':'LIFT AWAY'):'SIGNAL LOST');
 text('endSummary',next==='pause'?(chapter?chapter.title:'Original Field Record'):next==='win'?(chapter?(c.ending||chapter.ending||(chapterIndex===CAMPAIGN_LEVELS.length-1?'The final beacon is lit. The quarry crew is clear.':'All stations complete. The route is open to the next sector.')):'The last crew is clear of the basin.'):'Retry from the last completed section.');
 text('retry',next==='pause'?'RESUME':next==='win'?'PLAY AGAIN':'RETRY CHECKPOINT');
 $('reset').hidden=next==='win';
 $('campaignNext').hidden=!(chapter&&next==='win'&&chapterIndex+1<CAMPAIGN_LEVELS.length);
 $('pauseSelect').value=chapter?.id||'';
 end.scrollTop=0;
 $('retry').focus?.({preventScroll:true});
}
function resume(event){if(mode==='pause'){graphics.resetMeter();mode='play';syncPresentation();hud.hidden=false;end.hidden=true;soundscape.start();if(!mobile||event?.pointerType==="mouse")lockLook(event)}}
function path(x,z,r=.24){
 return sceneWorld.open(x,z) && sceneWorld.open(x-r,z) && sceneWorld.open(x+r,z) && sceneWorld.open(x,z-r) && sceneWorld.open(x,z+r);
}
function walk(dt){
 stepPulse=false;
 const m=input.keys, f=(m.has('KeyW')||m.has('ArrowUp')?1:0)-(m.has('KeyS')||m.has('ArrowDown')?1:0)-input.my;
 const s=(m.has('KeyD')||m.has('ArrowRight')?1:0)-(m.has('KeyA')||m.has('ArrowLeft')?1:0)+input.mx;
 const scale=(m.has('ShiftLeft')?5.25:4.2)*dt/Math.max(1,Math.hypot(f,s));
 const a=player.heading,dx=(Math.cos(a)*s-Math.sin(a)*f)*scale,dz=(-Math.sin(a)*s-Math.cos(a)*f)*scale;
 const prevX=player.x,prevZ=player.z;
 if(path(player.x+dx,player.z+.07*dz))player.x+=dx;
 if(path(player.x,player.z+dz))player.z+=dz;
 const travel=Math.hypot(player.x-prevX,player.z-prevZ), step=1-Math.exp(-dt*13);
 const help=quiet?0:1,speed=travel/Math.max(.001,dt);travelSpeed=speed;
 gait+=(Math.min(1,speed/4.3)*help-gait)*step;
 const stride=beat+travel*5.3,cycle=Math.PI*2;
 stepPulse=stride>=cycle;
 beat=stride%cycle;
 const capture=activeCapture();
 if(stepPulse&&capture>0)rig.impulse('step',(.34+clamp(speed/5.25,0,1)*.52)*capture);
 dustStep+=travel;
 if(dustStep>.77){
  dustStep%=.77;fx.emit('step',{x:player.x,z:player.z},.48);
  if(capture<=0&&speed>4.55)rig.impulse('step',.26);
 }
 const sideways=(Math.cos(a)*(player.x-prevX)-Math.sin(a)*(player.z-prevZ))/Math.max(.001,dt);
 lean+=(clamp(sideways/5.3,-1,1)*help-lean)*step;
 const bob=(Math.sin(2*beat)*.017+Math.sin(beat)*.007)*gait;
 const ground=sceneWorld.ground(player.x,player.z);
 if(previousGround!==null&&travel>.025&&ground<previousGround-.055)rig.impulse('land',Math.min(.55,(previousGround-ground)*3.2));
 previousGround=ground;
 const h=ground+1.53+bob;
 player.h+=(h-player.h)*Math.min(1,dt*12);
}
const cameraDirection=new T.Vector3(), rayFrom=new T.Vector3(), actorTorso=new T.Vector3();
function watchMotion(dt){
 const span=1-Math.exp(-dt*16);
 const yaw=Math.atan2(Math.sin(player.heading-headYaw),Math.cos(player.heading-headYaw));
 const pitch=player.tilt-headPitch, ease=Math.max(dt,.01);
 followYaw+=(clamp(yaw/ease,-3.5,3.5)*(quiet?0:1)-followYaw)*span;
 followPitch+=(clamp(pitch/ease,-2.8,2.8)*(quiet?0:1)-followPitch)*span;
 headYaw=player.heading;headPitch=player.tilt;
}
function alignCamera(){
 camera.position.set(player.x,player.h,player.z);
 camera.rotation.set(player.tilt,player.heading,.016*lean+.006*Math.sin(beat)*gait,'YXZ');
 camera.updateMatrixWorld();camera.getWorldDirection(cameraDirection);
}
function activate(){
 if(cooldown>0||reloading>0)return false;
 if(energy<=0){reloading=.83;return false}
 energy--;cooldown=.158;kicked=1;soundscape.cue('shot');
 const f=camera.getWorldDirection(cameraDirection), a=rayFrom.copy(camera.position);
 // Short lighting accent and a cosmetic kick. Neither changes the hit ray.
 rig.impulse('shot',.56);
 if(!quiet){
  flashAt.copy(a).addScaledVector(f,.46);
  if(sceneWorld.open(flashAt.x,flashAt.z))worldFlashUntil=frame+2;
 }
 let first=null, hitRange=20, size=mobile?.49:.36;
 for(const actor of mission.state.actors){
  if(!(actor.hp>0))continue;
  actorTorso.set(actor.x,sceneWorld.ground(actor.x,actor.z)+1.22-.29*(1-(actor.wake??1)),actor.z).sub(a);
  const distance=actorTorso.dot(f);
  if(distance<=.25||distance>hitRange||actorTorso.lengthSq()-distance*distance>(size+distance*.015)**2)continue;
  let occluded=false;
  for(let k=1;k<Math.floor(distance/.63);k++)if(!sceneWorld.open(a.x+f.x*k*.63,a.z+f.z*k*.63)){occluded=true;break}
  if(!occluded){first=actor;hitRange=distance}
 }
 if(first&&mission.hit(first.id,1)){
  hitFlash=.21;soundscape.cue('hit',first);fx.emit('metal',a.clone().addScaledVector(f,hitRange),.88);
 }else {
  const hit=visibleContact(sceneWorld,a,f,12);
  if(hit){
    const floor=hit.surface==='ground',theme=chapter?.theme;
    const frozen=floor&&(theme?['relay','reservoir','beacon'].includes(theme):Math.abs(hit.x)>1.42);
    const metal=!floor&&(theme==='freight'||theme==='lift'||theme==='pumps');
    fx.emit(metal?'metal':frozen?'snow':'grit',hit,metal?.53:.77);
    soundscape.cue('surface',{...hit,material:metal?'metal':frozen?'frozen':'stone'});
  }
 }
 if(!energy)reloading=.80;
 return true;
}
function bearing(target,distance,alignment){
 if(Number.isFinite(alignment))return Math.abs(alignment)<.22?'ALIGNED':(alignment>0?'← ':'→ ')+Math.round(Math.abs(alignment)*180/Math.PI)+'°';
 if(!target)return '';
 const dx=target.x-player.x,dz=target.z-player.z;
 const d=Math.atan2(-dx,-dz)-player.heading;
 const a=Math.atan2(Math.sin(d),Math.cos(d));const n=Math.hypot(dx,dz);
 return (Math.abs(a)<.45?'↑':Math.abs(a)>2.7?'↓':a<0?'→':'←')+' '+Math.ceil(Number.isFinite(distance)?distance:n)+' m';
}
function captureLight(dt){
 let best=0;
 for(const light of glints){
  projectedLight.set(light.x,light.y,light.z);
  const d=projectedLight.distanceToSquared(camera.position);
  if(d>1350)continue;
  projectedLight.project(camera);
  if(projectedLight.z<-1||projectedLight.z>=1||Math.abs(projectedLight.x)>1||Math.abs(projectedLight.y)>1)continue;
  const gain=Math.min(1,light.gain/(2+d*.09));
  if(gain<best)continue;
  best=gain;optical.flareX=projectedLight.x;optical.flareY=projectedLight.y;
 }
 optical.flarePower+=(best-optical.flarePower)*-Math.expm1(-dt*8);
 updateMeter(optical,dt,captureTheme[0]+best*.57,captureTheme[1]+best*.18);
}
function draw(dt,edges=false){
 if(mode!=='play')graphics.setLens?.(false);
 sceneWorld.update?.(dt,time,mission.state);
 setpiece.update(dt,time,mission.state);
 cinema.update(dt,time,player,mission.state,quiet);
 if(mode==='title'){camera.position.set(-.45,sceneWorld.ground(-.45,6)+1.67,6);camera.rotation.set(.012,chapter?(mission.state.spawn.heading??0):-.068,0,'YXZ')}
 else alignCamera();
 const play=mode==='play',p=rig.pose,strength=activeCapture();
 const low=$('quality').value==='low';
 const capture=play&&strength>0;
 const pixels=renderer.domElement.width*renderer.domElement.height;
 const canUseLens=capture&&capturePressure.tier>0&&(mobile?allowMobileLens:allowLens)({mobile,quiet,low,
  pressured:renderBudget.pressured(),width:renderer.domElement.width,height:renderer.domElement.height,strength});
 // Keep an adaptive lens downgrade from looking like a sudden zoom.
 const targetLens=canUseLens?1:0;
 lensBlend=!mobile||!capture||low?null:lensBlend==null?targetLens:
   lensBlend+(targetLens-lensBlend)*-Math.expm1(-dt*14);
 const fullFov=captureFov(baseFov,camera.aspect,strength,p.focus,p.sprint||0,low);
 const liteFov=lensBlend==null?fullFov:captureFov(baseFov,camera.aspect,strength,p.focus,p.sprint||0,true);
 const nextFov=play?liteFov+(fullFov-liteFov)*(lensBlend??1)-(mobile?8:11)*p.focus*(1-strength*.48):baseFov;
 if(Math.abs(nextFov-camera.fov)>.015){camera.fov=nextFov;camera.updateProjectionMatrix()}
 if(play&&!quiet){
   if(capture){
    camera.position.y+=p.chestY||0;
    camera.translateX(p.chestX||0);camera.translateZ(p.chestZ||0);
    camera.rotateY(p.chestYaw||0);camera.rotateX(p.chestPitch||0);camera.rotateZ(p.chestRoll||0);
   }
   camera.translateX(p.shakeX);camera.translateY(p.shakeY);camera.rotateZ(p.shakeRoll);
 }
 camera.updateMatrixWorld();camera.getWorldDirection(cameraDirection);
 const probe=canUseLens&&!mobile&&pixels<=2100000&&captureGpu?.prime()===true;
 water.update(camera,time,quiet,mobile);
 renderer.autoClear=true;
 const lightPulse=play&&!quiet&&worldFlashUntil>frame&&fxLight.intensity<.38;
 const savedIntensity=fxLight.intensity,savedColor=fxLight.color.getHex(),savedDistance=fxLight.distance;
 if(lightPulse){
  flashRestore.copy(fxLight.position);fxLight.position.copy(flashAt);
  fxLight.intensity=mobile?1.55:2.35;fxLight.color.setHex(0xffc786);fxLight.distance=3.6;
 }
 try{renderer.render(scene,camera)}
 finally{if(lightPulse){fxLight.position.copy(flashRestore);fxLight.intensity=savedIntensity;fxLight.color.setHex(savedColor);fxLight.distance=savedDistance}}
 if(mobileEdges)graphics.setEdges(mobileEdges.resolve(edges&&!canUseLens));
 if(play){
  const slim=camera.aspect<.85;
  prop.root.position.set((slim?.106:.255)+p.x,(slim?-.259:-.246)+p.y,-.535+p.z);
  prop.root.scale.setScalar(slim?.765:.88);
  prop.root.rotation.set(-.083+p.rx,.038+p.ry,.018+p.rz);
  prop.frameFocus?.(p.focus,viewCam,p.z);
  prop.animateCycle?.(reloading,quiet,p.focus,viewCam);
  $('reticle').style.setProperty?.('--focus-blend',String(p.focus));
  prop.alpha.opacity=quiet?0:kicked>.74?(kicked-.74)*1.8:0;
  prop.flash.intensity=quiet?0:kicked*kicked*1.35;
  prop.setCharge?.(energy/8);
  renderer.autoClear=false;renderer.clearDepth();renderer.render(viewScene,viewCam);renderer.autoClear=true;
  let fullCapture=false;
  if(probe)captureGpu.endWorld();
  if(canUseLens){
   lens??=createPresentationLens(T,renderer);
   optical.strength=strength;optical.time=time;
   optical.panX=followYaw;optical.panY=followPitch;
   optical.focus=p.focus;optical.damage=lensDamage;optical.wet=captureTheme[2];
   optical.economy=capturePressure.tier===1;
   optical.mobile=mobile;optical.low=low;optical.quiet=quiet;
   captureLight(dt);
   if(probe)captureGpu.startOptic();
   try{fullCapture=lens?.resolve(Math.max(harm*.56,clamp((travelSpeed-4.15)/1.2,0,1)*.72),optical)===true}
   finally{if(probe)captureGpu.finish(fullCapture)}
  }
  if(!fullCapture)lens?.reset();
  document.body.classList.toggle('capture-lite',capture&&!fullCapture);
  graphics.setLens?.(mobile && fullCapture);
  $('captureCrack').style.opacity=capture&&(!fullCapture||mobile)?String(lensDamage*strength*.62):'0';
 }
}
function update(ts){
 requestAnimationFrame(update);
 const elapsed=ts-(last||ts),dt=Math.min(.045,elapsed/1000);last=ts;
 // Leave the last fully composed view behind a paused or completed run.
 if(mobile&&ready&&(mode==='pause'||mode==='fail'||mode==='win')){
  if(staticSlate===mode&&slateExposure===renderer.toneMappingExposure)return;
  staticSlate=mode;slateExposure=renderer.toneMappingExposure;
 }else staticSlate=null;
 time+=dt;
 if(mode==='play'){
  if(!document.hidden&&activeCapture()>0)capturePressure.sample(elapsed);
  if(!document.hidden && renderBudget.sample(elapsed)){zoomSize();graphics.pressure();}
  walk(dt);
  watchMotion(dt);
  alignCamera();
  cooldown=Math.max(0,cooldown-dt);kicked=Math.max(0,kicked-dt*13);hitFlash=Math.max(0,hitFlash-dt);harm=Math.max(0,harm-dt*2.35);
  if(reloading>0){reloading=Math.max(0,reloading-dt);if(!reloading){energy=8;soundscape.cue('reset')}}
  input.fireEdge=Math.max(0,input.fireEdge-dt);
  if((input.fire||input.fireEdge>0||input.keys.has('KeyF'))&&activate())input.fireEdge=0;
  const s=mission.state,before=s.hp;
  mission.tick(dt,{x:player.x,z:player.z,heading:player.heading,halfFov:Math.atan(Math.tan(baseFov*Math.PI/360)*camera.aspect)},input.working||input.keys.has('KeyE'));
  for(const pending of s.shots||[]){
   if(pending.hit)impactFrom={x:pending.x,z:pending.z};
   fx.emit('signal',{x:pending.x,y:sceneWorld.ground(pending.x,pending.z)+1.27,z:pending.z},.55);
  }
  if(s.hp<before){harm=.66;lensDamage=Math.min(1,lensDamage+.39);rig.impulse('damage',.44)}
  lensDamage*=Math.exp(-dt*.18);
  rig.update(dt,{yawRate:followYaw,pitchRate:followPitch,lean,gait,beat,
    focused:focusButton||focusMouse!==null||input.keys.has('KeyQ'),
    bodycam:bodycam&&bodycamStrength>0,quiet,fitWindow:true,slim:camera.aspect<.85,deadzone,
    strength:activeCapture(),speed:travelSpeed,harm,sprinting:travelSpeed>4.55,time});
  fx.update(dt,player);
  $('fall').style.opacity=String(harm);
  cast.update(s.actors,dt,sceneWorld.ground,{x:player.x,z:player.z});
  soundscape.update(dt,player,s,cast,stepPulse,reloading,rig.pose.focus);
  if(activeCapture()>0&&recordHud){
   const sec=Math.floor(s.elapsed||0);
   if(sec!==recordSecond){
    recordSecond=sec;
    text('captureClock',captureClock(sec));
    text('captureBattery',Math.max(61,100-Math.floor(sec/34))+'%');
   }
  }
  if(frame++%3===0){
   const impact=harm>.22?((impactFrom?bearing(impactFrom).split(' ')[0]+' ':'')+'IMPACT'):'';
   updateReadout(s,bearing(s.target,s.routeDistance,s.alignment),impact,energy,reloading>0);
   $('use').hidden=!s.prompt;
   if(s.prompt)text('use',s.prompt+(mobile?'':' · E')+(s.progress>0&&s.progress<1?' '+Math.round(s.progress*100)+'%':''));
   $('reticle').classList.toggle('hit',hitFlash>0);
  }
  if(s.screen)slate(s.screen);
 }
 const edges=edgeBudget?.begin(ts,elapsed,ready&&mode==='play'&&!document.hidden&&renderBudget.edgeEligible()&&mobileEdges.fits());
 graphics.beginFrame();
 try{draw(dt,edges)}finally{edgeBudget?.end()}
 if(mode==='play')graphics.endFrame(ts);
}
document.addEventListener('keydown',e=>{
 if(mode==='play'&&['Space','ArrowLeft','ArrowUp','ArrowDown','ArrowRight'].includes(e.code))e.preventDefault();
 if((e.code==='Escape'||e.code==='KeyP')&&mode==='play'){e.preventDefault();slate('pause');return}
 if(mode==='play'){input.keys.add(e.code);if(e.code==='KeyF'&&!e.repeat)input.fireEdge=.19}
});
document.addEventListener('keyup',e=>input.keys.delete(e.code));
document.addEventListener('mousemove',e=>{if(mode==='play'&&document.pointerLockElement===canvasHost)aim(e.movementX,e.movementY)});
// Some browsers consume Escape to unlock the mouse before delivering keydown.
let hadLookLock=false;
document.addEventListener('pointerlockchange',()=>{
 const owned=document.pointerLockElement===canvasHost, lost=hadLookLock&&!owned;
 hadLookLock=owned;
 if(lost&&mode==='play')slate('pause');
});
canvasHost.addEventListener('pointerdown',e=>{
 if(mode!=='play')return;
 if(e.pointerType==='mouse'){
  if(e.button===2){focusMouse=e.pointerId;return}
  if(e.button!==0)return;
  input.fire=true;input.fireEdge=.19;
  if(document.pointerLockElement===canvasHost)return;
 }
 if(input.look==null){input.look={id:e.pointerId,x:e.clientX,y:e.clientY};canvasHost.setPointerCapture(e.pointerId)}
});
$('stick').addEventListener('pointerdown',e=>{input.move={id:e.pointerId,x:e.clientX,y:e.clientY};$('stick').setPointerCapture(e.pointerId);e.preventDefault()});
$('fire').addEventListener('pointerdown',e=>{input.fire=true;input.fireEdge=.19;input.shoot={id:e.pointerId,x:e.clientX,y:e.clientY};$('fire').classList.add('held');$('fire').setPointerCapture(e.pointerId);e.preventDefault()});
$('use').addEventListener('pointerdown',e=>{input.use=e.pointerId;input.working=true;$('use').setPointerCapture(e.pointerId);e.preventDefault()});
window.addEventListener('pointermove',e=>{
 const p=e.pointerId,m=input.move;
 if(m?.id===p){const dx=e.clientX-m.x,dy=e.clientY-m.y,d=Math.max(1,Math.hypot(dx,dy)/32);input.mx=dx/d/32;input.my=dy/d/32;$('stick').querySelector('i').style.transform='translate(calc(-50% + '+(dx/d)+'px),calc(-50% + '+(dy/d)+'px))'}
 for(const a of [input.look,input.shoot])if(a?.id===p && !(e.pointerType==='mouse' && document.pointerLockElement===canvasHost)){
  aim(e.clientX-a.x,e.clientY-a.y,1.11*(e.pointerType==='touch'?touchLook:1));
  a.x=e.clientX;a.y=e.clientY;
 }
});
function released(e){
 const p=e.pointerId;
 if(focusMouse===p&&(e.type!=='pointerup'||e.button===2))focusMouse=null;
 if(input.move?.id===p){input.move=null;input.mx=input.my=0;$('stick').querySelector('i').style.transform='translate(-50%,-50%)'}
 if(input.look?.id===p&&(e.pointerType!=='mouse'||e.type!=='pointerup'||(e.button==null||e.button===0)))input.look=null;
 if(input.shoot?.id===p||(e.pointerType==='mouse'&&(e.type!=='pointerup'||(e.button==null||e.button===0)))){input.fire=false;input.shoot=null;if(e.type==='pointercancel')input.fireEdge=0;$('fire').classList.remove('held')}
 if(input.use===p){input.use=null;input.working=false}
}
window.addEventListener('pointerup',released);window.addEventListener('pointercancel',released);window.addEventListener('lostpointercapture',released);
window.addEventListener('blur',clearInput);window.addEventListener('resize',zoomSize);
document.addEventListener('visibilitychange',()=>{staticSlate=null;renderBudget.reset();capturePressure.reset();edgeBudget?.reset()});
$('start').addEventListener('click',event=>{
 const selected=$('chapterSelect').value;
 if(selected!==(chapter?.id||''))return openChapter(selected);
 begin(false,event);
});
// A second touch does not synthesize click while the joystick is held.
// Pause on contact; the mode guard also absorbs a later compatibility click.
canvasHost.addEventListener('contextmenu',e=>{if(mode==='play')e.preventDefault()});
$('focus').addEventListener('pointerdown',e=>{
 if(mode!=='play'||(e.pointerType!=='touch'&&e.pointerType!=='pen'))return;
 e.preventDefault();focusButton=!focusButton;syncFocus();
});
$('focus').addEventListener('click',e=>{
 if(mode!=='play'||e.detail!==0)return;
 focusButton=!focusButton;syncFocus();
});
$('bodycam').addEventListener('click',()=>{bodycam=!bodycam;syncPresentation(true)});
$('bodycamDeadzone').addEventListener('input',()=>{deadzone=clamp(Number($('bodycamDeadzone').value)||0,0,1);syncPresentation(true)});
$('bodycamStrength').addEventListener('input',()=>{bodycamStrength=clamp(Number($('bodycamStrength').value)||0,0,1);syncPresentation(true)});
$('bodycamHud').addEventListener('click',()=>{recordHud=!recordHud;syncPresentation(true)});
$('bodycamQuietHud').addEventListener('click',()=>{if(!bodycam)return;quietHud=!quietHud;syncPresentation(true)});
function pauseGame(){
 if(mode==='play')slate('pause');
}
$('menu').addEventListener('pointerdown',event=>{
 if(event.pointerType!=='touch'&&event.pointerType!=='pen')return;
 event.preventDefault();
 pauseGame();
});
$('menu').addEventListener('click',pauseGame);
$('mute').addEventListener('click',()=>{
 soundscape.setMuted(!soundscape.muted);
 $('mute').setAttribute('aria-pressed',String(soundscape.muted));
 text('mute',soundscape.muted?'SOUND OFF':'SOUND ON');
});
$('retry').addEventListener('click',event=>mode==='pause'?resume(event):begin(mode!=='win',event));$('reset').addEventListener('click',event=>begin(false,event));
const startup=createSceneLoad(T,$,requestAnimationFrame);
try{
 renderer=new T.WebGLRenderer({antialias:!mobile,alpha:false,powerPreference:'high-performance'});
 renderer.domElement.addEventListener('webglcontextlost',event=>{event.preventDefault();ready=false;$('visuals').hidden=true;slate('title');startup.fail('Graphics paused. Reload this page to restart.');});
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
 renderer.shadowMap.enabled=!mobile;renderer.shadowMap.type=T.PCFSoftShadowMap;
 renderer.domElement.hidden=true;canvasHost.prepend(renderer.domElement);zoomSize();
 if(!mobile&&!quiet)captureGpu=createCaptureGpuMeter(renderer.getContext?.(),capturePressure.overhead);
 if(mobile){
  edgeBudget=createEdgeBudget(renderer.getContext?.());
  if(edgeBudget)mobileEdges=createMobileEdges(T,renderer);
  if(!mobileEdges)edgeBudget=null;
 }
 sceneWorld=chapter?buildCampaignWorld(T,scene,chapter,startup.manager):buildWorld(T,scene,renderer,startup.manager);
 fx=createEffects(T,scene,sceneWorld,{quiet,mobile,light:fxLight});
 cast=createCast(T,scene);
 mission=chapter?createCampaignMission(chapter):createMission(sceneWorld.open);
 mission.restart(false);
 setpiece=chapter?{update(){}}:createSetpiece(T,scene,sceneWorld);
 cinema=chapter?{update(){}}:installCinema(T,scene,renderer,sceneWorld);
 water=chapter?{update(){}}:installWater(T,scene,renderer,sceneWorld);
 scene.updateMatrixWorld(true);
 for(const light of cinema.captureLights||[])if(light.w>0)glints.push({x:light.x,y:light.y,z:light.z,gain:light.w});
 scene.traverse(light=>{
  if(light!==fxLight&&(light.isPointLight||light.isSpotLight)){
    light.getWorldPosition(projectedLight);
    glints.push({x:projectedLight.x,y:projectedLight.y,z:projectedLight.z,gain:Math.min(13,light.intensity)});
  }
 });
 prop=makeViewProp(T,viewScene);cinema.bindForeground?.(prop,camera);
 if(mobile&&renderer.isWebGLRenderer)installMobileVisibility(T,scene,camera);
 graphics.start(renderer,cinema);
 startup.prepared({
  render(ts){
   last=ts;
   graphics.beginFrame();
   draw(0);
   if(renderer.getContext?.()?.isContextLost?.())throw Error('Graphics context lost');
  },
  playable(){
   renderer.domElement.hidden=false;
   ready=true;
   requestAnimationFrame(update);
  },
  detail:()=>{if(!chapter)void installScans(T,scene,sceneWorld).catch(()=>{})}
 });
}catch(err){
 startup.fail(renderer?'Scene unavailable. Reload to retry.':'This preview needs a browser with WebGL 2 enabled.');
 console.error(err);
}
