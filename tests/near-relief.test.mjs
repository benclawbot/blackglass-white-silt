import test from 'node:test';
import assert from 'node:assert/strict';
import * as Three from '../dist/vendor/three.module.min.js';
import {CAMPAIGN_LEVELS} from '../dist/campaign-levels.js';
import {buildCampaignWorld} from '../dist/campaign-world.js';
import {yardFinish} from '../dist/near-relief.js';

function create(theme){
  const scene=new Three.Scene();
  const T={...Three,TextureLoader:class{load(){return new Three.Texture();}}};
  const world=buildCampaignWorld(T,scene,CAMPAIGN_LEVELS.find(p=>p.theme===theme));
  return {scene,world,mesh:k=>scene.getObjectByName('Works / '+k)};
}

test('ice and blade profiles are watertight and have consistent winding at every edge',()=>{
  for(const [theme,kind] of [['reservoir','crag'],['turbine','rotor']]){
    const {mesh,world}=create(theme),g=mesh(kind).geometry;
    assert.equal(g.index.count,60);
    const v=new Three.Vector3(),edges=new Map(),levels=new Set();
    function point(i){
      v.fromBufferAttribute(g.attributes.position,g.index.getX(i));
      levels.add(kind==='rotor'?v.x:v.y);
      return v.toArray().join(',');
    }
    for(let i=0;i<g.index.count;i++){
      const a=point(i),b=point(Math.floor(i/3)*3+(i+1)%3);
      assert.notEqual(a,b);
      assert.ok(Math.abs(v.fromBufferAttribute(g.attributes.normal,g.index.getX(i)).length()-1)<1e-5);
      const edge=[a,b].sort().join(';'),list=edges.get(edge)||[];
      list.push(a>b?1:-1);edges.set(edge,list);
    }
    assert.ok(levels.size>=3);
    assert.equal(edges.size,30);
    for(const directions of edges.values())assert.deepEqual(directions.sort(),[-1,1]);
    world.dispose();
  }
});

test('special finishes stay on the existing immutable geometry, with bounded triangle and sampler costs',()=>{
  const budgets={reservoir:[7,32784],turbine:[10,28400],beacon:[8,40808]};
  for(const [theme,[batches,limit]] of Object.entries(budgets)){
    const {scene,world,mesh}=create(theme);
    const items=[];
    scene.traverse(o=>{if(o.isMesh&&o.name.startsWith('Works / '))items.push(o)});
    assert.equal(items.length,batches);
    assert.ok(items.reduce((n,o)=>n+o.geometry.index.count*o.count/3,0)<=limit);
    const {vertex,fragment}=yardFinish(theme,true);
    assert.doesNotMatch(vertex+fragment,/texture(?:2D|Grad)?\s*\(/);
    for(const o of items.filter(o=>o.material===mesh('beam').material)){
      const {finish,position}=o.geometry.attributes;
      assert.equal(finish.count,position.count);
      assert.equal(finish.isInstancedBufferAttribute,undefined);
      assert.ok(finish.array.every(x=>x===finish.getX(0)));
    }
    const sky=mesh('winter rim').material.fragmentShader;
    assert.match(sky,/textureGrad\(skyMap,coord,dx,dy\)/);
    assert.equal(sky.match(/texture2D\(profile,/g)?.length,1);
    world.dispose();
  }
  assert.equal(yardFinish('relay',true),null);
});
