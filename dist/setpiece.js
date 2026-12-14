// WHITE SILT • 03–01. All dimensions are metres in each station's local frame.
// Fixtures are grouped at their own anchor so the GPU can cull a whole station.
export function createSetpiece(T,scene,world) {
  const steel=0x485159, seam=0x1b2227, edge=0x869093, oxide=0x81492e;
  const paint=0xa97436, frost=0xb4b9b7, vinyl=0x252d31, wax=0xf4be60;
  // Chipped powder coat and scuffed galvanizing. A single deterministic atlas
  // feeds the hardware in every station. All relief is baked once, never updated.
  function finish(){
    const n=192, pixels=new Uint8Array(n*n*4),normals=new Uint8Array(n*n*4),finishMask=new Uint8Array(n*n*4),heights=new Float32Array(n*n);
    let seed=0x6e812d1;
    const noise=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const random=Float32Array.from({length:64*64},noise);
    const sample=(x,y)=>random[(x&63)+((y&63)<<6)];
    function field(u,v){
      const x=Math.floor(u),y=Math.floor(v),s=u-x,t=v-y;
      return (sample(x,y)*(1-s)+sample(x+1,y)*s)*(1-t)+(sample(x,y+1)*(1-s)+sample(x+1,y+1)*s)*t;
    }
    const streak=Array.from({length:n},()=>noise()**8);
    const byte=x=>Math.max(0,Math.min(255,x));
    for(let y=0;y<n;y++){
      const brush=noise()*11;
      for(let x=0;x<n;x++){
        const i=y*n+x,k=i*4,border=Math.min(x,y,n-1-x,n-1-y),run=streak[x]*(1-y/n);
        const coarse=field(x*.046,y*.054),grit=field(x*.197,y*.28);
        const corr=field(x*.19,y*.054),pitting=noise()>.979?noise()*88:0;
        const wear=border<2?35*noise():-81*Math.exp(-border*.124);
        const stain=Math.min(1,Math.max(0,(.42-coarse*.44-grit*.35-corr*.21)*6));
        const scuff=noise()*33-14;
        const value=147+brush+wear+coarse*65+grit*45+corr*41+scuff-run*56-pitting;
        pixels[k]=byte(value-stain*14);
        pixels[k+1]=byte(value-stain*73-run*13);
        pixels[k+2]=byte(value-stain*96-run*19);
        pixels[k+3]=255;
        // Oxide blooms and old powder coat scatter light; rubbed ridge
        // faces and fresh scratches catch only a tight, directional glint.
        // Correlating this with color/normal wear avoids a uniform plastic sheen.
        const bare = Math.exp(-border*.22)*(.16+.56*grit)
          + Math.max(0,scuff-15)*.023;
        // Spare linear channels: exposed zinc, broken scale, condensate tracks.
        // Keep the seed and the relay's green roughness channel unchanged.
        const pores=field(x/3,y/3);
        finishMask[k]=byte(255*(.53*pores+.29*grit+.18*coarse));
        finishMask[k+1]=byte(200+stain*40+coarse*27+pitting*.27-bare*121);
        finishMask[k+2]=byte(255*(.42*coarse+.24*grit+.34*pores));
        finishMask[k+3]=byte(255*(.68*field(x/3,y*.022)+.32*corr));
        heights[i]=.035*scuff+grit*2.8+coarse*6+corr*2-stain*1.7-pitting*.041+wear*.025;
      }
    }
    for(let i=0;i<heights.length;i++){
      const h=heights[i],dx=heights[i%n===n-1?i:i+1]-h,dy=heights[i>=n*(n-1)?i:i+n]-h;
      normals[4*i]=byte(128-dx*36);normals[4*i+1]=byte(128-dy*36);normals[4*i+2]=249;normals[4*i+3]=255;
    }
    function texture(bytes){
      const map=new T.DataTexture(bytes,n,n);map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
      map.generateMipmaps=true;map.needsUpdate=true;return map;
    }
    const map=texture(pixels);map.colorSpace=T.SRGBColorSpace;
    const roughnessMap=texture(finishMask);
    roughnessMap.wrapS=roughnessMap.wrapT=T.RepeatWrapping;
    return {map,normalMap:texture(normals),roughnessMap,normalScale:new T.Vector2(.41,.41)};
  }
  const solid=new T.MeshStandardMaterial({...finish(),roughness:.68,metalness:.32});
  // Keep the original relay. Inside the plant, use the same three taps and
  // batches, but give wear a physical scale, anchored to each moving part.
  // Painted edges chip to bright zinc; streaks and old scale stay matte.
  const enamel=solid.clone();
  enamel.customProgramCacheKey=()=> 'white-silt-enamel-1';
  enamel.onBeforeCompile=shader=>{
    const decl='varying vec2 wsPanelSize; varying vec2 wsCold;\n';
    shader.vertexShader=decl+shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
      vec3 wsSize=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
      vec3 wsAxis=abs(normal);
      wsPanelSize=wsAxis.y>.71 ? wsSize.xz : (wsAxis.x>.71 ? wsSize.zy : wsSize.xy);
      if(dot(position.xz,position.xz)>.68 && wsAxis.y<.01)
        wsPanelSize=vec2(wsSize.x*6.283,wsSize.y);
      vec3 wsOffset=instanceMatrix[3].xyz;
      // On the exterior only, snow settles on ledges and curls around
      // their top edges. The carriage stays dry behind the lip.
      vec3 wsLocal=mat3(instanceMatrix)*position;
      float wsTop=dot(abs(vec3(instanceMatrix[0].y,instanceMatrix[1].y,instanceMatrix[2].y)),vec3(.5));
      wsCold=vec2(modelMatrix[3].z < -65.?wsLocal.z+wsOffset.z:-1.,max(.0,wsTop-wsLocal.y));
      vRoughnessMapUv=uv*wsPanelSize*1.29+wsOffset.xy*.71+wsOffset.z*vec2(.91,.17);`);
    shader.fragmentShader=decl+shader.fragmentShader.replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
      vec2 borderDist=min(vMapUv,1.-vMapUv)*wsPanelSize;
      float radius=min(.013,min(wsPanelSize.x,wsPanelSize.y)*.17);
      float rim=(1.-smoothstep(.0,radius,min(borderDist.x,borderDist.y)))*
        clamp(radius/max(.00001,max(fwidth(borderDist.x),fwidth(borderDist.y))),.0,1.);
      float paintLevel=smoothstep(.018,.16,max(vColor.r,max(vColor.g,vColor.b)));
      float scale=1.-smoothstep(.19,.36,texelRoughness.b-.09*rim);
      float runoff=smoothstep(.54,.92,texelRoughness.a);
      float bare=smoothstep(.68,.94,texelRoughness.r+.33*rim)*paintLevel;
      diffuseColor.rgb*=1.-runoff*vec3(.34,.57,.67);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.106,.037,.014),scale*paintLevel*.79);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.48,.50,.48),bare*.73);
      roughnessFactor=mix(min(.96,roughnessFactor+.28*scale+.12*runoff),.245,bare);
      metalnessFactor=mix(metalnessFactor*(1.-.8*scale),.74,bare);
      float wsRime=smoothstep(-.31,.13,wsCold.x)*smoothstep(.34,.65,texelRoughness.b+runoff*.12-wsCold.y*11.);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.65,.71,.78),wsRime*.84);
      roughnessFactor=mix(roughnessFactor,.84,wsRime);
      metalnessFactor*=1.-wsRime;`);
  };
  const lamp=new T.MeshBasicMaterial({toneMapped:false});
  const cube=new T.BoxGeometry(), barrel=new T.CylinderGeometry(1,1,1,12);
  // A real (44-triangle) chamfer for close cast/cabinet pieces. Flat edge
  // normals catch the local light naturally without beveling every screw.
  function chamferedBox(r=.024){
    const positions=[],uv=[],p=.5,q=.5-r;
    const nrm=(a,b,c)=>[(b[1]-a[1])*(c[2]-a[2])-(b[2]-a[2])*(c[1]-a[1]),
      (b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]),
      (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])];
    const face=(a,u,v)=>{
      const n=nrm(a[0],a[1],a[2]);
      if(n.reduce((dot,x,i)=>dot+x*a[0][i],0)<0)a.reverse();
      for(let j=1;j<a.length-1;j++)for(const x of [a[0],a[j],a[j+1]]){
        positions.push(...x);uv.push(x[u]+.5,x[v]+.5);
      }
    };
    const signs=[-1,1];
    const v=(i,I,j,J,k,K)=>{const x=[];x[i]=I;x[j]=J;x[k]=K;return x};
    for(let i=0;i<3;i++){
      const j=(i+1)%3,k=(i+2)%3;
      for(const a of signs){
        face([v(i,a*p,j,-q,k,-q),v(i,a*p,j,q,k,-q),v(i,a*p,j,q,k,q),v(i,a*p,j,-q,k,q)],j,k);
        for(const b of signs)
          face([v(i,a*p,j,b*q,k,-q),v(i,a*q,j,b*p,k,-q),v(i,a*q,j,b*p,k,q),v(i,a*p,j,b*q,k,q)],j,k);
      }
    }
    for(const a of signs)for(const b of signs)for(const c of signs)
      face([[a*p,b*q,c*q],[a*q,b*p,c*q],[a*q,b*q,c*p]],0,1);
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.computeVertexNormals();
    return g;
  }
  const bevel=chamferedBox();
  const mat=new T.Object3D(), color=new T.Color(), up=new T.Vector3(0,1,0);
  const root=new T.Group();root.name='Wash plant • service stations';scene.add(root);
  function anchor(id,x,z,turn=0){
    const g=new T.Group();g.name=id;g.position.set(x,world.ground(x,z),z);g.rotation.y=turn;root.add(g);return g;
  }
  // Keep the screws, edge trims, casing and wire mesh in the same batch.
  function parts(parent,name,material=solid,shape=cube) {
    const list=[];
    const part=(c,x,y,z,w,h,d,rot=0)=>{
      mat.position.set(x,y,z);mat.scale.set(w,h,d);
      if(typeof rot==='number')mat.rotation.set(0,0,rot);else mat.quaternion.copy(rot);
      mat.updateMatrix();list.push([c,mat.matrix.clone()]);
    };
    part.bar=(c,x,y,z,X,Y,Z,r)=>{
      const v=new T.Vector3(X-x,Y-y,Z-z),len=v.length();
      part(c,(x+X)*.5,(y+Y)*.5,(z+Z)*.5,r,len,r,new T.Quaternion().setFromUnitVectors(up,v.normalize()));
    };
    part.bake=()=>{
      const m=new T.InstancedMesh(shape,material===solid&&parent!==relay?enamel:material,list.length);m.name=name;
      list.forEach(([c,a],i)=>{m.setMatrixAt(i,a);m.setColorAt(i,color.setHex(c))});
      m.computeBoundingSphere();m.receiveShadow=material===solid;parent.add(m);return m;
    };
    return part;
  }
  function lampColor(m,c){m.setColorAt(0,color.setHex(c));m.instanceColor.needsUpdate=true}
  const mapSize=64, pixels=new Uint8Array(mapSize*mapSize*4);
  for(let j=0;j<mapSize;j++)for(let i=0;i<mapSize;i++){
    const d=Math.hypot(i-31.5,j-31.5)/32,k=(j*64+i)*4;
    pixels[k]=pixels[k+1]=pixels[k+2]=255;pixels[k+3]=Math.round(255*Math.max(0,1-d)**3.8);
  }
  const glowMap=new T.DataTexture(pixels,64,64);glowMap.magFilter=T.LinearFilter;glowMap.minFilter=T.LinearFilter;glowMap.needsUpdate=true;
  function glow(g,x,y,z,size){
    const m=new T.Sprite(new T.SpriteMaterial({map:glowMap,depthWrite:false,transparent:true,blending:T.AdditiveBlending,toneMapped:false,color:0xff983f,opacity:.62}));
    m.position.set(x,y,z);m.scale.setScalar(size);g.add(m);return m;
  }
  // A coarse, rotated lattice for small pipe hardware; elbows and flanges share
  // one batch per station, independent of the number of bends and couplings.
  const pipeShape=new T.CylinderGeometry(1,1,1,8);
  const front=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),Math.PI/2);
  const V=(...p)=>new T.Vector3(...p);
  const night=0x27313c, zinc=0x9ea3a2, mica=0x697d87, rust=0x86513a;
  const porcelain=0xe2d7be, blue=0x465b64, iron=0x3b3b3a;
  function roundRun(batch,ink,r,points,bend=.102,steps=4) {
    const q=points.map(p=>V(...p));
    let v=q[0];
    function join(next) {
      if(v.distanceToSquared(next)>1e-8)batch.bar(ink,v.x,v.y,v.z,next.x,next.y,next.z,r);
      v=next;
    }
    for(let i=1;i<q.length-1;i++){
      const p=q[i],a=q[i-1],b=q[i+1];
      const arc=Math.min(bend,p.distanceTo(a)*.47,p.distanceTo(b)*.47);
      const start=p.clone().lerp(a,arc/p.distanceTo(a)), end=p.clone().lerp(b,arc/p.distanceTo(b));
      join(start);
      for(let n=1;n<=steps;n++){
        const t=n/steps;
        join(start.clone().multiplyScalar((1-t)**2).addScaledVector(p,2*t*(1-t)).addScaledVector(end,t*t));
      }
    }
    join(q[q.length-1]);
  }
  function hoop(batch,ink,x,y,z,r,thick,n=22){
    for(let i=0;i<n;i++){
      const a=i*2*Math.PI/n,b=(i+1)*2*Math.PI/n;
      batch.bar(ink,x+r*Math.cos(a),y+r*Math.sin(a),z,x+r*Math.cos(b),y+r*Math.sin(b),z,thick);
    }
  }
  // Hose tails keep their bends, unlike the straight insulated runs.
  // Bake them into the nearest rigid batch, including the crimped ends.
  function flex(batch,ink,r,knots,n){
    const points=new T.CatmullRomCurve3(knots.map(k=>V(...k))).getPoints(n);
    for(let i=1;i<points.length;i++)batch.bar(ink,...points[i-1].toArray(),...points[i].toArray(),r);
  }
  // Muted footing occlusion on sloping slush. A shallow matching mesh, not
  // a floating dark card. Positions are evaluated once at load, not each frame.
  function contact(g,w,d,x=0,z=0,opacity=.8){
    const geom=new T.PlaneGeometry(w,d,14,12);
    geom.rotateX(-Math.PI/2);geom.translate(x,0,z);
    const p=geom.attributes.position;
    g.updateWorldMatrix(true,false);
    for(let j=0;j<p.count;j++){
      const pt=V(p.getX(j),0,p.getZ(j)).applyMatrix4(g.matrixWorld);
      p.setY(j,world.ground(pt.x,pt.z)-g.position.y+.016);
    }
    const m=new T.Mesh(geom,new T.MeshBasicMaterial({map:glowMap,color:0x080d12,transparent:true,opacity,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}));
    m.name='Occluded footing';g.add(m);
  }
  // Steel lightbox. A locally generated, fixed radiance map lets the fan,
  // guard and hydraulic lines cast separate silhouettes against its inner shell.
  function furnace(parent,x,y,z,w,h,name) {
    const n=128,bytes=new Uint8Array(n*n*4),clamp=v=>Math.max(0,Math.min(1,v));
    for(let i=0;i<n*n;i++){
      const u=(i%n+.5)/n,v=(Math.floor(i/n)+.5)/n;
      const falloff=Math.pow(1-Math.pow(2*u-1,4),.65)*Math.pow(1-Math.pow(2*v-1,4),.58);
      const hot=Math.exp(-((u-.43)**2*6+(v-.36)**2*3.6));
      const pattern=(Math.sin(31*u+Math.sin(v*17)*.5)*.023+Math.cos(64*v)*.02+Math.sin(i*446.8)*.03);
      const soot=1.-.57*Math.pow(v,3.7)*(.87+.13*Math.cos(23*u+Math.sin(74*u)*.65));
      const a=Math.max(0,falloff*(.43+hot*.93+pattern)*soot+.025);
      bytes[4*i]=255*clamp(1.53*a);
      bytes[4*i+1]=255*clamp(a*(.42+a*.27));
      bytes[4*i+2]=255*clamp(a*(.07+a*.225));
      bytes[4*i+3]=255;
    }
    const map=new T.DataTexture(bytes,n,n);map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
    map.colorSpace=T.SRGBColorSpace;map.generateMipmaps=true;map.needsUpdate=true;
    const obj=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,toneMapped:false}));
    obj.name=name;obj.position.set(x,y,z);parent.add(obj);return obj;
  }

  function plate(g,label,number,x,y,z,w){
    if(typeof document==='undefined')return;
    const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128;
    const ctx=canvas.getContext('2d');if(!ctx||typeof ctx.fillText!=='function')return;
    ctx.fillStyle='#232a2d';ctx.fillRect(0,0,512,128);
    ctx.fillStyle='#d8a04f';ctx.fillRect(4,4,124,120);
    ctx.textBaseline='middle';ctx.textAlign='center';ctx.fillStyle='#232627';ctx.font='bold 82px DejaVu Sans, sans-serif';ctx.fillText(number,65,69,116);
    ctx.fillStyle='#e1ddce';ctx.font='bold 76px DejaVu Sans, sans-serif';ctx.fillText(label,318,68,342);
    for(let n=1;n<740;n++){
      ctx.fillStyle=n%2?'#1817144c':'#aab6bf26';
      ctx.fillRect((n*107)%512,(n*n*13+n*7)%127,n%7+1,n%4*.8+.4);
    }
    if(number!=='03'){
      // Rolled lip, enamel loss around fasteners, grime below the top flange.
      for(let i=0;i<18;i++){
        ctx.fillStyle='rgba(13,11,10,'+(.41*(1-i/18)**2)+')';
        ctx.fillRect(0,1+i,512,1);
      }
      ctx.fillStyle='#c5b594aa';ctx.fillRect(0,123,511,2);
      for(const x of [14,496])for(const y of [12,112]){
        ctx.fillStyle='#161711';ctx.fillRect(x-6,y-5,12,12);
        ctx.fillStyle='#afa895';ctx.fillRect(x-4,y-4,8,7);
        ctx.fillStyle='#3a3a30';ctx.fillRect(x-3,y,6,2);
      }
      for(let j=1;j<=184;j++){
        const y=(j*7%13)*.61;
        ctx.fillStyle=j%3?'#776552af':'#d5d3c599';
        ctx.fillRect((j*139)%511,j%2?y:126-y,1+(j*23)%10,1+j%3);
      }
    }
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=2;
    const m=new T.Mesh(new T.PlaneGeometry(w,w/4),new T.MeshStandardMaterial({map,roughness:.8}));
    m.name=label;m.position.set(x,y,z);g.add(m);
  }
  const relay=anchor('03 • basin relay',-2.2,-14,.55);
  const r=parts(relay,'Service plinth and relay cabinet'), wire=parts(relay,'Signal mast and cable',solid,barrel);
  r(0x77736c,0,.08,0,.91,.37,.59);
  r(steel,0,.41,0,.45,.5,.29);r(seam,0,1.11,0,.71,1.03,.42);
  r(0x8d928b,0,1.12,.044,.67,.97,.399);
  r(paint,0,1.42,.255,.63,.29,.036);
  r(steel,0,1.66,0,.84,.067,.61);r(frost,-.083,1.699,-.07,.674,.025,.44);
  for(let j=0;j<6;j++)r(steel,-.042,.782+j*.052,.254,.386,.027,.036);
  for(const a of [-1,1]){
    for(const h of [.72,1.54])r(seam,a*.292,h,.277,.031,.03,.022);
    r(edge,a*.27,1.21,.258,.051,.109,.041);
  }
  wire(steel,-.21,2.12,-.15,.029,1.1,.029);wire(seam,-.21,2.89,-.15,.009,.71,.009);
  wire(oxide,-.21,2.5,-.15,.044,.09,.044);
  wire(seam,.21,1.75,0,.102,.102,.102);
  wire.bar(vinyl,.21,.67,-.11,.53,.42,-.18,.031);wire.bar(vinyl,.53,.42,-.18,.55,-.1,-.29,.031);
  // Supply tether and concrete anchor bolts. Nothing protrudes into the lane.
  for(const a of [-1,1]){
    wire(zinc,.336*a,.302,0,.024,.099,.024);
    wire(iron,.336*a,.275,0,.049,.029,.049);
    wire(steel,.289*a,.476,-.094,.028,.434,.028);
    r(0x6d787a,.322*a,1.089,.234,.029,.888,.044);
    r(0x788587,.269*a,.571,.069,.072,.069,.189);
    r(steel,.353*a,1.179,-.017,.046,.342,.204);
  }
  for(let i=0;i<3;i++)roundRun(wire,i===1?0x997756:vinyl,.016,[[-.344,.978+i*.062,-.092],[-.456-i*.033,.978+i*.062,-.135],[-.438-i*.041,.143,-.196],[-1.043,.05,-.324],[-1.264,-.231,-.431]],.125);
  r(iron,0,.641,.202,.685,.056,.13);r(0x87918c,-.035,1.197,.251,.381,.091,.027);
  for(let j=0;j<6;j++)r(j===0?0xdca65c:0x364042,-.172+j*.059,1.199,.271,.027,.022,.014);
  for(let j=0;j<3;j++)wire(j===2?edge:rust,-.21,1.775+.059*j,-.15,.073-.012*j,.045,.073-.012*j);
  wire(steel,.21,1.922,0,.089,.025,.089);
  r(iron,-.018,.285,0,.589,.055,.432);r(steel,-.018,.371,.158,.516,.069,.054);

  r.bake();wire.bake();plate(relay,'RELAY','03',0,1.42,.275,.59);
  const beacon=parts(relay,'Relay beacon',lamp,barrel);
  beacon(0xff9640,.21,1.849,0,.081,.123,.081);
  const beaconMesh=beacon.bake(),beaconGlow=glow(relay,.21,1.85,.069,1.15);

  // Keep the service apron on the existing walk mesh. No offset geometry,
  // depth fighting, separate draw, or change to the height query. The
  // aggregate material already reads three scales of weather and grit.
  const road=scene.getObjectByName('Wet aggregate, silt and slush')?.material;
  if(road && !road.userData.siltApron) {
    const prepare=road.onBeforeCompile, key=road.customProgramCacheKey();
    road.userData.siltApron=true;
    road.customProgramCacheKey=()=>key+'/wash-apron-v1';
    road.onBeforeCompile=function(shader,renderer){
      prepare.call(this,shader,renderer);
      const anchor='#include <lights_physical_fragment>';
      if(!shader.fragmentShader.includes('vec3 siltPos;'))return;
      shader.fragmentShader=shader.fragmentShader.replace(anchor,`
        // A winter work entrance: dark thawed slab behind a windblown lip,
        // cut joints and a wheel drain. The line is worn away at the sill.
        vec2 bay=vec2(siltPos.x,siltPos.z+40.);
        vec2 footprint=max(fwidth(bay),vec2(.002));
        if(abs(bay.y)<3.12 && bay.x>1.93 && bay.x<5.976){
          float thaw=bay.x-2.41-.16*abs(bay.y)+(.46-frost.r)*.49+
                (grit.r-.44)*.33+detail*.85-.09;
          float floorMask=smoothstep(-.22,.46,thaw)*(1.-smoothstep(2.94,3.097,abs(bay.y)));
          vec2 cuts=abs(fract((bay+vec2(-2.683,.39))/vec2(1.51,1.33)+.5)-.5)*vec2(1.51,1.33);
          vec2 channel=1.-smoothstep(vec2(.004),.008+footprint*.8,cuts);
          float seam=max(channel.x,channel.y)*clamp(.017/min(footprint.x,footprint.y),.0,1.);
          float stain=.51*frost.g+.27*grit.b+.22*grit.g+.24*detail;
          float melt=1.-smoothstep(.348,.569,stain+.057*bay.x-.209);
          float gritAmt=.29+min(.59,detail*1.54)+.42*grit.r+.43*frost.r;
          vec3 floorTint=vec3(.123,.132,.136)*gritAmt;
          floorTint=mix(floorTint,vec3(.061,.044,.028)*gritAmt,
             (1.-smoothstep(.28,.53,frost.b))*.88);
          float stripe=max(abs(bay.y)-1.12,max(2.73-bay.x,bay.x-4.68));
          float worn=smoothstep(.39,.579,stain+lum*.74-.071*grit.r);
          float edgeWidth=.015+.6*max(footprint.x,footprint.y);
          float paint=(1.-smoothstep(.017,.022+edgeWidth,abs(stripe)))*worn;
          floorTint=mix(floorTint,vec3(.448,.253,.06)*gritAmt,paint);
          float drainWidth=abs(bay.x-3.103);
          float drain=(1.-smoothstep(.107,.109+footprint.x,drainWidth))*
            (1.-smoothstep(2.413,2.425+footprint.y,abs(bay.y)));
          float slats=abs(fract(bay.y*13.25+.49)-.5);
          float blade=mix(1.-smoothstep(.116,.145+footprint.y*5.,slats),.36,
              smoothstep(.01,.06,footprint.y));
          float rim=smoothstep(.063,.071+footprint.x,drainWidth)*
            (1.-smoothstep(.081,.103+footprint.x,drainWidth));
          vec3 grating=mix(vec3(.011,.012,.012),vec3(.139,.129,.119),
             max(rim,blade*(1.-smoothstep(.07,.09,drainWidth))))*gritAmt;
          floorTint=mix(floorTint*(1.-seam*.72)*(1.-melt*.59),grating,drain);
          float nearWall=min(5.83-bay.x,2.86-abs(bay.y));
          float shadow=.386+.614*smoothstep(-.03,.43,nearWall);
          float plinth=max(abs(bay.x-3.9)-.36,abs(bay.y)-.57);
          shadow*=.35+.65*smoothstep(-.05,.22,plinth);
          diffuseColor.rgb=mix(diffuseColor.rgb,floorTint*shadow,floorMask);
          roughnessFactor=mix(roughnessFactor,mix(.79,.26,melt)-drain*.107,floorMask);
          metalnessFactor=mix(metalnessFactor,drain*.61,floorMask);
          normal=normalize(mix(normal,nonPerturbedNormal,floorMask*(.72+.17*melt)));
          totalEmissiveRadiance*=1.-.944*floorMask;
          contact=mix(contact,.69+.31*contact,floorMask);
        }
        `+anchor);
    };
    road.needsUpdate=true;
  }

  // The pump house opens onto the lane. Local x increases along the back
  // wall and local +z faces the lane. Service runs hug the existing envelope.
  const bay=anchor('02 • wash return and motor room',3,-40,-Math.PI/2);
  const walls=parts(bay,'Bent steel cable trays / louvres / pipe hangers');
  const pipes=parts(bay,'Insulated return, risers and flexible conduit',solid,pipeShape);
  const strips=parts(bay,'Shouldered tube lights',lamp);
  const fx=1.56,fy=1.44;
  const firebox=furnace(bay,fx,fy,-2.775,1.72,2.13,'Return fan • hot plenum');
  // Vent sill, bevelled cheeks, tie brackets and channel edges. The grating
  // is in front of the fan rather than baked into a flat emissive texture.
  walls(night,fx,fy,-2.808,1.93,2.34,.052);
  for(const a of [-1,1]){
    const x=fx+a*.912;
    walls(blue,x,fy,-2.653,.144,2.34,.323);
    walls(a<0?0x775538:0x545854,x-a*.074,fy,-2.666,.019,2.123,.243);
    walls(iron,x,fy,-2.488,.145,2.329,.043);
    walls(edge,x+a*.062,fy,-2.47,.019,2.32,.025);
    for(const h of [.41,.99,1.85,2.451])pipes(zinc,x,h,-2.454,.026,.026,.026,front);
    walls(iron,fx,fy+a*1.114,-2.641,1.8,.095,.331);
    walls(0x917b60,fx,fy+a*1.061,-2.571,1.81,.02,.212);
  }
  // Ring stiffener, copper cooling vanes and rotating centre hub.
  for(let j=0;j<17;j++){
    const x=fx+(j-8)*.099;
    walls(0x84401c,x,fy,-2.747,.017,2.105,.012);
  }
  for(let i=0;i<17;i++){
    const a=(i-8)*.122;
    walls(night,fx,fy+a,-2.495,1.718,.016,.024);
  }
  for(let i=-6;i<=6;i++)walls(night,fx+i*.128,fy,-2.493,.014,2.11,.018);
  for(const h of [.68,2.198])walls(iron,fx,h,-2.467,1.761,.063,.054);
  hoop(walls,night,fx,fy,-2.569,.727,.071,32);
  hoop(walls,0x673c27,fx,fy,-2.599,.682,.026,32);
  for(const a of [-1,1])walls.bar(iron,fx+a*.78,fy-.82,-2.537,fx-a*.78,fy+.82,-2.537,.051);
  pipes(night,fx,fy,-2.547,.165,.177,.165,front);
  pipes(0x957752,fx,fy,-2.449,.09,.049,.09,front);
  // Rolled leading edge and helical twist catch the glow as one continuous
  // sheet, rather than as three disconnected rectangles per vane.
  const vane=new T.BufferGeometry(),vanePoints=[],vaneUV=[],vaneIndex=[];
  for(let i=0;i<=6;i++)for(let j=0;j<4;j++){
    const v=i/6,u=[0,.12,.63,1][j],r=.096+.562*v;
    const a=.52*v*v+(u-.5)*(.89-.65*v+.188*Math.sin(Math.PI*v));
    vanePoints.push(Math.sin(a)*r,Math.cos(a)*r,(u-.5)*(.054+.057*v)+(j===0?.017:0));
    vaneUV.push(u,v);
    if(i&&j){const k=i*4+j;vaneIndex.push(k-5,k-4,k,k-5,k,k-1)}
  }
  vane.setAttribute('position',new T.Float32BufferAttribute(vanePoints,3));
  vane.setAttribute('uv',new T.Float32BufferAttribute(vaneUV,2));
  vane.setIndex(vaneIndex);vane.computeVertexNormals();
  const impeller=parts(bay,'Six-vane impeller',solid,vane);
  for(let i=0;i<6;i++)impeller(i===3?0x6b4a32:0x3b3331,0,0,0,1,1,1,i*Math.PI/3);
  const fan=impeller.bake();fan.position.set(fx,fy,-2.666);
  const glowHeat=glow(bay,fx,fy-.04,-2.368,3.58);glowHeat.material.color.setHex(0xff863e);
  // Utility chases. The rusting large line bends past a small distribution
  // manifold. Fastening clips bridge to real uprights instead of ending in air.
  walls(steel,-1.197,.188,-2.676,3.10,.18,.25);
  for(const x of [-2.552,-1.39,-.488,.404]){
    walls(0x4b5453,x,1.46,-2.778,.113,2.908,.119);
    walls(edge,x-.051,1.46,-2.708,.021,2.908,.023);
    for(const h of [.392,1.013,1.95,2.69])walls(mica,x,h,-2.618,.131,.046,.336);
  }
  roundRun(pipes,0x697575,.138,[[-2.44,-.14,-2.55],[-2.44,2.37,-2.55],[-.295,2.37,-2.55],[-.295,-.15,-2.55]],.34);
  roundRun(pipes,0x997d56,.069,[[-1.964,-.1,-2.579],[-1.964,2.052,-2.579],[-.93,2.052,-2.579],[-.93,3.14,-2.579]],.216);
  roundRun(pipes,0x586971,.086,[[-1.603,-.1,-2.551],[-1.603,1.761,-2.551],[-.978,1.761,-2.551],[-.978,-.1,-2.551]],.19);
  for(const [x,r] of [[-2.44,.138],[-.295,.138],[-1.964,.069],[-1.603,.086],[-.978,.086]]){
    for(const h of [.236,.936,1.467]){
      pipes(iron,x,h,-2.552,r*1.32,.068,r*1.32);
      pipes(0x919488,x,h+.047,-2.552,r*1.24,.031,r*1.24);
      walls(0x727772,x,h,-2.714,r*1.9,.057,.202);
    }
  }
  // A repaired stretch of pale lagging, marked with two old blue bands and
  // held shut by thin tin straps. Copper bleeds through below the wrap.
  pipes(0xb5ad95,-2.44,.591,-2.55,.15,.596,.15);
  pipes(0x83989b,-2.44,1.24,-2.55,.149,.401,.149);
  for(const [y,h,ink] of [[.352,.044,oxide],[.474,.019,zinc],[.69,.056,blue],
    [.742,.021,blue],[.839,.024,zinc],[1.136,.022,iron],[1.361,.022,zinc]]){
    pipes(ink,-2.44,y,-2.55,.157,h,.157);
  }
  const along=new T.Quaternion().setFromAxisAngle(V(0,0,1),Math.PI/2);
  pipes(0xada588,-1.633,2.37,-2.55,.151,.862,.151,along);
  for(const [x,ink] of [[-2.021,iron],[-1.896,blue],[-1.86,blue],[-1.526,zinc],[-1.228,iron]]){
    pipes(ink,x,2.37,-2.55,.16,.026,.16,along);
  }
  for(const [x,y] of [[-1.964,.52],[-1.603,1.496],[-.978,.563]]){
    pipes(0xb99466,x,y,-2.556,.098,.149,.098);
    pipes(0x78604d,x,y-.077,-2.556,.102,.035,.102);
  }
  // A corroded branch valve, gauge and a ceramic cap.
  pipes(iron,-1.603,1.229,-2.421,.083,.32,.083,front);
  hoop(walls,0x9e3e27,-1.603,1.229,-2.244,.235,.039,20);
  for(let i=0;i<3;i++){
    const a=i*Math.PI*2/3;
    walls.bar(0x9d472c,-1.603,1.229,-2.244,-1.603+.23*Math.cos(a),1.229+.23*Math.sin(a),-2.244,.029);
  }
  pipes(zinc,-1.603,1.229,-2.217,.039,.061,.039,front);
  pipes(night,-2.44,1.743,-2.388,.161,.145,.161,front);
  pipes(porcelain,-2.44,1.743,-2.305,.14,.026,.14,front);
  hoop(walls,0xab9d7f,-2.44,1.743,-2.286,.136,.016,20);
  walls.bar(iron,-2.44,1.743,-2.285,-2.51,1.798,-2.285,.021);
  // Folded hanging ducts, riveted cable tray and pinned ceiling pipes.
  for(const z of [-2.268,-.498]){
    for(const x of [-2.663,-.886,.883,2.541]){
      walls(steel,x,2.858,z,.036,.404,.033);
      walls(edge,x,2.669,z,.13,.04,.512);
    }
    for(const dz of [-.211,.211])walls(iron,0,2.721,z+dz,5.855,.107,.027);
    for(let i=0;i<26;i++)walls(steel,-2.819+i*.225,2.686,z,.078,.034,.453);
    for(let i=-1;i<=1;i++)pipes.bar(i===0?0x725947:vinyl,-2.92,2.75,z+i*.097,2.92,2.75,z+i*.097,.042);
  }
  for(let i=0;i<3;i++){
    const x=.353-i*.075;
    roundRun(pipes,i===1?rust:vinyl,.024,[[x,.022,-2.663],[x,2.747,-2.663],[x,2.747,-.322],[x+.05,2.481,-.322]],.193,2);
  }
  for(const a of [-1,1]){
    // Snow-capped service rail overhead; clear the entire pedestrian lane.
    for(const y of [3.774,4.215])pipes.bar(0x5c574d,a*2.951,y,1.209,a*2.951,y,-2.892,.032);
    for(const z of [1.209,-.431,-2.89])pipes(steel,a*2.951,3.738,z,.036,1.023,.036);
    walls(iron,a*2.865,1.337,-1.706,.106,1.79,1.671);
    walls(a<0?0x4e6d71:0x787565,a*2.792,1.337,-1.706,.077,1.694,1.58);
    walls(a<0?0x648586:0x576361,a*2.748,.966,-1.706,.02,.758,1.552);
    for(const h of [.567,1.376,2.104])walls(zinc,a*2.728,h,-1.706,.053,.05,1.651);
    for(let j=0;j<7;j++)walls(iron,a*2.731,.779+j*.076,-1.855,.073,.037,.697);
    for(let j=0;j<3;j++)roundRun(pipes,j===1?0x957342:iron,.027,[[a*2.72,2.844,-1.224-j*.141],[a*2.72,2.211,-1.224-j*.141]],.06);
    // End fittings around the existing fluorescent work lights.
    walls(iron,a*2.0,2.908,-.6,.196,.055,2.005);
    for(const z of [.34,-1.53])walls(steel,a*2,2.846,z,.148,.105,.061);
    for(const z of [-.99,-.472])walls(iron,a*2.616,.765,z,.092,1.651,.11);
    // Narrow pilot lamps above the terminal blocks.
    strips(a<0?0xd6e8ef:0xffad4e,a*2.699,1.74,-1.521,.033,.045,.29);
  }
  for(const x of [-2.951,-1.476,0,1.476,2.951]){
    pipes(0x56524c,x,3.743,1.207,.031,1.024,.031);
    pipes(oxide,x,3.34,1.207,.058,.135,.058);
  }
  for(const h of [3.776,4.213])pipes.bar(0x55575b,-2.993,h,1.207,2.993,h,1.207,.033);
  // A cable is strapped halfway along the tray; the old rubber one is
  // longer and still passes through the first strap, with a small belly.
  flex(pipes,vinyl,.021,[[-2.89,2.76,-.47],[-2.44,2.33,-.4],[-1.835,2.213,-.381],
    [-1.202,2.373,-.483],[-.771,2.656,-.533],[-.066,2.79,-.56]],14);
  flex(walls,0x5e4330,.027,[[-2.89,2.784,-.5],[-2.427,2.441,-.453],[-1.884,2.348,-.436],
    [-1.223,2.426,-.501],[-.771,2.656,-.595],[-.396,2.588,-.616],[.155,2.721,-.614]],15);
  walls(0x987455,-.771,2.67,-.557,.043,.1,.17);
  // The two service boxes were not installed together. Keep all the hoses
  // tight to the walls and above the wet floor, clear of the open lane.
  flex(pipes,vinyl,.024,[[2.723,2.901,-.644],[2.718,2.542,-.643],[2.579,2.164,-.756],
    [2.504,1.614,-.713],[2.521,.833,-.653],[2.59,.309,-.976],[2.686,.316,-1.296],[2.719,.62,-1.353]],15);
  flex(walls,0x7a492f,.03,[[2.824,2.89,-.787],[2.622,2.218,-.824],[2.545,1.539,-.788],
    [2.541,.736,-.725],[2.623,.411,-.969],[2.737,.548,-1.117]],12);
  for(const y of [1.325,2.188]){
    walls(iron,2.718,y,-.76,.442,.034,.144);
    walls(0x867152,2.498,y,-.76,.038,.066,.151);
  }
  for(const z of [-1.117,-1.353])pipes(iron,2.728,.541,z,.043,.074,.043);
  // A coiled spare lead hangs from a short boss, with a chalky ferrule.
  walls(iron,-2.627,1.511,-.638,.482,.051,.081);
  walls(steel,-2.394,1.547,-.638,.034,.119,.091);
  for(const j of [0,1]){
    const x=-2.485+j*.047;
    flex(pipes,vinyl,.022,[[x,1.46,-.534],[x,1.54,-.636],[x,1.435,-.781],
      [x-.066,.943,-.849],[x-.081,.501+j*.089,-.657],[x-.019,.746,-.485],[x,1.46,-.534]],16);
  }
  pipes(0x83623c,-2.457,1.158,-.508,.034,.106,.034);
  // A repaired cable descends across the warm upper corner of the fan.
  flex(pipes,0x333034,.019,[[2.908,2.475,-1.27],[2.655,2.303,-1.369],
    [2.318,2.201,-1.457],[1.686,2.289,-1.543],[1.149,2.72,-2.065]],12);
  walls(steel,2.88,2.475,-1.27,.092,.132,.104);
  walls(steel,1.149,2.72,-2.068,.097,.104,.095);
  // Needle, index marks, strain-relieved wall panel and wire retention bar.
  for(let j=0;j<=8;j++){
    const a=-2.26+j*.565;
    walls(j>5?0xaf402c:iron,-2.44+.104*Math.sin(a),1.743+.104*Math.cos(a),-2.278,.012,j%2===0 ? .036 : .022,.009,-a);
  }
  pipes(night,-2.44,1.743,-2.274,.024,.015,.024,front);
  for(const a of [-1,1]){
    for(const h of [.386,.883]){
      walls.bar(0x69716f,a*2.616,h,-1.041,a*2.616,h,-.412,.054);
      walls(steel,a*2.723,h,-.472,.24,.053,.065);
      walls(steel,a*2.723,h,-.993,.24,.053,.065);
    }
    for(const z of [-1.018,-2.396]){
      for(const h of [.707,1.939])walls(zinc,a*2.721,h,z,.051,.051,.043);
      walls(iron,a*2.742,1.339,z,.053,.394,.072);
    }
    for(const z of [-1.251,-1.664,-2.069]){
      walls(steel,a*2.716,1.603,z,.084,.177,.266);
      walls(0x252932,a*2.662,1.603,z,.046,.119,.163);
      walls(z===-1.251?rust:0x858c90,a*2.628,1.603,z,.057,.092,.041);
    }
    // Heavy cap plate and channel on the side of the cold supply duct.
    for(const h of [.13,2.385])walls(0x5b666a,a*2.827,h,-1.703,.184,.041,2.137);
  }

  // The canopy edges sit well outside the inner bay. A proper drip channel,
  // dark folded fascia and steel knees make the overhang read in silhouette.
  for(const a of [-1,1]){
    const outer=a*3.16;
    walls(iron,a*3.428,3.072,-1.06,.094,.19,4.906);
    walls(0x665547,a*3.502,3.274,-1.05,.125,.106,4.964);
    walls(0xb7c2c7,a*3.51,3.338,-1.05,.144,.034,4.94);
    walls.bar(0x46494b,a*3.021,2.12,-.4,a*3.021,3.007,1.098,.087);
    walls(0x424748,a*3.021,2.237,-.421,.19,.407,.11);
    for(const y of [2.116,2.38])pipes(0x7f7662,a*3.021,y,-.352,.045,.056,.045,front);
    for(const d of [-.54,-1.61,-2.744]){
      walls(0x675d53,outer,.32,d,.055,1.07,.077);
      walls(0x686b68,outer,1.832,d,.071,2.339,.055);
    }
    // Lapped steel skirt covers the freeze-thaw scars around the footing.
    walls(0x39454c,a*3.185,.285,-1.7,.061,.729,2.51);
    walls(0x88715e,a*3.219,.683,-1.7,.141,.049,2.509);
    for(let i=0;i<10;i++)walls(i===2?rust:0x4b5456,a*3.226,.316,-.576-.238*i,.054,.69,.063);
    // Intake louvres sit behind a snow hood. Warm slits of the return
    // plenum are visible only through the lower courses at the hot end.
    const lz=-2.13, lean=new T.Quaternion().setFromAxisAngle(V(0,0,1),a*.61);
    walls(0x14191a,a*3.188,1.825,lz,.065,1.458,.891);
    for(const s of [-1,1]){
      walls(0x83765f,a*3.213,1.819,lz+s*.458,.139,1.533,.059);
      walls(0x958572,a*3.225,1.819+s*.736,lz,.157,.072,.973);
    }
    for(let j=0;j<12;j++){
      const y=1.18+.117*j;
      if(a>0 && j<6)strips(j===5?0x9b542c:0xcc7544,3.228,y-.016,lz,.01,.041,.807);
      walls(j===2?0x725341:0x536065,a*3.278,y,lz,.037,.126,.823,lean);
    }
    walls(0x52493f,a*3.283,2.611,lz,.295,.049,1.128);
    walls(frost,a*3.355,2.653,lz,.146,.036,1.11);
    // Enamel station number facing each approach. The gaps on both
    // sides of the zero are the bridges of a real cut stencil.
    const x=a*3.218, z=-1.058;
    walls(0x242928,a*3.188,1.859,z,.068,1.232,.896);
    walls(a>0?0x4b747b:0x556965,a*3.225,1.87,z,.032,1.17,.836);
    walls(0x976033,a*3.246,1.386,z,.021,.184,.831);
    for(const y of [1.311,2.43]){
      for(const s of [-1,1])walls(0x40382e,a*3.261,y,z+s*.364,.031,.037,.037);
    }
    for(const u of [-.203,.176]){
      for(const y of [1.649,2.243])walls(porcelain,a*3.245,y,z-u*a,.019,.072,.288);
    }
    for(const u of [-.311,-.095]){
      for(const y of [1.792,2.093])walls(porcelain,a*3.245,y,z-u*a,.019,.211,.072);
    }
    walls(porcelain,a*3.245,1.943,z-.176*a,.019,.074,.288);
    for(const s of [-1,1])walls(porcelain,a*3.245,1.943+s*.147,z-(.176+.108*s)*a,.019,.226,.072);
    // Run-off travels down a half-frozen leader below the weather lip.
    const d=a*3.302;
    roundRun(pipes,a>0?0x73736a:0x70584b,.061,[[a*3.501,3.249,-2.892],
      [a*3.501,2.955,-2.892],[d,2.762,-2.892],[d,.314,-2.892],[d,.083,-3.116]],.085,2);
    for(const y of [.51,1.33,2.493]){
      walls(oxide,a*3.213,y,-2.892,.142,.079,.155);
      pipes(0x52483f,d,y,-2.892,.083,.09,.083);
    }
  }
  walls(0x333938,0,3.092,1.414,6.926,.126,.103);
  walls(0x9aabb0,0,3.278,1.438,7.045,.072,.097);

  walls.bake();pipes.bake();strips.bake();

  const reset=anchor('02 • pump house breaker',3.9,-40,-1.22);
  const b=parts(reset,'Breaker detail'), shell=parts(reset,'Chamfered breaker enclosure',solid,bevel), tube=parts(reset,'Conduit and hinge',solid,pipeShape);
  shell(0x68675f,0,.16,.01,1.09,.49,.64);
  for(const a of [-1,1]){
    b(steel,a*.34,.55,0,.11,.65,.28);b(edge,a*.34,.4,0,.21,.05,.35);
    tube(steel,a*.21,2.45,-.166,.043,1.26,.043);
    for(const h of [2.11,2.66,2.94])tube(oxide,a*.21,h,-.166,.056,.056,.056);
  }
  shell(seam,0,1.34,0,.998,1.27,.44);
  shell(0x476367,0,1.34,.043,.942,1.219,.44);
  shell(0x8d978e,0,1.34,.254,.872,1.15,.055);
  shell(steel,0,1.99,0,1.078,.092,.702);
  b(seam,-.098,1.284,.286,.468,.623,.06);
  b(steel,-.098,1.284,.314,.42,.573,.041);
  b(vinyl,-.098,1.284,.34,.146,.492,.023);
  for(const a of [-1,1]){
    for(const h of [.886,1.84])b(edge,a*.404,h,.293,.042,.042,.034);
    for(const h of [1.054,1.486])b(a===1?frost:seam,a*.161-.098,h,.35,.062,.021,.018);
  }
  b(seam,.272,1.282,.307,.144,.686,.071);
  b(seam,0,.866,.306,.596,.071,.024);
  for(let j=0;j<7;j++)b(wax,-.244+j*.081,.866,.321,.035,.065,.009,-.49);
  for(const h of [1.05,1.58])tube(edge,-.484,h,.205,.032,.185,.032);
  // Double-skin enclosure with return flange, rain hood, compressible
  // gasket, ceramic bushings and feeder lines clamped into the pedestal.
  b(0x424643,0,.372,.015,1.113,.061,.71);
  b(0x343b3c,0,.066,.012,1.139,.125,.723);
  b(0x646763,0,.763,.04,1.041,.109,.519);
  b(0xa08a63,0,1.943,.258,.979,.021,.112);
  for(const a of [-1,1]){
    b(0x487075,.468*a,1.326,.256,.052,1.178,.096);
    b(edge,.467*a,1.358,.299,.012,1.096,.025);
    b(0x989079,.379*a,1.778,.302,.032,.153,.019);
    b(night,.354*a,.538,.141,.076,.172,.031);
    for(const y of [.108,.33]){
      tube(zinc,a*.496,y,.334,.028,.027,.028,front);
      tube(vinyl,a*.475,y+.009,-.347,.023,.035,.023,front);
    }
    for(const y of [1.017,1.522]){
      tube(steel,a*.48,y,.227,.031,.179,.031);tube(0xb2b3ab,a*.48,y+.05,.229,.034,.053,.034);
    }
    for(let i=0;i<5;i++)b(night,.497*a,.94+i*.051,-.026,.034,.028,.25);
    for(let i=0;i<3;i++)tube(i===2?porcelain:oxide,a*.21,2.087+.05*i,-.166,.072-i*.007,.036,.072-i*.007);
    for(const y of [2.483,2.841])b(iron,a*.21,y,-.237,.197,.044,.123);
    roundRun(tube,a>0?0x555154:0x494f52,.027,[[a*.262,.902,.012],[a*.272,.48,.022],[a*.093,.48,.022],[a*.092,.266,.022]],.071,2);
    tube(steel,a*.091,.412,.021,.045,.052,.045);
  }
  for(let i=0;i<3;i++){
    const d=i*.054;
    roundRun(tube,i===1?0x955439:vinyl,.022,[[.432,1.415-d,-.113],[.633+d,1.379-d,-.113],[.625+d,.323-d,-.197],[.412,.323-d,-.22]],.133,3);
  }
  for(const h of [1.229,.712])b(0x786e58,.698,h,-.118,.216,.045,.071);
  // Riveted lower strap, faceplate rim, locking tabs and lever pivot.
  b(0x303637,0,1.765,.286,.758,.221,.012);
  b(0x9a9d97,-.1,1.606,.316,.456,.018,.028);
  b(0x9a9d97,-.1,.961,.316,.456,.018,.028);
  for(const a of [-1,1]){
    b(0x8b867a,a*.231-.097,1.28,.321,.014,.637,.025);
    tube(0x494e50,a*.136-.098,1.281,.36,.055,.094,.055,front);
    tube(zinc,a*.136-.098,1.281,.417,.027,.017,.027,front);
    b(0x647689,.271+a*.088,1.286,.333,.016,.707,.033);
  }
  for(let j=0;j<8;j++)b(0x827f78,.376,1.02+.074*j,.312,j%2 ? .031 : .05,.012,.013);
  b(oxide,0,1.956,.323,.933,.025,.039);
  // Stamped runner, replaceable service tabs and the wear around a pivot.
  // All the marks are geometry in this batch, so the animation still clears
  // the plate. The two sides differ: one has the paper inspection slip.
  b(0x44504b,0,.742,.306,.974,.083,.024);
  b(0x8c8b7c,0,.787,.32,.957,.013,.012);
  for(const a of [-1,1]){
    b(0x364648,a*.421,.745,.321,.089,.055,.013);
    b(0x899391,a*.421,.745,.331,.056,.023,.012);
    tube(0x4e4331,a*.413,1.755,.295,.021,.03,.021,front);
    b(0x222324,a*.413,1.755,.312,.029,.006,.005,.62*a);
    b(0x805831,a*.13-.098,1.276,.34,.073,.179,.011);
    tube(0xb49062,a*.136-.098,1.281,.398,.043,.023,.043,front);
  }
  b(0x393a38,-.505,1.335,-.043,.023,.409,.307);
  b(0xbdb49b,-.519,1.353,-.044,.011,.317,.245);
  b(0x877658,-.527,1.496,-.043,.009,.033,.168);
  for(let j=0;j<6;j++)b(0x5f6360,-.526,1.444-.032*j,-.084,.009,.009,j%2?.083:.124);
  b(oxide,-.527,1.263,.022,.009,.068,.064);
  // Heavy lead at the left shoulder, looped back into the bottom gland.
  flex(tube,0x20282c,.027,[[-.491,1.601,-.113],[-.65,1.506,-.122],
    [-.729,1.064,-.109],[-.702,.645,-.087],[-.522,.571,-.071],[-.257,.732,-.062]],14);
  tube.bar(0x8d7657,-.485,1.6,-.113,-.563,1.58,-.118,.045);
  b(0x635945,-.611,.955,-.105,.288,.036,.083);
  b(0xa29279,-.729,.955,-.105,.064,.063,.083);
  const tell=parts(reset,'Panel underlight',lamp);
  tell(0xefe2bc,0,1.938,.313,.443,.017,.018);
  tell(0xffaf3f,-.341,1.286,.342,.031,.037,.021);tell.bake();

  b.bake();shell.bake();tube.bake();plate(reset,'RESET','02',0,1.764,.295,.674);
  const lever=new T.Group();lever.name='Reset handle';lever.position.set(-.098,1.282,.388);reset.add(lever);
  const handle=parts(lever,'Porcelain switch grip',solid,barrel);
  for(const a of [-1,1]){
    handle(zinc,a*.105,0,.12,.025,.269,.025,front);
    handle(0x403831,a*.105,0,.029,.037,.052,.037,front);
    handle(vinyl,a*.171,0,.259,.057,.033,.057,along);
    handle(0x9e8971,a*.191,0,.259,.026,.012,.026,along);
    handle(0x871e12,a*.147,0,.259,.069,.017,.069,along);
  }
  handle(0xc93c22,0,0,.259,.062,.30,.062,along);
  handle.bake();
  const scale=parts(reset,'Charge ladder',lamp);
  for(let i=0;i<8;i++) scale(0x382e29,.27,1.019+i*.074,.347,.092,.046,.012);
  const meter=scale.bake();

  const cage=anchor('01 • evacuation lift',0,-71);
  const c=parts(cage,'Hoist grid and steelwork');
  c(steel,0,.025,-1.41,4.66,.238,3.27);c(seam,0,.103,-1.377,4.49,.093,2.91);
  c(steel,0,3.51,-1.41,4.78,.24,3.37);c(seam,0,3.31,-1.4,4.36,.21,3);
  c(0x31393b,0,1.75,-2.98,4.53,3.34,.145);
  for(let i=0;i<22;i++) c(i%3===0?0x3e4547:0x41494b,-2.15+i*.202,1.69,-2.873,.137,3.25,.068);
  for(const a of [-1,1]){
    for(const z of [-2.84,-.1]) {
      c(steel,a*2.15,2.24,z,.254,4.85,.25);
      c(edge,a*2.15,2.24,z+.127,.28,4.85,.04);
      c(oxide,a*2.15,.34,z,.36,.55,.33);
    }
    c(a<0?0x536971:0x51534e,a*2.16,1.45,-1.42,.086,2.97,2.86);
    c.bar(edge,a*2.06,.16,-2.81,a*2.06,3.15,-.12,.1);
    c(paint,a*1.88,1.62,.051,.214,3.18,.22);
    c(seam,a*1.876,1.73,.174,.147,2.82,.038);
    for(let i=0;i<11;i++){
      const worn=i===(a<0?2:7)||i===0;
      c(worn?0xae8550:wax,1.875*a,.464+i*.254,.198,worn?.112:.165,.075,.017,a*.53);
    }
    c.bar(steel,a*2.15,4.59,-.1,a*1.36,6.09,-.1,.16);
    c.bar(steel,a*2.15,4.59,-2.8,a*1.36,6.09,-.1,.16);
    c.bar(vinyl,a*1.06,3.52,-.12,a*.64,6.04,-.12,.045);
    c(paint,a*1.438,1.19,-2.694,1.225,.072,.085);
    c(steel,a*1.97,.706,-2.689,.064,1.14,.084);
  }
  c(steel,0,6.1,-.1,2.97,.26,.29);
  c(steel,0,4.59,-.1,4.53,.237,.27);
  c(seam,0,3.3,.061,4.67,.526,.307);
  c(oxide,0,3.57,.061,4.75,.036,.45);
  c(0x465353,0,.058,.516,3.75,.125,.846);
  for(let i=0;i<5;i++)c(steel,0,.124,.284+i*.137,3.69,.021,.045);
  // A double-rope hoist. Upper guard rails give the frame an unmistakable
  // scale from the far end of the basin; no uprights enter the moving lane.
  const rig=parts(cage,'Hoist guylines, sheaves and protected ladder',solid,new T.CylinderGeometry(1,1,1,6));
  const work=parts(cage,'Portal lamps and recessed slats',lamp);
  const banks=[];
  for(const a of [-1,1]){
    const drum=a*.889;
    c(0x465156,drum,5.608,-.123,.263,1.523,.327);
    c(0x4a555f,drum,6.07,.018,.196,.636,.214);
    c.bar(iron,a*2.166,3.543,-.239,a*.914,5.819,-.241,.117);
    c(0x6b685c,a*1.887,3.694,-.433,.713,.094,.892);
    hoop(c,steel,drum,5.869,.048,.51,.079,28);
    hoop(c,0x866042,drum,5.869,.091,.427,.036,25);
    rig(iron,drum,5.869,.079,.136,.288,.136,front);
    rig(zinc,drum,5.869,.248,.076,.068,.076,front);
    for(let j=0;j<6;j++){
      const t=j*Math.PI/3;
      c.bar(steel,drum,5.869,.077,drum+.48*Math.cos(t),5.869+.48*Math.sin(t),.077,.053);
    }
    for(const d of [-1,1]){
      rig.bar(night,drum+.53*d,5.906,.068,drum+.481*d,3.562,-.232,.022);
      rig(iron,drum+.481*d,3.765,-.232,.047,.381,.047);
    }
    for(const y of [3.941,4.454]){
      rig.bar(0x836f56,a*2.303,y,.279,a*2.303,y,-2.907,.034);
      rig.bar(mica,0,y,.273,a*2.303,y,.273,.033);
    }
    for(const z of [.269,-1.259,-2.903])rig(0x8c7454,a*2.303,4.032,z,.043,.931,.043);
    rig(0x89795d,a*.835,4.032,.273,.033,.931,.033);
    c(0x4a4c4c,a*2.192,.116,-.55,.426,.422,1.405);
    c(steel,a*2.172,1.695,.06,.103,2.503,.084);
    c(night,a*2.178,2.627,.079,.339,.401,.221);
    c(0x8a8171,a*2.177,2.617,.186,.276,.339,.064);
    work(0xffd291,a*2.177,2.618,.223,.178,.238,.066);
    for(const h of [2.497,2.578,2.658,2.741])c(steel,a*2.178,h,.263,.215,.019,.027);
    for(const h of [.2,.769,1.365,2.317,2.981]){
      c(0x686863,a*2.145,h,.133,.325,.123,.114);
      for(const d of [-1,1])rig(zinc,a*2.145+d*.086,h,.205,.023,.027,.023,front);
    }
    // Light leaks between back slats. Grid is deliberately inactive below
    // the lamp so that the dark handhold and kick-plate remain readable.
    const bx=a*1.325;
    banks.push(furnace(cage,bx,1.695,-2.777,1.053,2.608,'Machine room transfer grille'));
    for(let j=0;j<15;j++)c(0x433627,bx,.514+.167*j,-2.711,1.123,.047,.082);
    for(const d of [-1,1])c(iron,bx+d*.458,1.704,-2.699,.046,2.691,.113);
    c(iron,bx,1.704,-2.696,.027,2.693,.053);
    for(const h of [.344,2.997])c(steel,bx,h,-2.686,1.133,.157,.216);
    c(night,a*1.764,1.741,-2.419,.104,2.721,.118);
    c(steel,a*1.044,1.693,-2.456,.051,2.744,.097);
    c(0xa2835d,a*1.309,1.033,-2.362,1.313,.069,.074);
    for(const z of [-.691,-1.582,-2.439]){
      c(steel,a*1.973,1.477,z,.068,2.66,.089);
      c(0x93744d,a*1.915,1.034,z,.141,.074,.095);
    }
    c(0xac8f61,a*1.838,1.034,-1.488,.065,.074,2.481);
    for(const y of [.783,1.506,2.114,2.682])c(iron,a*1.998,y,-1.531,.076,.066,2.855);
    // Cable guide running from the upper beam into the latch mechanism.
    roundRun(rig,vinyl,.026,[[a*1.294,3.729,-.511],[a*2.38,3.684,-.505],[a*2.38,1.784,-.505],[a*2.222,1.78,-.505]],.131);
    for(const h of [2.312,2.996])c(steel,a*2.323,h,-.49,.183,.038,.12);
    for(const j of [0,1,2])c(0x737c7d,a*(.196+j*.628),.132,.521,.047,.037,.815);
    c(0x654c36,a*1.886,.098,.527,.056,.113,.941);
  }
  c(night,0,3.604,.203,4.761,.086,.163);
  c(0x978472,0,3.555,.284,4.661,.036,.024);
  c(0x4a504b,0,3.305,.251,1.604,.434,.071);
  c(iron,0,3.075,.226,4.636,.073,.083);
  for(let j=0;j<14;j++)c(j%3?steel:iron,-1.983+j*.305,3.305,.224,.084,.409,.026);
  // Meltwater hugs the exposed ledge, not the whole façade. Broken frost
  // catches the sky along the windward post, hood and outside stair.
  for(const [x,w,h] of [[-1.77,1.21,.057],[-.715,.922,.043],[.088,.61,.032],[1.77,.784,.039]]){
    c(0xb2bbc1,x,3.637+h*.5,.203,w,h,.159);
  }
  for(const a of [-1,1]){
    c(0x737c78,a*2.177,2.86,.139,.422,.046,.331);
    c(0xbbc2c6,a*2.206,2.889,.154,a<0?.342:.207,.034,.292);
    c(0x839299,a*2.263,.34,-.28,.203,.033,.78);
    // Guard cage round the status lens; worn cream enamel on the rim.
    c(iron,a*1.635,3.293,.242,.711,.181,.058);
    for(const x of [1.366,1.545,1.724,1.903])c(0x877965,a*x,3.29,.282,.023,.147,.033);
    c(0x978466,a*1.635,3.37,.279,.625,.024,.027);
  }
  // Slack auxiliary leads on the service side contrast with the taut
  // vertical lines above the cage; neither hangs into the doorway.
  flex(rig,vinyl,.031,[[-1.368,5.935,.046],[-1.362,5.429,.077],
    [-1.633,4.951,.178],[-1.973,4.814,.143],[-2.196,4.604,.065]],12);
  flex(rig,0x725236,.019,[[.904,5.723,.081],[1.075,4.958,.104],
    [1.766,4.106,.316],[2.203,4.197,.342],[2.291,4.462,.284]],12);
  flex(rig,vinyl,.032,[[2.197,3.46,.142],[2.521,3.173,.124],[2.629,2.325,.016],
    [2.567,1.266,-.085],[2.411,.768,.098],[2.203,.752,.137]],15);
  flex(rig,0x684b32,.016,[[2.187,3.342,.109],[2.461,3.015,.131],
    [2.551,2.083,.023],[2.488,1.519,.071],[2.189,1.356,.162]],12);
  c(0x807158,2.394,2.043,.019,.509,.058,.142);
  c(mica,2.201,1.739,.137,.326,.473,.213);
  c(iron,2.201,1.748,.249,.28,.395,.039);
  c(0xb19465,2.201,1.832,.277,.192,.084,.023);
  for(const x of [2.134,2.247])rig(x<2.2?0x99412b:steel,x,1.669,.296,.043,.063,.043,front);
  for(const x of [-2.536,-2.094])rig(iron,x,1.893,-.526,.041,3.772,.041);
  for(let j=0;j<12;j++)rig.bar(0x7d7567,-2.537,.275+j*.301,-.53,-2.094,.275+j*.301,-.53,.026);
  for(let i=0;i<5;i++)c(0x7b806e,0,.155,-.491-i*.456,3.885,.019,.046);
  c(night,0,1.685,-2.765,1.471,2.67,.113);
  c(steel,0,1.703,-2.675,1.365,2.572,.083);
  for(const h of [.552,1.028,2.242,2.826])c(0x52585a,0,h,-2.606,1.349,.056,.078);
  for(const x of [-.551,.551])c(iron,x,1.668,-2.562,.048,2.609,.067);
  // The transfer grilles flank an old hinged inspection cover. A short
  // loop fits between the cover and the wall, behind the handrails.
  c(0x2c373d,-.094,1.617,-2.601,.803,.92,.081);
  c(0x60787a,-.094,1.625,-2.546,.762,.861,.057);
  c(0x8a8374,-.094,2.05,-2.529,.804,.033,.088);
  for(let i=0;i<5;i++)c(0x313b3e,-.144,1.38+i*.058,-2.512,.423,.029,.047);
  for(const y of [1.329,1.903])rig(0x928b78,-.469,y,-2.522,.032,.132,.032);
  c(0xb6af90,-.241,1.863,-2.509,.299,.148,.019);
  c(0x635746,-.242,1.873,-2.497,.241,.023,.011);
  c(0x282d30,.199,1.641,-2.488,.029,.208,.082);
  flex(rig,vinyl,.021,[[.286,1.875,-2.548],[.444,1.756,-2.473],[.422,1.277,-2.427],
    [.329,1.123,-2.494],[.058,1.218,-2.549]],12);
  c(0x353638,-1.84,1.034,-1.499,.092,.091,1.228);
  c(0x514733,1.84,1.034,-1.274,.092,.091,.886);
  for(const a of [-1,1])c(0x78756a,a*1.015,.157,-1.438,.041,.024,2.235);
  rig.bake();work.bake();

  c.bake();plate(cage,'LIFT','01',0,3.305,.295,1.525);
  const cabin=parts(cage,'Cabin work lights',lamp);
  cabin(0xffcd8f,0,3.154,-1.54,2.6,.119,.141);cabin(0xffb667,0,2.54,-2.76,1.04,.082,.048);cabin.bake();
  const hoist=parts(cage,'Gate condition lamps',lamp);
  for(const a of [-1,1])hoist(0xff8d40,a*1.635,3.293,.241,.593,.105,.067);
  const status=hoist.bake(),signal=glow(cage,0,2.508,-2.477,3.95);
  const wash=new T.PointLight(0xffb169,13,5.65,1.82);
  wash.name='Cage tungsten practical';wash.position.set(0,2.72,-1.74);cage.add(wash);
  const doors=[-1,1].map(a=>{
    const door=parts(cage,a<0?'West gate':'East gate');
    for(const x of [.057,1.71])door(steel,a*x,1.545,-.061,.113,2.791,.117);
    for(const y of [.216,.83,1.32,2.89])door(steel,a*.898,y,-.05,1.766,.092,.111);
    for(let j=0;j<13;j++)door(j%2?steel:edge,a*(.137+j*.124),1.58,-.088,.023,2.683,.029);
    for(let i=0;i<6;i++) {
      const x=.118+i*.259;
      door.bar(steel,a*x,.277,-.039,a*(x+.259),2.855,-.039,.035);
      door.bar(steel,a*(x+.259),.277,-.037,a*x,2.855,-.037,.035);
    }
    door(a<0?0x577070:0x4a5756,a*.866,.54,-.029,1.578,.507,.045);
    for(let j=0;j<9;j++)door(0x616969,a*(.173+j*.173),.548,.01,.043,.421,.033);
    for(const y of [.312,.791])door(0x1d272b,a*.877,y,.028,1.572,.029,.028);
    for(const y of [1.289,1.357])door(0x896849,a*.87,y,.048,1.555,.013,.018);
    for(const y of [1.297,2.672])for(const x of [.158,1.574])door(zinc,a*x,y,.066,.039,.039,.02);
    door(a<0?0x866c40:0x705236,a*.86,1.32,.024,1.72,.149,.044);
    door(0x9e8665,a*.136,1.614,.073,.051,.32,.069);
    for(const y of [1.434,1.789]){
      door(iron,a*.136,y,.052,.121,.068,.151);
      door(zinc,a*.136,y,.136,.042,.042,.019);
    }
    if(a<0){
      door(0x656e68,-1.339,.524,.048,.511,.319,.075);
      for(const y of [.411,.629])for(const x of [-1.544,-1.143])door(zinc,x,y,.094,.042,.038,.024);
    }
    return door.bake();
  });
  let travel=0,level=-1,prior=-1;
  function update(dt,time,s){
    const on=s.phase>=2,active=s.stage==='charge',resetting=s.stage==='approach';
    const pct=on?1:(active||resetting?Math.min(1,Math.max(0,s.progress||0)):0);
    lever.rotation.x=(resetting?1-pct:active||on?0:1)*1.64-.82;
    const count=Math.floor(pct*8+.0001),state=count+(resetting?10:0)+(on?20:0);
    if(level!==state){
      for(let i=0;i<8;i++)meter.setColorAt(i,color.setHex(i<count?(on?0xbeedff:0xffc065):0x3b302a));
      meter.instanceColor.needsUpdate=true;level=state;
    }
    fan.rotation.z-=dt*(1.9+3.7*pct);
    glowHeat.material.opacity=.172+.019*Math.sin(time*3.65);
    firebox.material.color.setScalar(.92+.017*Math.sin(time*6.2)+.04*pct);
    const unlocked=s.stage==='done'||(s.stage==='gate'&&s.total>0&&s.cleared>=s.total);
    const code=(s.phase>0?1:0)+(on?2:0)+(unlocked?4:0);
    if(code!==prior){
      lampColor(beaconMesh,s.phase>0?0xc7e2ec:0xff9936);
      beaconGlow.material.color.setHex(s.phase>0?0xb4d7ff:0xff8328);
      for(let i=0;i<2;i++)status.setColorAt(i,color.setHex(unlocked?0xc1edff:on?0xffbf53:0x8f4126));
      status.instanceColor.needsUpdate=true;prior=code;
    }
    beaconGlow.material.opacity=s.phase===0 ? .51+.29*Math.sin(time*5.1) : .22;
    travel=unlocked?Math.min(1,travel+Math.max(dt,0)/1.32):0;
    const offset=1.745*travel*travel*(3-2*travel);
    doors[0].position.x=-offset;doors[1].position.x=offset;
    signal.material.opacity=.31+.25*travel;wash.intensity=on?17+travel*4:8;
    for(const slit of banks)slit.material.color.setScalar(on ? .83+.17*travel : .44);
  }
  contact(reset,3.18,2.53,0,-.056);contact(cage,6.4,5.4,0,-.398);contact(relay,2.69,2.03);
  update(0,0,{phase:0,stage:'relay'});
  return {update};
}
