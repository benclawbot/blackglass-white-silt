// WHITE SILT • Outcrops on the inlet. Three fitted cuts, a shared UV/index
// stream and one material. Local-only and optional, never a collision surface.
const source=file=>new URL('./assets/terrain/'+file,import.meta.url);
async function loadBuffer(url) {
  const reply=await fetch(url);
  if(!reply.ok) throw Error('Outcrop mesh unavailable: '+reply.status);
  return reply.arrayBuffer();
}
const pending=new WeakMap();
export function installScans(T,scene,world,loader=loadBuffer){
  const existing=scene.getObjectByName('Inlet • water-cut outcrops');
  if(existing)return Promise.resolve(existing);
  const task=pending.get(scene);
  if(task)return task;
  const next=buildScans(T,scene,world,loader).finally(()=>pending.delete(scene));
  pending.set(scene,next);
  return next;
}
async function buildScans(T,scene,world,loader){
  const textures=new T.TextureLoader();
  if(typeof textures.loadAsync!=='function')return null;
  const results=await Promise.allSettled([
    loader(source('bank.bin')),
    textures.loadAsync(source('bank.webp').href),
    textures.loadAsync(source('bank_n.webp').href)
  ]);
  function fail(error){
    for(const t of results.slice(1))if(t.status==='fulfilled')t.value.dispose?.();
    throw error;
  }
  const rejected=results.find(item=>item.status==='rejected');
  if(rejected)fail(rejected.reason);
  const [data,map,normalMap]=results.map(item=>item.value);
  if(!(data instanceof ArrayBuffer)||data.byteLength!==218642)fail(Error('Unexpected outcrop layout'));
  const view=new DataView(data);
  const count=view.getUint32(0,true),num=view.getUint32(4,true);
  if(count!==5001||num!==24300||8+count*34+num*2!==data.byteLength)fail(Error('Unexpected outcrop layout'));
  // Keep only the packed streams used by all three cuts. A view of the
  // download pins all three encoded position/normal sets after unpacking,
  // including when mobile gives each cut a private index for clipping.
  const uv=new T.BufferAttribute(new Uint16Array(data,8,count*2).slice(),2,true);
  const indices=new Uint16Array(data,8+count*4,num);
  // A partial or stale optional payload must not reach drawElements.
  for(const index of indices)if(index>=count)fail(Error('Invalid outcrop index'));
  const index=new T.BufferAttribute(indices.slice(),1);
  map.colorSpace=T.SRGBColorSpace;
  map.flipY=normalMap.flipY=false;map.anisotropy=normalMap.anisotropy=4;
  const mat=new T.MeshStandardMaterial({map,normalMap,normalScale:new T.Vector2(.71,.71),emissive:0x0e1013,roughness:.84});
  configureCut(mat);
  let cursor=8+count*4+num*2;
  const group=new T.Group(); group.name='Inlet • water-cut outcrops';
  for(let face=0;face<3;face++){
    const g=new T.BufferGeometry();
    const positions=new Float32Array(3*count),normals=new Int8Array(3*count),contact=new Uint8Array(count);
    for(let n=0;n<count;n++,cursor+=10){
      for(let k=0;k<3;k++){
        positions[n*3+k]=view.getInt16(cursor+2*k,true)/1600;
        normals[n*3+k]=view.getInt8(cursor+6+k);
      }
      contact[n]=view.getUint8(cursor+9);
    }
    g.setIndex(index);g.setAttribute('uv',uv);
    g.setAttribute('position',new T.BufferAttribute(positions,3));
    g.setAttribute('normal',new T.BufferAttribute(normals,3,true));
    g.setAttribute('contact',new T.BufferAttribute(contact,1,true));
    g.computeBoundingSphere();
    // Ground the overhangs in the wash's existing ambient-light field.
    // At most one stamp per 35 cm along each shelf, including side views.
    if(world.shadeOutcrop){
      const toe=new Map();
      for(let n=0;n<count;n++){
        if(contact[n]<140)continue;
        const x=positions[3*n],z=positions[3*n+2],key=Math.round(z/.35);
        if(!toe.has(key)||Math.abs(x)<Math.abs(toe.get(key)))toe.set(key,x);
      }
      for(const [key,x] of toe)world.shadeOutcrop(x,key*.35,1.13,.56);
    }
    const mesh=new T.Mesh(g,mat);mesh.name='Quarry cut '+(face+1);
    group.add(mesh);
  }
  scene.add(group);
  return group;
}

// The compile hook lives as long as the material. Keep it outside the
// decoder's scope so it cannot retain the original response or results.
function configureCut(mat){
  mat.customProgramCacheKey=()=> 'white-silt/scan-v1';
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float contact; varying float relief; varying vec3 cut;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n relief=contact;cut=position;');
    shader.fragmentShader='varying float relief; varying vec3 cut;\n'+shader.fragmentShader
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        vec3 facing=(vec4(normal,0.)*viewMatrix).xyz;
        vec3 bedrock=diffuseColor.rgb;
        float micro=dot(bedrock,vec3(.30,.55,.15));
        float height=smoothstep(.12,3.5,cut.y+.43*sin(2.5*cut.z+cut.y));
        float ice=smoothstep(.435,.86,facing.y*.73+height*.22+micro*.98);
        vec3 shale=bedrock*vec3(.625,.672,.72);
        vec3 rime=vec3(.375,.428,.496)*(.69+1.29*micro);
        diffuseColor.rgb=mix(shale,rime,ice)*mix(.42,1.,relief);
        roughnessFactor=mix(.73,.92,ice);
      `);
  };
}
