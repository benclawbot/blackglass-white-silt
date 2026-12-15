import test from 'node:test';
import assert from 'node:assert/strict';
import * as Three from '../dist/vendor/three.module.min.js';
import {CAMPAIGN_LEVELS} from '../dist/campaign-levels.js';
import {buildCampaignWorld,campaignCells} from '../dist/campaign-world.js';

const T={...Three,TextureLoader:class{load(){return new Three.Texture()}}};
const plan=CAMPAIGN_LEVELS.find(p=>p.theme==='pumps'), cells=campaignCells(plan);
const near=(a,b)=>Math.abs(a-b)<1e-4;
function hall(){
  const scene=new T.Scene(),world=buildCampaignWorld(T,scene,plan);
  const art=[],matrix=new T.Matrix4();
  let batches=0,triangles=0;
  scene.traverse(mesh=>{
    if(!mesh.isMesh||!mesh.name.startsWith('Works / '))return;
    batches++;triangles+=mesh.geometry.index.count*mesh.count/3;
    if(!mesh.isInstancedMesh)return;
    mesh.geometry.computeBoundingBox();
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix);
      const box=mesh.geometry.boundingBox.clone().applyMatrix4(matrix);
      const size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3());
      art.push({name:mesh.name,box,size,center});
    }
  });
  world.dispose();
  return {art,batches,triangles};
}

test('Flood Mark / actual scenery clears the route, not just the collision grid',()=>{
  const {art}=hall();
  // The full walkable strip between adjoining cells matters. A centreline
  // sample alone misses both former thin discs just left and right of it.
  const low=art.filter(a=>a.box.max.y>.22&&a.box.min.y<2.13);
  assert.ok(low.length>0);
  for(const {row,col,x,z} of cells){
    // Same 24 cm margin at solid walls as player movement; abutting open
    // cells meet at the tile edge (allow float error at diagonal corners).
    const span=(r,c)=>plan.rows[row+r][col+c]==='#'?1.46:1.6999;
    const corridor=new T.Box3(
      new T.Vector3(x-span(0,-1),.22,z-span(1,0)),
      new T.Vector3(x+span(0,1),2.13,z+span(-1,0)));
    const obstruction=low.find(a=>a.box.intersectsBox(corridor));
    assert.ok(!obstruction,obstruction?.name+' blocks '+row+','+col);
  }
});

test('Flood Mark / both ceiling runs cross each occupied band, with no detached collars',()=>{
  const {art}=hall(), drums=art.filter(a=>a.name==='Works / drum');
  const runs=drums.filter(a=>a.size.x>4&&near(a.center.y,4.91));
  const rows=[...new Set(cells.filter(c=>c.row%2===0).map(c=>c.row))];
  assert.equal(rows.length,9);
  assert.equal(runs.length,rows.length*2);
  for(const row of rows){
    const band=cells.filter(c=>c.row===row), z=band[0].z;
    for(const side of [-1,1]){
      const line=runs.find(a=>near(a.center.z,z+side*.38));
      assert.ok(line&&near(line.size.y,.32)&&near(line.size.z,.32));
      assert.ok(line.box.min.x<Math.min(...band.map(c=>c.x))-1.7);
      assert.ok(line.box.max.x>Math.max(...band.map(c=>c.x))+1.7);
      if(row!==2)continue;
      for(const x of [-6.8,6.8,13.6]){
        const collars=drums.filter(a=>near(a.center.z,line.center.z)&&
          near(a.center.y,line.center.y)&&Math.abs(a.center.x-x)<.32&&a.size.y>.4);
        assert.equal(collars.length,4);
        assert.ok(collars.every(a=>a.box.intersectsBox(line.box)));
      }
    }
  }
});

test('Flood Mark / retain the original warm strips and existing six Works batches',()=>{
  const {art,batches,triangles}=hall();
  const strips=art.filter(a=>a.name==='Works / light'&&near(a.center.y,3.237));
  assert.equal(strips.length,3);
  for(const x of [-6.8,6.8,13.6])
    assert.ok(strips.some(a=>near(a.center.x,x)&&near(a.center.z,6)&&near(a.size.z,2.68)));
  assert.equal(batches,6);assert.ok(triangles<=64000,'static art: '+triangles);
});
