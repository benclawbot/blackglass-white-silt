import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nextSector} from '../dist/route-log.js';
import {cycleDialog,directoryState,retryCopy} from '../dist/menu-flow.js';

test('retry only names actual Field Record anchors, never an activity number',()=>{
 assert.equal(retryCopy(false,{checkpoint:0}).action,'RETRY MISSION');
 assert.match(retryCopy(null,{checkpoint:1}).summary,/Basin relay/);
 assert.match(retryCopy(null,{checkpoint:2}).summary,/Shelter breaker/);
 assert.equal(retryCopy({id:'glass'},{checkpoint:2}).action,'RETRY MISSION');
 assert.equal(retryCopy(null,{checkpoint:100}).action,'RETRY MISSION');
});

test('dialog Tab cycles at visible ends only, allowing native navigation between settings',()=>{
 let focused,prevented;
 const create=(shown=true,disabled=false,tabIndex=0)=>({
  tabIndex,disabled,getClientRects:()=>shown?[{}]:[],focus(){focused=this}
 });
 const first=create(),middle=create(),last=create();
 const panel={querySelectorAll:()=>[create(false),create(true,true),first,middle,last,create(true,false,-1)]};
 function tab(current,shiftKey=false){
  focused=current;prevented=false;
  cycleDialog({code:'Tab',shiftKey,preventDefault(){prevented=true}},panel,current);
  return focused;
 }
 assert.equal(tab(first,true),last);assert(prevented);
 assert.equal(tab(last),first);assert(prevented);
 assert.equal(tab(middle),middle);assert(!prevented);
 assert.equal(tab(undefined),first);assert(prevented);
 const empty={querySelectorAll:()=>[]};
 cycleDialog({code:'Tab',preventDefault(){assert.fail('empty dialog must not trap focus')}},empty,null);
});

test('the file index skips completed sectors and wraps, without suggesting the only open selection to itself',()=>{
 const levels=['One','Two','Three','Four'].map((title,id)=>({title,id}));
 const completed=new Set([1,2,'invalid']);
 const index=selected=>directoryState(levels,completed,selected,nextSector(levels,completed,selected));
 assert.equal(index(-1).target,levels[0]);
 assert.match(index(0).description,/2 of 4 sectors complete. Preview unfinished sector 04: Four/);
 assert.equal(index(3).target,levels[0]);
 completed.add(0);
 assert.equal(index(3).target,null);
 assert.equal(index(3).label,'LAST OPEN');
 assert.equal(index(2).target,levels[3]);
 completed.add(3);
 assert.equal(index(1).target,null);
 assert.equal(index(-1).label,'ALL CLEAR');
});
