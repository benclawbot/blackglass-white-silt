import * as T from './vendor/three.module.min.js';
import { buildWorld } from './world.js';
import { createCast } from './cast.js';
import { createMission } from './mission.js';
import { createRouteLog, nextSector, stopsFor, routeClock, runReadout } from './route-log.js';
import { briefFor, stepBrief, posterSurface } from './briefing.js';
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
import { installGraphicsRecovery } from './graphics-recovery.js';
import { retryCopy, cycleDialog, directoryState } from './menu-flow.js';
import { createPresentationRig } from './presentation-rig.js';
import { createPresentationLens, allowLens, allowMobileLens } from './presentation-lens.js';
import { captureFov, captureStrength, createCapturePressure, createCaptureGpuMeter, updateMeter, captureClock } from './bodycam-pipeline.js';
const $=id=>document.getElementById(id);
const chapterKey=(()=>{
 try{return new URL(window.location.href).searchParams.get('chapter')||''}catch{return ''}
})();
const chapterIndex=CAMPAIGN_LEVELS.findIndex(level=>level.id===chapterKey);
const chapter=CAMPAIGN_LEVELS[chapterIndex]||null;
// Record only completed chapters. An interrupted mission never becomes a save.
const completedKey='blackglass:white-silt:completed:1';
const audioKey='blackglass:white-silt:muted:1';
const originalBrief=$('synopsis').textContent;
const currentBrief=briefFor(CAMPAIGN_LEVELS,chapterIndex,originalBrief);
text('captureId','WS / '+currentBrief.number);
// One local poster replaces the stock quarry background during warm-up.
// The selected name stays visible through the first composited frame.
$('world').style.backgroundImage='url("'+currentBrief.picture+'")';
const titleStill=posterSurface($('titlePreview'),()=>document.createElement('img'));
const menuStill=posterSurface($('switchStill'),()=>document.createElement('img'));
let switching=false,inspecting=false;
const completed=new Set();
const sectorOptions=[];
const sectorTicks=CAMPAIGN_LEVELS.map(()=>{
 const mark=document.createElement('i');$('sectorTicks').append(mark);return mark;
});
let pendingBrief=null;
const recordKey='blackglass:white-silt:times:1';
const best=Object.create(null),runLog=createRouteLog(chapter);
const recordId=chapter?.id||'field';
// A sector change reloads the document. Page memory alone isn't a session.
// Keep the two persistence outcomes independent: one key can fail and the other succeed.
const tabOnly=new Set(),pageOnly=new Set();
function readProgress(key,merge){
 for(const store of ['localStorage','sessionStorage']){
  try{
   const raw=window[store].getItem(key);
   if(raw===null)continue;
   const contributed=merge(JSON.parse(raw));
   if(store==='sessionStorage'&&contributed)tabOnly.add(key);
  }catch{} // Treat a denied store or malformed entry independently.
 }
}
function restoreRecords(){
 readProgress(recordKey,read=>{
  let changed=false;
  for(const id of ['field',...CAMPAIGN_LEVELS.map(level=>level.id)]){
   const time=read?.[id];
   if(Number.isSafeInteger(time)&&time>0&&time<864000&&(!best[id]||time<best[id])){
    best[id]=time;changed=true;
   }
  }
  return changed;
 });
}
restoreRecords();
function restoreCompleted(){
 readProgress(completedKey,ids=>{
  const previous=completed.size;
  if(Array.isArray(ids))for(const level of CAMPAIGN_LEVELS)if(ids.includes(level.id))completed.add(level.id);
  return completed.size!==previous;
 });
}
restoreCompleted();
function saveProgress(key,value){
 const encoded=JSON.stringify(value);
 for(const store of ['localStorage','sessionStorage']){
  try{
   const target=window[store];
   target.setItem(key,encoded);
   if(target.getItem(key)!==encoded)continue;
  }catch{continue}
  pageOnly.delete(key);
  if(store==='sessionStorage')tabOnly.add(key);
  else{
   tabOnly.delete(key);
   try{window.sessionStorage.removeItem(key)}catch{}
  }
  return;
 }
 pageOnly.add(key);
}
function progressNotice(){
 if(pageOnly.size)return 'Unsaved progress will be lost when you leave this page.';
 if(tabOnly.size)return 'Progress saved for this tab only.';
 return '';
}
function remember(key,value){
 try{window.localStorage.setItem(key,JSON.stringify(value));return true}
 catch{if(key!==audioKey)$('saveNotice').hidden=false;return false}
}
function markSectors(){
 for(const {row,level,index} of sectorOptions){
  row.textContent=(completed.has(level.id)?'✓ ':'')+(index+1)+'. '+level.title;
 }
}
function showDirectory(selected){
 const info=directoryState(CAMPAIGN_LEVELS,completed,selected,nextSector(CAMPAIGN_LEVELS,completed,selected));
 pendingBrief=info.target;
 text('sectorCount',info.count);text('openLabel',info.label);
 const action=$('previewOpen');
 action.disabled=!pendingBrief;
 action.setAttribute('aria-label',info.description);action.title=info.description;
 for(const [index,bar] of sectorTicks.entries()){
  bar.classList.toggle('clear',completed.has(CAMPAIGN_LEVELS[index].id));
  bar.classList.toggle('selected',index===selected);
 }
}
function previewChapter(){
 const selected=CAMPAIGN_LEVELS.findIndex(level=>level.id===$('chapterSelect').value);
 const entry=CAMPAIGN_LEVELS[selected];
 const different=selected!==chapterIndex;
 const held=!$('continueGame').hidden;
 const info=briefFor(CAMPAIGN_LEVELS,selected,originalBrief);
 const badge=entry?[completed.has(entry.id)&&'Cleared']:[];
 const record=best[entry?.id||'field'];
 if(record)badge.push('Best '+routeClock(record));
 if(pageOnly.size)badge.push('Unsaved · this page only');
 else if(tabOnly.size)badge.push('This tab only');
 text('edition',(entry?'SECTOR '+info.number+' / '+CAMPAIGN_LEVELS.length:'FIELD RECORD')+' · V33');
 const named=different||!!entry;
 const [firstLine,...rest]=named?info.name.toUpperCase().split(' '):['WHITE','SILT'];
 text('headline',firstLine);text('headlineTail',rest.join(' '));
 text('placeName',info.location);text('modeName',info.task);
 $('siltTitle').classList.toggle('alternate',named);
 $('titlePreview').hidden=!different;
 titleStill(different?info.picture:'');
 showDirectory(selected);
 const first=nextSector(CAMPAIGN_LEVELS,completed,-1);
 $('campaignReturn').hidden=!!(held||different||!first||first===chapter||!(completed.size||best.field)||$('start').disabled);
 if(!$('campaignReturn').hidden)text('campaignReturn','NEXT · '+first.title.toUpperCase());
 text('start',held?'RESTART':(record||completed.has(entry?.id))?'REPLAY':'BEGIN MISSION');
 if(!$('start').disabled)text('state',different?(held?'PAUSED · '+currentBrief.name.toUpperCase():'PREVIEW · LOAD TO SWITCH LEVELS'):held?'CURRENT RUN PAUSED':'MISSION READY');
 if(different&&held)badge.push('Loading ends your current run.');
 text('continueGame',different?'RESUME '+currentBrief.number:'RESUME');
 text('chapterGo',held?'LOAD '+info.number:'LOAD LEVEL');
 $('returnBrief').hidden=!different||held;
 $('returnBrief').setAttribute('aria-label','Back to '+currentBrief.name);
 text('synopsis',info.description);
 text('chapterBadge',badge.filter(Boolean).join(' · '));
 $('chapterBadge').hidden=!$('chapterBadge').textContent;
 $('chapterGo').hidden=!different;
 $('start').hidden=different;
}
function showPanel(){
 const settingsOpen=!$('optionsBody').hidden;
 $('routeSheet').hidden=settingsOpen||switching;
 $('switchSheet').hidden=settingsOpen||!switching;
}
// Expand the paused paper sheet in place. Its canvas and timings are
// still the snapshot made on pause/finish, never a live tracking view.
function surveyMode(open,focus=true){
 // A browser may complete graphics restoration while its tab is hidden.
 // Rebuild that saved view; only fresh user activations need a visible tab.
 if(open&&(end.hidden||$('routeSheet').hidden||(focus&&document.hidden)))return;
 inspecting=open;
 end.classList.toggle('inspecting',open);
 end.setAttribute('aria-label',open?'Route survey':'Mission menu');
 $('mapOpen').setAttribute('aria-expanded',String(open));
 $('mapOpen').hidden=open;
 $('mapClose').hidden=$('surveyKey').hidden=$('surveyName').hidden=!open;
 end.scrollTop=0;
 if(focus)$(open?'mapClose':'mapOpen').focus?.();
}
$('mapOpen').addEventListener('click',()=>surveyMode(true));
$('mapClose').addEventListener('click',()=>surveyMode(false));
function previewSwitch(){
 const selected=CAMPAIGN_LEVELS.findIndex(level=>level.id===$('pauseSelect').value);
 switching=selected!==chapterIndex;
 $('switchLevel').classList.toggle('different',switching);
 $('switchNotice').hidden=!switching||mode==='win';
 const warning=mode==='fail'?'Loading leaves this mission.':'Loading ends the current run.';
 text('switchNotice',switching?warning:'');
 showPanel();
 if(!switching){menuStill('');return}
 const info=briefFor(CAMPAIGN_LEVELS,selected,originalBrief);
 text('switchTitle',info.number+' / '+info.name);
 text('switchPlace','PREVIEW · '+info.location);
 text('switchBrief',info.description);
 menuStill(info.picture);
}
function cancelPreview(){
 $('pauseSelect').value=chapter?.id||'';
 previewSwitch();$('pauseSelect').focus?.({preventScroll:true});
}
function browse(delta){
 const picker=$('chapterSelect');
 picker.value=stepBrief(CAMPAIGN_LEVELS,picker.value,delta);
 previewChapter();
}
function returnToCurrent(){
 $('chapterSelect').value=chapter?.id||'';
 previewChapter();$('chapterSelect').focus?.({preventScroll:true});
}
function openChapter(id){
 if(document.hidden||!window.location?.href)return;
 if(pageOnly.size&&!window.confirm(progressNotice()+' Switch sectors anyway?'))return;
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
  sectorOptions.push({row,level,index:i});picker.append(row);
 }
 picker.value=chapter?.id||'';
}
markSectors();previewChapter();$('browse').hidden=false;
$('previewOpen').addEventListener('click',()=>{
 if(!pendingBrief||document.hidden)return;
 $('chapterSelect').value=pendingBrief.id;previewChapter();
 if($('previewOpen').disabled)$('chapterSelect').focus?.({preventScroll:true});
});
$('returnBrief').addEventListener('click',returnToCurrent);
$('briefPrev').addEventListener('click',()=>browse(-1));
$('briefNext').addEventListener('click',()=>browse(1));
$('switchCancel').addEventListener('click',cancelPreview);
$('chapterSelect').addEventListener('change',previewChapter);
$('pauseSelect').addEventListener('change',previewSwitch);
$('chapterGo').addEventListener('click',()=>openChapter($('chapterSelect').value));
$('pauseLoad').addEventListener('click',()=>openChapter($('pauseSelect').value));
function openUnfinished(index){
 const unfinished=nextSector(CAMPAIGN_LEVELS,completed,index);
 if(unfinished)openChapter(unfinished.id);
}
$('campaignNext').addEventListener('click',()=>openUnfinished(chapterIndex));
$('campaignReturn').addEventListener('click',()=>openUnfinished(-1));
// Return to the title without unloading the live scene. Only a deliberate
// restart or level load should discard a paused run.
$('campaignMenu').addEventListener('click',()=>{
 const held=mode==='pause';
 slate('title');
 $('continueGame').hidden=!held;
 $('chapterSelect').value=chapter?.id||'';previewChapter();
 cover.scrollTop=0;
 (held?$('continueGame'):$('chapterSelect')).focus?.({preventScroll:true});
});
$('continueGame').addEventListener('click',event=>{
 if(!ready||document.hidden||mode!=='title'||$('continueGame').hidden)return;
 cover.hidden=true;mode='pause';resume(event);
});
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const canvasHost=$('world'), hud=$('hud'), cover=$('cover'), end=$('end');
const mobile=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0;
const motionPref=matchMedia('(prefers-reduced-motion:reduce)');
let quiet=motionPref.matches;
document.body.classList.toggle('touch',mobile);
document.body.classList.toggle('sector',!!chapter);
const scene=new T.Scene();
const camera=new T.PerspectiveCamera(65,1,.065,185);
const viewScene=new T.Scene();
const viewCam=new T.PerspectiveCamera(63,1,.035,9);
const input={keys:new Set(),move:null,look:null,shoot:null,use:null,useEdge:false,fire:false,fireEdge:0,working:false,mx:0,my:0};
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
 $('bodycamDeadzone').disabled=!bodycam||quiet;
 const floatLabel=Math.round(deadzone*100)+'%';
 text('bodycamDeadzoneValue',floatLabel);
 $('bodycamDeadzone').setAttribute('aria-valuetext',floatLabel);
 $('bodycamStrength').value=String(bodycamStrength);
 $('bodycamStrength').disabled=!bodycam||quiet;
 const fxLabel=Math.round(bodycamStrength*100)+'%';
 text('bodycamStrengthValue',fxLabel);
 $('bodycamStrength').setAttribute('aria-valuetext',fxLabel);
 $('bodycamHud').setAttribute('aria-pressed',String(recordHud));
 $('bodycamHud').disabled=!bodycam||quiet||!bodycamStrength;
 text('bodycamHud',recordHud?'REC ON':'REC OFF');
 const strength=activeCapture();
 syncCaptureHud();
 if(bodycam&&(quiet||!bodycamStrength))$('bodycamQuietHud').disabled=true;
 $('cameraNotice').hidden=!bodycam||(!quiet&&!!bodycamStrength);
 text('cameraNotice',quiet?'Reduced motion is on. Camera effects are paused.':'Increase Camera FX to enable Bodycam effects.');
 document.body.classList.toggle('bodycam',strength>0);
 document.body.style?.setProperty?.('--capture-opacity',String(strength));
 $('captureHud').hidden=strength<=0||!recordHud;
 soundscape.setBodycam?.(strength);
 if(strength<=0)$('captureCrack').style.opacity='0';
 if(!bodycam||quiet)capturePressure.reset();else capturePressure.rebase();
 if(!bodycam)lens?.reset();
 captureGpu?.reset();
 if(save)remember(lensSetting,{on:bodycam,deadzone,strength:bodycamStrength,hud:recordHud,minimalHud:quietHud});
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
let savedMute=false;
try{savedMute=window.localStorage.getItem(audioKey)==='true'}catch{}
let blockedSound=false,muteUnsaved=false;
function reportSound(status){
 if(status==='blocked')blockedSound=true;
 if(status==='muted'||status==='ready')blockedSound=false;
 const notices=[];
 if(muteUnsaved)notices.push('Sound setting not saved. It may reset on reload.');
 if(blockedSound)notices.push('Audio unavailable. Resume to retry, or play muted.');
 $('audioNotice').hidden=!notices.length;
 text('audioNotice',notices.join(' '));
}
const soundscape = createSoundscape({muted:savedMute,onStatus:reportSound,sector:chapter?.theme,open:(x,z)=>sceneWorld?.open?.(x,z)??true});
function syncSound(){
 $('mute').setAttribute('aria-pressed',String(soundscape.muted));
 text('mute',soundscape.muted?'SOUND OFF':'SOUND ON');
 reportSound(soundscape.muted?'muted':soundscape.status);
}
syncSound();
function settings(open){
 if(inspecting)surveyMode(false,false);
 // One shared panel, never two copies of the same control or a modal on top of play.
 $('titleBrief').hidden=$('runBrief').hidden=open;
 end.classList.toggle('configuring',open);
 $('optionsBody').hidden=!open;showPanel();
 $('optionsToggle').setAttribute('aria-expanded',String(open));
 $('optionsToggle').setAttribute('aria-label',open?'Back to '+(mode==='title'?'title':'mission menu'):'Settings');
 end.setAttribute('aria-label',open?'Display and controls':'Mission menu');
 text('optionsToggle',open?'‹ BACK':'SETTINGS');
 $('visuals').classList.toggle('expanded',open);
 cover.scrollTop=end.scrollTop=$('optionsBody').scrollTop=0;
}
$('optionsToggle').addEventListener('click',()=>{
 settings($('optionsBody').hidden);
 $('optionsToggle').focus?.();
 $('optionsToggle').scrollIntoView?.({block:'nearest'});
});
motionPref.addEventListener?.('change',event=>{
 quiet=event.matches;rig.reset();syncPresentation();
 fx?.setQuiet?.(quiet);staticSlate=null;
 if(quiet){gait=lean=followYaw=followPitch=0;worldFlashUntil=-1;lensDamage=0;lens?.reset()}
});
syncPresentation();syncFocus();
const renderBudget = createRenderBudget();
let mobileEdges=null, edgeBudget=null;
let staticSlate=null, slateExposure, lastTitleFrame=-Infinity, resizePending=false,touchLayout=null;
// Mobile browsers can emit several intermediate sizes in one rotation.
// Commit only the final geometry and preset at the next animation frame.
function queueResize(){resizePending=true}
const orientation=(w,h)=>w===h?null:w<h?'portrait':'landscape';
function rebaseTouchLayout(){
 if(mobile)touchLayout=orientation(innerWidth,innerHeight)??touchLayout;
}
function qualityChanged(){staticSlate=null;capturePressure.reset();queueResize()}
const graphics = createGraphicsControls({get:$,host:window,doc:document,mobile,budget:renderBudget,resize:qualityChanged});
function zoomSize(){
 if(!renderer)return;
 const w=Math.max(1,innerWidth),h=Math.max(1,innerHeight);
 const pending=resizePending;resizePending=false;
 if(!renderBudget.resize(renderer,devicePixelRatio||1,w,h,mobile))return;
 if(mobile&&w!==h){
  const layout=orientation(w,h);
  // Gesture origins are screen coordinates. A different orientation is
  // a different surface, but neither a same-orientation resize nor a
  // resolution-only adjustment should release fingers on the controls.
  if(mode==='play'&&touchLayout&&touchLayout!==layout)clearPointers();
  touchLayout=layout;
 }
 staticSlate=null;
 edgeBudget?.reset();
 if(pending){renderBudget.reset();capturePressure.rebase();graphics.resetMeter();}
 camera.aspect=w/h;baseFov=w<h?66:60;camera.fov=baseFov;camera.updateProjectionMatrix();viewCam.aspect=w/h;viewCam.updateProjectionMatrix();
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
function clearPointers(){
 const ownership=[[$('stick'),input.move?.id],[canvasHost,input.look?.id],
  [$('fire'),input.shoot?.id],[$('use'),input.use]];
 input.move=input.look=input.shoot=input.use=null;
 input.mx=input.my=0;input.fire=input.working=input.useEdge=false;input.fireEdge=0;focusMouse=null;focusButton=false;syncFocus();
 const s=$('stick').querySelector('i');s.style.transform='translate(-50%,-50%)';$('fire').classList.remove('held');
 // Clear logical ownership first: release can synchronously send another
 // event on a view the simulation has already left.
 for(const [node,id] of ownership)
  if(id!=null)try{if(node.hasPointerCapture?.(id))node.releasePointerCapture?.(id)}catch{}
}
function clearInput(){
 input.keys.clear();clearPointers();
}
function lockLook(event){
 if(event?.pointerType==="touch" || event?.pointerType==="pen" || !canvasHost.requestPointerLock)return;
 try{const p=canvasHost.requestPointerLock();if(p?.catch)p.catch(()=>{})}catch{}
}
// Keep location and mission blockers legible when the navigation line settles.
// The actual mission timer and inputs are never driven by UI transitions.
let shownObjective='', announcedAt=0, shownPhase=-1, shownStation='', shownHealth=-1;
// One line in memory for the current section only. Never replay a stale
// call on the live region or attach position/history to local records.
let recentCall='',callSection=-1;
// A sector is not a linear sequence of numbered stations. A delivery
// can revisit 03 on step four, and a free-order route may start at 02.
function objectiveCopy(s){
 if(s.action==='pickup'||s.action==='unload'){
  const task=s.carrying?'Deliver '+s.carrying.toLowerCase():s.objective;
  return task+(s.phase<2?' · 1/2':' · 2/2');
 }
 return s.objective;
}
// The visible numbers keep full precision. During continuous readings
// or alignment, announce the state, not dozens of percentages per second.
let readingLive=false,turnLive=false,lastNotice='';
function stationSpeech(s){
 const turning=s.action==='align'&&Number.isFinite(s.alignment);
 const timed=(s.action==='race'||s.action==='lift')&&s.remaining>0;
 const reading=turning||timed||s.action==='still'&&s.objective.startsWith('Settling');
 if(reading!==readingLive){
  readingLive=reading;
  $('objective').setAttribute('aria-live',reading?'off':'polite');
 }
 if(turning!==turnLive){
  turnLive=turning;
  $('radio').setAttribute('aria-live',turning?'off':'polite');
 }
 // Timed legs can run for forty seconds. Keep the label and a few
 // meaningful thresholds audible, rather than queuing every second.
 const seconds=timed?Math.ceil(s.remaining-1e-7):0;
 const mark=seconds<=3?3:seconds<=5?5:seconds<=10?10:0;
 const notice=timed?s.objective.split(' · ')[0]+(mark?' · '+mark+' seconds or less.':'. Timer running.'):
  s.action==='pulse'&&s.prompt==='TAP · NOW'?'Tap now.':
  turning?(Math.abs(s.alignment)<.22?'Reflection aligned. Stay still.':
  s.alignment>0?'Drag left to align.':'Drag right to align.'):reading?'Reading in progress. Stay still.':'';
 if(notice!==lastNotice){lastNotice=notice;text('stationSpeech',notice)}
}
function updateReadout(s, direction, impact, rounds, resetting){
 const station=s.stationId||'';
 const changed=shownPhase!==s.phase||shownStation!==station;
 const objective=objectiveCopy(s);
 stationSpeech(s);
 if(changed){
  shownPhase=s.phase;shownStation=station;
  text('phase',station==='X'?'X':'0'+(station||s.phase+1));
  $('phase').style?.setProperty?.('--legs',s.phaseCount??3);
  $('phase').style?.setProperty?.('--leg-progress',100*(s.phase+1)/(s.phaseCount??3)+'%');
  const target=station==='X'?'Marker X. ':station?'Station '+station+'. ':'';
  $('phase').setAttribute('aria-label',target+'Section '+(s.phase+1)+' of '+(s.phaseCount??3));
 }
 if(changed||shownObjective!==objective||s.elapsed<announcedAt){
  shownObjective=objective;
  announcedAt=s.elapsed;
  text('objective',objective);
 }
 const urgent=!!s.prompt || s.stage==='charge' || s.objective.includes(' · ');
 $('task').classList.toggle('settled',!urgent && s.elapsed-announcedAt>=4);
 // An action is already available at a station's edge. Do not tell
 // someone to walk another metre when the task requires holding still.
 const arrived=!!station&&!Number.isFinite(s.alignment)&&(s.prompt||s.action==='still'&&s.objective.startsWith('Settling'));
 text('bearing',arrived?'HERE':direction);
 if(s.caption&&s.stage!=='sector'){recentCall=s.caption;callSection=s.phase}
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
 if(!ready||document.hidden)return;
 // Only a real checkpoint carries time forward. Before the relay
 // a retry is a fresh run, as is every start at a sector entrance.
 checkpoint=!!checkpoint&&retryCopy(chapter,mission.state).checkpoint;
 const prior=checkpoint?mission.state.elapsed:0;
 settings(false);graphics.resetMeter();soundscape.start(true);renderBudget.reset();clearInput();mission.restart(checkpoint);
 const s=mission.state.spawn;player.x=s.x;player.z=s.z;player.heading=s.heading??0;player.tilt=0;player.h=sceneWorld.ground(player.x,player.z)+1.54;
 energy=8;cooldown=reloading=kicked=hitFlash=harm=0;
 gait=lean=beat=followYaw=followPitch=dustStep=0;impactFrom=null;fx.reset();
 headYaw=player.heading;headPitch=player.tilt;mode='play';rebaseTouchLayout();
 previousGround=null;travelSpeed=0;worldFlashUntil=-1;lensDamage=0;stepPulse=false;recordSecond=-1;rig.reset();syncPresentation();
 runLog.start(player,prior);recentCall='';callSection=-1;
 cast.reset();cover.hidden=end.hidden=true;hud.hidden=false;
 shownObjective='';
 const state=mission.state;
 updateReadout(state,bearing(state.target,state.routeDistance,state.alignment),'',energy,false);
 updateAction(state);
 $('reticle').classList.remove('hit');
 $('fall').style.opacity='0';
 canvasHost.focus?.({preventScroll:true});
 if(!mobile||event?.pointerType==="mouse")lockLook(event);
}
function refreshEnding(){
 const tally=completed.size===CAMPAIGN_LEVELS.length?'All '+completed.size:completed.size+' / '+CAMPAIGN_LEVELS.length;
 text('runDetail',currentBrief.name+' · '+tally+' sectors cleared');
 const upcoming=nextSector(CAMPAIGN_LEVELS,completed,chapterIndex);
 $('campaignNext').hidden=!upcoming;
 if(upcoming)text('campaignNext','NEXT · '+upcoming.title.toUpperCase());
}
function showRoute(c,win){
 const stops=stopsFor(chapter,c);
 $('waypointX').hidden=!chapter;
 for(const {symbol,label,status} of stops){
  const row=$('waypoint'+symbol);
  row.setAttribute('data-stop',symbol);
  row.setAttribute('data-state',status);
  row.setAttribute('aria-label',symbol+' · '+label+' · '+status);
  row.textContent=label;
 }
 const seconds=Math.max(win?1:0,Math.floor(runLog.elapsed(c)));
 const previous=best[recordId];
 const improved=win&&(!previous||seconds<previous);
 if(improved){
  best[recordId]=seconds;
  saveProgress(recordKey,best);
 }
 text('routeTitle',win?'ROUTE COMPLETE':'FIELD LOG');
 text('surveyName',currentBrief.number+' / '+currentBrief.name);
 $('mapClose').setAttribute('aria-label',win?'Back to results':c.screen==='fail'?'Back to retry options':'Back to pause menu');
 text('runClock',runReadout(seconds,previous,win));
 const previousCall=!chapter&&c.phase===callSection&&recentCall?'Last radio · '+recentCall:'';
 let hint=c.screen==='fail'?retryCopy(chapter,c).detail:c.caption||previousCall||chapter?.brief||originalBrief;
 if(win){
  hint='';
  if(c.bonus&&chapter?.id==='beacon')hint='Dawn ending · Three beacons lit.';
  if(c.bonus&&chapter?.id==='lift')hint='Fast winch used.';
  hint=progressNotice()||hint;
 }
 text('routeHint',hint);
 runLog.draw($('routeMap'),stops,player,sceneWorld.open);
}
function slate(next){
 if(mode===next)return;
 mode=next;settings(false);syncPresentation();lens?.reset();clearInput();renderBudget.reset();fx?.reset();document.exitPointerLock?.();hud.hidden=true;$('fall').style.opacity='0';
 soundscape.stop(next);
 if(next==='title'){$('continueGame').hidden=true;cover.append($('visuals'));$('visuals').hidden=!ready;cover.hidden=false;end.hidden=true;return}
 end.append($('visuals'));
 cover.hidden=true;end.hidden=false;
 const c=mission.state;
 text('endTitle',next==='pause'?'PAUSED':next==='win'?(chapter?'SECTOR CLEAR':'LIFT AWAY'):'SIGNAL LOST');
 text('endSummary',next==='pause'?(chapter?chapter.title:'Original Field Record'):next==='win'?(chapter?(c.ending||chapter.ending||(chapterIndex===CAMPAIGN_LEVELS.length-1?'The final beacon is lit. The quarry crew is clear.':'All stations complete. The route is open to the next sector.')):'The last crew is clear of the basin.'):retryCopy(chapter,c).summary);
 const win=next==='win';
 if(win){
  restoreRecords();restoreCompleted();
  if(chapter&&!completed.has(chapter.id)){
   completed.add(chapter.id);
   saveProgress(completedKey,[...completed]);
  }
  markSectors();
 }
 showRoute(c,win);
 if(win)refreshEnding();
 else{
  $('campaignNext').hidden=true;
  text('runDetail','Section '+(c.phase+1)+' / '+(c.phaseCount??3)+' · '+objectiveCopy(c));
 }
 $('runDetail').hidden=false;
 text('retry',next==='pause'?'RESUME':next==='win'?'PLAY AGAIN':retryCopy(chapter,c).action);
 $('reset').hidden=win||(next==='fail'&&!retryCopy(chapter,c).checkpoint);
 $('pauseSelect').value=chapter?.id||'';
 previewSwitch();
 end.scrollTop=0;
 ($('campaignNext').hidden?$('retry'):$('campaignNext')).focus?.({preventScroll:true});
}
function resume(event){
 if(mode!=='pause'||document.hidden)return;
 settings(false);graphics.resetMeter();mode='play';rebaseTouchLayout();syncPresentation();
 const state=mission.state;
 shownObjective='';
 updateReadout(state,bearing(state.target,state.routeDistance,state.alignment),'',energy,reloading>0);
 hud.hidden=false;end.hidden=true;soundscape.start();
 canvasHost.focus?.({preventScroll:true});
 if(!mobile||event?.pointerType==="mouse")lockLook(event);
}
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
function draw(dt,ts,elapsed){
 if(mode!=='play')graphics.setLens?.(false);
 sceneWorld.update?.(dt,time,mission.state,quiet);
 setpiece.update(dt,time,mission.state);
 cinema.update(dt,time,player,mission.state,quiet);
 if(mode==='title'){camera.position.set(-.45,sceneWorld.ground(-.45,6)+1.67,6);camera.rotation.set(.012,chapter?(mission.state.spawn.previewHeading??mission.state.spawn.heading??0):-.068,0,'YXZ')}
 else alignCamera();
 const play=mode==='play',p=rig.pose,strength=activeCapture();
 const low=$('quality').value==='low';
 const capture=play&&strength>0;
 const pixels=renderer.domElement.width*renderer.domElement.height;
 // A rejected copy leaves the optional shader permanently unavailable for
 // this context. Ease back to Lite framing rather than holding an unwarped
 // wide projection or probing a failed copy again on every frame.
 const canUseLens=capture&&capturePressure.tier>0&&lens?.available!==false&&
  typeof renderer.copyFramebufferToTexture==='function'&&(mobile?allowMobileLens:allowLens)({mobile,quiet,low,
  pressured:renderBudget.pressured(),width:renderer.domElement.width,height:renderer.domElement.height,strength});
 // Full optics use a different projection on either screen class.
 // Keep an adaptive or failed lens downgrade from looking like a snap.
 const targetLens=canUseLens?1:0;
 lensBlend=!capture||low?null:lensBlend==null?targetLens:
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
 // Mobile presentation has a single optional pass. A lens draw owns it;
 // don't issue GPU timer queries or credit lens time to the AA budget.
 const edges=ts!==undefined&&edgeBudget?.begin(ts,elapsed,
   !canUseLens&&ready&&play&&!document.hidden&&renderBudget.edgeEligible()&&mobileEdges.fits());
 const probe=canUseLens&&!mobile&&pixels<=2100000&&captureGpu?.prime()===true;
 water.update(camera,time,quiet,mobile,renderBudget.pressured()||$('quality').value==='low');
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
let actionLabel='',actionPercent=-1,actionReady=false;
function updateAction(s){
 const prompt=s.prompt||'',button=$('use');
 if(!prompt){
  if(!button.hidden){
   endStationHold();button.hidden=true;
   $('stationMeter').hidden=true;
  }
  actionLabel='';actionPercent=-1;actionReady=false;
  return;
 }
 // Never round up to the release band early, or show a full bar for an
 // unfinished action. Pulse assist is a hold even during a tap window.
 const percent=Math.floor(clamp(s.progress||0,0,1)*100);
 const available=prompt==='RELEASE'||(s.action==='pulse'?prompt==='TAP · NOW':s.windowOpen===true);
 if(actionLabel===prompt&&percent===actionPercent&&actionReady===available)return;
 if(actionLabel!==prompt){
  const label=prompt.startsWith('WAIT ·')?'Wait for NOW or hold to sync':prompt;
  if(!label.startsWith('Wait for')||!actionLabel.startsWith('WAIT ·'))button.setAttribute('aria-label',label+(mobile?'':' · E'));
 }
 actionLabel=prompt;actionPercent=percent;actionReady=available;
 button.hidden=false;
 button.style.setProperty?.('--completion',percent+'%');
 button.classList.toggle('ready',available);
 text('use',prompt+(mobile?'':' · E')+(percent>0&&percent<100?' '+percent+'%':''));
 // The thumb covers the button. Keep a second, stationary readout by
 // the objective, including the kiln release band before a hold begins.
 const meter=$('stationMeter'),heat=s.action==='heat';
 meter.hidden=!(heat||percent>0);
 if(meter.hidden)return;
 meter.classList.toggle('heat',heat);
 meter.classList.toggle('ready',available);
 $('stationFill').style.transform='scaleX('+percent/100+')';
 text('stationAmount',prompt==='LET GO'?prompt:available?'RELEASE':percent+'%');
}
function update(ts){
 requestAnimationFrame(update);
 const elapsed=ts-(last||ts),dt=Math.min(.045,elapsed/1000);last=ts;
 // Some WebViews keep requesting frames behind another app. Never
 // render hidden pages. Accumulate orientation changes while obscured
 // and resize just once, before the first visible draw.
 if(!ready||document.hidden)return;
 if(mode==='title'&&!$('titlePreview').hidden&&!$('titleBrief').hidden){
  staticSlate=null;return;
 }
 if(resizePending)zoomSize();
 // No need to compete with settings gestures for GPU time. Refresh often
 // enough to show optional scenery, and invalidate on size/exposure changes.
 if(mobile&&mode==='title'){
  if(staticSlate==='title'&&slateExposure===renderer.toneMappingExposure&&ts-lastTitleFrame<100)return;
  lastTitleFrame=ts;staticSlate='title';slateExposure=renderer.toneMappingExposure;
 }
 // Leave the last fully composed view behind a paused or completed run.
 if(mode==='pause'||(mobile&&(mode==='fail'||mode==='win'))){
  if(staticSlate===mode&&slateExposure===renderer.toneMappingExposure)return;
  staticSlate=mode;slateExposure=renderer.toneMappingExposure;
 }else if(mode!=='title')staticSlate=null;
 time+=dt;
 if(mode==='play'){
  if(!document.hidden&&activeCapture()>0)capturePressure.sample(elapsed);
  if(!document.hidden && renderBudget.sample(elapsed)){zoomSize();graphics.pressure();}
  walk(dt);
  runLog.sample(player);
  watchMotion(dt);
  alignCamera();
  cooldown=Math.max(0,cooldown-dt);kicked=Math.max(0,kicked-dt*13);hitFlash=Math.max(0,hitFlash-dt);harm=Math.max(0,harm-dt*2.35);
  if(reloading>0){reloading=Math.max(0,reloading-dt);if(!reloading){energy=8;soundscape.cue('reset')}}
  input.fireEdge=Math.max(0,input.fireEdge-dt);
  if((input.fire||input.fireEdge>0||input.keys.has('KeyF'))&&activate())input.fireEdge=0;
  const s=mission.state,before=s.hp;
  mission.tick(dt,{x:player.x,z:player.z,heading:player.heading,halfFov:Math.atan(Math.tan(baseFov*Math.PI/360)*camera.aspect)},input.working||input.useEdge||input.keys.has('KeyE')||input.keys.has('StationControl'));
  input.useEdge=false;
  // Pulse windows and release cues can be shorter than a three-frame HUD tick.
  updateAction(s);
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

   $('reticle').classList.toggle('hit',hitFlash>0);
  }
  if(s.screen)slate(s.screen);
 }
 graphics.beginFrame();
 try{draw(dt,ts,elapsed)}finally{edgeBudget?.end()}
 if(mode==='play')graphics.endFrame(ts);
}
document.addEventListener('keydown',e=>{
 if(e.defaultPrevented||e.altKey||e.metaKey||e.ctrlKey)return;
 if(e.code==='Tab'&&!end.hidden){cycleDialog(e,end,document.activeElement);return}
 if(inspecting){
  if(e.code==='Escape'){e.preventDefault();surveyMode(false)}
  return;
 }
 if(e.code==='Escape'&&!$('optionsBody').hidden){
  e.preventDefault();settings(false);$('optionsToggle').focus?.();return;
 }
 if(e.code==='Escape'&&e.target?.tagName!=='SELECT'){
  if((mode==='pause'||mode==='fail'||mode==='win')&&switching){
   e.preventDefault();cancelPreview();return;
  }
  if(mode==='title'&&!$('titlePreview').hidden){
   e.preventDefault();returnToCurrent();return;
  }
 }
 if(mode==='pause'&&e.code==='KeyP'&&!e.repeat&&$('optionsBody').hidden&&e.target?.tagName!=='SELECT'){
  e.preventDefault();resume(e);return;
 }
 if(mode==='play'&&['Space','ArrowLeft','ArrowUp','ArrowDown','ArrowRight'].includes(e.code))e.preventDefault();
 if((e.code==='Escape'||e.code==='KeyP')&&mode==='play'&&!e.repeat){e.preventDefault();slate('pause');return}
 if(mode==='play'){
  if(e.code==='KeyE'&&!e.repeat)input.useEdge=true;
  input.keys.add(e.code);if(e.code==='KeyF'&&!e.repeat)input.fireEdge=.19}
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
 if(input.look==null){input.look={id:e.pointerId,x:e.clientX,y:e.clientY};capturePointer(canvasHost,e)}
});
function capturePointer(node,e){
 // Firefox/WebView can revoke a pointer before capture. The window listeners
 // still deliver its final up/cancel; a canceled contact is not a new action.
 try{node.setPointerCapture?.(e.pointerId)}catch{}
}
function claim(e,owner){
 if(mode!=='play'||owner!=null||(e.pointerType==='mouse'&&e.button!==0))return false;
 e.preventDefault();
 capturePointer(e.currentTarget,e);
 return true;
}
$('stick').addEventListener('pointerdown',e=>{
 if(claim(e,input.move))input.move={id:e.pointerId,x:e.clientX,y:e.clientY};
});
$('fire').addEventListener('pointerdown',e=>{
 if(!claim(e,input.shoot))return;
 input.fire=true;input.fireEdge=.19;input.shoot={id:e.pointerId,x:e.clientX,y:e.clientY};$('fire').classList.add('held');
});
// Focused station controls honor normal keyboard holds. Do not synthesize
// a second click on release, consume unrelated keys, or hold across a blur.
let stationKey='';
$('use').addEventListener('keydown',e=>{
 if(mode!=='play'||$('use').hidden||e.defaultPrevented||e.altKey||e.metaKey||e.ctrlKey)return;
 if(e.code!=='Space'&&e.code!=='Enter'&&e.code!=='NumpadEnter')return;
 e.preventDefault();
 if(e.repeat||input.keys.has('StationControl'))return;
 stationKey=e.code;input.keys.add('StationControl');input.useEdge=true;
});
function endStationHold(){stationKey='';input.keys.delete('StationControl')}
$('use').addEventListener('blur',endStationHold);
$('use').addEventListener('keyup',e=>{
 if(e.code===stationKey){e.preventDefault();endStationHold()}
});
$('use').addEventListener('pointerdown',e=>{
 if($('use').hidden||!claim(e,input.use))return;
 input.use=e.pointerId;input.working=input.useEdge=true;
});
window.addEventListener('pointermove',e=>{
 const p=e.pointerId,m=input.move;
 if(m?.id===p){const dx=e.clientX-m.x,dy=e.clientY-m.y,d=Math.max(1,Math.hypot(dx,dy)/32);input.mx=dx/d/32;input.my=dy/d/32;$('stick').querySelector('i').style.transform='translate(calc(-50% + '+(dx/d)+'px),calc(-50% + '+(dy/d)+'px))'}
 for(const a of [input.look,input.shoot])if(a?.id===p && !(e.pointerType==='mouse' && document.pointerLockElement===canvasHost)){
  aim(e.clientX-a.x,e.clientY-a.y,1.11*(e.pointerType==='touch'?touchLook:1));
  a.x=e.clientX;a.y=e.clientY;
 }
});
function released(e){
 const p=e.pointerId,lost=e.type==='lostpointercapture',canceled=lost||e.type==='pointercancel';
 const ownedLook=input.look?.id===p;
 if(focusMouse===p&&(e.type!=='pointerup'||e.button===2))focusMouse=null;
 if(input.move?.id===p){input.move=null;input.mx=input.my=0;$('stick').querySelector('i').style.transform='translate(-50%,-50%)'}
 if(ownedLook&&(e.pointerType!=='mouse'||canceled||e.button==null||e.button===0))input.look=null;
 // A successful pointerup is followed by an implicit capture release.
 // Only cancel the buffered tap if the revoked capture was still live.
 const directMouse=!input.shoot&&e.pointerType==='mouse'&&(lost?ownedLook:canceled||e.button==null||e.button===0);
 if(input.shoot?.id===p||directMouse){
  input.fire=false;input.shoot=null;if(canceled)input.fireEdge=0;$('fire').classList.remove('held');
 }
 if(input.use===p){input.use=null;input.working=false;if(canceled)input.useEdge=false}
}
window.addEventListener('pointerup',released);window.addEventListener('pointercancel',released);window.addEventListener('lostpointercapture',released);
// Pointer Events emits only a single pointerup at the END of a mouse chord.
// Clear the released button independently so a held secondary cannot stick.
window.addEventListener('mouseup',e=>{
 if(e.button===2)focusMouse=null;
 if(e.button===0&&input.shoot==null)input.fire=false;
});
function interrupt(){
 if(mode==='play')pauseGame();
 else clearInput();
}
window.addEventListener('blur',interrupt);
window.addEventListener('pagehide',interrupt);
document.addEventListener('freeze',interrupt);
function syncDirectory(){
 // A different tab may have finished the suggested sector. Refresh only
 // the directory, never the scene, its parked run or the selected level.
 const active=document.activeElement;
 restoreRecords();restoreCompleted();markSectors();
 if(mode==='title'){
  previewChapter();
  if((active?.id==='campaignReturn'&&active.hidden)||(active?.id==='previewOpen'&&active.disabled))
   $('chapterSelect').focus?.({preventScroll:true});
 }else if(mode==='pause'||mode==='fail')previewSwitch();
 else if(mode==='win'){
  refreshEnding();
  if(active?.id==='campaignNext'&&active.hidden)$('retry').focus?.({preventScroll:true});
 }
}
window.addEventListener('pageshow',event=>{
 if(event.persisted){staticSlate=null;syncDirectory()}
});
window.addEventListener('storage',event=>{
 if(event.key===completedKey||event.key===recordKey)syncDirectory();
});
window.addEventListener('resize',queueResize);
document.addEventListener('visibilitychange',()=>{
 if(document.hidden)interrupt();
 else if(inspecting&&document.activeElement!==$('mapClose'))$('mapClose').focus?.();
 staticSlate=null;renderBudget.reset();capturePressure.rebase();edgeBudget?.reset();
});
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
 if(mode!=='play'||(e.detail!==0&&e.pointerType!=='mouse'))return;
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
// A compatibility click may be retargeted to the newly revealed menu
// under the same finger. Suppress only that contact, never a fresh tap.
let pauseContact=null;
document.addEventListener('pointerdown',()=>{pauseContact=null},true);
document.addEventListener('click',event=>{
 const contact=pauseContact;pauseContact=null;
 if(!contact||mode!=='pause'||!event.detail)return;
 if(Math.hypot(event.clientX-contact.x,event.clientY-contact.y)>32)return;
 event.preventDefault();event.stopPropagation();
},true);
$('menu').addEventListener('pointerdown',event=>{
 if(mode!=='play'||(event.pointerType!=='touch'&&event.pointerType!=='pen'))return;
 pauseContact={x:event.clientX,y:event.clientY};
 event.preventDefault();
 pauseGame();
});
$('menu').addEventListener('click',pauseGame);
$('mute').addEventListener('click',()=>{
 soundscape.setMuted(!soundscape.muted);
 muteUnsaved=!remember(audioKey,soundscape.muted);syncSound();
});
$('retry').addEventListener('click',event=>mode==='pause'?resume(event):begin(mode!=='win',event));$('reset').addEventListener('click',event=>begin(false,event));
const startup=createSceneLoad(T,$,requestAnimationFrame,()=>!document.hidden);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)startup.visibleAgain()});
try{
 renderer=new T.WebGLRenderer({antialias:!mobile,alpha:false,powerPreference:'high-performance'});
 // The title can contain a live, parked run. Snapshot the visible menu,
 // not another copy of the simulation, and never resume play on restore.
 function captureMenu(){
  return {screen:mode,held:!$('continueGame').hidden,settings:!$('optionsBody').hidden,inspecting,
   selected:$(mode==='title'?'chapterSelect':'pauseSelect').value,
   focus:document.activeElement?.id};
 }
 function restoreMenu(before){
  $('browse').hidden=false;
  if(mode==='title'){
   $('continueGame').hidden=!before.held;
   $('chapterSelect').value=before.selected;previewChapter();
  }else{
   if(before.screen!=='play'){
    $('pauseSelect').value=before.selected;previewSwitch();
   }
   if(mode==='pause')text('endSummary',(chapter?.title||'Original Field Record')+' · Graphics recovered');
  }
  if(before.settings)settings(true);
  else if(before.inspecting)surveyMode(true,false);
  const fallback=inspecting?'mapClose':before.settings?'optionsToggle':mode==='title'?
   (before.held?'continueGame':$('start').hidden?'chapterGo':'start'):
   $('campaignNext').hidden?'retry':'campaignNext';
  const target=before.screen!=='play'&&before.focus?$(before.focus):null;
  (target&&!target.disabled&&target.getClientRects?.().length?target:$(fallback)).focus?.();
 }
 function graphicsUnavailable(){
  ready=false;$('start').disabled=true;settings(false);$('visuals').hidden=true;
  renderer.domElement.hidden=true;slate('title');
  $('continueGame').hidden=true;$('chapterSelect').value=chapter?.id||'';previewChapter();
  $('browse').hidden=true;
  startup.fail('Graphics paused. Reload this page to restart.');
  $('loadRetry').focus?.();
 }
 installGraphicsRecovery(renderer.domElement,requestAnimationFrame,{
  lost(){
   if(!ready&&startup.suspendContext())return {boot:true};
   const before=ready?captureMenu():null;
   graphicsUnavailable();
   return before;
  },
  restored(before,ts){
   const gl=renderer.getContext?.();
   if(gl?.isContextLost?.())throw Error('Graphics context is still unavailable');
   lens?.dispose();lens=null;lensBlend=null;
   captureGpu?.reset();
   captureGpu=mobile||quiet?null:createCaptureGpuMeter(gl,capturePressure.overhead);
   mobileEdges?.resolve(false);
   edgeBudget=mobile?createEdgeBudget(gl):null;
   mobileEdges=edgeBudget?createMobileEdges(T,renderer):null;
   if(!mobileEdges)edgeBudget=null;
   water.invalidate?.();
   renderBudget.invalidate?.();
   capturePressure.reset();zoomSize();graphics.reapply?.();graphics.resetMeter();
   scene.traverse(light=>{if(light.isLight&&light.castShadow&&light.shadow)light.shadow.needsUpdate=true;});
   if(renderer.shadowMap?.enabled)renderer.shadowMap.needsUpdate=true;
   if(before.boot){startup.resumeContext();return}
   if(before.screen==='play')slate('pause');
   else if(before.screen!=='title'){
    // Reattach the existing debrief without awarding a result twice.
    mode=before.screen;end.append($('visuals'));cover.hidden=true;end.hidden=false;
   }
   graphics.beginFrame();draw(0);
   if(gl?.isContextLost?.())throw Error('Graphics context was interrupted during recovery');
   last=ts;staticSlate=null;ready=true;renderer.domElement.hidden=false;
   $('visuals').hidden=false;$('start').disabled=false;$('loadRetry').hidden=true;
   text('state','MISSION READY');
   restoreMenu(before);
  },
  failed(){graphicsUnavailable()}
 });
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
 fx=createEffects(T,scene,sceneWorld,{quiet,mobile,light:fxLight,sector:chapter?.theme});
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
   const gl=renderer.getContext?.();
   if(gl?.isContextLost?.()){startup.suspendContext();return}
   graphics.beginFrame();
   draw(0);
   if(gl?.isContextLost?.())startup.suspendContext();
  },
  playable(){
   renderer.domElement.hidden=false;
   ready=true;
   requestAnimationFrame(ts=>{previewChapter();update(ts)});
  },
  detail:()=>{if(!chapter)void installScans(T,scene,sceneWorld).catch(()=>{})}
 });
}catch(err){
 startup.fail(renderer?'Scene unavailable. Reload to retry.':'This preview needs a browser with WebGL 2 enabled.');
 console.error(err);
}
