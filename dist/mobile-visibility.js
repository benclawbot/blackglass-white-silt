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
function staticIndex(T,mesh,stride){
  const geo=mesh.geometry,index=geo.index;
  const n=Math.ceil(index.count/stride);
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
  const chunks=[],crop=new T.Matrix4(),clip=new T.Matrix4(),last=new T.Matrix4(),frustum=new T.Frustum();
  // Only the permanently bolted parts. Doors, lever and rotor must keep
  // their animated transforms, timers and mutable per-instance colours.
  const fixed=new Set(['Service plinth and relay cabinet','Signal mast and cable',
    'Bent steel cable trays / louvres / pipe hangers','Insulated return, risers and flexible conduit',
    'Breaker detail','Conduit and hinge','Hoist grid and steelwork',
    'Hoist guylines, sheaves and protected ladder','Chamfered breaker enclosure']);
  const leaves=new Set(['Wind broken spruce','Drowned gorse and bracken',
    'Works / breakline spruce','Works / seam grass']);
  scene.updateMatrixWorld(true);
  scene.traverse(obj=>{
    const original=obj.parent?.name==='White Silt / the wash';
    const sector=obj.parent?.name?.startsWith('Outer works / ');
    if(obj.isInstancedMesh&&obj.parent?.parent?.name==='Wash plant • service stations'&&fixed.has(obj.name)){
      chunks.push(staticBatch(T,obj));return;
    }
    if(!original&&!sector)return;
    if(obj.isInstancedMesh&&obj.count>=30&&obj.name!=='Works / rotor'&&
       !obj.material.transparent&&(original||obj.name.startsWith('Works / '))){
      chunks.push(staticBatch(T,obj));
    }
    // The wash's 8k+ trunk triangles are a single unindexed soup.
    // Add only a compact identity index. Keep every vertex, winding and
    // colour exactly as authored, including duplicated seams.
    if(original&&obj.name==='Rime-blackened trunks'&&!obj.geometry.index){
      const size=obj.geometry.attributes.position.count;
      const order=size<65536?new Uint16Array(size):new Uint32Array(size);
      for(let i=0;i<size;i++)order[i]=i;
      obj.geometry.setIndex(new T.BufferAttribute(order,1));
      chunks.push(staticIndex(T,obj,90));
    }else if(sector&&obj.geometry?.index&&obj.name==='Works / field notes'){
      chunks.push(staticIndex(T,obj,6));
    }else if(obj.geometry?.index&&obj.name==='Wet aggregate, silt and slush'){
      // 98 cells per strip. Eight used to span unrelated opposite banks at
      // each row boundary; seven divides the row with no wraparound.
      chunks.push(staticIndex(T,obj,7*6));
    }else if(obj.geometry?.index&&obj.name==='Works / frozen aggregate'){
      // Rooms have a quad per tile. Outdoor grades have 4x4 subtiles.
      // Keep each row of each tile independent even across solid gaps.
      const dense=obj.geometry.parameters?.widthSegments>40;
      chunks.push(staticIndex(T,obj,dense?4*6:6));
    }else if(obj.geometry?.index&&leaves.has(obj.name)){
      chunks.push(staticIndex(T,obj,12)); // paired, intersecting atlas cards
    }else if(sector&&obj.geometry?.index&&obj.name.startsWith('Ground traces / ')){
      // Keep whole paper scraps (11 tris) and fragments (8 tris) together
      // instead of spanning remote clusters with a single bounding box.
      chunks.push(staticIndex(T,obj,obj.name.endsWith('/ archive')?33:24));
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
  // The optional rock cuts arrive asynchronously. Their UV and index data
  // were shared for desktop. Each phone view needs a private, mutable index
  // for each cut, otherwise clipping one cut would corrupt the other two.
  function cuts(group){
    if(group.name!=='Inlet • water-cut outcrops')return;
    group.updateWorldMatrix(true,true);
    for(const cut of group.children){
      if(!cut.isMesh||!cut.geometry.index)continue;
      cut.geometry.setIndex(cut.geometry.index.clone());
      chunks.push(staticIndex(T,cut,24*3));
    }
    last.elements[0]=NaN; // process an unchanged view on the next draw
    scene.removeEventListener('childadded',onAdded);
  }
  function onAdded({child}){cuts(child)}
  const ready=scene.getObjectByName('Inlet • water-cut outcrops');
  if(ready)cuts(ready);
  else scene.addEventListener('childadded',onAdded);
  // High's static sun bakes once, then reuses the same shadow texture.
  // Only skip camera clipping when Three can actually draw a shadow pass.
  // Check *all* visible lights, including any newly attached after start;
  // unknown or unbaked states always take the conservative path.
  let hasCaster,needsBake;
  function inspectLight(light){
    if(!light.isLight||!light.castShadow)return;
    hasCaster=true;
    const shadow=light.shadow;
    if(!shadow?.map||shadow.autoUpdate!==false||shadow.needsUpdate!==false)needsBake=true;
  }
  function shadowPass(){
    hasCaster=needsBake=false;
    scene.traverseVisible(inspectLight);
    return !hasCaster||needsBake;
  }
  scene.onBeforeRender=function(renderer,world,eye,target){
    before?.call(this,renderer,world,eye,target);
    // The shallow mirror supplies its own oblique view, not the player's.
    // Restore full geometry for other targets and actual shadow bakes.
    const mirror=target&&eye.userData?.siltReflection===target;
    if((!mirror&&(eye!==camera||target))||(renderer.shadowMap?.enabled&&shadowPass())){
      if(clipped){for(const update of chunks)update(null);clipped=false;}
      return;
    }
    clip.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse);
    if(mirror&&target.scissorTest){
      // Shrink the clip volume (not the projection sent to the GPU) to
      // exactly the padded rectangle used for this particular reflection.
      const {width:w,height:h,scissor:s}=target;
      const x=w/s.z,y=h/s.w;
      crop.set(x,0,0,x-1-2*s.x/s.z,0,y,0,y-1-2*s.y/s.w,0,0,1,0,0,0,0,1);
      clip.premultiply(crop);
    }
    if(clipped&&clip.equals(last))return;
    last.copy(clip);clipped=true;
    frustum.setFromProjectionMatrix(clip);
    for(const update of chunks)update(frustum.planes);
  };
}
