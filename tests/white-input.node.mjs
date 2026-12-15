/*
 * Offline smoke tests for White Silt. Node 22+. Loads the actual local Three,
 * application, mission, character rigs, walkable floor and stage. Graphics,
 * audio devices and browser event delivery are not reproduced. This is NOT
 * evidence about rendered pixels, physical phones or browser compatibility.
 *
 * Usage: node --test tests/white-input.node.mjs
 */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
import * as realThree from '../dist/vendor/three.module.min.js';
import {createMission} from '../dist/mission.js';
import {sectorGrid as campaignGrid} from '../dist/campaign-mission.js';
import {createCast} from '../dist/cast.js';
import { makeViewProp } from "../dist/viewprop.js";
import { createSetpiece } from "../dist/setpiece.js";
import { installCinema } from "../dist/cinema.js";
import { installWater } from "../dist/water.js";
import { createEffects } from "../dist/effects.js";
import { visibleContact } from "../dist/visible_contact.js";
const installScans=async()=>null;
import { createSoundscape } from "../dist/soundscape.js";
const read = f=>readFileSync(new URL('../dist/'+f,import.meta.url),'utf8');
const html=read('index.html'),css=read('screen.css'),main=read('main.js');
const ownModules={};
for(const [,source] of main.matchAll(/^import\s*\{[^}]+\}\s+from\s+['"](\.\/.+?)['"]/gm)){
  Object.assign(ownModules,await import(new URL('../dist/'+source,import.meta.url)));
}
const {buildWorld}=ownModules;
const recordedAssets = [];
class StubTextureLoader {
  load(url,done){
    if(url?.startsWith('file:')){
      const path=fileURLToPath(url);assert(existsSync(path),'missing local texture: '+path);recordedAssets.push(path);
    }
    const t=new realThree.Texture();if(done)done(t);return t;
  }
}
class StubRenderer {
  constructor(){this.domElement=new Stub('canvas');this.shadowMap={};this.capabilities={getMaxAnisotropy:()=>4};this.renders=0;}
  setPixelRatio(n){this.dpr=n;}
  setSize(w,h){this.w=w;this.h=h;}
  clearDepth(){}
  render(scene,camera){assert(Number.isFinite(camera.aspect)&&camera.aspect>0);this.renders++;}
}
const T={...realThree,TextureLoader:StubTextureLoader,WebGLRenderer:StubRenderer};
class Stub {
  constructor(id=''){
    this.id=id; this.hidden=false;this.dataset={};this.style={};this.disabled=false;this.textContent='';
    this.listeners={};this.children=[];this.captures=new Set();this.classes=new Set();
    this.classList={add:x=>this.classes.add(x),remove:x=>this.classes.delete(x),
      toggle:(x,v)=>v?this.classes.add(x):this.classes.delete(x),contains:x=>this.classes.has(x)};
  }
  addEventListener(k,fn){(this.listeners[k]??=[]).push(fn);}
  emit(k,e={}){for(const fn of this.listeners[k]||[])fn({type:k,target:this,currentTarget:this,preventDefault(){},stopPropagation(){},...e});}
  querySelector(name){return this.part??=new Stub(name);}
  prepend(a){this.children.unshift(a);}
  append(a){this.children.push(a);}
  setPointerCapture(id){this.captures.add(id);}
  hasPointerCapture(id){return this.captures.has(id);}
  releasePointerCapture(id){this.captures.delete(id);}
  getContext(){return new Proxy({createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),
    measureText:s=>({width:10*s.length})},{get:(t,k)=>t[k]||(()=>{})});}
  setAttribute(k,v){this[k]=v;}
}
function run({touch=true,locked=true,width=390,height=844,quiet=false,hz=60,webgl=true,storage,chapter}={}){
  const document=new Stub('document'),window=new Stub('window'),nodes={};
  const motion=new Stub('media');motion.matches=quiet;
  window.localStorage=storage;
  if(chapter)window.location={href:"https://white-silt.invalid/?chapter="+encodeURIComponent(chapter),assign(){}};
  document.body=new Stub('body');
  for(const tag of html.match(/<[^>]*?\sid="[^"]+"[^>]*>/g)||[]){
    const id=tag.match(/\sid="([^"]+)"/)[1];const el=new Stub(id);el.hidden=/\shidden\b/.test(tag);nodes[id]=el;
  }
  const $=id=>nodes[id];
  document.getElementById=$;document.createElement=k=>new Stub(k);document.pointerLockElement=null;globalThis.document=document;
  document.exitPointerLock=()=>{document.pointerLockElement=null;document.emit('pointerlockchange')};
  if(locked)$('world').requestPointerLock=()=>{document.pointerLockElement=$('world');document.emit('pointerlockchange');return Promise.resolve();};
  let callback=null,ms=2026,exception;
  const env={
    ...ownModules,console:{...console,error:e=>{exception=e}},T:{...T},buildWorld,createMission,createCast,makeViewProp,createSetpiece,installCinema,installWater,installScans,createEffects,visibleContact,createSoundscape,
    document,navigator:{maxTouchPoints:touch?5:0},window,
    matchMedia:q=>q.includes('reduced-motion')?motion:{matches:q.includes('coarse')?touch:false},
    innerWidth:width,innerHeight:height,devicePixelRatio:3,
    requestAnimationFrame:fn=>{callback=fn;return 1},cancelAnimationFrame:()=>{},
    performance:{now:()=>ms},Math,URL,Float32Array,Date,setTimeout,clearTimeout,
  };
  if(!webgl)env.T.WebGLRenderer=class{constructor(){throw Error('missing WebGL')}};
  Object.assign(window,env);
  const app=vm.createContext(env);
  const runnable=main.replace(/^import .*?;\s*$/gm,'').replaceAll('import.meta.url',JSON.stringify(new URL('../dist/main.js',import.meta.url).href));
  new vm.Script(runnable+'\nthis.inspect=()=>({mode,player,input,mission,sceneWorld,renderer,camera,cast,energy,reloading,hitFlash,scene,gait,lean,viewScene,viewCam});',{filename:'main.js'}).runInContext(app);
  const get=()=>env.inspect();
  if(webgl&&exception)throw exception;
  const step=(n=1)=>{for(let i=0;i<n;i++){if(!callback)throw Error('No active callback');const f=callback;callback=null;ms+=1000/hz;f(ms);}};
  const wait=t=>step(Math.ceil(t*hz));
  const suspend=t=>{ms+=1000*t}; // A hidden page may not get any animation callbacks.
  const click=id=>{assert(!$(id).hidden&&!$(id).disabled,id+' disabled');$(id).emit('click');};
  const evt=(pointerId,clientX,clientY,pointerType='touch',button=0)=>({pointerId,clientX,clientY,pointerType,button,buttons:1});
  const down=(id,p,x=0,y=0,type,button)=>$(id).emit('pointerdown',evt(p,x,y,type,button));
  const drag=(p,x,y,type)=>window.emit('pointermove',evt(p,x,y,type));
  const up=(p,type='touch',kind='pointerup')=>{window.emit(kind,{pointerId:p,pointerType:type,buttons:0});};
  const key=(code,hold=true)=>document.emit(hold?'keydown':'keyup',{code});
  const rotate=(w,h)=>{app.innerWidth=w;app.innerHeight=h;window.emit('resize');};
  const start=()=>{step();click('start');step(3);assert.equal(get().mode,'play');assert.equal($('hud').hidden,false);};
  const setMotion=matches=>{motion.matches=matches;motion.emit('change',{matches});};
  return {$,get,down,drag,up,document,window,key,step,wait,click,rotate,start,hz,setMotion,suspend};
}
test('offline asset references / matching HUD endpoints',()=>{
  for(const m of main.matchAll(/\$\('([^']+)'\)/g))assert(html.includes('id="'+m[1]+'"'),'missing '+m[1]);
  assert.match(css,/\[hidden\]\{display:none!important/);
  assert.match(css,/#hud\s*\{pointer-events:none/);assert.match(css,/#hud button\s*\{pointer-events:auto/);
  assert.match(css,/touch-action:none/);
  for(const f of [...main.matchAll(/from\s+['"]\.\/(.+?)['"]/g)])assert(read(f[1]).length>0);
});
const lookKey='blackglass:white-silt:touch-look:1';
function checkDrag(run,scale=1,type='touch'){
  const {get,down,drag,up}=run;
  const {heading,tilt}=get().player;
  down('world',41,195,265,type);drag(41,235,281,type);up(41,type);
  assert(Math.abs(get().player.heading-heading+40*.0029*1.11*scale)<1e-12);
  assert(Math.abs(get().player.tilt-tilt+16*.00265*1.11*scale)<1e-12);
}
function chooseLook(app,v){
  const slider=app.$('touchLook');
  slider.value=String(v);slider.emit('input');slider.emit('change');
}
test('touch look defaults match original drags; minimum and maximum persist without touching graphics',()=>{
  const values=new Map();
  const storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
  const app=run({storage});
  assert.equal(app.$('lookRow').hidden,false);
  assert.equal(app.$('touchLook')['aria-valuetext'],'1.0 times (default)');
  app.start();checkDrag(app);app.click('menu');
  chooseLook(app,.6);
  assert.equal(values.get(lookKey),'0.6');assert.equal(values.size,1);
  app.click('retry');checkDrag(app,.6);app.click('menu');
  chooseLook(app,1.6);
  assert.equal(values.get(lookKey),'1.6');
  const next=run({storage});assert.equal(next.$('touchLookValue').textContent,'1.6×');
  next.start();checkDrag(next,1.6);
});
test('touch sensitivity is ignored for mouse and pen on a hybrid, and hidden on desktop',()=>{
  const storage={getItem:k=>k===lookKey?'1.6':null};
  const hybrid=run({storage,locked:false});hybrid.start();
  checkDrag(hybrid,1.6);checkDrag(hybrid,1,'mouse');checkDrag(hybrid,1,'pen');
  const desktop=run({storage,touch:false,locked:false});
  assert.equal(desktop.$('lookRow').hidden,true);
  desktop.start();checkDrag(desktop,1,'mouse');
});
test('bad touch preferences never make looking unusable and denied storage gives session-only feedback',()=>{
  const invalid=run({storage:{getItem:()=>'-9'}});
  invalid.start();checkDrag(invalid);
  const unavailable=run({storage:{getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}}});
  assert.equal(unavailable.$('touchLookValue').textContent,'1.0×');
  chooseLook(unavailable,1.3);
  assert.equal(unavailable.$('lookNotice').hidden,false);
  unavailable.start();checkDrag(unavailable,1.3);
});
test('graceful startup without WebGL2',()=>{
  const {$}=run({webgl:false});assert.equal($('start').disabled,true);assert.match($('state').textContent,/WebGL/i);
});
test('lost graphics context stops play and clears active pointers',()=>{
  const {start,get,$,down,drag,step}=run();start();
  down('stick',10,82,722);drag(10,82,680);down('fire',11,302,750);step();
  let handled=false;
  get().renderer.domElement.emit('webglcontextlost',{preventDefault(){handled=true;}});
  assert(handled);assert.equal(get().mode,'title');
  assert.equal($('cover').hidden,false);assert.equal($('start').disabled,true);
  assert.match($('state').textContent,/reload|restart/i);assert($('hud').hidden);
  assert.equal(get().input.move,null);assert.equal(get().input.fire,false);
  assert(!$('fire').classes.has('held'));
});
test('canceled press is not applied between frames and cannot leak across replay',()=>{
  const {start,get,$,down,up,click,step,wait}=run({hz:24});start();
  down('fire',5,310,730);up(5,'touch','pointercancel');step(3);assert.equal(get().energy,8);
  down('fire',6,303,708);click('menu');assert.equal(get().mode,'pause');
  click('reset');wait(.5);assert.equal(get().mode,'play');
  assert.equal(get().energy,8);assert.equal(get().player.z,6);
  assert.equal(get().mission.state.cleared,0);assert(!$('fire').classes.has('held'));
});
test('animated rigs have finite transforms and leave the central HUD clear through rotation',()=>{
  const {start,get,down,up,rotate,step}=run();start();
  const center=new T.Vector2(0,0),ray=new T.Raycaster();
  const seen=new Set();
  for(const [w,h] of [[320,568],[390,844],[844,390],[768,1024],[1024,768],[1366,768]]){
    rotate(w,h);step(2);
    down('fire',17,w-80,h-88);
    for(let i=0;i<7;i++){
      step();const {scene,viewScene,viewCam}=get();
      scene.updateMatrixWorld(true);viewScene.updateMatrixWorld(true);viewCam.updateMatrixWorld(true);
      assert(Math.abs(viewCam.aspect-w/h)<1e-9);
      ray.setFromCamera(center,viewCam);
      assert(!ray.intersectObjects(viewScene.children,true).some(({object})=>object.visible&&object.material.opacity>.95),
        'foreground model covers the center at '+w+'x'+h);
      for(const target of [scene,viewScene])target.traverseVisible(o=>{
        if(!o.isMesh)return;
        assert(o.matrixWorld.elements.every(Number.isFinite));
        if(o.isSkinnedMesh){
          seen.add(o.skeleton.uuid);o.skeleton.update();
          assert(o.skeleton.boneMatrices.every(Number.isFinite));
        }
      });
    }
    up(17);
  }
  assert(seen.size>=3,'must inspect all three actors');
});
test('independent overlapping move + aim + fire, pointer cancellation and rotation',()=>{
  const {start,get,$,down,drag,up,step,wait,window,rotate}=run();start();
  const g=get();
  down('stick',10,77,678);drag(10,77,613);
  down('world',21,231,400);drag(21,256,410);
  down('fire',32,312,727);drag(32,335,708);
  wait(.28);
  assert(g.player.z<5.1);assert(g.player.heading<-.1);assert(g.player.tilt>0);
  assert(get().energy<8);assert.equal(get().input.fire,true);assert($('fire').classes.has('held'));
  up(21,'touch','pointercancel');assert.equal(get().input.look,null);assert(get().input.move&&get().input.fire);
  up(32,'touch','lostpointercapture');assert.equal(get().input.fire,false);assert(get().input.move);assert(!$('fire').classes.has('held'));
  const z=g.player.z;step(8);assert(g.player.z<z-.2);
  up(10);const stop=g.player.z;wait(.4);assert.equal(g.player.z,stop);
  rotate(844,390);step();assert(Math.abs(get().camera.aspect-844/390)<1e-9);
  down('fire',6,680,265);down('stick',7,79,256);window.emit('blur');
  assert.equal(g.input.move,null);assert.equal(g.input.fire,false);assert(!$('fire').classes.has('held'));
});
test('tap wholly between frames still acknowledges one action',()=>{
  const {start,get,down,up,step}=run({hz:30});start();
  down('fire',2,303,690);up(2);step(2);assert.equal(get().energy,7);
});
test('keyboard release, pause, resume and reacquired pointer look',()=>{
  const {start,document,get,key,click,wait,$}=run({touch:false,width:992,height:580});start();
  key('KeyW');wait(.25);const z=get().player.z;key('Escape');assert.equal(get().mode,'pause');
  const elapsed=get().mission.state.elapsed;wait(1.2);assert.equal(elapsed,get().mission.state.elapsed);
  assert.equal(get().player.z,z);assert.equal(get().input.keys.size,0);
  click('retry');wait(.2);assert.equal(get().player.z,z);
  assert.equal(document.pointerLockElement?.id,'world');
  const heading=get().player.heading;document.emit('mousemove',{movementX:51,movementY:7});assert.notEqual(get().player.heading,heading);
  assert.equal($('end').hidden,true);
});
for(const touch of [true,false])test('mouse aiming when pointer lock unsupported: '+(touch?'hybrid':'desktop'),()=>{
  const {start,down,drag,up,get,document}=run({touch,locked:false,width:1200,height:685});
  start();const h=get().player.heading;
  down('world',3,400,245,'mouse');drag(3,458,237,'mouse');document.emit('mousemove',{clientX:458,clientY:237,movementX:58,movementY:-8,buttons:1});
  up(3,'mouse');assert.notEqual(get().player.heading,h);assert(!get().input.fire);
});
test('all route targets have traversable approaches with native collision and all textures resolve',()=>{
  const {get,start}=run();start();const {open,ground}=get().sceneWorld;
  for(let z=6;z> -72;z-=.20)for(let x of [-.24,0,.24]){
    assert(open(x,z),'walkable '+x+','+z);assert(Number.isFinite(ground(x,z)));
  }
  for(let x=0;x<3.5;x+=.1)for(const z of [-39.76,-40,-40.24]) assert(open(x,z));
  assert(recordedAssets.length>=5);
});
// Deterministic playthrough fixture. The only writes to the application are
// button, drag, key and resize events; no teleports, HP changes or mission.hit()
// calls. Coordinates below belong solely to the fictional White Silt stage.
function playthrough(settings,verifyRetries=false) {
  const session=run(settings), {get,step,wait,start,click,$,down,drag,up,key,document,hz}=session;
  const touch=settings.touch;start();
  const stages=new Set(),waves=new Set(),status=new Set(),ids=new Set(),finished=new Set();
  const heading=a=>Math.atan2(Math.sin(a),Math.cos(a));
  const p=get().player,s=get().mission.state;
  const observe=()=>{
    stages.add(s.stage);waves.add(s.wave);status.add(s.phase);
    const live=s.actors.filter(a=>a.hp>0);
    assert(live.length<=3);
    for(const a of live)ids.add(a.id);
    assert(get().cast.hitMeshes.length===live.length);
    assert(Number.isFinite(p.x+p.z+p.heading+p.tilt+p.h));
    assert(get().sceneWorld.open(p.x,p.z));
    assert.ok((get().scene.getObjectByName('Cryosilt / loose powder, clinker and enamel')?.geometry.instanceCount??0)<=112);
    assert(s.hp>=0&&s.hp<=s.maxHp);
    return live;
  };
  const turn=(x,z,y)=>{
    const delta=heading(Math.atan2(p.x-x,p.z-z)-p.heading);
    const tilt=y==null?0:Math.atan2(y-p.h,Math.hypot(x-p.x,z-p.z));
    // One stroke per test step; no bypassing the events used by players.
    if(touch){
      const dx=Math.max(-90,Math.min(90,-delta/(.0029*1.11)));
      const dy=Math.max(-60,Math.min(60,(p.tilt-tilt)/(.00265*1.11)));
      down('world',1,221,213);drag(1,221+dx,213+dy);up(1);
    }else document.emit('mousemove',{movementX:-delta/.0029,movementY:(p.tilt-tilt)/.00265});
    return Math.abs(delta)<.15;
  };
  let oldFire=false,oldMove=false,oldUse=false,interrupted=false,canceled=false;
  const pad=(name,id,wanted,previous,code)=>{
    if(wanted===previous)return wanted;
    if(touch){
      if(wanted){
        down(name,id,68,241);
        if(name==='stick')drag(id,68,202);
      }else up(id);
    }else key(code,wanted);
    return wanted;
  };
  for(let i=0;i<hz*125;i++){
    const live=observe();
    if(get().mode==='win')break;
    assert.equal(get().mode,'play',s.stage+' '+s.objective);
    if(verifyRetries&&s.checkpoint>0&&!finished.has(s.checkpoint)){
      const checkpoint=s.checkpoint;
      finished.add(checkpoint);
      for(const id of [1,2,3,4])up(id);oldFire=oldMove=oldUse=false;
      if(s.stage==='cross'){
        turn(0,-71.4);oldMove=pad('stick',3,true,oldMove,'KeyW');wait(2);oldMove=pad('stick',3,false,oldMove,'KeyW');
      }
      wait(95);assert.equal(get().mode,'fail');assert.equal(s.hp,0);
      assert.match($('retry').textContent,/RETRY/i);
      click('retry');step(4);assert.equal(s.checkpoint,checkpoint);assert.equal(s.hp,100);
      assert.equal(s.cleared,checkpoint===1?3:9);
      assert.equal(p.z,checkpoint===1?-14:-40);
      assert.equal(get().input.fire,false);assert.equal(get().input.working,false);
      continue;
    }
    const contact=live.find(a=>Math.hypot(a.x-p.x,a.z-p.z)<17.8);
    let fire=false,move=false,use=false;
    if(contact){
      turn(contact.x,contact.z,get().sceneWorld.ground(contact.x,contact.z)+1.18);
      fire=true;
    }else if(s.prompt){
      if(!$('use').hidden)use=true;
      if(s.progress>.18&&!interrupted){
        interrupted=true;
        click('menu');assert.equal(get().mode,'pause');
        const hold=s.progress,elapsed=s.elapsed;
        wait(.68);assert.equal(hold,s.progress);assert.equal(s.elapsed,elapsed);
        click('retry');oldMove=oldFire=oldUse=false;step(2);
        assert.equal(s.progress,0);continue;
      }
      if(touch&&interrupted&&!canceled&&s.progress>.29){
        canceled=true;up(4,'touch','pointercancel');oldUse=false;step(2);
        assert.equal(s.progress,0);continue;
      }
    }else if(s.stage!=='charge') {
      let [x,z]=s.phase===0?[0,-14.4]:s.phase===1?[1.5,-40]:[0,-71.4];
      if(s.phase===1&&p.z>-33)x=0;
      move=turn(x,z)&&Math.hypot(p.x-x,p.z-z)>.09;
    }
    oldFire=pad('fire',2,fire,oldFire,'KeyF');oldMove=pad('stick',3,move,oldMove,'KeyW');
    oldUse=pad('use',4,use,oldUse,'KeyE');
    step();
  }
  assert.equal(get().mode,'win',JSON.stringify({p,stage:s.stage,where:s.target,objective:s.objective,cleared:s.cleared}));
  assert(Math.hypot(p.x,p.z+71.4)<=1.45,'must reach the actual cage threshold');
  assert.equal(s.cleared,15);assert.equal(ids.size,15);assert.deepEqual([...waves],[1,2,3,4,5]);assert.deepEqual([...status],[0,1,2]);
  assert(stages.has('charge')&&stages.has('gate')&&stages.has('done'));
  assert(interrupted&&(!touch||canceled));
  assert.equal($('hud').hidden,true);assert.equal($('end').hidden,false);assert.equal($('reset').hidden,true);
  assert.match($('retry').textContent,/PLAY AGAIN/i);
  click('retry');step(3);assert.equal(get().mode,'play');assert.equal(s.checkpoint,0);assert.equal(p.z,6);assert.equal(s.cleared,0);assert.equal(s.actors.length,3);
}
for(const opts of [
 {touch:true,width:390,height:844,hz:30},
 {touch:true,width:844,height:390,hz:60,quiet:true},
 {touch:false,width:1366,height:768,hz:60},
 {touch:true,width:360,height:720,hz:24,retry:true}
])test('inputs only: full campaign, all 15 cast contacts and replay '+JSON.stringify(opts),()=>playthrough(opts,opts.retry));

test('camera gait follows ground movement, stops against a wall and obeys reduced motion',()=>{
 const normal=run({touch:false,width:960,height:540,hz:60});
 normal.start();normal.key('KeyD');normal.wait(.33);
 assert.ok(normal.get().gait>.68,'gait only after moving');
 assert.ok(normal.get().lean>.50,'motion-coupled lean');
 normal.wait(2);
 const x=normal.get().player.x;
 normal.wait(.34);
 assert.ok(Math.abs(x-normal.get().player.x)<.005,'genuine wall stop');
 assert.ok(normal.get().gait<.05,'no walk-in-place bob');
 normal.key('KeyD',false);
 const reduced=run({touch:true,width:390,height:844,hz:30,quiet:true});
 reduced.start();reduced.down('stick',1,50,720);reduced.drag(1,52,680);reduced.wait(.5);
 assert.ok(reduced.get().player.z<5);assert.equal(reduced.get().gait,0);assert.equal(reduced.get().lean,0);
});

test('ten sector missions can be completed by two distinct touch routes',()=>{
  const {CAMPAIGN_LEVELS}=ownModules;
  assert.equal(CAMPAIGN_LEVELS.length,10);
  for(const plan of CAMPAIGN_LEVELS)for(const detour of [false,true]){
    let alternateSegments=0;
    const records=new Map(),storage={getItem:k=>records.get(k)??null,setItem:(k,v)=>records.set(k,v)};
    const grid=campaignGrid(plan), app=run({chapter:plan.id,hz:32,quiet:true,storage});
    app.start();
    const from=()=>grid.cell(app.get().player.x,app.get().player.z);
    function route(wanted, allow){
      const a=from(), queue=[a], prev=new Map([[a.join(),null]]);
      for(let q=0;q<queue.length;q++){
        const [r,c]=queue[q];
        if(r===wanted.r&&c===wanted.c){
          for(let t=prev.get([r,c].join()), out=[[r,c]];;t=prev.get(t.join())){
            if(t===null)return out.reverse().slice(1);
            out.push(t);
          }
        }
        for(const [dr,dc] of [[1,0],[0,1],[-1,0],[0,-1]]){
          const u=r+dr,v=c+dc,k=[u,v].join();
          if(grid.walkable(u,v)&&!prev.has(k)&&(!allow||allow(u,v))){prev.set(k,[r,c]);queue.push([u,v]);}
        }
      }
      return null;
    }
    const walkTo=([r,c])=>{
      const goal=grid.point(r,c);
      const p=app.get().player, dx=goal.x-p.x,dz=goal.z-p.z;
      const x=Math.abs(dx)>.3?Math.sign(dx):0,z=Math.abs(dz)>.3?Math.sign(dz):0;
      const a=p.heading,h=x*Math.cos(a)-z*Math.sin(a),v=x*Math.sin(a)+z*Math.cos(a);
      app.down('stick',12,68,722);app.drag(12,68+h*52,722+v*52);
      for(let limit=0;limit<55 && app.get().mode!=='win' && Math.hypot(p.x-goal.x,p.z-goal.z)>.28;limit++)app.step();
      app.up(12);assert.ok(app.get().mode==='win'||Math.hypot(p.x-goal.x,p.z-goal.z)<.42,plan.id+': route cell '+r+','+c);
    };
    const through=(symbol)=>{
      const wanted=grid.locate(symbol);
      // Avoid accidentally collecting the second crate or walking through
      // the finale exit en route to the optional beacon.
      const allowed=(r,c)=>grid.rows[r][c]===symbol||!'123X'.includes(grid.rows[r][c]);
      let path=route(wanted,allowed);
      assert(path,plan.id+' must have a path');
      if(detour){
        const midpoint=path[Math.floor(path.length/2)];
        const alternative=midpoint&&route(wanted,(r,c)=>allowed(r,c)&&(r!==midpoint[0]||c!==midpoint[1]));
        if(alternative){path=alternative;alternateSegments++;}
      }
      path.forEach(walkTo);
      app.step(4);
    };
    const state=app.get().mission.state;
    const press=(seconds=1)=>{
      assert.equal(app.$('use').hidden,false,plan.id+' interaction '+state.stationId);
      app.down('use',28,195,600);app.wait(seconds);app.up(28);app.step(4);
    };
    const turn=()=>{
      if(state.action!=='align')return;
      assert.notEqual(state.alignment,null);
      const dx=-state.alignment/(.0029*1.11);
      const n=Math.ceil(Math.abs(dx)/110);
      for(let i=0;i<n;i++){
        app.down('world',2,195,345);
        app.drag(2,195+dx/n,345);app.up(2);
      }
      app.wait(1.25);
    };
    function work(symbol,seconds=1){through(symbol);press(seconds);}
    switch(plan.id){
      case 'relay':
        work(detour?'2':'1');work(detour?'1':'2');work('3');break;
      case 'pumps':
        work('1');through('2');through('3');break;
      case 'kilns':
        work('1',1.9);work('2',1.65);through('3');break;
      case 'glass':
        through('1');turn();through('2');turn();work('3');break;
      case 'freight':
        through(detour?'2':'1');work('3');through(detour?'1':'2');work('3');break;
      case 'turbine':
        for(const k of ['1','2','3']){
          through(k);
          if(detour){press(4.15);continue;}
          for(let i=0;i<100&&!state.windowOpen;i++)app.step();
          assert.ok(state.windowOpen);press(.08);
        }
        break;
      case 'reservoir':
        through(detour?'3':'1');app.wait(2.75);through('2');app.wait(2.75);break;
      case 'archive':
        work('1');work(state.caption.includes('Gate: 07, 09')?'2':'3');break;
      case 'lift':
        work('1');if(detour)work('2');through('3');if(!detour)app.wait(41);break;
      case 'beacon':
        work('1');work('2');if(detour)work('3');break;
      default:assert.fail('Missing touch scenario: '+plan.id);
    }
    assert.equal(state.stationId,'X',plan.id+' objective before exit: '+state.objective);
    assert.equal(records.size,0,'no completion or route saved before the exit');
    through('X');
    assert.equal(app.get().mode,'win',plan.id+' ending');
    assert.equal(app.$('waypointX')['data-state'],'done');
    assert.equal(app.$('routeTitle').textContent,'ROUTE COMPLETE');
    assert.equal(app.$('campaignNext').hidden,false,'a late jump wraps to the first open sector');
    assert.deepEqual(JSON.parse(records.get('blackglass:white-silt:completed:1')),[plan.id]);
    assert.deepEqual(JSON.parse(records.get('blackglass:white-silt:times:1')),{[plan.id]:Math.floor(state.elapsed)});
    assert.equal(records.size,2,'no location or path history stored');
    if(detour)assert.ok(alternateSegments>=2,plan.id+': at least two traversed alternate segments');
    app.click('retry');
    assert.equal(app.get().mission.state.cleared,0);
  }
});

test('menu: second touch pauses and title/resume preserves position, progress and input',()=>{
  for(const chapter of [undefined,'relay','beacon']){
    const app=run({touch:true,chapter}),{get,$,start,down,drag,step,up,click,wait}=app;
    start();down('stick',7,72,680);drag(7,72,620);step(7);
    const {x,z}=get().player,{elapsed,cleared}=get().mission.state;
    down('menu',8,337,25);assert.equal(get().mode,'pause');
    assert.equal(get().input.move,null);
    assert.equal($('pauseSelect').value,chapter||'');
    assert.equal($('pauseSelect').children.length,10); // Active levels plus the original in HTML.
    assert.equal($('campaignMenu').hidden,false);
    up(8);up(7);$('menu').emit('click');wait(.3);assert.equal(get().mode,'pause');
    click('campaignMenu');wait(.3);assert.equal(get().mode,'title');
    assert.equal($('cover').hidden,false);assert.equal($('continueGame').hidden,false);
    assert.equal(get().mission.state.elapsed,elapsed);
    click('continueGame');assert.equal(get().mode,'play');wait(.1);
    assert.equal(get().player.x,x);assert.equal(get().player.z,z);
    assert.equal(get().mission.state.cleared,cleared);assert.equal(get().input.move,null);
    click('menu');assert.equal(get().mode,'pause');click('retry');assert.equal(get().mode,'play');
  }
});
test('menu: pointer lock loss and P both open the original mission menu',()=>{
 const {get,document,start,click,key,$}=run({touch:false});
 start();document.exitPointerLock();assert.equal(get().mode,'pause');
 click('retry');assert.equal(document.pointerLockElement.id,'world');
 key('KeyP');assert.equal(get().mode,'pause');assert.equal($('campaignMenu').hidden,false);
});
test('menu: paused sector picker changes levels directly including the original',()=>{
 const {window,$,start,click}=run({chapter:'relay'});let next;
 window.location.assign=s=>{next=new URL(s)};
 start();click('menu');$('pauseSelect').value='beacon';click('pauseLoad');
 assert.equal(next.searchParams.get('chapter'),'beacon');
 $('pauseSelect').value='';click('pauseLoad');assert.equal(next.searchParams.has('chapter'),false);
});

test('paused phone retains a frame until resize, settings change or resume',()=>{
 const a=run({touch:true,chapter:'relay'});a.start();
 const r=a.get().renderer;
 a.click('menu');a.step();
 const held=r.renders;
 a.wait(3);assert.equal(r.renders,held);
 a.rotate(844,390);a.step(2);assert.equal(r.renders,held+1);
 a.$('exposure').value='1.1';a.$('exposure').emit('input');a.step(2);
 assert.equal(r.renders,held+2);
 a.document.emit('visibilitychange');a.step(2);assert.equal(r.renders,held+3);
 a.click('retry');a.step(2);
 assert.equal(a.get().mode,'play');assert.equal(r.renders,held+7);
});

// V26: exercise the real entry point rather than a second copy of the UI logic.
test('interruptions freeze the run and P resumes only deliberately; settings return to pause',()=>{
 const a=run({chapter:'relay'}),{get,document,window,$,start,click,down,drag,wait,key}=a;
 start();down('stick',1,80,715);drag(1,80,665);wait(.2);
 const state=get().mission.state,elapsed=state.elapsed,z=get().player.z;
 document.hidden=true;document.emit('visibilitychange');wait(.2);
 assert.equal(get().mode,'pause');assert.equal(get().input.move,null);
 assert.equal(state.elapsed,elapsed);assert.equal(get().player.z,z);
 click('retry');assert.equal(get().mode,'pause');
 document.hidden=false;document.emit('visibilitychange');assert.equal(get().mode,'pause');
 click('optionsToggle');assert.equal($('runBrief').hidden,true);
 assert.equal($('optionsToggle')['aria-expanded'],'true');
 key('Escape');assert.equal($('runBrief').hidden,false);
 assert.equal($('optionsToggle')['aria-expanded'],'false');
 document.emit('keydown',{code:'KeyP',repeat:true});assert.equal(get().mode,'pause');
 key('KeyP');assert.equal(get().mode,'play');
 window.emit('pagehide');assert.equal(get().mode,'pause');
 assert.match($('runDetail').textContent,/Section 1 .*West mast/);
});
test('sound preference survives a page change; blocked storage is nonfatal and reduced motion is explained',()=>{
 const prefs=new Map(),storage={getItem:k=>prefs.get(k)??null,setItem:(k,v)=>prefs.set(k,v)};
 const first=run({chapter:'pumps',storage});first.click('mute');
 assert.equal(first.$('mute')['aria-pressed'],'true');
 const a=run({chapter:'relay',storage,quiet:true});assert.equal(a.$('mute').textContent,'SOUND OFF');
 a.click('optionsToggle');a.click('bodycam');
 assert.equal(a.$('bodycamStrength').disabled,true);assert.equal(a.$('cameraNotice').hidden,false);
 assert.match(a.$('cameraNotice').textContent,/Reduced motion/);
 const blocked=run({chapter:'relay',storage:{getItem(){throw Error('off')},setItem(){throw Error('off')}}});
 blocked.click('mute');assert.equal(blocked.$('mute').textContent,'SOUND OFF');
 assert.equal(blocked.$('saveNotice').hidden,false);
});
test('chapter preview tracks selection, marks only real completed sectors, and warns before abandoning a paused run',()=>{
 const app=run({chapter:'relay',storage:{getItem:k=>k.endsWith('completed:1')?'["kilns","bad","kilns"]':null}});
 const {$,click,start}=app;
 assert.match($('chapterSelect').children[2].textContent,/✓ 3. Kiln Row/);
 start();click('menu');$('pauseSelect').value='kilns';$('pauseSelect').emit('change');
 assert.equal($('switchNotice').hidden,false);
 click('campaignMenu');$('chapterSelect').value='kilns';$('chapterSelect').emit('change');
 assert.equal($('chapterGo').hidden,false);assert.equal($('start').hidden,true);
 assert.match($('chapterBadge').textContent,/Cleared.*ends your current run/);
 assert.match($('synopsis').textContent,/furnace/i);
 click('continueGame');assert.equal(app.get().mode,'play');
 click('menu');click('campaignMenu');assert.equal($('chapterSelect').value,'relay');
 assert.equal($('chapterGo').hidden,true);assert.equal($('start').hidden,false);
});
test('context action taps survive a low-FPS interval, cancel is discarded and replay clears stale prompts',()=>{
 const {start,get,$,click,step,down,up,key}=run({chapter:'turbine',hz:24});
 start();
 const s=get().mission,original=s.tick,uses=[];
 s.tick=(dt,p,use)=>{uses.push(use);return original(dt,p,use)};
 $('use').hidden=false;down('use',5);up(5);step(2);
 assert.deepEqual(uses,[true,false]);
 $('use').hidden=false;down('use',6);up(6,'touch','pointercancel');step();
 assert.equal(uses[2],false);
 key('KeyE');key('KeyE',false);step(2);assert.deepEqual(uses.slice(-2),[true,false]);
 $('use').hidden=false;$('reticle').classList.add('hit');click('menu');click('reset');
 assert.equal($('use').hidden,true);assert.equal($('reticle').classList.contains('hit'),false);
});
test('second contacts cannot steal a held touch pad; a mouse chord release does not latch input',()=>{
 const {start,get,down,drag,up,window}=run({chapter:'relay'});
 start();down('stick',9,70,720);drag(9,70,682);down('stick',10,72,719);up(10);
 assert.equal(get().input.move.id,9);assert(get().input.my<0);up(9);
 down('fire',7);down('fire',8);up(8);assert.equal(get().input.shoot.id,7);up(7);
 down('world',1,115,230,'mouse');assert.equal(get().input.fire,true);
 window.emit('mouseup',{button:0,buttons:2});assert.equal(get().input.fire,false);
});
test('the release after a pause touch cannot click through onto menu controls; a second tap is never suppressed',()=>{
 const {document,start,down,get}=run({chapter:'relay',width:568,height:320});
 start();
 down('menu',4,523,30);assert.equal(get().mode,'pause');
 let stopped=0;
 const ghost={clientX:523,clientY:30,detail:1,stopPropagation(){stopped++}};
 document.emit('click',ghost);assert.equal(stopped,1);
 document.emit('pointerdown',{pointerId:5});document.emit('click',ghost);assert.equal(stopped,1);
 for(const input of [{...ghost,detail:0},{...ghost,detail:undefined},{...ghost,clientX:30}]){
  document.emit('keydown',{code:'KeyP'});assert.equal(get().mode,'play');
  down('menu',8,523,30);document.emit('click',input);assert.equal(stopped,1);
 }
});

// V27 · UI integration. The survey is a static record, never another input surface.
test('field log follows an interrupted game, preserves the live clue, and re-announces the goal after settings',()=>{
 const a=run({chapter:'relay',touch:true,width:320,height:568});
 a.start();a.wait(5);
 assert(a.$('task').classes.has('settled'));
 a.window.emit('pagehide');
 assert.equal(a.get().mode,'pause');
 assert.equal(a.$('routeSheet').hidden,false);assert.equal(a.$('routeTitle').textContent,'FIELD LOG');
 assert.equal(a.$('routeHint').textContent,a.get().mission.state.caption);
 assert.equal(a.$('waypoint1')['data-state'],'active');
 assert.equal(a.$('waypoint2')['data-state'],'available');
 assert.equal(a.$('waypointX')['data-state'],'locked');
 assert.match(a.$('runClock').textContent,/0:05/);a.wait(1);
 a.click('optionsToggle');assert.equal(a.$('routeSheet').hidden,true);
 a.key('Escape');assert.equal(a.$('routeSheet').hidden,false);
 a.click('retry');assert.equal(a.get().mode,'play');
 assert.equal(a.$('task').classes.has('settled'),false);
});

test('local bests are validated and never point NEXT to a completed sector, including a restored page',()=>{
 const values=new Map([
  ['blackglass:white-silt:completed:1','["relay"]'],
  ['blackglass:white-silt:times:1','{"relay":101,"pumps":-2,"archive":"bad"}']
 ]);
 const storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
 const a=run({chapter:'relay',storage});a.step(3);
 assert.equal(a.$('start').textContent,'REPLAY');
 assert.match(a.$('chapterBadge').textContent,/Best 1:41/);
 assert.equal(a.$('campaignReturn').textContent,'NEXT · FLOOD MARK');
 values.set('blackglass:white-silt:completed:1','["relay","pumps"]');
 a.window.emit('pageshow',{persisted:true});
 assert.equal(a.$('campaignReturn').textContent,'NEXT · KILN ROW');
 let href;
 a.window.location.assign=to=>{href=new URL(to)};
 a.click('campaignReturn');assert.equal(href.searchParams.get('chapter'),'kilns');
 a.$('chapterSelect').value='archive';a.$('chapterSelect').emit('change');
 assert.doesNotMatch(a.$('chapterBadge').textContent,/Best/);
 assert.equal(a.$('campaignReturn').hidden,true);
 assert.equal(values.size,2);
});

// V28 rendering: one browser turn may include many intermediate viewport
// sizes plus a new quality preset. Render only the requested final surface.
test('a paused rotation burst coalesces with the preset, preserves both cameras and leaves the run frozen',()=>{
 for(const touch of [true,false]){
  const a=run({touch,chapter:'relay'});a.start();a.click('menu');a.step();
  const {renderer,mission}=a.get(),held=renderer.renders,clock=mission.state.elapsed;
  const changes=[];
  renderer.setDrawingBufferSize=(w,h,ratio)=>changes.push([w,h,ratio]);
  for(const [w,h] of [[395,844],[420,800],[844,427],[844,390]])a.rotate(w,h);
  a.$('quality').value='medium';a.$('quality').emit('change');
  a.rotate(833,390);a.rotate(844,390);
  assert.deepEqual(changes,[]);
  a.step(5);
  assert.deepEqual(changes,[[844,390,touch?1.2:1.3]]);
  assert.equal(renderer.renders,held+1);
  assert.equal(a.get().camera.aspect,844/390);assert.equal(a.get().viewCam.aspect,844/390);
  a.rotate(844,390);a.step(30);
  assert.equal(renderer.renders,held+1);
  assert.equal(mission.state.elapsed,clock);
  a.click('retry');a.step(2);assert.equal(a.get().mode,'play');
  assert(mission.state.elapsed>clock);
 }
});

test('browsing a different sector parks the unseen renderer and returns to a live title',()=>{
 const a=run({touch:true,chapter:'relay'});a.step(3);
 const {renderer}=a.get(),held=renderer.renders;
 a.$('chapterSelect').value='archive';a.$('chapterSelect').emit('change');a.step(45);
 assert.equal(renderer.renders,held);
 a.$('chapterSelect').value='relay';a.$('chapterSelect').emit('change');a.step();
 assert.equal(renderer.renders,held+1);
});

test('failed phone capture reverts to the same framing as unavailable capture with no repeat copy attempts',()=>{
 const play=fail=>{
  const a=run({touch:true,chapter:'archive'}),{renderer,camera}=a.get();
  let attempts=0;
  if(fail){
   renderer.getDrawingBufferSize=v=>v.set(390,844);
   renderer.copyFramebufferToTexture=()=>{attempts++;throw Error('capture not supported')};
   renderer.domElement.width=390;renderer.domElement.height=844;
  }
  a.click('optionsToggle');a.click('bodycam');a.click('optionsToggle');a.start();
  const first=camera.fov;
  a.step(54);
  assert.equal(attempts,fail?1:0);
  return {first,settled:camera.fov};
 };
 const failed=play(true),lite=play(false);
 assert(failed.first>lite.first);
 assert(Math.abs(failed.settled-lite.settled)<.03);
});

// V28 · mission selection, capture labels and recovery.
test('level preview uses the selected brief, while REC always refers to the loaded scene',()=>{
 const a=run({chapter:'archive'});a.step(3);
 assert.equal(a.$('captureId').textContent,'WS / 08');
 a.click('briefNext');assert.equal(a.$('chapterSelect').value,'lift');
 assert.equal(a.$('headline').textContent,'CAGE');
 assert.match(a.$('synopsis').textContent,/winch/);
 assert.equal(a.$('start').hidden,true);assert.equal(a.$('titlePreview').hidden,false);
 assert.equal(a.$('captureId').textContent,'WS / 08');
 a.key('Escape');assert.equal(a.$('chapterSelect').value,'archive');
 assert.equal(a.$('start').hidden,false);assert.equal(a.$('titlePreview').hidden,true);
 const b=run({chapter:'unknown'});b.step(2);
 assert.equal(b.$('captureId').textContent,'WS / FR');
 b.click('briefPrev');assert.equal(b.$('chapterSelect').value,'beacon');
 assert.equal(b.$('captureId').textContent,'WS / FR');
 b.click('briefNext');assert.equal(b.$('chapterSelect').value,'');
});
test('previewing another sector in pause never mutates the Field Log or the current run',()=>{
 const a=run({chapter:'relay',width:568,height:320});a.start();a.wait(.5);a.click('menu');
 const current=a.get().mission,originalHint=a.$('routeHint').textContent;
 a.$('pauseSelect').value='pumps';a.$('pauseSelect').emit('change');
 assert.equal(a.$('routeSheet').hidden,true);assert.equal(a.$('switchSheet').hidden,false);
 assert.equal(a.$('switchTitle').textContent,'02 / Flood Mark');
 assert.match(a.$('switchBrief').textContent,/flood rings/);
 a.click('optionsToggle');assert(a.$('switchSheet').hidden&&a.$('routeSheet').hidden);
 a.click('optionsToggle');assert.equal(a.$('switchSheet').hidden,false);
 a.click('switchCancel');assert.equal(a.$('pauseSelect').value,'relay');
 assert.equal(a.$('routeSheet').hidden,false);assert.equal(a.$('switchSheet').hidden,true);
 assert.equal(a.$('routeHint').textContent,originalHint);
 a.click('retry');assert.equal(a.get().mode,'play');assert.equal(a.get().mission,current);
});
test('a recovered run resumes only by choice, at the same position and in the same sector',()=>{
 const a=run({chapter:'relay'});a.start();a.key('KeyW');a.step(8);a.key('KeyW',false);
 const {renderer,mission,player}=a.get(),{x,z}=player;
 renderer.domElement.emit('webglcontextlost');
 assert.equal(a.$('loadRetry').hidden,false);assert.equal(a.$('hud').hidden,true);
 renderer.domElement.emit('webglcontextrestored');a.step();
 assert.equal(a.$('loadRetry').hidden,true);assert.equal(a.get().mode,'pause');
 assert.match(a.$('endSummary').textContent,/Dead Air · Graphics recovered/);
 assert.equal(a.$('pauseSelect').value,'relay');
 a.click('retry');assert.equal(a.get().mode,'play');assert.equal(a.get().mission,mission);
 assert.equal(a.get().player.x,x);assert.equal(a.get().player.z,z);
});

// V29 · preserve every existing screen, not just active play.
test('landing names the selected sector and requests the matching still, not an unrelated quarry',()=>{
 const a=run({chapter:'freight'});
 assert.equal(a.$('headline').textContent,'LAST');
 assert.equal(a.$('headlineTail').textContent,'FREIGHT');
 assert.match(a.$('world').style.backgroundImage,/briefing\/freight\.webp/);
 assert.equal(a.$('browse').hidden,false);a.step(3);
 assert.equal(a.$('headline').textContent,'LAST');
 a.click('briefNext');assert.equal(a.$('headline').textContent,'SPIN');
 a.key('Escape');assert.equal(a.$('headline').textContent,'LAST');
 const b=run();assert.equal(b.$('headline').textContent,'WHITE');
 assert.match(b.$('world').style.backgroundImage,/quarry-preview\.webp/);
});
test('a freeze parks the run; an activation arriving in the hidden page cannot dismiss the title',()=>{
 const a=run({chapter:'relay'});a.start();a.key('KeyW');a.step(8);
 const {z}=a.get().player, time=a.get().mission.state.elapsed;
 a.document.emit('freeze');assert.equal(a.get().mode,'pause');
 a.click('campaignMenu');a.document.hidden=true;a.click('continueGame');
 assert.equal(a.get().mode,'title');assert.equal(a.$('cover').hidden,false);
 assert.equal(a.$('continueGame').hidden,false);
 a.document.hidden=false;a.window.emit('pageshow',{persisted:true});a.click('continueGame');
 assert.equal(a.get().mode,'play');assert.equal(a.get().player.z,z);
 assert.equal(a.get().mission.state.elapsed,time);assert.equal(a.get().input.keys.size,0);
});
test('context recovery preserves an alternate preview and a run parked in the main menu',()=>{
 const a=run({chapter:'archive'});a.start();a.key('KeyW');a.step(7);a.key('KeyW',false);
 const {renderer,mission,player}=a.get(),{x,z}=player;
 a.click('menu');a.click('campaignMenu');a.click('briefNext');
 renderer.domElement.emit('webglcontextlost');
 assert.equal(a.$('browse').hidden,true);assert.equal(a.$('loadRetry').hidden,false);
 renderer.domElement.emit('webglcontextrestored');a.step();
 assert.equal(a.get().mode,'title');assert.equal(a.$('chapterSelect').value,'lift');
 assert.equal(a.$('titlePreview').hidden,false);assert.equal(a.$('continueGame').hidden,false);
 assert.equal(a.$('captureId').textContent,'WS / 08');a.click('continueGame');
 assert.equal(a.get().mode,'play');assert.equal(a.get().mission,mission);
 assert.equal(a.get().player.x,x);assert.equal(a.get().player.z,z);
});
test('a graphics reset returns the same pause settings and pending sector, never a replacement run',()=>{
 const a=run({chapter:'relay'});a.start();a.click('menu');
 a.$('pauseSelect').value='archive';a.$('pauseSelect').emit('change');
 a.click('optionsToggle');
 const canvas=a.get().renderer.domElement;
 canvas.emit('webglcontextlost');canvas.emit('webglcontextrestored');a.step();
 assert.equal(a.get().mode,'pause');assert.equal(a.$('optionsBody').hidden,false);
 a.key('Escape');assert.equal(a.$('switchSheet').hidden,false);
 assert.equal(a.$('pauseSelect').value,'archive');assert.equal(a.$('captureId').textContent,'WS / 01');
 a.click('switchCancel');assert.equal(a.$('routeSheet').hidden,false);
});
test('graphics interruption keeps the checkpoint screen or completion summary, without recording a second finish',()=>{
 for(const end of ['fail','win']){
  const writes=[],a=run({storage:{getItem:()=>null,setItem:(...args)=>writes.push(args)}});
  a.start();const {renderer,mission}=a.get();
  mission.state.screen=end;mission.state.checkpoint=1;
  a.step();assert.equal(a.get().mode,end);
  const summary=a.$('endSummary').textContent,recordCount=writes.length;
  if(end==='fail')assert.match(summary,/Basin relay/);
  else assert.equal(recordCount,1);
  renderer.domElement.emit('webglcontextlost');
  renderer.domElement.emit('webglcontextrestored');a.step();
  assert.equal(a.get().mode,end);assert.equal(a.$('end').hidden,false);
  assert.equal(a.$('endSummary').textContent,summary);assert.equal(writes.length,recordCount);
 }
});

// V29 · simulated WebGL timer extension; no physical GPU timing assertions.
test('mobile lens never probes AA concurrently and returning to Field Cam re-earns AA',()=>{
 const previous=T.WebGLRenderer;
 let queries=0,pending=false,glass=0,aa=0;
 const gl={
  QUERY_RESULT_AVAILABLE:1,QUERY_RESULT:2,getExtension:()=>({TIME_ELAPSED_EXT:3,GPU_DISJOINT_EXT:4}),
  getParameter:()=>false,createQuery:()=>({}),deleteQuery(){},
  beginQuery(){assert.equal(pending,false);pending=true;queries++},
  endQuery(){assert.equal(pending,true);pending=false},
  getQueryParameter:(_,param)=>param===1?true:4000000,
 };
 T.WebGLRenderer=class extends StubRenderer{
  constructor(){super();this.domElement.width=390;this.domElement.height=844}
  getContext(){return gl}
  getContextAttributes(){return {antialias:false}}
  getDrawingBufferSize(v){return v.set(390,844)}
  copyFramebufferToTexture(){}
  render(scene,camera){
   if(camera.isPerspectiveCamera)return super.render(scene,camera);
   if(camera.isOrthographicCamera)aa++;else glass++;
  }
 };
 let a;
 try{a=run({touch:true,chapter:'archive'})}finally{T.WebGLRenderer=previous}
 a.click('optionsToggle');a.click('bodycam');
 a.$('quality').value='medium';a.$('quality').emit('change');
 a.click('optionsToggle');a.start();a.step(240);
 assert.ok(glass>=240);assert.equal(queries,0);assert.equal(aa,0);
 a.click('menu');a.click('optionsToggle');a.click('bodycam');a.click('optionsToggle');a.click('retry');
 a.step(120);assert.ok(queries>0);assert.equal(aa,0);
 a.step(120);assert.ok(aa>0);assert.equal(pending,false);
});

test('failed desktop capture eases to Lite framing, including after a later resize',()=>{
 const play=fail=>{
  const a=run({touch:false,chapter:'archive',width:760,height:820}),{renderer,camera}=a.get();
  let attempts=0;
  if(fail){
   renderer.getDrawingBufferSize=v=>v.set(renderer.domElement.width,renderer.domElement.height);
   renderer.copyFramebufferToTexture=()=>{attempts++;throw Error('capture not supported')};
   renderer.domElement.width=760;renderer.domElement.height=820;
  }
  a.click('optionsToggle');a.click('bodycam');a.click('optionsToggle');a.start();
  const first=camera.fov;
  a.step();
  const second=camera.fov;
  a.step(56);const settled=camera.fov;
  a.rotate(1160,660);a.step(25);
  assert.equal(attempts,fail?1:0);
  return {first,second,settled,rotated:camera.fov};
 };
 const failed=play(true),lite=play(false);
 assert(failed.first>lite.first+.3);
 assert(failed.second<failed.first&&failed.second>lite.first+.3);
 assert(Math.abs(failed.settled-lite.settled)<.03);
 assert(Math.abs(failed.rotated-lite.rotated)<.03);
});

// V30 · WebViews can still deliver callbacks after a task switch.
test('background and covered preview defer drawing and rotation until a visible frame',()=>{
 for(const touch of [true,false]){
  const a=run({touch,chapter:'relay'});
  a.step(3);
  const {renderer}=a.get(),held=renderer.renders,changes=[];
  renderer.setDrawingBufferSize=(w,h)=>changes.push([w,h]);
  a.document.hidden=true;a.document.emit('visibilitychange');
  for(const [w,h] of [[500,800],[660,440],[844,390]]){
   a.rotate(w,h);a.step(20);
  }
  assert.deepEqual(changes,[]);assert.equal(renderer.renders,held);
  a.document.hidden=false;a.document.emit('visibilitychange');a.step();
  assert.deepEqual(changes,[[844,390]]);assert.equal(renderer.renders,held+1);
  a.click('briefNext');a.rotate(770,515);a.step(20);a.rotate(390,844);a.step(20);
  assert.deepEqual(changes,[[844,390]]);assert.equal(renderer.renders,held+1);
  a.key('Escape');a.step();
  assert.deepEqual(changes,[[844,390],[390,844]]);assert.equal(renderer.renders,held+2);
  a.start();
  const stamp=a.get().mission.state.elapsed,draws=renderer.renders;
  a.document.hidden=true;a.document.emit('visibilitychange');a.step(40);
  assert.equal(a.get().mode,'pause');assert.equal(renderer.renders,draws);
  a.document.hidden=false;a.document.emit('visibilitychange');a.step(3);
  assert.equal(renderer.renders,draws+1);assert.equal(a.get().mission.state.elapsed,stamp);
 }
});

test('a sector index previews only unfinished files, never navigates and preserves a parked run across a record change',()=>{
 const key='blackglass:white-silt:completed:1';
 let done=['relay','pumps','glass'];
 const a=run({chapter:'relay',storage:{getItem:k=>k===key?JSON.stringify(done):null}});
 const {$,click,key:press,get}=a;
 a.start();press('KeyW');a.step(6);press('KeyW',false);
 const {mission,player}=get(),{x,z}=player;
 a.window.location.assign=()=>assert.fail('a preview or resume must never navigate');
 click('menu');click('campaignMenu');
 assert.equal($('sectorCount').textContent,'3 / 10 CLEAR');
 assert.equal($('sectorTicks').children.length,10);
 assert($('sectorTicks').children[0].classes.has('clear'));
 click('previewOpen');
 assert.equal($('chapterSelect').value,'kilns');
 assert($('sectorTicks').children[2].classes.has('selected'));
 assert.equal($('continueGame').textContent,'RESUME 01');
 assert.equal($('chapterGo').textContent,'LOAD 03');
 assert.equal($('returnBrief').hidden,true);
 assert.match($('previewOpen')['aria-label'],/05:/);
 done.push('freight');a.window.emit('storage',{key});
 assert.equal($('chapterSelect').value,'kilns');
 assert.equal($('sectorCount').textContent,'4 / 10 CLEAR');
 assert.match($('previewOpen')['aria-label'],/06:/);
 click('previewOpen');assert.equal($('chapterSelect').value,'turbine');
 click('continueGame');
 assert.equal(get().mode,'play');assert.equal(get().mission,mission);
 assert.deepEqual([player.x,player.z],[x,z]);
});

test('the title can dismiss a preview by touch or Escape, including when no further unfinished sector exists',()=>{
 const a=run({chapter:'relay',storage:{getItem:k=>k.endsWith('completed:1')?
  '["relay","kilns","glass","freight","turbine","reservoir","archive","lift","beacon"]':null}});
 a.step(3);
 for(const byTouch of [true,false]){
  a.click('previewOpen');
  assert.equal(a.$('chapterSelect').value,'pumps');
  assert.equal(a.$('previewOpen').disabled,true);
  assert.equal(a.$('openLabel').textContent,'LAST OPEN');
  assert.equal(a.$('returnBrief').hidden,false);
  if(byTouch)a.click('returnBrief');else a.key('Escape');
  assert.equal(a.$('chapterSelect').value,'relay');
  assert.equal(a.$('start').hidden,false);
  assert.equal(a.$('returnBrief').hidden,true);
 }
});

test('Field Log retains the last expired call in this section without replaying it or carrying it into a new section',()=>{
 const a=run();a.start();
 const state=a.get().mission.state;
 const opening=state.caption;assert(opening);
 a.wait(4.3);assert.equal(a.$('radio').textContent,'');
 a.click('menu');assert.equal(a.$('routeHint').textContent,'Last radio · '+opening);
 assert.equal(a.$('radio').textContent,'');
 a.click('retry');state.phase=1;state.caption='';
 a.click('menu');assert.doesNotMatch(a.$('routeHint').textContent,/Last radio/);
});

test('A temporary graphics loss before the first campaign frame can recover without a reload',()=>{
 const a=run({chapter:'reservoir',touch:true,quiet:true});
 const renderer=a.get().renderer,canvas=renderer.domElement;
 canvas.emit('webglcontextlost');
 a.step(); // The original frame was already queued; it must not draw.
 assert.equal(renderer.renders,0);
 assert.equal(a.$('start').disabled,true);
 assert.equal(a.$('loadRetry').hidden,false);
 assert.match(a.$('state').textContent,/Waiting to recover/i);
 canvas.emit('webglcontextrestored');
 a.step(); // Rebuild the graphics helpers, but no motion or playable frame yet.
 assert.equal(renderer.renders,0);
 assert.equal(a.$('start').disabled,true);
 a.step();
 assert.equal(renderer.renders,1);
 assert.equal(a.$('start').disabled,false);
 assert.equal(a.$('loadRetry').hidden,true);
 a.click('start');a.step(3);
 assert.equal(a.get().mode,'play');
 assert.equal(a.$('captureId').textContent,'WS / 07');
});

test('the larger survey is a paused, recoverable snapshot; Back and Escape restore the same Field Log',()=>{
 const a=run({chapter:'relay'}),{$,get,click,key}=a;
 a.start();a.wait(.3);click('menu');
 const elapsed=get().mission.state.elapsed,clue=$('routeHint').textContent;
 const path=get().player.z;
 const focused=[];
 $('mapOpen').focus=()=>focused.push('mapOpen');
 $('mapClose').focus=()=>focused.push('mapClose');
 for(const method of ['button','escape','restore']){
  click('mapOpen');assert.equal($('mapOpen')['aria-expanded'],'true');
  assert.equal($('mapClose').hidden,false);
  assert.equal($('surveyName').textContent,'01 / Dead Air');
  assert.equal($('surveyKey').hidden,false);
  key('KeyP');a.step(4);assert.equal(get().mode,'pause');
  if(method==='restore'){
   const canvas=get().renderer.domElement;
   canvas.emit('webglcontextlost');canvas.emit('webglcontextrestored');a.step();
   assert.equal(get().mode,'pause');assert.equal($('mapClose').hidden,false);
  }
  assert.equal(focused.at(-1),'mapClose');
  if(method==='escape')key('Escape');else click('mapClose');
  assert.equal(focused.at(-1),'mapOpen');
  assert.equal($('routeHint').textContent,clue);
  assert.equal(get().mission.state.elapsed,elapsed);assert.equal(get().player.z,path);
 }
 click('optionsToggle');$('mapOpen').emit('click');assert.equal($('mapClose').hidden,true);
 click('optionsToggle');click('retry');assert.equal(get().mode,'play');
});

test('retrying at the entrance starts a fresh clock; a real checkpoint carries time until a deliberate restart',()=>{
 const a=run(),{$,get,click}=a;a.start();
 const state=get().mission.state;
 function fail(checkpoint){
  state.screen='fail';state.elapsed=43;state.phase=state.checkpoint=checkpoint;
  a.step();assert.equal(get().mode,'fail');
 }
 fail(0);assert.equal($('reset').hidden,true);
 assert.equal($('retry').textContent,'RETRY MISSION');
 click('retry');click('menu');assert.equal($('runClock').textContent,'0:00');
 click('retry');fail(1);assert.equal($('reset').hidden,false);
 assert.equal($('retry').textContent,'RETRY CHECKPOINT');
 click('retry');click('menu');assert.equal($('runClock').textContent,'0:43');
 click('reset');click('menu');assert.equal($('runClock').textContent,'0:00');
});

test('opening the survey at mission end retains the comparison, does not rewrite a record, and keeps NEXT available',()=>{
 const writes=[];
 const a=run({chapter:'relay',storage:{
  getItem:key=>key.endsWith('times:1')?'{"relay":90}':null,
  setItem:(key,value)=>writes.push([key,value])
 }});
 a.start();
 const state=a.get().mission.state;
 state.elapsed=72.5;state.screen='win';a.step();
 const next=a.$('campaignNext').textContent,count=writes.length;
 assert.equal(a.get().mode,'win');
 assert.equal(a.$('runDetail').textContent,'Dead Air · 1 / 10 sectors cleared');
 assert.equal(a.$('mapClose')['aria-label'],'Back to results');
 assert.equal(a.$('runClock').textContent,'1:12 · New best −0:18');
 a.click('mapOpen');a.wait(.4);a.click('mapClose');
 assert.equal(a.$('campaignNext').textContent,next);assert.equal(a.get().mode,'win');
 assert.equal(writes.length,count);assert.equal(a.$('runClock').textContent,'1:12 · New best −0:18');
});

test('The live OS reduced-motion preference freezes sector motion but does not pause or reset the run',()=>{
 const a=run({chapter:'turbine'});a.start();a.step(40);
 const {mission,scene}=a.get(), rotor=scene.getObjectByName('Works / rotor');
 const running=rotor.instanceMatrix.array.slice(),before=mission.state.elapsed;
 a.setMotion(true);a.step(20);
 assert.deepEqual(rotor.instanceMatrix.array,running);
 assert.equal(a.get().mode,'play');assert.equal(a.get().mission,mission);
 assert(mission.state.elapsed>before);
 a.setMotion(false);a.step();
 assert.deepEqual(rotor.instanceMatrix.array,running);
 a.step(10);
 assert.notDeepEqual(rotor.instanceMatrix.array,running);
});

test('hidden survey remains open across rotations, a long pause and background graphics recovery',()=>{
 const a=run({chapter:'freight',touch:true});
 a.start();a.click('menu');a.click('mapOpen');
 const {mission,renderer}=a.get(),elapsed=mission.state.elapsed,canvas=renderer.domElement;
 let focus=0;a.$('mapClose').focus=()=>focus++;
 a.document.hidden=true;a.document.emit('visibilitychange');a.document.emit('freeze');a.window.emit('pagehide');
 for(let i=0;i<30;i++)a.rotate(...(i%2?[480,320]:[320,480]));
 const before=renderer.renders;
 canvas.emit('webglcontextlost');canvas.emit('webglcontextrestored');a.suspend(600);a.step();
 assert.equal(renderer.renders,before);assert.equal(a.$('loadRetry').hidden,false);
 const n=focus;
 a.document.hidden=false;a.document.emit('visibilitychange');a.step();
 a.window.emit('pageshow',{persisted:true});
 assert.equal(renderer.renders,before+1);assert.equal(a.$('loadRetry').hidden,true);
 assert.equal(a.$('mapClose').hidden,false);
 assert.equal(a.get().mode,'pause');assert.equal(focus,n+1);
 assert.equal(a.get().mission,mission);assert.equal(mission.state.elapsed,elapsed);
 assert.equal(a.$('mapOpen')['aria-expanded'],'true');
 a.click('mapClose');a.click('retry');assert.equal(a.get().mode,'play');
});

test('Last Freight shows each load and repeats 03 on the second trip in both the HUD and Field Log',()=>{
 const plan=ownModules.CAMPAIGN_LEVELS.find(p=>p.id==='freight'),grid=campaignGrid(plan);
 const a=run({chapter:'freight',touch:true});a.start();
 const p=a.get().player,go=mark=>{const at=grid.locate(mark);p.x=at.x;p.z=at.z;a.step(5)};
 const deliver=()=>{go('3');a.down('use',28,200,600);a.wait(.75);a.up(28);a.step(5)};
 go('2');assert.equal(a.$('phase').textContent,'03');assert.equal(a.$('objective').textContent,'Deliver medical kits · 1/2');
 deliver();a.click('menu');assert.equal(a.$('waypoint3').textContent,'Freight car · 1/2');
 a.click('retry');go('1');assert.equal(a.$('phase').textContent,'03');
 assert.equal(a.$('objective').textContent,'Deliver blankets · 2/2');
 a.click('menu');assert.match(a.$('runDetail').textContent,/Section 4 \/ 5 · Deliver blankets · 2\/2/);
 a.click('retry');deliver();assert.equal(a.$('phase').textContent,'X');
 a.click('menu');assert.equal(a.$('waypoint3').textContent,'Freight car · 2/2');
});

test('A lost contact drops an uncommitted action; an implicit release after a real tap keeps it',()=>{
 const a=run({chapter:'turbine',hz:24});a.start();
 const mission=a.get().mission,original=mission.tick,uses=[];
 mission.tick=(dt,p,use)=>{uses.push(use);return original(dt,p,use)};
 a.$('use').hidden=false;a.down('use',37);
 a.up(37,'touch','lostpointercapture');a.step();
 assert.deepEqual(uses,[false]);
 a.$('use').hidden=false;a.down('use',38);
 a.up(38);a.up(38,'touch','lostpointercapture');a.step(2);
 assert.deepEqual(uses,[false,true,false]);
});

test('A pause gives the browser back every owned touch before returning to the controls',()=>{
 const a=run({chapter:'relay'});a.start();
 const contacts=[['world',53],['stick',54],['use',55]];
 a.$('use').hidden=false;
 for(const [id,p] of contacts){a.down(id,p,100,200);assert.equal(a.$(id).hasPointerCapture(p),true)}
 a.click('menu');
 for(const [id,p] of contacts)assert.equal(a.$(id).hasPointerCapture(p),false);
 assert.equal(a.get().mode,'pause');
 a.click('retry');
 assert.equal(a.get().input.mx,0);assert.equal(a.get().input.working,false);
 a.$('use').hidden=false;a.down('use',56);
 assert.equal(a.get().input.use,56);
});

test('Phone rotation releases stale touch coordinates but regular resizing and the keyboard stay independent',()=>{
 const a=run({chapter:'archive',width:390,height:844});a.start();
 a.down('stick',61,77,720);a.drag(61,77,690);a.key('KeyW');
 a.down('world',62,240,360);
 a.rotate(408,825);a.step();
 assert.equal(a.get().input.move.id,61);
 assert.equal(a.get().input.look.id,62);
 assert.equal(a.$('stick').hasPointerCapture(61),true);
 a.rotate(825,408);a.step();
 assert.equal(a.get().mode,'play');
 assert.equal(a.get().input.move,null);
 assert.equal(a.get().input.look,null);
 assert.equal(a.get().input.my,0);
 assert.equal(a.get().input.keys.has('KeyW'),true);
 assert.equal(a.$('stick').hasPointerCapture(61),false);
 const heading=a.get().player.heading;
 a.drag(62,364,172);assert.equal(a.get().player.heading,heading);
 a.down('world',63,362,172);a.drag(63,382,172);
 assert.notEqual(a.get().player.heading,heading);
 a.key('KeyW',false);
});

test('The first new touch after resuming in a new orientation survives the queued resize',()=>{
 const a=run({chapter:'lift',width:390,height:844});a.start();
 a.click('menu');
 a.rotate(844,390);a.click('retry'); // resume and touch before reading the next frame
 a.down('stick',77,90,311);a.drag(77,109,283);a.step();
 assert.equal(a.get().mode,'play');
 assert.equal(a.get().input.move?.id,77);
 assert.equal(a.$('stick').hasPointerCapture(77),true);
 assert.notEqual(a.get().input.my,0);
});

test('keyboard activation on the focused station button has normal hold, blur, repeat and release behavior',()=>{
 const plan=ownModules.CAMPAIGN_LEVELS.find(p=>p.id==='relay'),grid=campaignGrid(plan);
 const a=run({chapter:'relay',touch:false,locked:false});a.start();
 const {player,mission,input}=a.get(),button=a.$('use');
 assert.equal(button.hidden,true);button.emit('keydown',{code:'Space'});assert.equal(input.useEdge,false);
 const at=grid.locate('1');player.x=at.x;player.z=at.z;a.step(5);assert.equal(button.hidden,false);
 a.key('Space');a.wait(.1);a.key('Space',false);assert.equal(mission.state.progress,0);
 button.emit('keydown',{code:'Enter',repeat:true});assert.equal(input.useEdge,false);
 button.emit('keydown',{code:'Enter',ctrlKey:true});assert.equal(input.useEdge,false);
 button.emit('keydown',{code:'Enter'});a.wait(.3);assert.ok(mission.state.progress>0);
 button.emit('keydown',{code:'Enter',repeat:true});assert.equal(input.useEdge,false);
 button.emit('keydown',{code:'Space'});button.emit('keyup',{code:'Space'});assert.equal(input.useEdge,false);
 a.wait(.1);assert.ok(mission.state.progress>.4);
 button.emit('keyup',{code:'Enter'});a.step();assert.equal(mission.state.progress,0);
 button.emit('keydown',{code:'NumpadEnter'});a.wait(.2);button.emit('blur');a.step();assert.equal(mission.state.progress,0);
 button.emit('keydown',{code:'Space'});a.wait(1);
 assert.equal(mission.state.phase,1);assert.equal(button.hidden,true);assert.equal(input.keys.has('StationControl'),false);
 assert.equal(a.$('stationMeter').hidden,true);
 button.emit('keyup',{code:'Space'});button.emit('click');a.wait(.1);assert.equal(mission.state.phase,1);
});


test('Returning from the page cache can finish a restored scene without a separate visibility notification',()=>{
 const a=run({chapter:'lift',touch:true});
 a.start();a.click('menu');
 const {mission,renderer}=a.get(),clock=mission.state.elapsed,before=renderer.renders;
 a.document.hidden=true;
 renderer.domElement.emit('webglcontextlost');renderer.domElement.emit('webglcontextrestored');
 a.suspend(120);a.step();
 assert.equal(renderer.renders,before);
 a.document.hidden=false;a.window.emit('pageshow',{persisted:true});a.step();
 assert.equal(renderer.renders,before+1);
 assert.equal(a.get().mode,'pause');
 assert.equal(a.get().mission,mission);
 assert.equal(mission.state.elapsed,clock);
 assert.equal(a.$('loadRetry').hidden,true);
});
