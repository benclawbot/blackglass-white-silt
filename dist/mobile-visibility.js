// Only immutable, level-scale batches are compacted. Every candidate keeps its
// original transform, color, and relative draw order. We never cull by distance
// or sampled depth; a detail is omitted only when its entire expanded world
// bounding box is outside a camera plane.
const PAD=.09;

function gatherBounds(T,mesh){
  const geo=mesh.geometry;
  if(!geo.boundingBox)geo.computeBoundingBox();
  const local=new T.Matrix4(),world=new T.Matrix4(),box=new T.Box3();
  const bounds=new Float32Array(mesh.count*6);
  for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,local);world.multiplyMatrices(mesh.matrixWorld,local);
    box.copy(geo.boundingBox).applyMatrix4(world).expandByScalar(PAD);
    box.min.toArray(bounds,i*6);box.max.toArray(bounds,i*6+3);
  }
  return bounds;
}

function inView(b,j,planes){
  for(let i=0;i<6;i++){
    const plane=planes[i],n=plane.normal;
    if(n.x*b[j+(n.x>0?3:0)]+n.y*b[j+(n.y>0?4:1)]+n.z*b[j+(n.z>0?5:2)]+plane.constant<0)return false;
  }
  return true;
}

function dirty(a,from,to){
  for(const r of a.updateRanges){
    from=Math.min(from,r.start);
    to=Math.max(to,r.start+r.count);
  }
  a.clearUpdateRanges();
  a.addUpdateRange(from,to-from);
  a.needsUpdate=true;
}

function staticBatch(T,mesh){
  const n=mesh.count, bounds=gatherBounds(T,mesh);
  const slots=new Uint32Array(n);
  for(let i=0;i<n;i++)slots[i]=i;
  const data=[mesh.instanceMatrix,mesh.instanceColor].filter(Boolean).map(a=>{
    a.setUsage(T.DynamicDrawUsage);
    return {a,source:a.array.slice()};
  });
  // Keep the complete bounding sphere for Three's separate per-object test.
  if(!mesh.boundingSphere)mesh.computeBoundingSphere();
  return planes=>{
    let count=0,first=n,end=0;
    for(let i=0;i<n;i++){
      if(planes&&!inView(bounds,i*6,planes))continue;
      if(slots[count]!==i){
        first=Math.min(first,count);end=count+1;
        slots[count]=i;
        for(let f=0;f<data.length;f++){
          const {a,source}=data[f],w=a.itemSize,write=w*count,read=w*i;
          for(let j=0;j<w;j++)a.array[write+j]=source[read+j];
        }
      }
      count++;
    }
    mesh.count=count;
    if(first===n)return;
    for(const {a} of data){
      // A previous main draw may have skipped this whole mesh. Keep any
      // still-pending region when the next camera asks for more instances.
      dirty(a,first*a.itemSize,end*a.itemSize);
    }
  };
}

// Terrain already has row-major triangles. Keep them in their existing
// relative order; skip contiguous strips only if the entire strip misses.
// Vertex data and all game-space height/collision functions are untouched.
function staticFloor(T,mesh){
  const geo=mesh.geometry,index=geo.index;
  const stride=16*6, n=Math.ceil(index.count/stride);
  const src=index.array.slice(), points=geo.attributes.position;
  const bounds=new Float32Array(n*6), slots=new Uint32Array(n);
  const box=new T.Box3(),v=new T.Vector3();
  for(let i=0;i<n;i++){
    slots[i]=i;
    box.makeEmpty();
    for(let j=i*stride;j<Math.min((i+1)*stride,index.count);j++){
      box.expandByPoint(v.fromBufferAttribute(points,src[j]));
    }
    box.applyMatrix4(mesh.matrixWorld).expandByScalar(PAD);
    box.min.toArray(bounds,i*6);box.max.toArray(bounds,i*6+3);
  }
  if(!geo.boundingSphere)geo.computeBoundingSphere();
  index.setUsage(T.DynamicDrawUsage);
  return planes=>{
    let count=0,first=index.count,end=0,write=0;
    for(let i=0;i<n;i++){
      if(planes&&!inView(bounds,i*6,planes))continue;
      const offset=i*stride, length=Math.min(stride,index.count-offset);
      if(slots[count]!==i){
        slots[count]=i;
        first=Math.min(first,write);end=write+length;
        for(let j=0;j<length;j++)index.array[write+j]=src[offset+j];
      }
      write+=length;count++;
    }
    geo.setDrawRange(0,write);
    if(end>first)dirty(index,first,end);
  };
}

export function installMobileVisibility(T,scene,camera){
  const chunks=[],clip=new T.Matrix4(),last=new T.Matrix4(),frustum=new T.Frustum();
  scene.updateMatrixWorld(true);
  scene.traverse(obj=>{
    const original=obj.parent?.name==='White Silt / the wash';
    const sector=obj.parent?.name?.startsWith('Outer works / ');
    if(!original&&!sector)return;
    if(obj.isInstancedMesh&&obj.count>=30&&obj.name!=='Works / rotor'&&
       !obj.material.transparent&&(original||obj.name.startsWith('Works / '))){
      chunks.push(staticBatch(T,obj));
    }
    if(obj.geometry?.index&&(obj.name==='Wet aggregate, silt and slush'||obj.name==='Works / frozen aggregate')){
      chunks.push(staticFloor(T,obj));
    }
    // Both distant sky shaders explicitly write clip.xyww. Draw them at
    // clear depth after the opaque world so covered sky samples can fail
    // early Z, but before transparent weather, wet ground, and glow sprites.
    if(obj.isMesh&&obj.material.isShaderMaterial&&!obj.material.transparent&&
       obj.renderOrder===-100&&!obj.material.depthWrite&&obj.material.vertexShader.includes('.xyww')){
      obj.material.depthTest=true;
      obj.material.depthFunc=T.LessEqualDepth;
      obj.renderOrder=100;
    }
  });
  const before=scene.onBeforeRender;
  let clipped=false;
  scene.onBeforeRender=function(renderer,world,eye,target){
    before?.call(this,renderer,world,eye,target);
    // A puddle sees a different view. Shadow casters outside the player's
    // view can affect it too, so these passes keep their complete geometry.
    if(eye!==camera||target||renderer.shadowMap?.enabled){
      if(clipped){for(const update of chunks)update(null);clipped=false;}
      return;
    }
    clip.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse);
    if(clipped&&clip.equals(last))return;
    last.copy(clip);clipped=true;
    frustum.setFromProjectionMatrix(clip);
    for(const update of chunks)update(frustum.planes);
  };
}
