// V31. Exercise the live garment buffers and rig rather than private solvers.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {createCast} from '../dist/cast.js';

const crew=['runner','guard','heavy','storm'].map((kind,i)=>
  Object.freeze({kind,id:[7,1,8,3][i],x:0,z:0,hp:3,wake:1,entry:1,alert:.8}));
const flat=()=>0;
const joint=(mesh,n)=>mesh.skeleton.getBoneByName(n);

test('four distinct rear patch charts share a woven tile and no extra render groups',()=>{
  const scene=new T.Scene(),cast=createCast(T,scene);
  cast.update(crew,1/60,flat,{x:0,z:3});
  const patches=new Set(),tiles=new Set();
  for(const mesh of cast.hitMeshes){
    const {uv,skinIndex:si,skinWeight:sw}=mesh.geometry.attributes;
    const body=mesh.skeleton.bones.indexOf(joint(mesh,'body'));
    assert.equal(mesh.geometry.groups.length,4);
    let flap=0,webbing=0;
    const local=new Set();
    for(let i=0;i<uv.count;i++){
      const x=uv.getX(i),y=uv.getY(i);
      assert.ok(Number.isFinite(x+y));
      if(x<=31&&x>=-96)continue;
      assert.equal(si.getX(i),body);
      assert.ok(sw.getX(i)>.8);
      if(x>31){flap++;local.add(Math.floor(y*.5))}
      else webbing++;
    }
    assert.ok(flap>=24&&webbing>=32);
    assert.equal(local.size,1);
    patches.add([...local][0]);
    for(const mat of mesh.material.slice(0,2)){
      const shader={...T.ShaderLib.standard,uniforms:{}};
      mat.onBeforeCompile(shader);
      tiles.add(mat.map);
      assert.equal(mat.normalMap,mat.map);
      assert.match(shader.vertexShader,/varying float wsTape/);
      assert.match(shader.fragmentShader,/#if NUM_DIR_LIGHTS > 0[\s\S]*?directionalLights\[0\]/);
      assert.equal((shader.fragmentShader.match(/texture2D\(map,/g)||[]).length,2);
    }
  }
  assert.equal(tiles.size,1);
  assert.equal(patches.size,4);
  cast.dispose();
});

test('a sharp turn into a stop has no lift-off pop, and the shoulder load releases and settles',()=>{
  const scene=new T.Scene(),cast=createCast(T,scene);
  for(const hz of [15,30,60,120]){
    cast.reset();
    const state=crew.map(()=>({high:0,low:0}));
    for(let i=0;i<4*hz;i++){
      const t=i/hz,z=Math.min(t-2,0)*2.6,turn=Math.min(2.48,Math.max(0,(t-1.73)*11));
      cast.update(crew.map(a=>Object.freeze({...a,z})),1/hz,flat,
        {x:4*Math.sin(turn),z:z+4*Math.cos(turn)});
      scene.updateMatrixWorld(true);
      for(const [j,m] of cast.hitMeshes.entries()){
        const h=state[j],chest=new T.Vector3().setFromMatrixPosition(joint(m,'body').matrixWorld);
        const shift=joint(m,'upper1').position.z-joint(m,'upper-1').position.z;
        if(t>2.2)assert.ok(chest.distanceTo(h.chest)*hz<2.5,'chest jumped at '+[hz,i,j]);
        h.chest=chest;
        h.high=Math.max(h.high,shift);h.low=Math.min(h.low,shift);
        if(t>3.9)assert.ok(Math.abs(shift)<.001);
      }
    }
    for(const h of state)assert.ok(h.high>.019&&h.low<-.012,'load never reversed');
  }
  cast.dispose();
});

test('a work lamp pulse rises, decays and never switches abruptly at the old brightness threshold',()=>{
  const scene=new T.Scene(),cast=createCast(T,scene);
  for(const hz of [15,30,60,120]){
    cast.reset();
    const records=crew.map(()=>({peak:0}));
    for(let i=0;i<3*hz;i++){
      const t=i/hz,pulse=Math.max(0,1-3*Math.abs(t-1.5));
      cast.update(crew.map(a=>Object.freeze({...a,pulse})),1/hz,flat,{x:0,z:4});
      for(const [j,m] of cast.hitMeshes.entries()){
        const s=records[j],value=m.material[3].color.g;
        if(t>1)assert.ok(Math.abs(value-s.last)*hz<37,'lamp flash at '+[hz,i,j]);
        s.peak=Math.max(s.peak,value);
        s.last=value;
      }
    }
    for(const {peak,last} of records)assert.ok(peak>3&&last<.21);
  }
  cast.dispose();
});
