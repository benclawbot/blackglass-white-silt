import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {installCinema} from '../dist/cinema.js';
import {makeViewProp} from '../dist/viewprop.js';

function fixture(){
  const floor=-.68, scene=new T.Scene(), wash=new T.Group(), plant=new T.Group();
  wash.name='White Silt / the wash'; plant.name='Wash plant • service stations';
  scene.add(wash,plant);
  const light=new T.PointLight(0xff9b48,15,3.68,1.9);
  light.position.set(4.89,floor+2.56,-39.4);
  wash.add(light);
  const wall=new T.InstancedMesh(new T.BoxGeometry(.22,3,2.8),new T.MeshStandardMaterial(),1);
  wall.setMatrixAt(0,new T.Matrix4().makeTranslation(4.14,floor+1.5,-39.4));
  plant.add(wall);
  const pilot=new T.Group();
  pilot.name='02 • pump house breaker';
  pilot.position.set(3.9,floor,-40);
  pilot.rotation.y=-1.22;
  plant.add(pilot);
  const film=installCinema(T,scene,null,{ground:()=>floor});
  const shader={...T.ShaderLib.standard,uniforms:{}};
  wall.material.onBeforeCompile(shader);
  return {film,shader,floor,pilot,scene};
}

test('warm and cold fixture shadows separate across an instanced wall at nonzero elevation',()=>{
  const {shader,floor}=fixture();
  const {wsBayFloor,wsBayMap}=shader.uniforms;
  assert.equal(wsBayFloor.value,floor);
  const {width,height,data}=wsBayMap.value.image;
  assert.deepEqual([width,height,data.length],[512,400,819200]);
  function sample(x,y,z){
    const h=Math.floor((y-floor+.4)*10);
    const col=Math.floor(x*10)+64*(h%8);
    const row=Math.floor((z+44)*10)+80*Math.floor(h/8);
    const pos=4*(col+row*width);
    return [...data.slice(pos,pos+4)];
  }
  // Channels: heater, overhead, cold strip north, cold strip south.
  assert.deepEqual(sample(3.05,floor+1.05,-39.35),[255,255,0,0]);
  assert.deepEqual(sample(4.75,floor+1.25,-39.35),[0,0,255,255]);
  assert.deepEqual(sample(4.75,floor+1.25,-41.35).slice(2),[0,255]);
  assert.match(shader.fragmentShader,/directLight.color \*= 1\.-\.92\*wsOcclusion\.r/);
  assert.match(shader.fragmentShader,/abs\(pointLight.distance-3\.68\)/);
  assert.match(shader.fragmentShader,/wsTubeLight\(P,N,/);
});

test('task light follows the actual cabinet; near and world views share a single immutable volume',()=>{
  const {film,shader,pilot,scene}=fixture();
  const {wsBayMap,wsPilot}=shader.uniforms;
  assert.deepEqual(wsPilot.value,new T.Vector3(0,1.938,.313).applyMatrix4(pilot.matrixWorld));
  assert.equal(wsBayMap.value.isDataTexture,true);
  assert.equal(wsBayMap.value.generateMipmaps,false);
  assert.equal(wsBayMap.value.minFilter,T.LinearFilter);
  const prop=makeViewProp(T,new T.Scene()), camera=new T.PerspectiveCamera();
  const version=wsBayMap.value.version;
  const children=prop.root.children.length;
  const lights=[]; scene.traverse(o=>{if(o.isLight)lights.push(o)});
  assert.equal(lights.length,2);
  film.bindForeground(prop,camera);
  const mesh=prop.root.children.find(o=>o.isMesh);
  assert.equal(mesh.material.uniforms.wsBayMap.value,wsBayMap.value);
  assert.equal(prop.root.children.length,children);
  for(let i=0;i<24;i++)film.update(.016,i*.016,{},{phase:i%3},i%2===0);
  assert.equal(wsBayMap.value.version,version);
});
