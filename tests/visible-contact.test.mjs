import assert from 'node:assert/strict';
import {test} from 'node:test';
import {visibleContact} from '../dist/visible_contact.js';
const env={open:(x,z)=>Math.abs(x)<5&&z> -7,ground:(x,z)=>0};
test('visible cosmetics end at grounded contact, not under the floor',()=>{
 const hit=visibleContact(env,{x:0,y:1,z:0},{x:0,y:-.6,z:-.8},8);
 assert.equal(hit.surface,'ground');assert.ok(hit.y>=0&&hit.y<.08);assert.ok(Math.abs(hit.distance-1.65)<.06);
});
test('the visible wall ends the effect before a more distant floor',()=>{
 const hit=visibleContact(env,{x:0,y:1,z:0},{x:0,y:0,z:-1},14);
 assert.equal(hit.surface,'wall');assert.ok(hit.z>-7&&hit.z< -6.86);
});
test('the effect never invents a hit beyond its expiry or in free space',()=>{
 assert.equal(visibleContact(env,{x:0,y:1,z:0},{x:0,y:0,z:-1},6.8),null);
 assert.equal(visibleContact(env,{x:0,y:1,z:0},{x:0,y:1,z:0},14),null);
});
