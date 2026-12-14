import test from 'node:test';
import assert from 'node:assert/strict';
import * as Three from '../dist/vendor/three.module.min.js';
import {buildWorld} from '../dist/world.js';
import {installCinema} from '../dist/cinema.js';
import {readFileSync} from 'node:fs';

function rig(){
  const T={...Three,TextureLoader:class { load(url){const t=new Three.Texture();t.name=url;return t;} }};
  const scene=new T.Scene(), prior=globalThis.document;
  try{
    globalThis.document={createElement:()=>({getContext:()=>({createRadialGradient:()=>({addColorStop(){}}),fillRect(){}})})};
    const w=buildWorld(T,scene);
    scene.updateMatrixWorld(true);
    return {T,w,scene};
  } finally {
    if(prior===undefined)delete globalThis.document;else globalThis.document=prior;
  }
}

test('both skies compile a single world-fixed pair of rims without animating them with the clouds',()=>{
  const {T,w,scene}=rig();
  const skies=[];
  scene.traverse(o=>{if(o.material?.uniforms?.sky)skies.push(o.material)});
  assert.equal(skies.length,1);
  const sky=skies[0];
  for(const cine of [false,true]){
    if(cine)installCinema(T,scene,null,w);
    const shader={fragmentShader:sky.fragmentShader,uniforms:{...sky.uniforms}};
    assert.equal(shader.fragmentShader.includes('weatherClock'),cine);
    sky.onBeforeCompile(shader);
    const atlas=shader.uniforms.wsRim.value;
    assert.match(atlas.name,/frost-rim\.webp$/);
    assert.equal(atlas.wrapS,T.RepeatWrapping);
    assert.equal(atlas.wrapT,T.ClampToEdgeWrapping);
    assert.equal(atlas.generateMipmaps,false);
    assert.equal(readFileSync(new URL(atlas.name)).toString('ascii',8,12),'WEBP');
    const source=shader.fragmentShader;
    assert.match(source,/cameraPosition\.xz/);
    assert.equal((source.match(/=wsRelief\(eye,ray/g)||[]).length,2);
    assert.doesNotMatch(source.slice(source.indexOf('vec2 wsRelief'),source.indexOf('}',source.indexOf('vec2 wsRelief'))), /weatherClock/);
    assert.ok(source.indexOf('wsRelief(eye,ray')<source.indexOf('#include <tonemapping_fragment>'));
  }
});

test('every retained service mast penetrates the visible bank outside the route',()=>{
  const {T,w,scene}=rig();
  const road=scene.getObjectByName('Wet aggregate, silt and slush');
  const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0));
  let count=0;
  scene.traverse(o=>{
    if(!o.isInstancedMesh||o.geometry.parameters?.radiusTop!==.63)return;
    for(let i=0;i<o.count;i++){
      const m=new T.Matrix4();o.getMatrixAt(i,m);
      const base=new T.Vector3(0,-.5,0).applyMatrix4(m).applyMatrix4(o.matrixWorld);
      const top=new T.Vector3(0,.5,0).applyMatrix4(m).applyMatrix4(o.matrixWorld);
      if(top.y<=base.y)continue; // hopper cones use the same tapered geometry
      assert.equal(w.open(base.x,base.z),false);
      ray.ray.origin.set(base.x,80,base.z);
      const depth=ray.intersectObject(road,false)[0].point.y-base.y;
      assert.ok(Math.abs(depth-.49)<.001);
      count++;
    }
  });
  assert.equal(count,10);
});
