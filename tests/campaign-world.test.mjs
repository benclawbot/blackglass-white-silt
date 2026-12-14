import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import * as Three from '../dist/vendor/three.module.min.js';
import {CAMPAIGN_LEVELS} from '../dist/campaign-levels.js';
import {buildCampaignWorld,campaignCells,campaignPosition} from '../dist/campaign-world.js';

class Assets {
  load(url){
    assert.ok(existsSync(new URL(url)),url);
    const texture=new Three.Texture();texture.name=url;return texture;
  }
}
const T={...Three,TextureLoader:Assets};
const radius=.24;
const walkable=(world,x,z)=>world.open(x,z)&&world.open(x-radius,z)&&world.open(x+radius,z)&&world.open(x,z-radius)&&world.open(x,z+radius);
for(const plan of CAMPAIGN_LEVELS)test('Built environment matches every floor, route and station / '+plan.id,()=>{
  const scene=new T.Scene(),world=buildCampaignWorld(T,scene,plan);
  const cells=campaignCells(plan),start=cells.find(({tile})=>tile==='S');
  assert.deepEqual(campaignPosition(plan,start.row,start.col),{x:0,z:6});
  assert.equal(world.open(NaN,6),false);
  assert.equal(world.open(0,Infinity),false);
  assert.equal(world.open(1e6,-1e6),false);
  let count=0;
  for(const [row,line] of plan.rows.entries())for(const [col,tile] of [...line].entries()){
    const {x,z}=campaignPosition(plan,row,col);
    assert.equal(world.open(x,z),tile!=='#');
    if(tile==='#')continue;
    count++;
    // Every route connected in the plan must remain traversable by the same
    // five probes used in main.js, including wider offsets on either side.
    for(const [dc,dr] of [[1,0],[0,1]]){
      const wall=plan.rows[row+dr][col+dc]==='#';
      for(const shift of [-1.25,0,1.25])for(let step=0;step<=34;step++){
        const px=x+step*.1*dc+shift*dr,pz=z-step*.1*dr+shift*dc;
        if(wall&&step>=15)assert.ok(!walkable(world,px,pz));
        else assert.ok(walkable(world,px,pz));
      }
    }
  }
  assert.equal(cells.length,count);
  const slab=scene.getObjectByName('Works / slab');
  assert.equal(slab.count,plan.rows.length*plan.rows[0].length-count);
  const ground=scene.getObjectByName('Works / frozen aggregate');
  const pos=ground.geometry.attributes.position;
  for(let i=0;i<pos.count;i++)
    assert.ok(Math.abs(pos.getY(i)-world.ground(pos.getX(i),pos.getZ(i)))<1e-6);
  // Broad-phase bounds of every solid part at pedestrian height. Even
  // diagonal braces and trim must clear a whole walkable square's inner area.
  const mat=new T.Matrix4(),bounds=new T.Box3();
  let tris=0,draws=0;
  scene.traverse(obj=>{
    if(!obj.isMesh)return;
    tris+=obj.geometry.index.count*(obj.count||1)/3;draws++;
    if(!obj.isInstancedMesh)return;
    obj.geometry.computeBoundingBox();
    for(let i=0;i<obj.count;i++){
      obj.getMatrixAt(i,mat);
      bounds.copy(obj.geometry.boundingBox).applyMatrix4(mat);
      if(bounds.min.y>2.13)continue;
      const {min,max}=bounds;
      const firstCol=Math.floor((min.x+1.7)/3.4)+start.col;
      const lastCol=Math.floor((max.x+1.7)/3.4)+start.col;
      const firstRow=Math.floor((6-max.z+1.7)/3.4)+start.row;
      const lastRow=Math.floor((6-min.z+1.7)/3.4)+start.row;
      for(let row=firstRow;row<=lastRow;row++) for(let col=firstCol;col<=lastCol;col++){
        if(!plan.rows[row]?.[col]||plan.rows[row][col]==='#')continue;
        const {x,z}=campaignPosition(plan,row,col);
        const edge=1.7-radius;
        assert.ok(min.x>=x+edge||max.x<=x-edge||min.z>=z+edge||max.z<=z-edge,
          plan.id+' solid crosses floor at '+row+','+col);
      }
    }
  });
  assert.ok(tris<87000&&draws<=20,'scene budget '+tris+' triangles, '+draws+' draws');
  for(const cell of cells.filter(c=>'123X'.includes(c.tile))){
    world.update(.016,5,{station:cell,target:start});
    const sign=scene.getObjectByProperty('name','Station '+cell.tile+' / inlay');
    assert.equal(sign.material.color.getHex(),0xffa630);
    assert.ok(walkable(world,cell.x,cell.z));
  }
  let disposed=0;
  scene.traverse(obj=>{if(obj.isMesh)obj.geometry.addEventListener('dispose',()=>disposed++)});
  world.dispose();world.dispose();
  assert.equal(disposed,draws);
  assert.equal(scene.fog,null);assert.equal(scene.background,null);assert.equal(scene.children.length,0);
});
