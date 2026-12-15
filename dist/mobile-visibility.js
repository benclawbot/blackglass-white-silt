// Only immutable, level-scale batches are compacted. Every candidate keeps its
// original transform, color, and relative draw order. We never cull by distance
// or sampled depth. Box tests use padded extents, facing tests use only
// immutable triangles already culled by the renderer’s FrontSide mode.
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

// Build a few exact world-space occlusion cones from the immutable,
// axis-aligned masonry boxes only. Each cone is the projection of ONE
// solid face, inset at all edges. No joining neighbouring walls, no depth
// sampling, no pixel estimates. An expanded candidate must be *entirely*
// behind that face and between all four rays or we still submit it.
function solidWalls(T,mesh){
  const geo=mesh.geometry;
  if(geo.type!=='BoxGeometry'||geo.index?.count!==36||geo.drawRange.start!==0||geo.drawRange.count<36)return null;
  const m=new T.Matrix4(),all=gatherBounds(T,mesh);
  // A single draw can contain both canted panels and solid square
  // walls. Never use the empty space in a rotated panel's bounding box
  // as a blocker. An excluded blocker remains a regular visible instance.
  let length=0;
  for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,m);m.premultiply(mesh.matrixWorld);
    const e=m.elements;
    if(e[1]||e[2]||e[4]||e[6]||e[8]||e[9]||!(e[0]>0&&e[5]>0&&e[10]>0))continue;
    const k=i*6;
    // A very thin slab has no interior after applying the inset.
    if(all[k+3]-all[k]<=4*PAD||all[k+4]-all[k+1]<=4*PAD||all[k+5]-all[k+2]<=4*PAD)continue;
    if(length!==k)all.copyWithin(length,k,k+6);
    length+=6;
  }
  if(!length)return null;
  const walls=all.subarray(0,length);
  // gatherBounds expanded by PAD. Shrink past the original edges.
  for(let i=0;i<walls.length;i++)walls[i]+=i%6<3?2*PAD:-2*PAD;
  const cap=8,cones=Array.from({length:cap},()=>({}));
  let count=0;
  // Retain the eight strongest faces by apparent area. The ranking is
  // a cost bound only; every retained face is still tested analytically.
  // z is the depth axis (0 or 2), x the remaining horizontal axis.
  function add(i,z,origin,horizontal,vertical){
    const x=2-z,a=walls[i+z]-origin,b=origin-walls[i+z+3];
    const d=Math.max(a,b);
    if(d<.32)return;
    const left=walls[i+x]-horizontal,right=walls[i+x+3]-horizontal;
    const bottom=walls[i+1]-vertical,top=walls[i+4]-vertical;
    if(left>=right||bottom>=top)return;
    const dx=(left+right)*.5,dy=(bottom+top)*.5;
    const r2=d*d+dx*dx+dy*dy;
    const weight=(right-left)*(top-bottom)*d/(r2*Math.sqrt(r2));
    if(count===cap&&weight<=cones[count-1].weight)return;
    let n=Math.min(count,cap-1);
    const c=cones[n];
    while(n>0&&cones[n-1].weight<weight){cones[n]=cones[n-1];n--}
    cones[n]=c;count=Math.min(count+1,cap);
    c.weight=weight;c.near=z+(a>0?0:3);c.far=z+(a>0?3:0);c.sign=a>0?1:-1;
    c.x=x;c.origin=origin;c.d=d;c.h=horizontal;c.v=vertical;
    c.left=left/d;c.right=right/d;c.top=top/d;c.bottom=bottom/d;
  }
  function project(eye,planes){
    count=0;
    const p=eye.matrixWorld.elements,n=planes[5],v=n.normal;
    for(let i=0;i<walls.length;i+=6){
      // Three plane 5 is the WebGL near plane. Two pads cover the
      // diagonal from the inset corner to the physical wall corner.
      if(v.x*walls[i+(v.x>0?0:3)]+v.y*walls[i+(v.y>0?1:4)]+v.z*walls[i+(v.z>0?2:5)]+n.constant<2*PAD
        || !inView(walls,i,planes))continue;
      add(i,2,p[14],p[12],p[13]);
      add(i,0,p[12],p[14],p[13]);
    }
    return count>0;
  }
  // For each edge, use whichever endpoint makes the visible opening
  // narrowest. Testing just the centre or just the front can cut roofs
  // and long beams when walking round a corner.
  function behind(b,j){
    for(let i=0;i<count;i++){
      const c=cones[i],near=(b[j+c.near]-c.origin)*c.sign;
      if(near<=c.d+PAD)continue;
      const far=(b[j+c.far]-c.origin)*c.sign;
      if(b[j+c.x]-c.h>c.left*(c.left>0?far:near)&&
         b[j+c.x+3]-c.h<c.right*(c.right>0?near:far)&&
         b[j+1]-c.v>c.bottom*(c.bottom>0?far:near)&&
         b[j+4]-c.v<c.top*(c.top>0?near:far))return true;
    }
    return false;
  }
  function active(eye){
    const mat=mesh.material;
    return mesh.parent?.visible&&mesh.visible&&mesh.layers.test(eye.layers)&&
      eye.isPerspectiveCamera&&mat.isMeshStandardMaterial&&mat.visible&&!mat.transparent&&
      mat.depthWrite&&mat.colorWrite&&!mat.alphaTest&&!mat.alphaHash&&!mat.displacementMap&&!mat.wireframe&&
      mat.side===T.FrontSide&&!mat.clippingPlanes&&!mat.polygonOffset;
  }
  return {active,project,behind};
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
  return (planes,hidden)=>{
    let count=0,first=n,end=0;
    for(let i=0;i<n;i++){
      if(planes&&(!inView(bounds,i*6,planes)||hidden?.(bounds,i*6)))continue;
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

// Front-only terrain and inlets: precompute the exact geometric planes,
// not interpolated lighting normals. A plane known to face away throughout
// a small sphere remains so on a fast pan. Keep all possible silhouettes.
// Each strip fits in a bit mask. Never applied to mirrors or shadow bakes.
function oneSided(T,mesh,src,stride){
  if(stride>31*3||mesh.matrixWorld.determinant()<=0)return null;
  const n=src.length/3,groups=Math.ceil(src.length/stride);
  const p=mesh.geometry.attributes.position;
  const normals=new Float32Array(n*4),off=new Uint32Array(groups);
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),last=new T.Vector3(Infinity,0,0);
  function fetch(out,k){return out.fromBufferAttribute(p,src[k]).applyMatrix4(mesh.matrixWorld)}
  for(let i=0;i<n;i++){
    fetch(a,i*3);
    fetch(b,i*3+1).sub(a).cross(fetch(c,i*3+2).sub(a)).normalize();
    b.toArray(normals,4*i);
    normals[i*4+3]=-b.dot(a);
  }
  const safe=.42;
  return eye=>{
    const mat=mesh.material;
    if(!eye?.isPerspectiveCamera||mat.side!==T.FrontSide||mat.wireframe||mat.displacementMap)return null;
    const e=eye.matrixWorld.elements;
    const x=e[12],y=e[13],z=e[14];
    if(a.set(x,y,z).distanceToSquared(last)<=safe*safe)return off;
    last.copy(a);
    for(let i=0,j=0;i<groups;i++){
      let bits=0;
      for(let k=0;k<stride/3&&j<n*4;k++,j+=4){
        if(x*normals[j]+y*normals[j+1]+z*normals[j+2]+normals[j+3]<-safe-PAD)bits|=1<<k;
      }
      off[i]=bits;
    }
    return off;
  };
}

// Terrain already has row-major triangles. Keep them in their existing
// relative order; skip contiguous strips only if the entire strip misses.
// Vertex data and all game-space height/collision functions are untouched.
function staticIndex(T,mesh,stride,reject=false){
  const geo=mesh.geometry,index=geo.index;
  const n=Math.ceil(index.count/stride);
  const src=index.array.slice(), points=geo.attributes.position;
  const bounds=new Float32Array(n*6), slots=new Uint32Array(n);
  const faces=reject?oneSided(T,mesh,src,stride):null;
  const masks=faces?new Uint32Array(n):null;
  const offsets=faces?new Uint32Array(n):null;
  const box=new T.Box3(),v=new T.Vector3();
  for(let i=0;i<n;i++){
    slots[i]=i;if(offsets)offsets[i]=i*stride;
    box.makeEmpty();
    for(let j=i*stride;j<Math.min((i+1)*stride,index.count);j++){
      box.expandByPoint(v.fromBufferAttribute(points,src[j]));
    }
    box.applyMatrix4(mesh.matrixWorld).expandByScalar(PAD);
    box.min.toArray(bounds,i*6);box.max.toArray(bounds,i*6+3);
  }
  if(!geo.boundingSphere)geo.computeBoundingSphere();
  index.setUsage(T.DynamicDrawUsage);
  // A mirror may replace many short, masked strips with fewer, longer
  // ones and overwrite stale index slots. Trust only the last live prefix.
  let live=n;
  return (planes,hidden,eye)=>{
    let count=0,first=index.count,end=0,write=0;
    const back=faces?.(eye);
    for(let i=0;i<n;i++){
      if(planes&&(!inView(bounds,i*6,planes)||hidden?.(bounds,i*6)))continue;
      const offset=i*stride, length=Math.min(stride,index.count-offset);
      const mask=back?back[i]:0;
      if(mask&&mask===(1<<(length/3))-1)continue;
      const moved=slots[count]!==i || (faces&&(count>=live||offsets[count]!==write||masks[count]!==mask));
      if(moved){
        slots[count]=i;
        if(faces){offsets[count]=write;masks[count]=mask;}
        first=Math.min(first,write);
        if(!mask){
          for(let j=0;j<length;j++)index.array[write++]=src[offset+j];
        }else for(let j=0;j<length;j+=3){
          if(mask&(1<<(j/3)))continue;
          index.array[write++]=src[offset+j];
          index.array[write++]=src[offset+j+1];
          index.array[write++]=src[offset+j+2];
        }
        end=write;
      }else{
        write+=length;
        for(let m=mask;m;m&=m-1)write-=3;
      }
      count++;
    }
    live=count;
    geo.setDrawRange(0,write);
    if(end>first)dirty(index,first,end);
  };
}

export function installMobileVisibility(T,scene,camera){
  let walls,occluding=false,reflected=false;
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
    if(obj.isInstancedMesh&&((sector&&obj.name==='Works / slab')||(original&&obj.name==='Wash / fixed masonry'))){
      walls=solidWalls(T,obj);
      const update=staticBatch(T,obj);
      chunks.push(planes=>update(planes));
      return;
    }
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
      chunks.push(staticIndex(T,obj,7*6,true));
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
      chunks.push(staticIndex(T,cut,24*3,true));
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
    const mirror=!!target&&eye.userData?.siltReflection===target;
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
    const use=!!(walls&&!mirror&&walls.active(eye));
    if(clipped&&clip.equals(last)&&use===occluding&&mirror===reflected)return;
    occluding=use;reflected=mirror;
    last.copy(clip);clipped=true;
    frustum.setFromProjectionMatrix(clip);
    const hidden=use&&walls.project(eye,frustum.planes)?walls.behind:null;
    for(const update of chunks)update(frustum.planes,hidden,mirror?null:eye);
  };
}
