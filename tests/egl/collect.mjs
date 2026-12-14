// Offline shader-source test only: collect shaders Three would send to WebGL;
// this does not initialize a browser or draw a frame.
import {writeFileSync,readFileSync} from 'node:fs';
import * as T from '../../dist/vendor/three.module.min.js';
import {buildWorld} from '../../dist/world.js';
import {createCast} from '../../dist/cast.js';
import {createMission} from '../../dist/mission.js';
import {makeViewProp} from '../../dist/viewprop.js';
import {createSetpiece} from '../../dist/setpiece.js';
const document=globalThis.document={
 createElementNS(){return this.createElement()},
 createElement(){return {
  width:390,height:744,style:{},addEventListener(){},removeEventListener(){},setAttribute(){},getContext(){return new Proxy({
   createRadialGradient:()=>({addColorStop(){}}),createLinearGradient:()=>({addColorStop(){}}),measureText:t=>({width:12*t.length})
  },{get:(t,k)=>t[k]||(()=>{})})}
 }}
};
const pairs=[];
let code=3000;
const constants=new Map();
const c={
  VERTEX_SHADER:35633,FRAGMENT_SHADER:35632,COMPILE_STATUS:35713,LINK_STATUS:35714,VALIDATE_STATUS:35715,
  canvas:document.createElement(),drawingBufferWidth:390,drawingBufferHeight:744,
  getParameter(key){
    switch(key){
      case this.VERSION:return 'WebGL 2.0';
      case this.VENDOR:return 'Independent QA';
      case this.RENDERER:return 'offline';
      case this.SHADING_LANGUAGE_VERSION:return 'WebGL GLSL ES 3.00';
      case this.MAX_TEXTURE_SIZE:case this.MAX_CUBE_MAP_TEXTURE_SIZE:return 4096;
      case this.MAX_COMBINED_TEXTURE_IMAGE_UNITS:return 32;
      case this.MAX_TEXTURE_IMAGE_UNITS:case this.MAX_VERTEX_TEXTURE_IMAGE_UNITS:case this.MAX_VERTEX_ATTRIBS:return 16;
      case this.MAX_VARYING_VECTORS:return 30;
      case this.MAX_VERTEX_UNIFORM_VECTORS:case this.MAX_FRAGMENT_UNIFORM_VECTORS:return 256;
      case this.ALIASED_LINE_WIDTH_RANGE:return [1,1];
      case this.SCISSOR_BOX:case this.VIEWPORT:return [0,0,390,744];
      case this.COMPRESSED_TEXTURE_FORMATS:return [];
      default:return 0;
    }
  },
  getShaderPrecisionFormat:()=>({precision:23,rangeMin:127,rangeMax:127}),
  getContextAttributes:()=>({alpha:false,antialias:false,depth:true,stencil:false}),
  getSupportedExtensions:()=>[],getExtension:()=>null,isContextLost:()=>false,
  getProgramParameter(program,param){return param===35714||param===35715?true:0},
  getShaderParameter:()=>true,
  getShaderInfoLog:()=>'',getProgramInfoLog:()=>'',
  createShader(type){return {type}},
  shaderSource(shader,text){shader.text=text},
  createProgram(){return {}},
  attachShader(program,shader){program[shader.type===35633?'vert':'frag']=shader.text},
  linkProgram(program){
    if(!(program.vert&&program.frag))throw Error('missing sources');
    if(!pairs.find(p=>p.vert===program.vert&&p.frag===program.frag))pairs.push(program);
  },
};
const gl=new Proxy(c,{get(t,k){
 if(k in t)return t[k];
 if(typeof k!=='string')return;
 if(/^[A-Z0-9_]+$/.test(k)){
  if(!constants.has(k))constants.set(k,code++);return constants.get(k);
 }
 if(k.startsWith('create'))return ()=>({});
 return ()=>{};
}});
class NoLoad{load(){return new T.Texture()}}
const three={...T,TextureLoader:NoLoad};
for(const phone of [true,false]){
 const renderer=new T.WebGLRenderer({canvas:c.canvas,context:gl,antialias:!phone});
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
 renderer.shadowMap.enabled=!phone;renderer.shadowMap.type=T.PCFSoftShadowMap;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(63,.56,.065,185);
 camera.position.set(0,1.54,6);scene.add(new T.PointLight(0xffad6c,0,7));
 const level=buildWorld(three,scene,renderer),cast=createCast(three,scene),m=createMission(level.open);
 const stage=createSetpiece(three,scene,level);
 cast.update(m.state.actors,.016,level.ground,{x:0,z:6});level.update?.(.016,1);scene.updateMatrixWorld(true);
 scene.add(new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(0,0,0),new T.Vector3(0,0,1)]),new T.LineBasicMaterial({transparent:true,depthWrite:false})));
 renderer.compile(scene,camera);
 const viewScene=new T.Scene(),viewCam=new T.PerspectiveCamera(63,.56,.035,9);
 makeViewProp(three,viewScene);
 renderer.compile(viewScene,viewCam);
}
if(pairs.length<4)throw Error('No game shaders detected');
console.log(pairs.length,'distinct linked shader pairs collected');
writeFileSync(process.argv[2],JSON.stringify(pairs));
