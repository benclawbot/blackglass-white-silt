/**
 * Ground contact regression. A tree can be entirely above the visible face
 * even though its base agrees with the analytical heightfield. The sparse
 * rock cuts make those heights diverge on some of the steep banks.
 */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as Three from '../dist/vendor/three.module.min.js';
import {buildWorld} from '../dist/world.js';

test('all crossed spruce and bare canopy roots penetrate the actual slope mesh', t=>{
  const T={...Three, TextureLoader:class {load(){return new Three.Texture()}}};
  const scene=new T.Scene();
  const previous=globalThis.document;
  try{
    globalThis.document={createElement:()=>({getContext:()=>({
      createRadialGradient:()=>({addColorStop(){}}),fillRect(){}
    })})};
    buildWorld(T,scene);
  } finally {
    if(previous===undefined)delete globalThis.document;
    else globalThis.document=previous;
  }
  scene.updateMatrixWorld(true);
  const bank=scene.getObjectByName('Wet aggregate, silt and slush');
  const canopy=scene.getObjectByName('Wind broken spruce');
  const {position,uv}=canopy.geometry.attributes;
  assert.equal(position.count%8,0);
  const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0));
  const root=i=>new T.Vector3().fromBufferAttribute(position,i)
    .lerp(new T.Vector3().fromBufferAttribute(position,i+1),.5)
    .applyMatrix4(canopy.matrixWorld);
  let live=0,bare=0;
  for(let i=0;i<position.count;i+=8){
    const base=root(i);
    assert.ok(base.distanceTo(root(i+4))<.0001,'crossed faces must share a root');
    const isBare=uv.getY(i)<.5;
    if(isBare)bare++;else live++;
    ray.ray.origin.set(base.x,80,base.z);
    const hit=ray.intersectObject(bank,false)[0];
    assert.ok(hit,'tree beyond visible terrain at '+base.toArray());
    const depth=hit.point.y-base.y;
    assert.ok(depth>.45&&depth<.8,'unexpected root depth '+depth+' at '+base.toArray());
  }
  assert.ok(live>100&&bare>10);
  t.diagnostic(live+' spruce and '+bare+' stripped crowns checked.');
});
