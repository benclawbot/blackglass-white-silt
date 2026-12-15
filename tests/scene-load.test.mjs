import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as T from '../dist/vendor/three.module.min.js';
import {createSceneLoad} from '../dist/scene-load.js';

function fixture() {
  const nodes={start:{},state:{},load:{},visuals:{}}, calls=[],frames=[];
  const boot=createSceneLoad(T,id=>nodes[id],fn=>frames.push(fn));
  const tasks={
    render(ts){calls.push(['render',ts,nodes.start.disabled])},
    playable(){calls.push('begin')},detail(){calls.push('outcrops')}
  };
  return {...nodes,boot,calls,frames,tasks,manager:boot.manager};
}

test('Launch waits for every terrain image and a real render callback; optional art comes last',()=>{
  const {start,state,load,boot,calls,frames,tasks,manager}=fixture();
  assert.equal(start.disabled,true);
  manager.itemStart('first');manager.itemStart('second');
  boot.prepared(tasks);
  manager.itemEnd('second');
  assert.equal(state.textContent,'Loading terrain · 1 / 2');
  assert.equal(load.max,4);
  assert.equal(load.value,2);
  assert.equal(frames.length,0);
  manager.itemEnd('first');
  assert.equal(state.textContent,'Rendering first frame…');
  assert.equal(load.value,3);
  assert.equal(start.disabled,true);
  assert.deepEqual(calls,[]);
  frames.shift()(400);
  assert.deepEqual(calls,[['render',400,true],'begin','outcrops']);
  assert.equal(load.value,4);
  assert.equal(load.hidden,true);
  assert.equal(start.disabled,false);
  assert.equal(state.textContent,'MISSION READY');
});

test('An image error cannot be overwritten by late completion or by the last image',()=>{
  const {start,state,load,boot,calls,frames,tasks,manager}=fixture();
  manager.itemStart('broken');manager.itemStart('ok');boot.prepared(tasks);
  manager.itemError('broken');manager.itemEnd('broken');manager.itemEnd('ok');
  assert.equal(start.disabled,true);assert.equal(load.hidden,true);
  assert.match(state.textContent,/Terrain unavailable.*Reload/);
  assert.deepEqual(calls,[]);assert.equal(frames.length,0);
});

test('Losing the context while waiting for first draw keeps the mission disabled',()=>{
  for(const phase of ['waiting','render']){
    const {start,state,boot,calls,frames,tasks,manager}=fixture();
    manager.itemStart('terrain');
    if(phase==='render')tasks.render=()=>boot.fail('Graphics paused');
    boot.prepared(tasks);
    manager.itemEnd('terrain');
    if(phase==='waiting')boot.fail('Graphics paused');
    frames.shift()(1);
    assert.deepEqual(calls,[]);
    assert.equal(start.disabled,true);assert.equal(state.textContent,'Graphics paused');
  }
});

test('Engine download failures replace the initial progress state, not the CTA',()=>{
  const read=file=>readFileSync(new URL('../dist/'+file,import.meta.url),'utf8');
  const html=read('index.html');
  assert.match(html,/<button id="start" disabled>BEGIN MISSION<\/button>/);
  assert(html.indexOf('preflight.js')<html.indexOf('id="engine"'));
  let onError;
  const nodes={engine:{addEventListener(name,fn){assert.equal(name,'error');onError=fn}},load:{},state:{}};
  vm.runInNewContext(read('preflight.js'),{document:{getElementById:id=>nodes[id]}});
  onError();assert.equal(nodes.load.hidden,true);assert.match(nodes.state.textContent,/Engine unavailable.*Reload/);
});

test('Synchronous optional artwork failures are non-blocking, and readiness is scheduled only once',()=>{
  const {start,state,boot,calls,frames,tasks}=fixture();
  boot.prepared({...tasks,detail(){throw Error('unavailable optional scenery')}});
  boot.prepared(tasks);
  assert.equal(frames.length,1);
  frames.shift()(22);
  assert.deepEqual(calls,[['render',22,true],'begin']);
  assert.equal(start.disabled,false);
  assert.equal(state.textContent,'MISSION READY');
});
test('A slow load gives the player a retry action but never reloads automatically',()=>{
  const read=file=>readFileSync(new URL('../dist/'+file,import.meta.url),'utf8');
  const bootScript=read('preflight.js'), html=read('index.html');
  assert.match(html,/<button id="loadRetry"[^>]*hidden[^>]*>RELOAD GAME<\/button>/i);
  let timer,click,reloads=0,failed;
  const nodes={
    engine:{addEventListener(_name,fn){failed=fn}},
    start:{disabled:true},load:{hidden:false},state:{},
    loadRetry:{hidden:true,addEventListener(_name,fn){click=fn}}
  };
  vm.runInNewContext(bootScript,{
    document:{getElementById:id=>nodes[id]},
    window:{setTimeout(fn,delay){assert.equal(delay,9000);timer=fn},location:{reload(){reloads++}}}
  });
  timer();
  assert.equal(nodes.loadRetry.hidden,false);
  assert.equal(reloads,0);
  click();
  assert.equal(reloads,1);
  const queue=[];
  const boot=createSceneLoad(T,id=>nodes[id],fn=>queue.push(fn));
  nodes.loadRetry.hidden=false;
  boot.prepared({render(){},playable(){}});
  queue.shift()(20);
  assert.equal(nodes.loadRetry.hidden,true);
  failed();
  assert.equal(nodes.loadRetry.hidden,false);
  assert.match(nodes.state.textContent,/Engine unavailable/);
});

test('A temporary context loss during terrain keeps the existing queue and does not unlock early',()=>{
  for(const restoreFirst of [false,true]){
    const {start,state,load,boot,calls,frames,tasks,manager}=fixture();
    manager.itemStart('stone');manager.itemStart('ice');
    boot.prepared(tasks);
    assert.equal(boot.suspendContext(),true);
    if(restoreFirst)assert.equal(boot.resumeContext(),true);
    manager.itemEnd('stone');
    if(!restoreFirst)assert.match(state.textContent,/Waiting to recover/);
    manager.itemEnd('ice');
    assert.equal(frames.length,restoreFirst?1:0);
    assert.equal(start.disabled,true);
    if(!restoreFirst)assert.equal(boot.resumeContext(),true);
    assert.equal(frames.length,1);
    frames.shift()(31);
    assert.deepEqual(calls,[['render',31,true],'begin','outcrops']);
    assert.equal(start.disabled,false);
    assert.equal(load.hidden,true);
  }
});

test('An interrupted first draw is rendered again exactly once before opening controls',()=>{
  const {start,state,boot,calls,frames,tasks}=fixture();
  let lost=false;
  boot.prepared({...tasks,render(ts){
    tasks.render(ts);
    if(!lost){lost=true;boot.suspendContext()}
  }});
  frames.shift()(14);
  assert.deepEqual(calls,['outcrops',['render',14,true]]);
  assert.equal(start.disabled,true);
  assert.match(state.textContent,/Waiting to recover/);
  assert.equal(boot.resumeContext(),true);
  assert.equal(boot.resumeContext(),false);
  frames.shift()(55);
  assert.deepEqual(calls,['outcrops',['render',14,true],['render',55,true],'begin']);
  assert.equal(start.disabled,false);
});

test('A terrain failure while graphics are suspended remains fatal after restoration',()=>{
  const {start,state,boot,calls,frames,tasks,manager}=fixture();
  manager.itemStart('missing');
  boot.prepared(tasks);
  boot.suspendContext();
  manager.itemError('missing');manager.itemEnd('missing');
  assert.equal(boot.resumeContext(),false);
  assert.equal(start.disabled,true);
  assert.match(state.textContent,/Terrain unavailable/);
  assert.deepEqual(calls,[]);
  assert.equal(frames.length,0);
});

test('Restore before the already queued startup callback does not duplicate that frame',()=>{
  const {start,boot,frames,tasks,calls}=fixture();
  boot.prepared(tasks);
  assert.equal(frames.length,1);
  assert.equal(boot.suspendContext(),true);
  assert.equal(boot.resumeContext(),true);
  assert.equal(frames.length,1);
  frames.shift()(38);
  assert.deepEqual(calls,['outcrops',['render',38,true],'begin']);
  assert.equal(start.disabled,false);
});

test('A hidden page does not draw the first frame even when a WebView runs queued callbacks',()=>{
  const nodes={start:{},state:{},load:{},visuals:{}};
  let open=true,draws=0,starts=0;
  const frames=[],boot=createSceneLoad(T,id=>nodes[id],fn=>frames.push(fn),()=>open);
  boot.prepared({render(){draws++},playable(){starts++}});
  open=false;
  frames.shift()(21);
  assert.equal(draws,0);
  assert.equal(nodes.start.disabled,true);
  boot.visibleAgain();assert.equal(frames.length,0);
  open=true;
  boot.visibleAgain();boot.visibleAgain();
  assert.equal(frames.length,1);
  frames.shift()(67);
  assert.equal(draws,1);
  assert.equal(starts,1);
  assert.equal(nodes.start.disabled,false);
});
