import assert from 'node:assert/strict';
import test from 'node:test';
import {sectorGrid,createCampaignMission} from '../dist/campaign-mission.js';
const plan={brief:'Find the switch.',rows:[
 '########','#..S...#','#.##.#.#','#.X..#.#','#..1...#','########'
],objectives:[{symbol:'1',label:'Switch on the pump',verb:'SWITCH'}]};
const grid=sectorGrid(plan);
test('start is preserved and route marker avoids walls, exit remains gated',()=>{
 const g=createCampaignMission(plan), s=g.state;
 assert.deepEqual([s.spawn.x,s.spawn.z],[0,6]);assert.ok(Number.isFinite(s.spawn.heading));assert.equal(s.phaseCount,2);
 g.tick(.1,s.spawn,false);
 const c=grid.cell(s.target.x,s.target.z);
 assert(grid.walkable(...c));assert.ok(Math.abs(c[0]-1)+Math.abs(c[1]-3)<=1);
 const exit=grid.locate('X');g.tick(1,exit,false);assert.equal(s.screen,'');
 const m=grid.locate('1');g.tick(.3,m,true);
 assert.equal(s.prompt,'HOLD · SWITCH');assert(s.progress>0);
 g.tick(.4,exit,true);assert.equal(s.progress,0);
 g.tick(.9,m,true);assert.equal(s.cleared,1);g.tick(.1,exit,false);assert.equal(s.screen,'win');
 g.restart(true);assert.equal(s.cleared,0);assert.equal(s.screen,'');
});
