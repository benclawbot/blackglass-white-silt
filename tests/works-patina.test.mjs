import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as Three from '../dist/vendor/three.module.min.js';
import {CAMPAIGN_LEVELS} from '../dist/campaign-levels.js';
import {buildCampaignWorld} from '../dist/campaign-world.js';
import {installMobileVisibility} from '../dist/mobile-visibility.js';
import {worksAtlas} from '../dist/works-patina.js';
const T={...Three,TextureLoader:class{load(){return new Three.Texture()}}};

test('the trimmed floor still covers every walkable tile, never the inside of a solid',()=>{
  for(const plan of CAMPAIGN_LEVELS){
    const scene=new T.Scene(),world=buildCampaignWorld(T,scene,plan);
    const floor=scene.getObjectByName('Works / frozen aggregate');
    const {index,attributes:{position:p}}=floor.geometry;
    const ray=new T.Raycaster(),down=new T.Vector3(0,-1,0);
    const starts=plan.rows.findIndex(k=>k.includes('S')),c=plan.rows[starts].indexOf('S');
    const area=new Map();
    for(let i=0;i<index.count;i+=3){
      const a=index.getX(i),b=index.getX(i+1),d=index.getX(i+2);
      const x=(p.getX(a)+p.getX(b)+p.getX(d))/3,z=(p.getZ(a)+p.getZ(b)+p.getZ(d))/3;
      const key=[Math.round((6-z)/3.4)+starts,Math.round(x/3.4)+c].join(',');
      const surface=(p.getX(b)-p.getX(a))*(p.getZ(d)-p.getZ(a))-(p.getZ(b)-p.getZ(a))*(p.getX(d)-p.getX(a));
      assert.ok(surface<0);area.set(key,(area.get(key)||0)-surface*.5);
    }
    for(const [i,line] of plan.rows.entries())for(const [j,tile] of [...line].entries()){
      const key=[i,j].join(','),sqm=area.get(key)||0;
      assert.ok(Math.abs(sqm-(tile==='#'?0:3.4**2))<1e-4,plan.id+' floor at '+key);
    }
    ray.set(new T.Vector3(0,2,6),down);assert.ok(ray.intersectObject(floor).length);
    if(['archive','pumps','lift'].includes(plan.id))assert.equal(index.count,area.size*6);
    world.dispose();
  }
});

test('stencilled livery and record cabinets bake once per active sector and dispose with it',()=>{
  const prior=globalThis.document;
  let made=0;
  try{
    globalThis.document={createElement(){
      made++;
      const ctx={fillRect(){},fillText(){}};
      return {getContext:()=>ctx};
    }};
    assert.equal(worksAtlas(T,'kilns'),null);assert.equal(made,0);
    for(const id of ['archive','freight']){
      const scene=new T.Scene(),world=buildCampaignWorld(T,scene,CAMPAIGN_LEVELS.find(p=>p.id===id));
      const slab=scene.getObjectByName('Works / slab');
      const shader={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};
      slab.material.onBeforeCompile(shader);
      const atlas=shader.uniforms.records.value;
      assert.equal(atlas.image.width,1024);assert.equal(atlas.image.height,1024);
      assert.equal(atlas.colorSpace,T.SRGBColorSpace);
      const before=made;
      world.update(.1,1,{});world.update(.1,2,{});assert.equal(made,before);
      let disposed=0;atlas.addEventListener('dispose',()=>disposed++);
      world.dispose();world.dispose();assert.equal(disposed,1);
    }
  }finally{if(prior===undefined)delete globalThis.document;else globalThis.document=prior}
});

test('outcrops loaded after the first frame have independent visibility and restore the original shared topology',()=>{
  const scene=new T.Scene(),eye=new T.PerspectiveCamera(56,.6,.08,80);
  const render=target=>scene.onBeforeRender({},scene,eye,target);
  installMobileVisibility(T,scene,eye);render();
  const cuts=new T.Group();cuts.name='Inlet • water-cut outcrops';
  const shared=new T.PlaneGeometry(30,10,60,20).index,src=shared.array.slice();
  for(const x of [8,-8,33]){
    const geo=new T.PlaneGeometry(30,10,60,20).translate(x,0,-14);
    geo.setIndex(shared);cuts.add(new T.Mesh(geo));
  }
  scene.add(cuts);render();
  const [a,b,c]=cuts.children.map(o=>o.geometry);
  assert.notEqual(a.index,b.index);assert.notEqual(c.index,shared);
  assert.ok(a.drawRange.count>0&&a.drawRange.count<shared.count);
  assert.equal(c.drawRange.count,0);
  assert.notDeepEqual(a.index.array,b.index.array);assert.deepEqual(shared.array,src);
  render({});
  for(const g of [a,b,c]){
    assert.deepEqual(g.index.array,src);assert.equal(g.drawRange.count,shared.count);
  }
});
