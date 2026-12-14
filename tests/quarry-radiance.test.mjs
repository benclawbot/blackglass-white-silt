import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {installCinema} from '../dist/cinema.js';
import {makeViewProp} from '../dist/viewprop.js';

function rig(){
  const scene=new T.Scene(),wash=new T.Group(),key=new T.DirectionalLight();
  wash.name='White Silt / the wash';
  const ground=new T.Mesh(new T.PlaneGeometry(2,2),new T.MeshStandardMaterial());
  ground.name='Wet aggregate, silt and slush';
  const moving=ground.clone();
  moving.name='West gate';
  wash.add(key,new T.HemisphereLight(),ground,moving);scene.add(wash);
  const renderer={shadowMap:{},toneMappingExposure:1.05,capabilities:{maxTextureSize:4096}};
  const film=installCinema(T,scene,renderer,{ground:()=>0});
  const shader={...T.ShaderLib.standard,uniforms:{}};
  ground.material.onBeforeCompile(shader);
  return {key,ground,moving,scene,renderer,film,shader};
}

test('real probe spans HDR range, has all seven GGX mip levels and is shared with the foreground',()=>{
  const {shader,film,scene}=rig();
  const probe=shader.uniforms.wsRadiance.value;
  assert.equal(probe.generateMipmaps,false);
  assert.equal(probe.type,T.UnsignedByteType);
  assert.equal(probe.minFilter,T.LinearMipmapLinearFilter);
  assert.deepEqual(probe.mipmaps.map(m=>m.width),[64,32,16,8,4,2,1]);
  assert.equal(probe.mipmaps.reduce((n,m)=>n+m.data.byteLength,0),21844);
  const red=probe.image.data.filter((v,i)=>i%4===0);
  assert.ok(Math.max(...red)*1.5/255>1);
  assert.equal(scene.environment,null,'no duplicate global environment');
  assert.match(shader.fragmentShader,/wsEnvironment\(R,material.roughness\)/);
  assert.match(shader.fragmentShader,/wsShadow\(wsPos,wsKeyAxis/);
  const near=makeViewProp(T,new T.Scene());
  film.bindForeground(near,new T.PerspectiveCamera());
  assert.equal(near.root.children.find(o=>o.isMesh).material.uniforms.wsRadiance.value,probe);
});

test('PCF is optional, limited to 1024, caught up once after a late scan, and released on low',()=>{
  const {film,key,ground,moving,scene,renderer}=rig();
  assert.deepEqual(film.setQuality({shadowSize:0,mobile:true}),{shadowSize:0,exposure:1.05,probe:true});
  assert.ok(!key.castShadow&&!renderer.shadowMap.enabled);
  assert.equal(film.setQuality({preset:'low',shadowSize:0}).probe,false);
  assert.equal(film.setQuality({preset:'auto',probe:false}).probe,false);
  assert.equal(film.setQuality({preset:'auto',probe:true}).probe,true);
  assert.deepEqual(film.setQuality({shadowSize:2048,exposure:1.12}),{shadowSize:1024,exposure:1.05*1.12,probe:true});
  assert.ok(key.castShadow&&ground.castShadow&&ground.receiveShadow);
  assert.ok(!moving.castShadow&&moving.receiveShadow);
  assert.equal(key.shadow.autoUpdate,false);
  assert.equal(key.shadow.mapSize.x,1024);
  key.shadow.needsUpdate=false;
  film.setQuality({exposure:1.35});
  film.update(.01,.01,{},null,true);
  assert.equal(key.shadow.needsUpdate,false);
  const scans=new T.Group();
  scans.name='Inlet • water-cut outcrops';
  scene.add(scans);
  assert.equal(key.shadow.needsUpdate,true);
  let disposed=0;
  key.shadow.map={dispose(){disposed++}};
  film.setQuality({shadowSize:0,exposure:1});
  film.setQuality({shadowSize:0,exposure:1});
  assert.equal(disposed,1);
  assert.equal(key.shadow.map,null);
  assert.equal(renderer.toneMappingExposure,1.05);
  renderer.capabilities.maxTextureSize=512;
  assert.equal(film.setQuality({shadowSize:1024}).shadowSize,0);
});
