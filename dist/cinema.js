// WHITE SILT — Air in the wash. World-space lighting; no screen overlays here.
import quarryRadiance from './assets/terrain/quarry-radiance.js';
// This module shares the existing scene depth buffer (including skinned and instanced
// props). The two transparent batches never write depth or cover the separate hand pass.

// An octahedral reflection probe captured in this wash. Prefiltering once
// offline avoids an HDR framebuffer or PMREM conversion during startup. The
// overcast probe peaks at 1.465 in linear light; normalize it by 1.5 and
// restore the scale in the shader. No float texture extension required.
function reflectionProbe(T){
  const rgb=atob(quarryRadiance), levels=[];
  for(let n=64,i=0;n>=1;n>>=1){
    const data=new Uint8Array(n*n*4);
    for(let j=0;j<data.length;j+=4){
      data[j]=rgb.charCodeAt(i++);
      data[j+1]=rgb.charCodeAt(i++);
      data[j+2]=rgb.charCodeAt(i++);
      data[j+3]=255;
    }
    levels.push({data,width:n,height:n});
  }
  const t=new T.DataTexture(levels[0].data,64,64,T.RGBAFormat,T.UnsignedByteType);
  t.name='Quarry • overcast reflection, GGX';
  t.mipmaps=levels;t.generateMipmaps=false;t.magFilter=T.LinearFilter;
  t.minFilter=T.LinearMipmapLinearFilter;
  t.needsUpdate=true;
  return t;
}

// One optional fixed frustum covers the entire route. Only static surfaces
// cast into it; doors and people never leave a cached silhouette. Keep the
// animated sole and projected contact terms running on every preset.
function washSun(T,renderer,root,key,axis){
  const base=renderer?.toneMappingExposure||1.05;
  let shadowSize=0;
  function invalidate(){
    if(shadowSize)key.shadow.needsUpdate=true;
  }
  function setQuality({shadowSize:requested,exposure}={}){
    if(Number.isFinite(exposure)&&renderer)
      renderer.toneMappingExposure=base*Math.max(.7,Math.min(1.35,exposure));
    if(requested!==undefined && key && renderer?.shadowMap){
      const size=requested>=1024 && (renderer.capabilities?.maxTextureSize??1024)>=1024?1024:0;
      if(size!==shadowSize){
        const s=key.shadow;
        s.map?.dispose();s.map=null;
        shadowSize=size;
        key.castShadow=!!size;
        if(size){
          Object.assign(s.camera,{left:-32,right:32,top:37,bottom:-37,near:.2,far:158});
          s.camera.updateProjectionMatrix();
          s.mapSize.set(size,size);
          s.autoUpdate=false;s.needsUpdate=true;
          s.normalBias=.078;s.bias=-.00028;s.intensity=.66;
        }
      }
      renderer.shadowMap.enabled=!!size;
      renderer.shadowMap.type=T.PCFSoftShadowMap;
    }
    return {shadowSize,exposure:renderer?.toneMappingExposure??base};
  }
  if(key){
    root.add(key.target);
    key.target.position.set(0,1.4,-32);
    key.position.copy(key.target.position).addScaledVector(axis,76);
  }
  return {invalidate,setQuality};
}

// Local light probes. Rasterize only the static scenery into 20 cm cells:
// no framebuffer, shadow cameras, per-frame ray tests, or view-dependent SSAO.
// The short axis is parcelled into 16 by 2 slices in one WebGL2 RG8 texture.
function bakeWashProbes(T, wash, plant, lamps, bay) {
  const W=80, H=32, D=480, plane=W*D, size=plane*H;
  const solids=new Uint8Array(size);
  const a=new T.Vector3(), b=a.clone(), c=a.clone();
  const local=new T.Matrix4(), matrix=new T.Matrix4(), v=new T.Vector3();
  const bounds=new T.Box3(),centre=new T.Vector3(),half=new T.Vector3(),point=new T.Vector3();
  // In the actual wash this visits more than 100k faces. Stream XYZ
  // triples straight out of one reusable per-mesh Float32 staging array.
  // Keep its rounding before both bakes (even on the packed path).
  function stamp(verts,i,j,k,road) {
    const ax=verts[i],ay=verts[i+1],az=verts[i+2];
    const bx=verts[j],by=verts[j+1],bz=verts[j+2];
    const cx=verts[k],cy=verts[k+1],cz=verts[k+2];
    if(Math.min(ax,bx,cx)>=W||Math.max(ax,bx,cx)<0||
       Math.min(ay,by,cy)>=H||Math.max(ay,by,cy)<0||
       Math.min(az,bz,cz)>=D||Math.max(az,bz,cz)<0)return;
    if(!road)bay.stamp(a.set(ax,ay,az),b.set(bx,by,bz),c.set(cx,cy,cz));
    let dx=bx-ax,dy=by-ay,dz=bz-az;
    let gx=cx-ax,gy=cy-ay,gz=cz-az;
    const ux=dy*gz-dz*gy,uy=dz*gx-dx*gz,uz=dx*gy-dy*gx;
    const area2=ux*ux+uy*uy+uz*uz;
    const m2=Math.max(dx*dx+dy*dy+dz*dz,gx*gx+gy*gy+gz*gz);
    if(area2<.044*m2 || m2<.3)return;
    // Barycentric scan lines, spaced no more than 3/4 cell. Thin cable
    // runs below the voxel resolution must not turn into opaque walls.
    const n=Math.ceil(Math.sqrt(m2)*1.42),q=1/n;
    dx*=q;dy*=q;dz*=q;gx*=q;gy*=q;gz*=q;
    for(let t=0;t<=n;t++){
      let x=ax+dx*t,y=ay+dy*t,z=az+dz*t;
      for(let s=t;s<=n;s++,x+=gx,y+=gy,z+=gz){
        if(x>=0 && x<W && y>=0 && y<H && z>=0 && z<D)
          solids[(x|0)+(z|0)*W+(y|0)*plane]=1;
      }
    }
  }
  function raster(o) {
    if(!(o.material?.isMeshStandardMaterial || o.name==='Rime-blackened trunks') || o.material.transparent ||
       /^(West gate|East gate|Six-vane impeller|Porcelain switch grip)/.test(o.name))return;
    const pos=o.geometry.attributes.position, idx=o.geometry.index?.array;
    const road=o.name==='Wet aggregate, silt and slush';
    const packed=pos.array instanceof Float32Array&&pos.itemSize===3&&!pos.isInterleavedBufferAttribute;
    const verts=new Float32Array(pos.count*3);
    if(o.isInstancedMesh){
      bounds.setFromBufferAttribute(pos);
      bounds.getCenter(centre);bounds.getSize(half).multiplyScalar(.5);
    }
    for(let j=0;j<(o.isInstancedMesh?o.count:1);j++) {
      if(o.isInstancedMesh){o.getMatrixAt(j,local);matrix.multiplyMatrices(o.matrixWorld,local)}
      else matrix.copy(o.matrixWorld);
      const e=matrix.elements;
      const affine=e[3]===0&&e[7]===0&&e[11]===0&&e[15]===1;
      // A transformed box can miss the entire 16 × 6.4 × 96 m field.
      // Project each half-axis, plus 1 mm for the staging array rounding.
      // Rotations, negative scales and non-uniform scale all remain valid.
      if(affine&&o.isInstancedMesh){
        point.copy(centre).applyMatrix4(matrix);
        if(Math.abs(point.x)>8.001+Math.abs(e[0])*half.x+Math.abs(e[4])*half.y+Math.abs(e[8])*half.z||
           Math.abs(point.y-1.2)>3.201+Math.abs(e[1])*half.x+Math.abs(e[5])*half.y+Math.abs(e[9])*half.z||
           Math.abs(point.z+32)>48.001+Math.abs(e[2])*half.x+Math.abs(e[6])*half.y+Math.abs(e[10])*half.z)continue;
      }
      if(affine&&packed){
        const points=pos.array;
        for(let k=0;k<verts.length;k+=3){
          const x=points[k],y=points[k+1],z=points[k+2];
          verts[k]=(e[0]*x+e[4]*y+e[8]*z+e[12]+8)*5;
          verts[k+1]=(e[1]*x+e[5]*y+e[9]*z+e[13]+2)*5;
          verts[k+2]=(e[2]*x+e[6]*y+e[10]*z+e[14]+80)*5;
        }
      }else for(let k=0;k<pos.count;k++){
        v.fromBufferAttribute(pos,k).applyMatrix4(matrix);
        v.set((v.x+8)*5,(v.y+2)*5,(v.z+80)*5).toArray(verts,3*k);
      }
      if(idx)for(let i=0;i<idx.length;i+=3)stamp(verts,3*idx[i],3*idx[i+1],3*idx[i+2],road);
      else for(let i=0;i<verts.length;i+=9)stamp(verts,i,i+3,i+6,road);
    }
  }
  for(const root of [wash,plant])if(root){root.updateWorldMatrix(true,true);root.traverse(raster)}
  const probes=new Uint8Array(2*size);
  // Coverage near the normal-offset sample gives a local ambient term. A
  // weighted box tent gives twice as much weight to the nearest occluders.
  const cavity=new Uint8Array(size);
  for(let i=plane+W+1;i<size-plane-W-1;i++)if(solids[i] && i%W>0 && i%W<W-1 && i%plane>=W && i%plane<plane-W) {
    for(let dy=-1;dy<=1;dy++)for(let dz=-1;dz<=1;dz++){
      const p=i+dy*plane+dz*W, w=(dy===0?2:1)*(dz===0?2:1);
      cavity[p-1]+=w; cavity[p]+=2*w; cavity[p+1]+=w;
    }
  }
  // Visibility from the actual filament, not an orange decal on the ground.
  // Sources have disjoint ranges. Ignore the mounting cage at the first step.
  // Store visibility directly in green. No 1.2 MB staging image and
  // no second full-size copy when interleaving it with cavity.
  const row=(y,z)=>2*((y%16)*W+(z+(y>=16?D:0))*W*16);
  for(const lamp of lamps) {
    const lx=(lamp.x+8)*5, ly=(lamp.y+2)*5, lz=(lamp.z+80)*5;
    if(lamp.w<=.01)continue;
    for(let z=Math.max(0,Math.floor(lz)-25);z<Math.min(D,lz+25);z++)
    for(let y=0;y<H;y++)for(let x=Math.max(0,Math.floor(lx)-25);x<Math.min(W,lx+25);x++){
      const dx=x+.5-lx,dy=y+.5-ly,dz=z+.5-lz;
      const rr=dx*dx+dy*dy+dz*dz;
      if(rr>625||rr<10)continue;
      const n=Math.sqrt(rr), u=dx/n,v=dy/n,w=dz/n;
      for(let s=1.90;s<n-.54;s+=.86) {
        if(solids[((lx+u*s)|0)+((lz+w*s)|0)*W+((ly+v*s)|0)*plane]){
          probes[row(y,z)+2*x+1]=255;break;
        }
      }
    }
  }
  for(let y=0;y<H;y++)for(let z=0;z<D;z++) {
    let p=row(y,z);
    let i=y*plane+z*W;
    for(let x=0;x<W;x++,i++,p+=2){
      probes[p]=Math.min(255,8*cavity[i]);
    }
  }
  const tex=new T.DataTexture(probes,W*16,D*2,T.RGFormat);
  tex.minFilter=tex.magFilter=T.LinearFilter;tex.generateMipmaps=false;tex.needsUpdate=true;
  return tex;
}

// The four emitters in the motor room overlap. Bake four independent
// visibility terms at 10 cm resolution, not another scene pass or camera.
// XZ slices occupy 8 columns by 5 rows in one 512×400 RGBA8 atlas.
function bayVisibility(T, heat, ceiling, floor) {
  const width=64, span=80, height=40, plane=width*span;
  const solid=new Uint8Array(plane*height);
  const vis=new Uint8Array(plane*height*4);
  // Input triangle vertices are already in the 20 cm wash grid.
  // Ignore thin grille wires; their visible shadows are below our resolution.
  function stamp(a,b,c) {
    if(!ceiling||Math.max(a.x,b.x,c.x)<40 || Math.min(a.x,b.x,c.x)>72 ||
       Math.max(a.z,b.z,c.z)<180 || Math.min(a.z,b.z,c.z)>220)return;
    const x=2*a.x-80, z=2*a.z-360, y=2*a.y-16-10*floor;
    const bx=2*(b.x-a.x),by=2*(b.y-a.y),bz=2*(b.z-a.z);
    const cx=2*(c.x-a.x),cy=2*(c.y-a.y),cz=2*(c.z-a.z);
    const sx=by*cz-bz*cy, sy=bz*cx-bx*cz, sz=bx*cy-by*cx;
    const extent=Math.max(bx*bx+by*by+bz*bz,cx*cx+cy*cy+cz*cz);
    if(extent<.4||sx*sx+sy*sy+sz*sz<.27*extent)return;
    const steps=Math.ceil(Math.sqrt(extent)*1.38);
    for(let i=0;i<=steps;i++){
      let u=x+bx*i/steps,v=y+by*i/steps,w=z+bz*i/steps;
      for(let j=i;j<=steps;j++,u+=cx/steps,v+=cy/steps,w+=cz/steps){
        if(u>=0&&u<width&&v>=0&&v<height&&w>=0&&w<span)
          solid[(u|0)+(w|0)*width+(v|0)*plane]=1;
      }
    }
  }
  function source(x,y,z,channel,range) {
    const fx=x*10,fy=(y-floor+.4)*10,fz=(z+44)*10;
    for(let v=0;v<height;v++)for(let w=0;w<span;w++){
      let o=channel+4*((v%8)*width+(w+Math.floor(v/8)*span)*width*8);
      const dy=v+.5-fy,dz=w+.5-fz,dd=dy*dy+dz*dz;
      if(dd>range*range)continue;
      for(let u=0;u<width;u++,o+=4){
        const dx=u+.5-fx,rr=dd+dx*dx;
        if(rr>range*range || rr<14)continue;
        const n=Math.sqrt(rr), ax=dx/n,ay=dy/n,az=dz/n;
        for(let i=2.5;i<n-1.03;i+=.91) {
          if(solid[((fx+ax*i)|0)+((fz+az*i)|0)*width+((fy+ay*i)|0)*plane]){
            vis[o]=255; break;
          }
        }
      }
    }
  }
  function bake() {
    if(ceiling) {
      source(heat.x,heat.y,heat.z,0,56);
      source(ceiling.x,ceiling.y,ceiling.z,1,39);
      source(3.6,floor+2.73,-42,2,40);
      source(3.6,floor+2.73,-38,3,40);
    }
    const t=new T.DataTexture(vis,width*8,span*5,T.RGBAFormat);
    t.minFilter=t.magFilter=T.LinearFilter;
    t.generateMipmaps=false;t.needsUpdate=true;
    return t;
  }
  return {stamp,bake};
}

// The real-camera pass and the separate close-up pass share the same
// irradiance, filament visibility and ambient field. All quantities here
// are in world metres and linear light, before tone mapping.
const lightPrelude=`
  uniform float wsBayFloor;
  uniform sampler2D wsRadiance;
  uniform float wsProbeEnabled;
  uniform vec3 wsKeyAxis;
  vec3 wsEnvironment(vec3 direction,float rough){
    vec3 n=direction/dot(abs(direction),vec3(1.));
    vec2 uv=n.xz;
    if(n.y<0.)uv=(1.-abs(uv.yx))*mix(vec2(-1.),vec2(1.),step(vec2(0.),uv));
    return 1.5*textureLod(wsRadiance,.5+.5*uv,rough*4.).rgb;
  }
  uniform vec3 wsPilot;
  uniform sampler2D wsCineProbes;
  uniform vec4 wsCineLamp[6];
  float wsRoof(vec3 p) {
    return smoothstep(1.48,3.72,p.x)*(1.-smoothstep(5.84,6.32,p.x))*
           (1.-smoothstep(2.82,3.37,abs(p.z+40.)))*(1.-smoothstep(wsBayFloor+2.99,wsBayFloor+3.17,p.y));
  }
  vec4 wsNearest(vec3 p) {
    int id=p.z>-9.?0:(p.z>-19.5?1:(p.z>-32.5?2:(p.z>-47.?3:(p.z>-59.5?4:5))));
    return wsCineLamp[id];
  }
  vec3 wsIntensity(float power, float d2) {
    float rim=max(0.,1.-d2/20.25);
    return vec3(1.,.414,.136)*power*rim*rim/(.37+d2);
  }
  float wsCone(float y,float blocked) {
    return (.26+.74*smoothstep(-.62,.31,y))*(1.-.82*blocked);
  }
  #ifdef WS_GROUND
    // A soft upright proxy interrupts the filament-to-road line. This is
    // additional to the two short sole prints: only direct lamp spill is
    // blocked. No new shadow map or per-light draw calls on a touch device.
    uniform vec4 wsCineCasters[3];
    float wsShadow(vec3 p,vec3 L){
      float invPlan=1./max(.001,dot(L.xz,L.xz));
      float block=0.;
      for(int i=0;i<3;++i) {
        vec4 body=wsCineCasters[i];
        if(body.w==0.) break;
        vec3 rel=body.xyz-p;
        float f=clamp(dot(rel.xz,L.xz)*invPlan,0.,1.);
        float h=f*L.y-rel.y;
        float extent=smoothstep(-.08,.15,h)*(1.-smoothstep(body.w-.14,body.w+.07,h));
        float size=.162+.106*smoothstep(.38,1.,h), blur=.052+.211*f;
        vec2 d=rel.xz-L.xz*f;
        float radius=size+blur;
        block=max(block,extent*(1.-smoothstep(.015,radius*radius,dot(d,d))));
      }
      return 1.-.88*block;
    }
  #endif
  // Project the reflection cone onto a finite luminous rectangle. Only
  // the fraction of the cone filled by the opening contributes. The result
  // shifts with the viewer and breaks up with the surface's real normal.
  float wsAperture(vec3 delta,vec3 ray,vec2 halfSize,float rough){
    float facing=max(0.,ray.z);
    vec2 miss=abs(delta.xy*facing-ray.xy*delta.z);
    float spread=(.063+.67*rough*rough)*max(.0,delta.z);
    vec2 area=facing*halfSize;
    vec2 radius=area+spread+.03;
    vec2 p=miss/radius;
    float q=max(0.,1.-dot(p,p)*.47);
    return q*q*(area.x*area.y)/(radius.x*radius.y)*smoothstep(.05,.58,delta.z);
  }
  uniform sampler2D wsBayMap;
  vec4 wsBaySlice(vec2 point,float h){
    vec2 origin=vec2(mod(h,8.)*64.,floor(h*.125)*80.);
    return texture2D(wsBayMap,(origin+point)/vec2(512.,400.));
  }
  vec4 wsBayShadow(vec3 p) {
    vec3 q=(p+vec3(0.,.4-wsBayFloor,44.))*10.;
    vec2 xz=clamp(q.xz,vec2(.5),vec2(63.5,79.5));
    float h=clamp(q.y-.5,0.,38.999);
    return mix(wsBaySlice(xz,floor(h)),wsBaySlice(xz,floor(h)+1.),fract(h));
  }
  // Both strips occupy the same rail. Evaluate their diffuse lobes
  // together; the normal maps and the sky BRDF provide the high-frequency
  // highlights. Keep the shafts independent across the central switch.
  vec3 wsTubeLight(vec3 p,vec3 n,vec3 albedo,vec4 shade) {
    vec3 d=vec3(3.6,wsBayFloor+2.84,-40.)-p;
    d.x-=clamp(d.x,-.74,.74);
    vec2 z=d.z+vec2(-2.,2.);
    vec2 q=dot(d.xy,d.xy)+z*z;
    vec2 nl=max(vec2(0.),(dot(d.xy,n.xy)+z*n.z)*inversesqrt(max(vec2(.01),q)));
    vec2 rim=max(vec2(0.),1.-q/19.);
    vec2 intensity=rim*rim*(.98-.79*shade.ba)*(nl+.079)/(q+.66);
    vec3 light=vec3(1.85,4.37,6.3)*intensity.x+vec3(1.17,1.86,2.49)*intensity.y;
    return light*(albedo+.006)*smoothstep(-.13,.45,d.y);
  }
  vec2 wsProbeSlice(vec2 point,float h){
    vec2 origin=vec2(mod(h,16.)*80.,floor(h*.0625)*480.);
    return texture2D(wsCineProbes,(origin+point)/vec2(1280.,960.)).rg;
  }
  vec2 wsProbe(vec3 p){
    vec3 q=(p+vec3(8.,2.,80.))*5.;
    vec2 xz=clamp(q.xz,vec2(.5),vec2(79.5,479.5));
    float h=clamp(q.y-.5,0.,30.999);
    float edge=smoothstep(.0,3.,min(min(q.x,80.-q.x),min(32.-q.y,min(q.z,480.-q.z))));
    return edge*mix(wsProbeSlice(xz,floor(h)),wsProbeSlice(xz,floor(h)+1.),fract(h));
  }
`;
const washLight=`
  #include <aomap_fragment>
  #ifdef WS_MOVING
    float wsSkyWrap;
  #endif
  {
    vec3 P=wsPos;
    vec3 macroN=(vec4(nonPerturbedNormal,0.)*viewMatrix).xyz;
    vec3 N=(vec4(geometryNormal,0.)*viewMatrix).xyz;
    vec3 R=reflect(normalize(vWsCineAirPath),N);
    // Moving geometry is not in the baked volume, so sample close to
    // the surface: boots darken as they settle and clear as they lift.
    #ifdef WS_MOVING
      vec2 probe=wsProbe(P+.041*macroN);
    #else
      vec2 probe=wsProbe(P+.274*macroN);
    #endif
    float freeAir=1.-.56*smoothstep(.18,.99,probe.r);
    float roof=wsShade;
    #ifdef WS_MOVING
      wsSkyWrap=freeAir*(.83-.61*roof);
    #endif
    float outdoor=1.-.76*roof;
    // The roughest GGX level is the cosine-weighted hemisphere. Blend
    // in its directional irradiance under the cool, broad sky fill.
    if(wsProbeEnabled>.5){
      reflectedLight.indirectDiffuse=mix(reflectedLight.indirectDiffuse,
        material.diffuseColor*wsEnvironment(N,1.)*.82,.30);
    }
    reflectedLight.indirectDiffuse*=freeAir*outdoor;
    reflectedLight.directDiffuse*=.65+.35*freeAir;
    reflectedLight.directSpecular*=freeAir;
    // Warm bounce from the furnace, pale spill from snow outside the open
    // shelter. Feed linear irradiance through the material's own albedo.
    vec3 bounce=vec3(.21,.246,.319)*max(.0,.87-.69*N.y)*outdoor;
    bounce+=vec3(.56,.25,.101)*roof*(.49+.19*N.z+.15*N.y)*(1.-.64*wsOcclusion.r)
           +vec3(.16,.24,.34)*roof*(1.-N.x);
    reflectedLight.indirectDiffuse+=BRDF_Lambert(material.diffuseColor)*bounce*freeAir;
    // Convolved environment radiance in the same world frame as the sky.
    // The baked lobe replaces, rather than adds to, the analytic fill.
    vec3 skylight;
    if(wsProbeEnabled>.5) skylight=wsEnvironment(R,material.roughness);
    else {
      float width=.105+.34*material.roughness;
      float horizon=.095+.32*abs(R.x);
      float ceiling=smoothstep(horizon-width,horizon+width,R.y);
      float opening=max(0.,dot(R,wsKeyAxis));
      float source=opening*opening;source*=source;source*=source;
      skylight=mix(vec3(.036,.042,.055),vec3(.38,.44,.51),ceiling)
        +vec3(.43,.451,.466)*source*ceiling;
    }
    skylight=mix(skylight,vec3(.163,.129,.10)+vec3(.28,.118,.038)*max(R.x,0.),roof);
    float rough=clamp(material.roughness,.08,1.);
    if(P.z< -60. && P.z> -73.8) {
      vec3 t=vec3(1.325,1.501,-73.777)-P;
      float hit=wsAperture(vec3(t.xy,-t.z),vec3(R.xy,-R.z),vec2(.52,1.30),rough);
      t.x-=2.65;
      hit+=wsAperture(vec3(t.xy,-t.z),vec3(R.xy,-R.z),vec2(.52,1.30),rough);
      skylight+=vec3(5.5,1.93,.4)*hit*smoothstep(60.,64.,-P.z);
    } else if(abs(P.z+40.)<7. && P.x<5.8) {
      vec3 t=vec3(5.775,.765,-38.44)-P;
      skylight+=vec3(5.95,2.19,.4)*wsAperture(t.zyx,R.zyx,vec2(.86,1.07),rough)*
                (1.-smoothstep(2.82,4.57,abs(P.z+40.)));
    }
    vec3 mirror=EnvironmentBRDF(geometryNormal,geometryViewDir,material.specularColor,material.specularF90,rough);
    reflectedLight.indirectSpecular+=skylight*mirror*freeAir*(1.-.71*rough);
    if(wsBay>.0) {
      float facing=1.-smoothstep(2.69,3.12,abs(P.z+40.));
      reflectedLight.directDiffuse+=wsTubeLight(P,N,material.diffuseColor,wsOcclusion)
          *freeAir*wsBay*facing;
      // Narrow task light under the lip over RESET, in breaker space.
      // No spill onto its back or behind the hood.
      vec3 off=wsPilot-P;
      vec2 axis=vec2(-.9391,.3436);
      float wash=smoothstep(-.12,-.008,dot(-off.xz,axis))*smoothstep(-.018,.068,off.y);
      off.xz+=axis*.19;
      float d2=dot(off,off);
      float nl=max(0.,dot(off,N))*inversesqrt(max(.008,d2));
      float beam=max(0.,1.-d2/1.68);
      float pool=wash*beam*beam/(.24+d2);
      reflectedLight.directDiffuse+=vec3(.636,.509,.358)*(nl+.16)*pool*material.diffuseColor;
    }
    // The lamps and lenses are at least 10 m apart; at most one contributes.
    vec4 lamp=wsNearest(P);
    vec3 L=lamp.xyz-P;
    float d2=dot(L,L);
    if(d2<20.25 && lamp.w>.0){
      vec3 unitL=L*inversesqrt(max(.001,d2));
      float cone=wsCone(unitL.y,probe.g);
      #ifdef WS_GROUND
        cone*=wsShadow(P,L);
      #endif
      vec3 incident=wsIntensity(lamp.w,d2);
      float nl=max(dot(N,unitL),0.);
      reflectedLight.directDiffuse+=BRDF_Lambert(material.diffuseColor)*incident*(cone*nl+.08*freeAir);
      vec3 LV=mat3(viewMatrix)*unitL;
      reflectedLight.directSpecular+=BRDF_GGX(LV,geometryViewDir,geometryNormal,material)*
                                     incident*(cone*nl);
    }
  }
`;

// A separate camera keeps the near object clear of world clipping. Its
// view-space coordinates still map into the wash via the live eye matrix.
// The shader uses the authored material's roughness, weave and Fresnel,
// before its own charge indicators and other emissive details are added.
const nearPrelude=`
  uniform mat4 wsEye;
  uniform vec4 wsFurnace,wsCeiling;
  uniform vec3 wsHeaterDirection,wsCloud;
  vec3 wsCatch(vec3 L,vec3 N,vec3 R,vec3 albedo,vec3 film,float width){
    float power=3.+62.*(1.-width)*(1.-width);
    float lobe=(.38+.021*power)*pow(max(0.,dot(R,L)),power);
    return max(0.,dot(N,L))*(.31831*albedo+film*lobe);
  }
`;
const nearLight=`
  {
    vec3 point=(wsEye*vec4(-V,1.)).xyz;
    vec2 probe=wsProbe(point+.045*n);
    float clear=1.-.54*smoothstep(.14,.93,probe.r);
    float roof=wsRoof(point);
    vec3 body=base*(1.-F.y*.36)*contact;
    vec3 coat=fresnel*(1.-.59*cloth);
    // Snow returns a broad cold band onto the underside. The open cut
    // runs along Z; at either shoulder, light rises higher on that side.
    float bank=clamp(.47+.13*point.x*n.x,.0,1.);
    float snow=max(0.,.45-.47*n.y+.61*abs(n.x)*bank);
    float stripe=(1.-smoothstep(.05,.31+.32*soft,abs(r.y-.13))) * abs(r.x);
    vec3 overcast=normalize(wsCloud+vec3(-.31,.28,0.));
    rgb*=.82;
    // The same probe catches the conveyor, cloud aperture and patchy snow
    // on brushed surfaces. Do not add it on top of a second generic sky.
    if(wsProbeEnabled>.5)rgb+=(wsEnvironment(r,soft)-env)*coat*(1.-soft*.78)*.70;
    rgb+=vec3(.62,.77,1.)*(body*snow*.18+coat*stripe*(.27-.22*soft));
    rgb+=vec3(1.56,1.61,1.72)*wsCatch(overcast,n,r,body,coat,soft);
    rgb*=clear*(1.-.63*roof);
    rgb+=clear*roof*body*(vec3(.22,.12,.055)+vec3(.135,.19,.26)*max(0.,-n.x));
    vec4 lamp=wsNearest(point);
    vec3 toLight=lamp.xyz-point;
    float d2=dot(toLight,toLight);
    if(lamp.w>0. && d2<20.25){
      vec3 L=toLight*inversesqrt(max(.001,d2));
      vec3 response=wsCone(L.y,probe.g)*wsCatch(L,n,r,body,coat,soft);
      rgb+=wsIntensity(lamp.w,d2)*(response+.031*body*clear);
    }
    if(abs(point.z+40.)<4.3){
      float opening=smoothstep(-2.4,2.1,point.x)*(1.-smoothstep(2.74,4.25,abs(point.z+40.)));
      // The actual spot behind the grille and the ceiling practical.
      vec3 delta=wsFurnace.xyz-point;
      float d=dot(delta,delta);
      vec3 L=delta*inversesqrt(max(.001,d));
      vec4 shade=wsBayShadow(point+.034*n);
      float gate=smoothstep(.224,.909,dot(-L,wsHeaterDirection))*(1.-.9*shade.r);
      vec3 glow=wsCatch(L,n,r,body,coat,soft)*(wsFurnace.w*gate/(1.5+d));
      float window=wsAperture(delta.zyx,r.zyx,vec2(.86,1.07),soft);
      glow+=coat*window*5.95*(1.-.81*shade.r);
      delta=wsCeiling.xyz-point;
      d=dot(delta,delta); L=delta*inversesqrt(max(.001,d));
      glow+=wsCatch(L,n,r,body,coat,soft)*(wsCeiling.w*(1.-.9*shade.g)/(.9+d));
      rgb+=(vec3(1.,.346,.084)*glow+wsTubeLight(point,n,body,shade))*clear*opening;
    } else if(point.z< -60. && point.z> -73.8){
      vec3 t=vec3(1.325,1.501,-73.777)-point;
      float window=wsAperture(vec3(t.xy,-t.z),vec3(r.xy,-r.z),vec2(.52,1.30),soft);
      t.x-=2.65;
      window+=wsAperture(vec3(t.xy,-t.z),vec3(r.xy,-r.z),vec2(.52,1.30),soft);
      rgb+=vec3(5.5,1.93,.4)*coat*window*clear*smoothstep(60.,64.,-point.z);
    }
  }
`;

export function installCinema(T, scene, renderer, world) {
  const group = new T.Group();
  group.name = 'Weather • inversion in the wash';
  const clock = {value: 0}, power = {value: 0};
  const hazeTint = 0x9faeba;
  const ground = world.ground;

  // An overcast sky still has a brighter aperture: this one is behind the
  // conveyor. Its light is broad and reflected by the suspended quarry dust.
  const skyAxis = new T.Vector3(-.24, .23, -1).normalize();
  const axis = {value: skyAxis};
  const keyAxis=new T.Vector3(-.397,.575,-.92).normalize();
  let key;
  const radiance=reflectionProbe(T);
  if (scene.fog?.isFogExp2) {
    scene.fog.color.setHex(hazeTint);
    scene.fog.density = .0292;
  }
  if (scene.background?.isColor) scene.background.setHex(hazeTint);
  const wash = scene.getObjectByName('White Silt / the wash');
  const plant=scene.getObjectByName('Wash plant • service stations');
  // Invert the small offset of each bloom sprite to recover the emitter
  // behind it. The fourth emitter already has a real light in the shelter.
  const lamps=[-4,-14,-25,-40,-54,-65].map(z=>{
    const glow=wash?.children.find(o=>o.isSprite && Math.abs(o.position.z-z-.14)<.01);
    if(!glow || z===-40)return new T.Vector4(0,0,0,0);
    const {x,y}=glow.position;
    return new T.Vector4(x+.17*Math.sign(x),y,z,glow.scale.x*6.75);
  });
  // The heater gets its own higher resolution visibility term shared
  // with the switchbox, the room and the foreground.
  const shed=ground(3,-40), lift=ground(0,-71);
  const heat=new T.Vector4(5.38,shed+1.54,-38.44,34);
  const ceilingLight=wash?.children.find(o=>o.isPointLight && Math.abs(o.position.z+39.4)<.1);
  const ceiling=new T.Vector4(0,0,0,0);
  const bay=bayVisibility(T,heat,ceilingLight?.position,shed);
  const probes=bakeWashProbes(T,wash,plant,lamps,bay);
  const pilot=plant?.getObjectByName('02 • pump house breaker');
  const panelLamp=new T.Vector3(0,-20,0);
  if(pilot)panelLamp.set(0,1.938,.313).applyMatrix4(pilot.matrixWorld);
  const probeEnabled={value:1};
  const bayUniforms={wsProbeEnabled:probeEnabled,wsRadiance:{value:radiance},wsKeyAxis:{value:keyAxis},wsBayMap:{value:bay.bake()},wsBayFloor:{value:shed},wsPilot:{value:panelLamp}};
  // Shadow only the matching source before the normal BRDF evaluation.
  // Leave all unrelated point lights, in particular the moving one, alone.
  const illuminated=T.ShaderChunk.lights_fragment_begin
    .replace('getSpotLightInfo( spotLight, geometryPosition, directLight );',
      '$& directLight.color *= 1.-.92*wsOcclusion.r;')
    .replace('getPointLightInfo( pointLight, geometryPosition, directLight );',
      `$& if(wsBay>0. && abs(pointLight.distance-3.68)<.01)
               directLight.color *= 1.-.90*wsOcclusion.g;`)
    .replace('getDirectionalLightInfo( directionalLight, directLight );',
      `$& directLight.color *= 1.-.82*wsShade;
      #ifdef WS_GROUND
        directLight.color*=.37+.63*wsShadow(wsPos,wsKeyAxis*6.);
      #endif
      `);
  const casters=Array.from({length:3},()=>new T.Vector4(0,0,0,0));
  const coated=new WeakSet();
  function coat(o,m=o.material) {
    if (o.isHemisphereLight) {
      o.color.setHex(0xd4e6ff);
      o.groundColor.setHex(0x8692a6);
      o.intensity = 1.22;
    }
    if (o.isDirectionalLight) {
      key=o;
      o.color.setHex(0xffefd8);
      o.intensity = 1.72;
    }
    if(o.isMesh && m?.isMeshStandardMaterial && !m.transparent){
      o.receiveShadow=true;
      if(!o.isSkinnedMesh&&!/^(West gate|East gate|Six-vane impeller|Porcelain switch grip)/.test(o.name))
        o.castShadow=true;
    }
    if (m?.isShaderMaterial && m.uniforms.sky && m.uniforms.air) {
      m.uniforms.air.value.setHex(hazeTint);
      m.uniforms.weatherClock=clock;
      m.uniforms.aperture=axis;
      m.fragmentShader = `
        uniform sampler2D sky;
        uniform vec3 air, aperture;
        uniform float weatherClock;
        varying vec3 dir;
        void main() {
          vec3 d = normalize(dir);
          vec2 uv=vec2(atan(d.z,d.x)*.15915494+.37+weatherClock*.00033,
                       asin(clamp(d.y,-1.,1.))*.31830989+.553);
          vec3 cl=texture2D(sky,uv).rgb;
          float cloud=dot(cl,vec3(.3,.6,.1));
          float clear=smoothstep(.18,.73,cloud);
          float opening=max(dot(d,aperture),.0);
          float sun=pow(opening,13.)*(.094+.31*clear)+pow(opening,82.)*(.15+.40*clear);
          vec3 ceiling=vec3(.82,.95,1.13)*(.022+.64*pow(max(.001,cloud),1.64));
          vec3 col=mix(air*.91,ceiling,smoothstep(-.05,.46,d.y));
          col+=vec3(.97,.99,1.)*sun*smoothstep(-.14,.15,d.y);
          gl_FragColor=vec4(col,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`;
      m.needsUpdate=true;
    }
    // Fog depends on radial range, the height of the column through which the
    // eye is looking and the direction of the overcast break. In particular,
    // the mist in the low gully doesn't bleach the truss silhouetted above it.
    // Chain the local material's compile hook to preserve the terrain's PBR work.
    if (!m || !(m.isMeshStandardMaterial || m.isMeshBasicMaterial) || !m.fog ||
        m.transparent || coated.has(m)) return;
    coated.add(m);
    const prior=m.onBeforeCompile, oldKey=m.customProgramCacheKey();
    const road=o.name==='Wet aggregate, silt and slush';
    const moving=!!o.isSkinnedMesh && m.isMeshStandardMaterial;
    m.customProgramCacheKey=()=>oldKey+'/white-silt-radiance-1'+(road?'/aggregate':moving?'/moving':'');
    m.onBeforeCompile=function(shader,r) {
      prior.call(this,shader,r);
      shader.uniforms.wsCineAperture=axis;
      if(m.isMeshStandardMaterial){
        Object.assign(shader.uniforms,bayUniforms);
        shader.uniforms.wsCineLamp={value:lamps};
        shader.uniforms.wsCineProbes={value:probes};
        // Suppress the ground's old painted light now that lamps illuminate
        // every surface. Keep a small fraction as diffuse interreflection.
        const floor=road?'totalEmissiveRadiance*=.49;':'';
        if(road)shader.uniforms.wsCineCasters={value:casters};
        shader.fragmentShader=(road?'#define WS_GROUND\n':moving?'#define WS_MOVING\n':'')+lightPrelude+
          shader.fragmentShader.replace('#include <lights_fragment_begin>',`
            vec3 wsPos=cameraPosition+vWsCineAirPath;
            float wsBay=smoothstep(.01,.84,wsPos.x)*(1.-smoothstep(5.98,6.27,wsPos.x))*
                       (1.-smoothstep(3.55,3.95,abs(wsPos.z+40.)));
            float wsShade=wsRoof(wsPos);
            vec4 wsOcclusion=vec4(0.);
            if(wsBay>0.){
              vec3 wsOrig=(vec4(nonPerturbedNormal,0.)*viewMatrix).xyz;
              wsOcclusion=wsBay*wsBayShadow(wsPos+wsOrig*.112);
            }
            `+illuminated).replace('#include <aomap_fragment>',floor+washLight);
        // Preserve tailored eye/cloth/lens response, dimming only the
        // stylised sky fill, not the incident practical light or emission.
        if(moving)shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
          outgoingLight=mix(totalDiffuse+totalSpecular+totalEmissiveRadiance,outgoingLight,wsSkyWrap);
          #include <opaque_fragment>`);
      }
      shader.vertexShader='varying vec3 vWsCineAirPath;\n'+shader.vertexShader.replace(
        '#include <fog_vertex>', `#include <fog_vertex>
          vWsCineAirPath=(vec4(mvPosition.xyz,0.)*viewMatrix).xyz;`);
      shader.fragmentShader='varying vec3 vWsCineAirPath; uniform vec3 wsCineAperture;\n'+shader.fragmentShader.replace(
        '#include <fog_fragment>',`
          #if defined(USE_FOG) && defined(FOG_EXP2)
          {
            float wsCineLen=max(.01,length(vWsCineAirPath));
            float wsCineAltitude=abs(cameraPosition.y+vWsCineAirPath.y+.3);
            float wsCineLow=1.-smoothstep(.62,8.0,wsCineAltitude);
            float wsCineDensity=max(0.,wsCineLen-1.75)*fogDensity*(.765+.377*wsCineLow);
            float wsCineDepth=1.-exp(-wsCineDensity*wsCineDensity);
            vec3 wsCineRay=vWsCineAirPath/wsCineLen;
            float wsCineSource=pow(max(0.,dot(wsCineRay,wsCineAperture)),11.);
            vec3 wsCineSkyLight=fogColor*(.90+.056*wsCineLow)+vec3(.108,.1,.088)*wsCineSource;
            gl_FragColor.rgb=mix(gl_FragColor.rgb,wsCineSkyLight,wsCineDepth);
          }
          #else
            #include <fog_fragment>
          #endif`);
    };
    m.needsUpdate=true;
  }
  wash?.traverse(coat);plant?.traverse(coat);
  const sun=washSun(T,renderer,group,key,keyAxis);
  // Suits are created on demand after the title. Each root has its own
  // face and shared cloth and rubber; skip the unlit personal indicator.
  function dress(root) {
    for(const body of root.children)if(body.isSkinnedMesh && body.name.startsWith('Silt / ')) {
      if(Array.isArray(body.material)){
        for(const m of body.material)if(m.isMeshStandardMaterial)coat(body,m);
      } else if(body.material?.isMeshStandardMaterial)coat(body);
    }
  }
  for(const root of scene.children)dress(root);
  scene.addEventListener('childadded',e=>dress(e.child));
  // The three optional bank scans can finish after the first frame.
  const scans='Inlet • water-cut outcrops';
  const loaded=scene.getObjectByName(scans);
  if(loaded)loaded.traverse(coat);
  else scene.addEventListener('childadded',function attached(e){
    if(e.child?.name!==scans)return;
    e.child.traverse(coat);sun.invalidate();scene.removeEventListener('childadded',attached);
  });

  // A single additional practical on the furnace side of the service shelter.
  // Let the real normals and specular highlights describe the nearby ironwork.
  const furnace=new T.SpotLight(0xff973c,34,5.5,1.345,.68,1.73);
  furnace.name='Heat exchanger • reflected light';
  furnace.position.copy(heat);
  furnace.target.position.set(2.44,shed+1.33,-39.36);
  group.add(furnace,furnace.target);
  function bindForeground(prop,camera) {
    if(!prop?.root || !camera?.matrixWorld)return;
    const axis=furnace.target.position.clone().sub(furnace.position).normalize();
    prop.root.traverse(({material:m})=>{
      if(!m?.isShaderMaterial || !m.uniforms.grain || m.uniforms.wsEye)return;
      const start='float nv=clamp(dot(n,v),.001,1.);',end='rgb+=C.rgb*min(1.15,F.w);';
      if(!m.fragmentShader.includes(start)||!m.fragmentShader.includes(end))return;
      Object.assign(m.uniforms,bayUniforms,{
        wsEye:{value:camera.matrixWorld},wsCloud:{value:skyAxis},wsCineProbes:{value:probes},wsCineLamp:{value:lamps},
        wsFurnace:{value:heat},wsHeaterDirection:{value:axis},wsCeiling:{value:ceiling}
      });
      m.fragmentShader=lightPrelude+nearPrelude+m.fragmentShader
        .replace(start,'n=mat3(wsEye)*n; v=mat3(wsEye)*v; '+start)
        .replace('vec3(.69,.39,.2)*pow','vec3(.096,.114,.136)*pow')
        .replace(end,nearLight+end);
      m.needsUpdate=true;
    });
  }

  // Tileable two-axis turbulence baked once at startup, then advected at two
  // scales by the vertex/fragment shaders. No runtime downloads or CPU particles.
  let seed=0x7ca15a8;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const n=128, scalar=new Float32Array(n*n);
  let amplitude=.46;
  for(let cells=4; cells<=n; cells*=2) {
    const grid=Float32Array.from({length:cells*cells},()=>random()-.5);
    const scale=cells/n, wrap=cells-1;
    for(let y=0;y<n;y++) {
      const iy=Math.floor(y*scale),v=y*scale-iy,t=v*v*(3-2*v);
      const a=iy*cells,b=((iy+1)&wrap)*cells;
      for(let x=0;x<n;x++) {
        const ix=Math.floor(x*scale),jx=(ix+1)&wrap,u=x*scale-ix,s=u*u*(3-2*u);
        const l=grid[a+ix]*(1-s)+grid[a+jx]*s, h=grid[b+ix]*(1-s)+grid[b+jx]*s;
        scalar[y*n+x]+=amplitude*(l*(1-t)+h*t);
      }
    }
    amplitude*=.59;
  }
  // Reuse this tile for warp and density in two taps. The red channel is
  // unchanged for the heat exchanger. Two offset projections decorrelate
  // the curls and fine grain without a second texture or a runtime bake.
  const pixels=new Uint8Array(n*n*4);
  const sample=(x,y)=>Math.max(0,Math.min(255,128+scalar[(y&(n-1))*n+(x&(n-1))]*390));
  for(let y=0,i=0;y<n;y++)for(let x=0;x<n;x++) {
    pixels[i++]=sample(x,y);
    pixels[i++]=sample(y+37,67-x);
    pixels[i++]=sample(43-x,31+y);
    pixels[i++]=255;
  }
  const noise=new T.DataTexture(pixels,n,n,T.RGBAFormat);
  noise.magFilter=T.LinearFilter;noise.minFilter=T.LinearMipmapLinearFilter;
  noise.wrapS=noise.wrapT=T.RepeatWrapping;
  noise.generateMipmaps=true;noise.needsUpdate=true;
  const uniforms={weatherClock:clock,flowMap:{value:noise},onLine:power};
  function sheets(name,blend,vertexShader,fragmentShader) {
    const pos=[], uv=[], form=[], info=[], idx=[];
    function sheet(x,y,z,w,h,k,opacity,a=0,b=0,c=0) {
      const j=pos.length/3;
      for(let i=0;i<4;i++) {
        pos.push(x,y,z);
        uv.push(i===0||i===3?-1:1,i<2?-1:1);
        form.push(w*.5,h*.5,k,opacity);
        info.push(a,b,c);
      }
      idx.push(j,j+1,j+2,j,j+2,j+3);
    }
    function strip(steps,point) {
      for(let i=0;i<=steps;i++) {
        const j=pos.length/3;
        for(const side of [-1,1]){
          const [p,st,shape,params]=point(i/steps,side);
          pos.push(...p);uv.push(...st);form.push(...shape);info.push(...params);
        }
        if(i)idx.push(j-2,j-1,j,j,j-1,j+1);
      }
    }
    function build() {
      const geom=new T.BufferGeometry();
      for(const [id,data,len] of [['position',pos,3],['uv',uv,2],['form',form,4],['info',info,3]]) {
        geom.setAttribute(id,new T.Float32BufferAttribute(data,len));
      }
      geom.setIndex(idx);
      const m=new T.ShaderMaterial({
        uniforms,transparent:true,depthTest:true,depthWrite:false,
        blending:blend,side:T.DoubleSide,forceSinglePass:true,
        vertexShader:`
          uniform float weatherClock;
          attribute vec4 form;
          attribute vec3 info;
          varying vec2 corner;
          varying vec4 props;
          varying vec3 field;
          `+vertexShader,
        fragmentShader:`
          uniform float weatherClock,onLine;
          uniform sampler2D flowMap;
          varying vec2 corner;
          varying vec4 props;
          varying vec3 field;
          `+fragmentShader
      });
      const mesh=new T.Mesh(geom,m);
      mesh.name=name;mesh.frustumCulled=false;mesh.renderOrder=blend===T.NormalBlending?3:4;
      group.add(mesh);
    }
    return {sheet,strip,build};
  }
  // Three exhaust cowls form the bases of the plumes. Their crowns are all
  // above grade, even on the two steeper shoulders. A single indexed batch
  // describes the rolled lips and the alternating hot slots behind the ribs.
  const vents=[[-6.04,-21,.42,1.72,7.2,.074],[6.6,-50,.38,1.14,6.1,.081],
               [4.3,-77.6,.52,1.65,8.6,.065]];
  const ventMesh=new T.BufferGeometry(), vs=[], tints=[], ids=[];
  for(const [x,z,r,h] of vents){
    const y=ground(x,z)+h;
    const rings=[[-h-1,1.21,0x31363c],[-.79,1.12,0x58473c],[-.78,1.23,0x342f2c],
                 [-.69,1.23,0x9f8369],[-.67,.94,0x45372c],[-.46,.94,0x383331],
                 [-.41,.94,0x663e28],[-.14,.94,0x3a332e],[-.11,1.14,0x554739],
                 [0,1.14,0x8a776a],[0,.84,0x625451],[-.4,.84,0x100f15]];
    for(let k=1;k<rings.length;k++) {
      const n=16;
      for(let i=0;i<n;i++) {
        const index=vs.length/3;
        const c=new T.Color(rings[k][2]).multiplyScalar(.57+random()*.47);
        const lit=k===7 && i%2===1;
        for(const [j,a] of [[k-1,i],[k-1,i+1],[k,i+1],[k,i]]) {
          const angle=a*Math.PI*2/n;
          const [height,radius]=rings[j];
          vs.push(x+r*radius*Math.sin(angle),y+height,z+r*radius*Math.cos(angle));
          if(lit)tints.push(3.9,1.1,.24);
          else tints.push(c.r,c.g,c.b);
        }
        ids.push(index,index+1,index+2,index,index+2,index+3);
      }
    }
  }
  ventMesh.setAttribute('position',new T.Float32BufferAttribute(vs,3));
  ventMesh.setAttribute('color',new T.Float32BufferAttribute(tints,3));
  ventMesh.setIndex(ids);ventMesh.computeVertexNormals();
  const exhaust=new T.Mesh(ventMesh,new T.MeshStandardMaterial({vertexColors:true,roughness:.67,metalness:.15}));
  exhaust.name='Draught cowls • hot slotted rings';group.add(exhaust);

  // Cross-sections through one moving column, not a stack of puffs which
  // disappear and respawn. Each section samples the same advected field at
  // a different depth, and the existing opaque depth buffer cuts each one
  // independently. Build the inexpensive path on coarse-pointer devices.
  const lean=globalThis.matchMedia?.('(pointer:coarse)').matches ||
    (globalThis.navigator?.maxTouchPoints??0)>0;
  const slices=lean?3:5, stacks=lean?12:16;
  const mist=sheets('Drifting spindrift and ore dust',T.NormalBlending,`
    void main() {
      vec3 p=position;
      float seed=info.y;
      if(form.z>.5) {
        vec2 eye=cameraPosition.xz-position.xz;
        float d=length(eye);
        eye/=max(.02,d);
        float u=uv.y, y=u*form.y;
        float travel=weatherClock*info.z;
        // Offsets travel up from the flue, roll into the lee and grow with
        // height. No oscillation at the source, even in a close side view.
        float eddy=17.*(u-travel)+seed;
        float reach=u*(.59+.41*u);
        vec2 axis=vec2(4.71*u*u,1.13*u)+reach*vec2(
           1.18*sin(eddy*.54)+.65*cos(eddy),.59*cos(eddy*.81));
        float width=form.x*.86+y*(.535+.118*sin(eddy)+.051*cos(eddy*1.63));
        vec2 rel=(uv.x*vec2(eye.y,-eye.x)+info.x*eye)*width;
        p.xz+=axis+rel; p.y+=y;
        float alpha=smoothstep(.48,2.3,d)*(1.-smoothstep(25.,53.,d));
        // Vary the material coordinates with world position, not camera UV.
        field=vec3(rel.x,u-travel,rel.y);
        corner=vec2(uv.x,info.x);
        props=vec4(1.+smoothstep(15.,46.,d),form.w*alpha,seed,u);
      } else {
        // Two sweeps following the actual bank, one skimming the powder and
        // one lifting into curls. Depth varies continuously across each run.
        float gust=sin(p.x*1.23+p.z*.45-seed-weatherClock*.85);
        float height=form.y*(.90+.17*gust);
        p.y+=(uv.y+1.)*.5*height;
        field=p;
        float d=distance(cameraPosition,p);
        float alpha=smoothstep(.96,3.8,d)*(1.-smoothstep(22.,45.,d));
        props=vec4(0.,form.w*alpha,seed,info.x);
        corner=uv;
      }
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,`
    void main() {
      if(props.y<=.001)discard;
      float seed=props.z;
      float density;
      vec3 c;
      if(props.x>.5) {
        float u=props.w;
        float radial=dot(corner,corner);
        // Skewed projections through one curl field. The broad roll and
        // fine breakup rise together instead of sliding through each other.
        vec2 st=vec2(dot(field.xz,vec2(.27,-.147)),field.y*1.57)+vec2(seed,.63*seed);
        vec3 curl=texture2D(flowMap,st).rgb-.5;
        vec2 warp=vec2(dot(field.xz,vec2(.42,.75)),field.y*3.81)+
                  vec2(.17*seed,seed)+curl.gb*.36;
        vec3 detail=texture2D(flowMap,warp).rgb-.5;
        float billow=.48+curl.r*1.46+detail.r*.86+detail.b*.49;
        float tatter=mix(.82,billow,smoothstep(0.,.21,u));
        float mass=1.-smoothstep(.13,1.,radial);
        float opacity=smoothstep(-.13,.47,tatter-.44*radial);
        float envelope=smoothstep(.0,.026,u)*(1.-smoothstep(.53,1.,u));
        density=mass*opacity*envelope;
        // Pale, broken rim lit by the overcast opening; dim, dense cores.
        // Cowl light is extinguished rapidly inside the darker exhaust.
        float light=clamp(.70-.28*mass-.53*billow+.25*corner.y+.29*u+.33*detail.g,0.,1.);
        c=mix(vec3(.008,.013,.018),vec3(.245,.303,.36),light*light);
        c+=vec3(.156,.048,.012)*(1.-smoothstep(.0,.14,u))*(.74+.42*detail.g);
        c=mix(c,vec3(.295,.369,.445),(props.x-1.)*.29);
      } else {
        vec2 st=vec2(.114*field.x+.087*field.z-.085*weatherClock,
                     .48*field.y-.031*weatherClock+.032*field.x)+seed;
        vec3 roll=texture2D(flowMap,st).rgb-.5;
        vec2 threads=st*vec2(1.73,2.96)+vec2(roll.g*.14,roll.r*.20);
        vec3 grit=texture2D(flowMap,threads).rgb-.5;
        float height=corner.y*.5+.5;
        float tongue=height+.51*roll.r+.30*grit.g;
        float ends=1.-smoothstep(.24,1.,abs(corner.x));
        float crest=1.-smoothstep(.34,.96,tongue);
        float feather=smoothstep(.0,.16,height)*(1.-smoothstep(.73,1.,height));
        density=ends*feather*crest*smoothstep(-.14,.34,roll.b+.48*grit.r+.11);
        c=mix(vec3(.283,.38,.50),vec3(.98,.49,.147),props.w);
      }
      float a=density*props.y;
      if(a<.002)discard;
      gl_FragColor=vec4(c,a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`);
  for(const [x,z,r,h,size,rate] of vents) {
    const y=ground(x,z)+h-.062, phase=random()*7;
    for(let j=0;j<slices;j++) {
      const d=(j+.5)*2/slices-1, span=Math.sqrt(1-d*d);
      mist.strip(stacks,(step,side)=>[
        [x,y,z],[span*side,step],[r,size*1.14,1,2.96/slices],[d,phase,rate]
      ]);
    }
  }
  for(const [x,z,width,height,opacity] of [
    [-2,-74,11,2.1,.22],[2,-68,8,1.1,.19],[-3,-62,9,1.35,.2],
    [2,-53,11,1.6,.18],[-2,-46,10,1.78,.19],[-5,-38,9,2.1,.22],
    [0,-33,10,1.15,.18],[3,-29,9,1.92,.21],[-3,-23,10,1.74,.21],
    [3,-19,10,2.3,.20],[-3,-13,11,1.21,.20],[3,-8,7,1.07,.20],
    [4,1,7,1.52,.22],[-4,8,8,1.8,.2]
  ]) {
    for(let j=0;j<2;j++){
      const phase=random()*9;
      mist.strip(lean?8:10,(u,side)=>{
        const X=x+(u-.5)*width+(j ? .26 : -.26);
        const Z=z+j*1.1+.44*Math.sin(X*.71+phase)+(u-.5)*(j?1:-1);
        const Y=ground(X,Z)-.061;
        let glow=0;
        for(const l of lamps){
          if(l.w<=0)continue;
          const d2=(X-l.x)**2+(Y+.6-l.y)**2+(Z-l.z)**2;
          glow=Math.max(glow,2.4/(2.4+d2));
        }
        return [[X,Y,Z],[2*u-1,side],[0,height*(j ? .45 : 1.),0,opacity*(j ? 1.26 : .97)],[glow,phase,0]];
      });
    }
  }
  mist.build();

  // Short lit columns in the grille openings, not camera flares. Slices sit
  // *behind* the switchbox and gate; opaque geometry naturally cuts the beams.
  const scatter=sheets('Heat exchanger and hoist • light in suspended dust',T.AdditiveBlending,`
    void main(){
      vec3 p=position; vec2 v=uv*form.xy;
      if(form.z<.5) p.zy+=v;
      else if(form.z<1.5) p.xy+=v;
      float strength=1.;
      if(form.z>2.5) {
        // A few embers lifted by convection, and fine ice carried on crosswind.
        float age=fract(info.x+weatherClock*info.y);
        float wind=sin(info.x*13.+weatherClock*1.3);
        if(form.z>3.5) {
          p+=vec3(2.6*age+.16*wind,-2.6*age,.3*wind);
        } else {
          p+=vec3(.17*wind+age*age*.97,2.45*age,.25*wind);
        }
        strength=sin(3.141593*age);
      }
      vec4 q=viewMatrix*vec4(p,1.);
      if(form.z>1.5)q.xy+=v;
      float distance=-q.z;
      float visible=(1.-smoothstep(16.,38.,distance))*smoothstep(.2,.77,distance)*strength;
      corner=uv;field=p;
      props=vec4(form.z,form.w*visible,info.x,info.y);
      gl_Position=form.z>1.5&&props.y<.0001?vec4(2.,2.,2.,1.):projectionMatrix*q;
    }`,`
    void main(){
      if(props.y<=.0001)discard;
      float radius=dot(corner,corner);
      if(radius>1.)discard;
      float edge=(1.-radius);
      float heat=1.;
      if(props.x<1.5){
        float haze=texture2D(flowMap,field.xz*.29+field.y*.37-vec2(.02,.065)*weatherClock).r;
        float gate=smoothstep(.2,.9,.5+.5*sin((corner.x+.23*corner.y)*23.));
        heat=(.53+.6*haze)*mix(1.,.36+.64*gate,props.z);
      }
      float dimmer=(props.x>.5 && props.x<1.5)?.65+.35*onLine:1.;
      gl_FragColor=vec4(props.x>3.5?vec3(.71,.84,1.):vec3(1.,.48,.13),edge*edge*props.y*heat*dimmer);
    }`);
  for(let i=0;i<9;i++) {
    const k=i/8;
    scatter.sheet(5.43-k*2.08,shed+1.44-k*.1,-38.44-k*.06,
                  2.13+k*2.22,2.28+k*1.98,0,.111*(1.-k*.89),k*.72);
    for(const side of [-1,1])scatter.sheet(side*1.34,lift+1.64,-73.54+k*2.26,
                  1.62+k*1.39,3.11+k*.84,1,.13*(1.-k*.72),.34+k*.5);
  }
  // Soft secondary scattering at occupied windows and the shelter ceiling.
  for(const [x,y,z,w,h,a] of [
    [-9.8,9.44,-17.24,4.4,2.88,.25],[12,11.44,-30.9,4.4,2.88,.25],
    [-9.72,8.74,-61.15,4.4,2.88,.25],[3.37,shed+2.64,-40,3.4,2.35,.135],
    [3.12,shed+1.6,-39.1,6.3,3.5,.054],[0,lift+2.93,-72.65,5.3,4.1,.25]
  ]) scatter.sheet(x,y,z,w,h,2,a);
  for(const [x,z,r,h] of vents) {
    const y=ground(x,z)+h;
    scatter.sheet(x,y+.08,z,5.4*r,4.35*r,2,.42);
    scatter.sheet(x,y+.37,z,8.5*r,7*r,2,.23);
    for(let i=0;i<10;i++)scatter.sheet(x+(random()-.5)*.42,y,z+(random()-.5)*.42,
                                              .046,.085,3,.81,random(),.29+random()*.34);
  }
  for(let i=0;i<216;i++) {
    const x=11*random()-6.5,z=-79+random()*93;
    if(x>1.4 && z>-44 && z< -36)continue;
    scatter.sheet(x,ground(x,z)+2.7+random()*4,z,.026,.043,4,.21+random()*.19,random(),.1+random()*.23);
  }
  scatter.build();
  scene.add(group);
  return {
    bindForeground,captureLights:lamps,
    setQuality(options={}){
      probeEnabled.value=options.probe===false||options.preset==='low'?0:1;
      return {...sun.setQuality(options),probe:probeEnabled.value===1};
    },
    update(dt,time,player,state,quiet) {
      let count=0;
      for(const actor of state?.actors||[]){
        if(count===casters.length)break;
        if(actor.down>=1)continue;
        const height=(actor.kind==='heavy'?1.85:1.74)-.29*(1-(actor.wake??1))-1.48*(actor.down||0);
        casters[count++].set(actor.x,ground(actor.x,actor.z),actor.z,height);
      }
      if(count<casters.length)casters[count].w=0;
      clock.value=quiet?0:time;
      power.value=state?.phase>=2?1:0;
      furnace.intensity=34+power.value*3+(quiet?0:1.15*Math.sin(time*2.14));
      heat.w=furnace.intensity;
      if(ceilingLight)ceiling.copy(ceilingLight.position).setW(ceilingLight.intensity);
    }
  };
}
