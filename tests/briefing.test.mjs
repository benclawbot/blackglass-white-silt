import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CAMPAIGN_LEVELS as levels} from '../dist/campaign-levels.js';
import {briefFor, stepBrief, posterSurface} from '../dist/briefing.js';

test('briefings always use the authored sector goals and distinct, local environment captures',()=>{
 const places=new Set(),pictures=new Set();
 const opening=briefFor(levels,-1,'Opening chapter');
 assert.equal(opening.number,'FR');assert.equal(opening.description,'Opening chapter');
 for(const [i,level] of levels.entries()){
  const brief=briefFor(levels,i,'Opening chapter');
  assert.equal(brief.name,level.title);assert.equal(brief.description,level.brief);
  assert.equal(brief.task,level.modeTitle);assert.equal(brief.number,String(i+1).padStart(2,'0'));
  assert.match(brief.location,/ · /);places.add(brief.location);
  assert.equal(brief.picture,'./assets/briefing/'+level.id+'.webp');
  const bytes=readFileSync(new URL('../dist/'+brief.picture,import.meta.url));
  assert.equal(bytes.subarray(8,12).toString(),'WEBP');pictures.add(bytes.toString('base64'));
 }
 assert.equal(places.size,levels.length);assert.equal(pictures.size,levels.length);
 assert.equal(readFileSync(new URL('../dist/'+opening.picture,import.meta.url)).subarray(8,12).toString(),'WEBP');
});
test('both touch arrows walk through all sectors and Field Record, including wraparound',()=>{
 const ids=['',...levels.map(l=>l.id)];
 for (const [i,id] of ids.entries()){
  assert.equal(stepBrief(levels,id,1),ids[(i+1)%ids.length]);
  assert.equal(stepBrief(levels,id,-1),ids[(i+ids.length-1)%ids.length]);
 }
});
test('a late load or failure never replaces a newer still, even after returning to the live scene',()=>{
 const node={style:{}},requests=[];
 const show=posterSurface(node,()=>{
  const source={addEventListener(type,callback){this[type]=callback},removeAttribute(name){delete this[name]}};
  requests.push(source);return source;
 });
 show('a');show('b');show('b');assert.equal(requests.length,2);
 assert.equal(requests[0].src,undefined);
 requests[0].load();assert.equal(node.style.backgroundImage,'none');
 requests[1].load();requests[0].error();assert.equal(node.style.backgroundImage,'url("b")');
 show('a');show('');requests[2].load();assert.equal(node.style.backgroundImage,'none');
 show('c');requests[3].error();assert.equal(node.style.backgroundImage,'none');
 show('c');requests[4].load();assert.equal(node.style.backgroundImage,'url("c")');
});
