// Non-rendering regressions for the actual HUD presenter: no mission simulation,
// renderer, wall clock or device emulation needed.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=file=>readFileSync(new URL('../dist/'+file,import.meta.url),'utf8');
const source=read('main.js'),html=read('index.html');
function fixture(){
 const nodes={};
 for(const [,id] of html.matchAll(/ id="([^"]+)"/g)){
  const classes=new Set();
  nodes[id]={classes,style:{},classList:{toggle:(name,active)=>active?classes.add(name):classes.delete(name)},
   setAttribute(key,value){this[key]=value;}};
 }
 const $=id=>nodes[id];
 const ctx=vm.createContext({$,clamp:(n,min,max)=>Math.max(min,Math.min(max,n))});
 const helper=source.slice(source.indexOf('function text('),source.indexOf('\n',source.indexOf('function text(')));
 const code=source.slice(source.indexOf('let shownObjective='),source.indexOf('function begin('));
 const update=vm.runInContext(helper+'\n'+code+'\nupdateReadout',ctx);
 const state={hp:100,maxHp:100,phase:0,elapsed:0,stage:'relay',objective:'Reach the basin relay',caption:''};
 return {$,state,show:(direction='↑ 20 m',impact='',ammo=8,reset=false)=>update(state,direction,impact,ammo,reset)};
}
test('Objective dims after four seconds but a changed objective or restart restores it; blockers stay readable',()=>{
 const {$,state,show}=fixture(), settled=()=>$('task').classes.has('settled');
 show();assert.equal(settled(),false);
 state.elapsed=4.05;show('← 12 m');assert.equal(settled(),true);assert.equal($('bearing').textContent,'← 12 m');
 state.elapsed=.05;show();assert.equal(settled(),false);
 state.elapsed=8;show();assert.equal(settled(),true);
 state.objective='Clear the relay · 3 left';show();assert.equal(settled(),false);
 state.elapsed=16;show();assert.equal(settled(),false);assert.equal($('objective').textContent,state.objective);
 state.phase=1;state.stage='charge';state.objective='Return to the breaker';show();
 state.elapsed=24;show();assert.equal(settled(),false);
 assert.equal($('phase')['aria-label'],'Section 2 of 3');
});
test('Mission captions never render padding-only bands and continue through concurrent impact cues',()=>{
 const {$,state,show}=fixture();
 show();assert.equal($('radio').textContent,'');
 state.caption='Breaker primed. Stay close until the circuit holds.';
 show('↑ 7 m','← IMPACT');assert.equal($('radio').textContent,state.caption);assert.equal($('impact').textContent,'← IMPACT');
 state.caption='';show();assert.equal($('impact').textContent,'');assert.equal($('radio').textContent,'');
 assert.match(html,/id="radio" role="status"/);
 assert.match(html,/id="objective" aria-live="polite"/);
});
test('Vitals use current health, recover after low health and never display a capacity suffix while resetting',()=>{
 const {$,state,show}=fixture();
 Object.assign(state,{hp:15,maxHp:50});show('','',1);
 assert.equal($('health').textContent,'30%');assert.equal($('healthFill').style.transform,'scaleX(0.3)');
 assert.equal($('vitals').classes.has('critical'),true);assert.equal($('rounds').textContent,'01');
 show('','',0,true);assert.equal($('rounds').textContent,'RESETTING');assert.equal($('capacity').hidden,true);
 state.hp=50;show();assert.equal($('vitals').classes.has('critical'),false);
 assert.equal($('health')['aria-label'],'Health 100%');assert.equal($('capacity').hidden,false);assert.equal($('rounds').textContent,'08');
});
test('The action availability color follows the current window at an unchanged label and progress',()=>{
 const classes=new Set(),button={hidden:true,classList:{toggle:(name,on)=>on?classes.add(name):classes.delete(name)},style:{}};
 const ctx=vm.createContext({$:()=>button,text:(_,text)=>{button.textContent=text},mobile:true,clamp:(n,min,max)=>Math.max(min,Math.min(max,n))});
 const code=source.slice(source.indexOf("let actionLabel="),source.indexOf('function update(ts)'));
 const update=vm.runInContext(code+'\nupdateAction',ctx);
 const state={prompt:'HOLD',progress:.5,windowOpen:false};
 update(state);assert.equal(button.hidden,false);assert.equal(button.textContent,'HOLD 50%');assert.ok(!classes.has('ready'));
 state.windowOpen=true;update(state);assert.ok(classes.has('ready'));
 state.windowOpen=false;update(state);assert.ok(!classes.has('ready'));
 state.prompt='RELEASE';update(state);assert.ok(classes.has('ready'));
 state.prompt='';update(state);assert.equal(button.hidden,true);
 state.prompt='HOLD';update(state);assert.ok(!classes.has('ready'));
});
