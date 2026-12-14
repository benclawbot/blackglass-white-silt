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
