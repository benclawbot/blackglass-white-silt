import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as Three from '../dist/vendor/three.module.min.js';
import {CAMPAIGN_LEVELS} from '../dist/campaign-levels.js';
import {buildCampaignWorld} from '../dist/campaign-world.js';

const T={...Three,TextureLoader:class{load(){return new Three.Texture()}}};
function lighting(mesh){
  const {vertexShader,fragmentShader}=T.ShaderLib.standard;
  const shader={uniforms:{},vertexShader,fragmentShader};
  mesh.material.onBeforeCompile(shader);
  return shader.uniforms;
}

test('sector traces hug the grade, cost one opaque batch, and stay out of navigation',()=>{
  for(const plan of CAMPAIGN_LEVELS){
    const scene=new T.Scene(),world=buildCampaignWorld(T,scene,plan);
    const mesh=scene.getObjectByName('Ground traces / '+plan.theme);
    assert.ok(mesh.isMesh&&!mesh.material.transparent&&!mesh.material.map);
    assert.ok(mesh.geometry.index.count>0&&mesh.geometry.index.count<=4000*3);
    const p=mesh.geometry.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i),height=p.getY(i)-world.ground(x,z);
      assert.ok(height>=0&&height<.111,plan.theme+' fragment height '+height);
    }
    const v=p.version;
    world.update(.15,5,{});
    assert.equal(p.version,v);
    assert.equal(world.open(0,6),true);
    world.dispose();
  }
});

test('ground and facades share a baked light field; archive pools follow actual pendants',()=>{
  const plan=CAMPAIGN_LEVELS.find(p=>p.theme==='archive');
  const scene=new T.Scene(),world=buildCampaignWorld(T,scene,plan);
  const floor=lighting(scene.getObjectByName('Works / frozen aggregate'));
  const wall=lighting(scene.getObjectByName('Works / slab'));
  assert.equal(floor.yardLight.value,wall.floorLight.value);
  const {width,height,data}=floor.yardLight.value.image;
  const dx=width/plan.rows[0].length,dy=height/plan.rows.length;
  for(let r=0;r<plan.rows.length;r++)for(let c=0;c<plan.rows[r].length;c++){
    const idx=Math.floor((r+.5)*dy)*width+Math.floor((c+.5)*dx);
    const lit=!(r%2||c%2)&&plan.rows[r][c]!=='#';
    assert.equal(data[idx*4+3]>220,lit,'unexpected light at '+[c,r]);
  }
  world.dispose();
});
