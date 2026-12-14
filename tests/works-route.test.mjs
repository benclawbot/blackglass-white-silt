// Real wash, real instancing. Test both alternate footpaths, including the
// gap between where a player can stand and what the camera actually sees.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as Three from '../dist/vendor/three.module.min.js';
import {buildWorld} from '../dist/world.js';

const scene=new Three.Scene();
const T={...Three,TextureLoader:class{load(){return new Three.Texture()}}};
const doc=globalThis.document;
let w;
try{
  globalThis.document={createElement:()=>({getContext:()=>new Proxy({
    createRadialGradient:()=>({addColorStop(){}})
  },{get:(o,p)=>o[p]||(()=>{})})})};
  w=buildWorld(T,scene);
}finally{
  if(doc===undefined)delete globalThis.document;else globalThis.document=doc;
}
scene.updateMatrixWorld(true);
const spur=[[0,6],[0,-14],[0,-24.5],[-8,-26],[-8,-34],[-8,-41],[2.5,-41],
            [0,-42],[0,-53.5],[5.8,-57],[5.8,-62],[5.8,-64],[0,-64],[0,-71.4]];
const straight=[[0,6],[0,-71.4]];
const solids=[];
scene.traverse(o=>{if(o.isInstancedMesh)solids.push(o)});
const point=(x,z,h)=>new T.Vector3(x,w.ground(x,z)+h,z);
function passage(a,b){
  const dx=b[0]-a[0],dz=b[1]-a[1],n=Math.ceil(Math.hypot(dx,dz)/.09);
  for(let i=0;i<=n;i++){
    const x=a[0]+dx*i/n,z=a[1]+dz*i/n;
    for(const [u,v] of [[0,0],[-.48,0],[.48,0],[0,-.48],[0,.48]]){
      assert(w.open(x+u,z+v),'closed path at '+[x+u,z+v]);
      assert(Math.abs(w.ground(x+u,z+v)-w.ground(x,z))<.18,'abrupt grade change at '+[x,z]);
    }
  }
  // Segment the ray so that it follows the ground, rather than cutting
  // through the tops of arches at the bottom of the valley.
  const pieces=Math.ceil(Math.hypot(dx,dz)/5);
  for(const h of [.63,1.54,1.94])for(let j=0;j<pieces;j++){
    const at=k=>point(a[0]+k*dx/pieces,a[1]+k*dz/pieces,h);
    const p=at(j),d=at(j+1).sub(p),ray=new T.Raycaster(p,d.clone().normalize(),0,d.length());
    const hit=ray.intersectObjects(solids,false)[0];
    assert(!hit,'visible obstruction at '+hit?.point?.toArray());
  }
}
test('west works and freight bay are actual bidirectional, eye-clear detours with a direct fallback',()=>{
  for(const route of [spur,straight])for(let i=1;i<route.length;i++){
    passage(route[i-1],route[i]);passage(route[i],route[i-1]);
  }
  for(const [x,z] of [[-4.8,-34],[3.87,-60.5],[-10,-33],[8,-58]]){
    assert.equal(w.open(x,z),false,'walked through the machinery or a support');
  }
});
test('the shared entrance planes match opaque wall geometry on both sides',()=>{
  assert.equal(w.open.entranceWalls.length,7);
  for(const [a,b,z] of w.open.entranceWalls){
    for(const dx of [.02,.5,.98]){
      const x=a+(b-a)*dx;
      assert(!w.open(x,z));
      for(const facing of [-1,1])for(const h of [.12,1.58,2.6]){
        const eye=new T.Vector3(x,w.ground(0,z)+h,z+facing);
        const ray=new T.Raycaster(eye,new T.Vector3(0,0,-facing),.6,1.35);
        assert(ray.intersectObjects(solids,false).length,'missing opaque panel at '+eye.toArray());
      }
    }
  }
});
test('one 512 atlas for direction blades; static geometry stays within 5% of the old quarry',()=>{
  const signs=scene.getObjectByName('Route blades • works and freight');
  assert.equal(signs.material.map.image.width,512);assert.equal(signs.material.map.image.height,512);
  const pos=signs.geometry.attributes.position,uv=signs.geometry.attributes.uv;
  const gates=w.open.entranceWalls;
  assert.equal(signs.geometry.index.count,(8+1+2*gates.length+10)*6);
  // Count the actual panels, not just the total. The navigation arrows,
  // header and mounted door prints, and frosted panes are distinct regions.
  for(let q=0;q<pos.count/4;q++){
    const v=Array.from({length:4},(_,i)=>(1-uv.getY(q*4+i))*512);
    if(q<8)assert(v.every(y=>y>q*42&&y<(q+1)*42));
    else if(q<9+2*gates.length)assert(v.every(y=>y>336&&y<448));
    else assert(v.every(y=>y>448&&y<512));
  }
  for(const [k,[inner,outer,z]] of gates.entries())for(let i=0;i<8;i++){
    const n=(9+2*k)*4+i;
    assert(Math.abs(pos.getX(n)-(inner+outer)/2)<.48);
    assert(pos.getZ(n)>z+.1545&&pos.getZ(n)<z+.18);
  }
  let triangles=0,batches=0;
  scene.traverse(o=>{if(o.isMesh){
    triangles+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3*(o.count||1);
    batches++;
  }});
  assert(triangles<111244*1.05,'unexpected triangle cost: '+triangles);
  assert(batches<=16,'extra draws beyond the foliage, banks and one wayfinding atlas');
});
