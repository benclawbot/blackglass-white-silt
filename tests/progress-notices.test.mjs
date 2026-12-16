import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read=name=>readFileSync(new URL('../dist/'+name,import.meta.url),'utf8');
const main=read('main.js'),html=read('index.html');
function extract(begin,end){
 const a=main.indexOf(begin),b=main.indexOf(end,a);
 assert.ok(a>=0&&b>a,'Missing UI section '+begin);
 return main.slice(a,b);
}
function store(){
 const values=new Map();
 return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
}
const denied={getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}};
const recordKey='times',completedKey='completed',audioKey='sound';
function page(localStorage,sessionStorage){
 const completed=new Set(),best=Object.create(null);
 const nodes={mute:{addEventListener(type,action){this[type]=action;},setAttribute(k,v){this[k]=v;}},
  audioNotice:{hidden:true},saveNotice:{hidden:true},optionsBody:{hidden:true}};
 const $=id=>nodes[id];
 const soundscape={muted:false,status:'ready',setMuted(value){this.muted=value}};
 const assigned=[],warnings=[];
 const window={localStorage,sessionStorage,location:{href:'https://example.invalid/?chapter=north',assign:url=>assigned.push(url)},confirm:note=>{warnings.push(note);return false;}};
 const context={window,document:{hidden:false},URL,CAMPAIGN_LEVELS:[{id:'north'},{id:'south'}],recordKey,completedKey,audioKey,
  completed,best,$,text:(id,s)=>$(id).textContent=s,soundscape};
 const script=[
  extract('const tabOnly=','function markSectors('),
  extract('function openChapter(', 'for(const picker of'),
  extract('let blockedSound=', 'const soundscape ='),
  extract('function syncSound(', 'function settings('),
  extract("$('mute').addEventListener('click'", "$('retry').addEventListener('click'"),
 ].join('\n');
 vm.runInNewContext(script,context);
 return {...context,assigned,warnings};
}

test('blocked local storage: both saved keys survive a sector change in this tab',()=>{
 const tab=store(),p=page(denied,tab);
 p.saveProgress(completedKey,['north']);p.saveProgress(recordKey,{north:50});
 assert.match(p.progressNotice(),/tab only/);
 p.openChapter('south');assert.equal(p.warnings.length,0);
 assert.equal(new URL(p.assigned[0]).searchParams.get('chapter'),'south');
 const next=page(denied,tab);
 assert.deepEqual([...next.completed],['north']);assert.equal(next.best.north,50);
 assert.match(next.progressNotice(),/tab only/);
 assert.equal(page(denied,store()).best.north,undefined);
});
test('no available storage: disclose page-only state; cancel or accept before leaving',()=>{
 const p=page(denied,denied);
 p.saveProgress(completedKey,['north']);p.saveProgress(recordKey,{north:55});
 assert.match(p.progressNotice(),/lost/);
 p.openChapter('south');assert.equal(p.assigned.length,0);assert.match(p.warnings[0],/lost/);
 p.window.confirm=()=>true;
 p.openChapter('south');assert.equal(p.assigned.length,1);
});
test('one failed key is not hidden by a successful write of the other',()=>{
 const local=store(),tab=store();
 const partial={...tab,setItem(k,v){if(k===recordKey)throw Error('quota');tab.setItem(k,v)}};
 const p=page(denied,partial);
 p.saveProgress(recordKey,{north:50});p.saveProgress(completedKey,['north']);
 assert.match(p.progressNotice(),/lost/);
 p.window.localStorage=local;
 p.saveProgress(recordKey,{north:50});assert.match(p.progressNotice(),/tab only/);
 p.saveProgress(completedKey,['north']);assert.equal(p.progressNotice(),'');
 assert.equal(tab.getItem(completedKey),null);
});
test('merge valid fastest times and completions; damaged data in one store does not block the other',()=>{
 const local=store(),tab=store();
 local.setItem(recordKey,'{"north":32,"south":57}');
 tab.setItem(recordKey,'{"north":39,"south":45,"unknown":11,"field":-1}');
 local.setItem(completedKey,'["north"]');tab.setItem(completedKey,'["south","unknown"]');
 const p=page(local,tab);
 assert.deepEqual({...p.best},{north:32,south:45});assert.deepEqual([...p.completed],['north','south']);
 local.setItem(recordKey,'broken');assert.equal(page(local,tab).best.north,39);
});
test('failed mute save is adjacent to Sound even with Settings closed and survives audio callbacks',()=>{
 const p=page(denied,denied);
 assert.match(html,/id="mute"[^>]*aria-describedby="audioNotice"[\s\S]*?id="audioNotice" role="status"[\s\S]*?id="optionsBody"/);
 p.$('mute').click();assert.equal(p.$('mute').textContent,'SOUND OFF');
 assert.equal(p.$('optionsBody').hidden,true);assert.equal(p.$('audioNotice').hidden,false);
 p.reportSound('blocked');assert.match(p.$('audioNotice').textContent,/not saved.*unavailable/i);
 p.reportSound('ready');assert.match(p.$('audioNotice').textContent,/not saved/i);
 p.window.localStorage=store();p.$('mute').click();
 assert.equal(p.$('audioNotice').hidden,true);assert.equal(p.window.localStorage.getItem(audioKey),'false');
});
