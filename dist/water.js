// Limited-resolution planar reflection for one shallow flooded wheel rut.
// Keep it independent from collision and all mission state.
export function installWater(T,scene,renderer,world){
 const no={update(){},invalidate(){}};
 if(!renderer.setRenderTarget || !renderer.getRenderTarget)return no;
 const x=-1.55,z=1.05,sx=.48,sz=.76;
 let lo=Infinity,hi=-Infinity;
 for(let i=0;i<=12;i++)for(let j=0;j<=12;j++){
  const g=world.ground(x+(i/6-1)*sx,z+(j/6-1)*sz);
  lo=Math.min(g,lo);hi=Math.max(g,hi);
 }
 const y=(hi+lo)/2+.007;
 const t=new T.WebGLRenderTarget(192,144,{type:T.UnsignedByteType,minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:true,stencilBuffer:false});
 t.texture.colorSpace=T.LinearSRGBColorSpace;t.texture.generateMipmaps=false;
 const mirror=new T.PerspectiveCamera(), UV=new T.Matrix4(), raw=new T.Matrix4();
 const normal=new T.Vector3(0,1,0), plane=new T.Plane(), pos=new T.Vector3(x,y,z);
 const refpos=new T.Vector3(), target=new T.Vector3(), cameraDir=new T.Vector3(), cameraUp=new T.Vector3();
 const rotation=new T.Matrix4(), q=new T.Vector4(), cv=new T.Vector4(), lastPos=new T.Vector3(Infinity,Infinity,Infinity), lastDir=new T.Vector3();
 const inside=new T.Vector3(),frustum=new T.Frustum();
 // A sphere around the rut projects almost a metre above the actual
 // surface. Panning just above the water could therefore request a whole
 // second scene after the last reflecting pixel had left the screen.
 const footprint=new T.Box3(new T.Vector3(x-sx,y,z-sz),new T.Vector3(x+sx,y,z+sz)).expandByScalar(.012);
 const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.FrontSide,uniforms:{mirrorMap:{value:t.texture},mapCoord:{value:UV},clock:{value:0},mirrorReady:{value:0}},
 vertexShader:`uniform mat4 mapCoord;varying vec2 vP;varying vec3 vW;varying vec4 vProjected;
 void main(){vP=uv*2.-1.;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vProjected=mapCoord*w;gl_Position=projectionMatrix*viewMatrix*w;}`,
 fragmentShader:`uniform sampler2D mirrorMap;uniform float clock;uniform float mirrorReady;
 varying vec2 vP;varying vec3 vW;varying vec4 vProjected;
 float grain(vec2 p){
   vec3 h=fract(vec3(p.xyx)*.1031);
   h+=dot(h,h.yzx+33.33);
   return fract((h.x+h.y)*h.z);
 }
 float sediment(vec2 p){
   vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
   return mix(mix(grain(i),grain(i+vec2(1,0)),f.x),
     mix(grain(i+vec2(0,1)),grain(i+vec2(1)),f.x),f.y);
 }
 void main(){
   vec2 bed=vW.xz;
   float deposits=sediment(bed*vec2(28.,17.));
   float edge=length(vP*vec2(1.,.97)) + .16*(sediment(bed*8.5)-.5)
     + .095*(deposits-.5) + .034*sin(16.*vP.y+2.*vP.x);
   float film=1.-smoothstep(.81,1.,edge);
   if(film<.007)discard;
   vec2 q=vProjected.xy/max(.001,vProjected.w);
   vec2 waves=vec2(sin(vW.z*26.8+clock*.8),cos(vW.x*37.-clock*1.03));
   float shelf=smoothstep(.58,.90,edge);
   q+=waves*mix(.00062,.00014,shelf);
   vec2 d=vec2(mix(.0014,.0042,shelf),.0011);
   vec2 crop=clamp(q,vec2(.007),vec2(.993));
   vec3 reflected=vec3(0.);
   if(mirrorReady>.001){
     reflected=texture2D(mirrorMap,crop).rgb*.64;
     reflected+=(texture2D(mirrorMap,crop+d).rgb+texture2D(mirrorMap,crop-d).rgb)*.18;
   }
   vec3 mud=mix(vec3(.026,.029,.030),vec3(.054,.058,.057),deposits);
   float graze=pow(1.-max(.0,normalize(cameraPosition-vW).y),4.);
   float viewport=smoothstep(.007,.045,min(min(q.x,q.y),1.-max(q.x,q.y)));
   float s=(.095+graze*.77)*(1.-shelf*.65)*mirrorReady*viewport;
   vec3 water=mix(mud,reflected,s);
   // Opaque sediment peeks through the refrozen rim. Keep the rim itself
   // translucent so the base snow/gravel still shows, never a painted decal.
   float rim=smoothstep(.70,.94,edge)*smoothstep(.52,.83,deposits);
   water=mix(water,vec3(.155,.18,.2),rim*.57);
   gl_FragColor=vec4(water,film*mix(.77,.38,shelf));
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }`});
 const mesh=new T.Mesh(new T.PlaneGeometry(sx*2,sz*2),mat);mesh.rotation.x=-Math.PI/2;mesh.position.copy(pos);mesh.renderOrder=3;scene.add(mesh);
 // Only texels under this planar patch can ever be sampled. Bound all
 // four projected corners, not just the centre. Three pixels on each side
 // cover the wave offset, the two blur taps and the bilinear footprint.
 // Crossing the projection pole has no finite bound: use the whole target.
 const corner=new T.Vector4(),sampleUV=new T.Matrix4();
 function cropReflection(){
  let x0=1,y0=1,x1=0,y1=0;
  for(let i=0;i<4;i++){
   corner.set(x+(i&1?sx:-sx),y,z+(i&2?sz:-sz),1).applyMatrix4(sampleUV);
   if(!(corner.w>.001))return false;
   const u=corner.x/corner.w,v=corner.y/corner.w;
   x0=Math.min(x0,u);x1=Math.max(x1,u);y0=Math.min(y0,v);y1=Math.max(y1,v);
  }
  const w=t.width,h=t.height;
  const l=Math.max(0,Math.floor(w*x0)-3),b=Math.max(0,Math.floor(h*y0)-3);
  const r=Math.min(w,Math.ceil(w*x1)+3),a=Math.min(h,Math.ceil(h*y1)+3);
  if(!(r>l&&a>b))return false;
  t.scissor.set(l,b,r-l,a-b);
  return true;
 }
 // This tag applies only to this one target and its own reflected camera.
 // It never opts arbitrary offscreen, gameplay or shadow views into culling.
 mirror.userData.siltReflection=t;
 let last=-100, time=-1, failed=false, captured=false, mix=0;
 let lastFocalX=0,lastFocalY=0;
 function invalidate(){
  last=-100;time=-1;failed=captured=false;mix=0;lastFocalX=lastFocalY=0;
  mat.uniforms.mirrorReady.value=0;
  lastPos.set(Infinity,Infinity,Infinity);lastDir.set(0,0,0);
 }
 return {invalidate,update(camera,now,quiet,mobile=false,pressured=false){
  mat.uniforms.clock.value=quiet?0:now;
  const fade=quiet?1:Math.max(0,Math.min(.05,time<0?1/60:now-time))*9.6;time=now;
  if(pressured||failed){
   // Keep the bounded sediment and ice, but drop the extra world draw.
   // Fade the old image, never try to reflect an incomplete target.
   mix=Math.max(0,mix-fade);
   mat.uniforms.mirrorReady.value=mix;
   return;
  }
  if(captured){
    mix=Math.min(1,mix+fade);
    mat.uniforms.mirrorReady.value=mix;
  }
  if(camera.position.y<=y+.05)return;
  inside.copy(pos).project(camera);
  if(inside.z<-1||inside.z>1.2||Math.abs(inside.x)>1.43||Math.abs(inside.y)>1.50||camera.position.distanceToSquared(pos)>190)return;
  raw.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  if(!frustum.setFromProjectionMatrix(raw).intersectsBox(footprint))return;
  camera.getWorldDirection(cameraDir);
  const visibleFor=quiet?Infinity:mobile?.88:.56;
  if(now-last<(mobile?.145:.06)&&last>=0)return;
  const focal=camera.projectionMatrix.elements;
  const sameLens=Math.abs(focal[0]-lastFocalX)<.04&&Math.abs(focal[5]-lastFocalY)<.04;
  if(sameLens&&now-last<visibleFor&&camera.position.distanceToSquared(lastPos)<.0009&&cameraDir.dot(lastDir)>.9992)return;
  rotation.extractRotation(camera.matrixWorld);cameraUp.copy(camera.up).applyMatrix4(rotation).reflect(normal);
  refpos.copy(camera.position);refpos.y=2*y-refpos.y;
  target.copy(cameraDir).reflect(normal).add(refpos);
  mirror.position.copy(refpos);mirror.up.copy(cameraUp);mirror.lookAt(target);
  mirror.near=camera.near;mirror.far=camera.far;mirror.projectionMatrix.copy(camera.projectionMatrix);mirror.updateMatrixWorld();
  sampleUV.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1);
  sampleUV.multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);
  plane.setFromNormalAndCoplanarPoint(normal,pos).applyMatrix4(mirror.matrixWorldInverse);
  cv.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant);
  const p=mirror.projectionMatrix.elements;
  q.set((Math.sign(cv.x)+p[8])/p[0],(Math.sign(cv.y)+p[9])/p[5],-1,(1+p[10])/p[14]);
  const dot=cv.dot(q);if(Math.abs(dot)<.01)return;
  cv.multiplyScalar(2/dot);
  p[2]=cv.x;p[6]=cv.y;p[10]=cv.z+1-.005;p[14]=cv.w;
  mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
  const previous=renderer.getRenderTarget(), auto=renderer.autoClear;
  t.scissorTest=mobile&&cropReflection();
  mesh.visible=false;
  try{
    renderer.setRenderTarget(t);renderer.autoClear=true;renderer.render(scene,mirror);
    UV.copy(sampleUV);
    last=now;lastPos.copy(camera.position);lastDir.copy(cameraDir);
    lastFocalX=focal[0];lastFocalY=focal[5];
    if(!captured){captured=true;mix=1;}
    mat.uniforms.mirrorReady.value=mix;
  }catch{
    failed=true;captured=false;mix=0;
    mat.uniforms.mirrorReady.value=0;
  }finally{renderer.setRenderTarget(previous);renderer.autoClear=auto;mesh.visible=true;}
 }};
}
