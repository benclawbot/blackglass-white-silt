import assert from 'node:assert/strict';
import {test} from 'node:test';
import {installGraphicsRecovery} from '../dist/graphics-recovery.js';
function fixture({before='play',fails=false}={}){
 const callbacks=new Map(),frames=[],actions=[];
 let prevent=0;
 const canvas={addEventListener:(type,fn)=>callbacks.set(type,fn)};
 const emit=type=>callbacks.get('webglcontext'+type)({preventDefault(){prevent++}});
 installGraphicsRecovery(canvas,fn=>frames.push(fn),{
  lost(){actions.push('lost');return before;},
  restored(mode,ts){actions.push([mode,ts]);if(fails)throw Error('lost frame');},
  failed(e){actions.push(e.message);}
 });
 return {emit,frames,actions,prevent:()=>prevent};
}
test('A context restoration waits for a fresh frame and never consumes the saved mode twice',()=>{
 const f=fixture();f.emit('lost');f.emit('restored');f.emit('restored');
 assert.equal(f.prevent(),1);assert.equal(f.frames.length,1);
 assert.deepEqual(f.actions,['lost']);
 f.frames.shift()(21);f.emit('restored');
 assert.deepEqual(f.actions,['lost',['play',21]]);
 assert.equal(f.frames.length,0);
});
test('A second context loss invalidates the queued render but preserves the first interrupted mode',()=>{
 const f=fixture();f.emit('lost');f.emit('restored');f.emit('lost');f.emit('restored');
 assert.equal(f.prevent(),2);
 f.frames.shift()(41);assert.deepEqual(f.actions,['lost']);
 f.frames.shift()(42);assert.deepEqual(f.actions,['lost',['play',42]]);
});
test('a failed first startup remains a reload, and a failed recovered frame returns to the fallback',()=>{
 const cold=fixture({before:null});cold.emit('lost');cold.emit('restored');
 assert.deepEqual(cold.actions,['lost']);assert.equal(cold.frames.length,0);
 const warm=fixture({fails:true});warm.emit('lost');warm.emit('restored');warm.frames.shift()(9);
 assert.deepEqual(warm.actions,['lost',['play',9],'lost frame']);
});
