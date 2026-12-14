// An optional display-space lens, composited after the two 3D scenes and
// before the DOM. The framebuffer already includes exposure, ACES and sRGB.
export const LENS_PIXEL_LIMIT=2_100_000;
export const MOBILE_LENS_PIXEL_LIMIT=1_300_000; // 5.2 MB RGBA8 maximum
const limit=(x,a,b,fallback=0)=>Number.isFinite(x)?Math.max(a,Math.min(b,x)):fallback;
const unit=(x,fallback=0)=>limit(x,0,1,fallback);
export function allowLens({mobile=false,quiet=false,low=false,preset,pressured=false,width,height,strength=1}){
  return !mobile&&!quiet&&!low&&preset!=='low'&&!pressured&&unit(strength)>0&&
    Number.isInteger(width)&&Number.isInteger(height)&&width>=2&&height>=2&&width*height<=LENS_PIXEL_LIMIT;
}

// Phones never run the desktop sensor shader, not even at High quality.
// Require an explicit capture strength so stale or incomplete state is safe.
export function allowMobileLens({mobile,quiet,low,preset,pressured,width,height,strength}){
  return mobile===true&&!quiet&&!low&&preset!=='low'&&!pressured&&unit(strength)>0&&
    Number.isInteger(width)&&Number.isInteger(height)&&width>=2&&height>=2&&
    width*height<=MOBILE_LENS_PIXEL_LIMIT;
}

// Inverse-warp radius uses the sensor half-diagonal, not independently
// normalized x/y. The derivative stays positive, the corners are fixed and
// every source coordinate is reachable without sampling outside the image.
export function lensScale(r2,strength=1,focus=0){
  const r=unit(r2);
  return 1-unit(strength)*(1-.78*unit(focus))*(.275-r*(.19+.085*r));
}
export function lensUV(x,y,aspect=1,strength=1,focus=0){
  x=limit(x,-1,1);y=limit(y,-1,1);
  const a=limit(aspect,.0001,10000,1),scale=lensScale((x*x*a*a+y*y)/(a*a+1),strength,focus);
  return [.5+.5*x*scale,.5+.5*y*scale];
}

// One reusable 384 KiB plate, not a render target or a time-varying noise
// buffer. RG: refracting drops and dragged droplets. B: oil/dust/scratches.
// A: a branching hairline fracture and spatter revealed by the damage envelope.
function plateTexture(T){
  const w=384,h=256,data=new Uint8Array(w*h*4);
  let seed=0x73a74f32;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<data.length;i+=4)data[i]=data[i+1]=128;
  function spot(x,y,rx,ry,channel,value){
    const x0=Math.max(0,Math.floor(x-rx)),x1=Math.min(w-1,x+rx);
    for(let j=Math.max(0,Math.floor(y-ry));j<=Math.min(h-1,y+ry);j++){
      const v=(j-y)/ry;
      for(let i=x0;i<=x1;i++){
        const u=(i-x)/rx,fall=1-u*u-v*v;
        if(fall<=0)continue;
        const k=4*(j*w+i)+channel;
        if(channel===0){
          const m=value*Math.min(1,fall*4);
          data[k]=128+u*m; data[k+1]=128+v*m;
        }else data[k]=Math.max(data[k],value*fall);
      }
    }
  }
  for(let i=0;i<410;i++){
    const r=.6+rand()*1.8;
    spot(rand()*w,rand()*h,r,r,2,35+rand()*136);
  }
  for(let i=0;i<25;i++){
    const x=rand()*w,y=rand()*h;
    spot(x,y,rand()*27+9,rand()*10+5,2,35+rand()*70);
    for(let j=0;j<24;j++)spot(x+j*.73,y+j*.33,.8,.84,2,105);
  }
  for(let i=0;i<69;i++){
    const x=rand()*w,y=rand()*h,r=1.1+rand()**3*6;
    if(r>4)spot(x,y+1.48*r,.39*r,2.1*r,0,43);
    spot(x,y,r,r*1.22,0,113);
  }
  for(let k=0;k<9;k++){
    let x=.89*w,y=.78*h,a=k*.698;
    for(let i=0,n=32+rand()*83;i<n;i++){
      if(i%10===0)a+=(rand()-.5)*.85;
      x+=Math.cos(a)*.62;y+=Math.sin(a)*.62;
      spot(x,y,.97,1.12,3,240*(1-i/n));
    }
  }
  for(let i=0;i<75;i++)spot(rand()*w*.24,h*(.08+rand()*.3),.9+rand()*4,.9+rand()*6,3,90+rand()*136);
  const plate=new T.DataTexture(data,w,h);
  plate.minFilter=plate.magFilter=T.LinearFilter;plate.needsUpdate=true;
  return plate;
}

const glass=`
  varying vec2 p;
  uniform sampler2D source,plate;
  uniform vec2 pan,pitchPx;
  uniform vec3 practical;
  uniform float ratio,amplitude,warp,energy,sensorFrame,blocks,exposure,whiteBias,wet,damage;
  uniform bool economy;
  float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
  vec3 imageAt(vec2 uv){return texture2D(source,clamp(uv,.0,1.)).rgb;}
  void main(){
    vec2 pixel=.5+.5*p;
    vec2 sensor=vec2(p.x*ratio,p.y);
    float r=dot(sensor,sensor)/(1.+ratio*ratio);
    float scale=1.-warp*(.275-r*(.19+.085*r));
    // Continuous pan skew; no horizontal bands, line interlace or scanlines.
    vec2 uv=.5+.5*p*scale+pan*p.y*.0038;
    vec4 plateAt=vec4(.501961,.501961,0.,0.);
    vec2 drop=vec2(0.);
    if(!economy){
      plateAt=texture2D(plate,pixel);
      drop=(plateAt.rg-vec2(128./255.))*wet*amplitude;
      uv+=drop*vec2(.018/ratio,.018);
      // A brief low-bitrate excursion on a fast pan. The game never freezes.
      if(blocks>0.){
        vec2 size=pitchPx*vec2(10.,8.);
        uv=mix(uv,(floor(uv/size)+.5)*size,blocks*smoothstep(.015,.38,r));
      }
    }
    vec3 c=imageAt(uv);
    float level=luma(c);
    if(!economy){
      // Two flanking samples do four jobs: lateral CA, axial softness,
      // short motion smear and local highlight bleed. Keep the centre sharp.
      vec2 chroma=p*(.00016+.00148*r+.0019*energy*r)*amplitude;
      vec2 streak=pan*(.003+.0018*r)+p*(energy*.003*r*amplitude);
      vec2 d=chroma+streak;
      vec3 plus=imageAt(uv+d),minus=imageAt(uv-d);
      float blur=clamp(dot(pan,pan)*.45+.24*r+energy*.16,0.,.72);
      vec3 shoulders=(plus+minus)*.5;
      vec3 fringe=vec3(plus.r,c.g,minus.b);
      c=mix(c,fringe,(.37+.45*r)*(1.-blur)*amplitude);
      c=mix(c,shoulders,vec3(.047,.017,.082)*amplitude+blur*amplitude);
      c+=max(shoulders-.77,0.)*.26*amplitude;
      float transmission=.42+level*level*2.;
      c+=vec3(.94,.91,.85)*plateAt.b*transmission*(.08+.16*r)*amplitude;
      c+=dot(drop,vec2(-.105,.147));
      c=mix(c,vec3(.38,.23,.16)+level*.29,damage*plateAt.a*amplitude*.71);
      if(practical.z>0.){
        // Projected light visibility is gated by the pre-warp image itself:
        // hiding the practical behind scenery also extinguishes its ghost.
        float visible=smoothstep(.58,.88,luma(imageAt(.5+.5*practical.xy)));
        vec2 gap=(p+practical.xy*.59)*vec2(ratio,1.);
        float disc=dot(gap,gap);
        float ghost=1.-smoothstep(.002,.031,disc);
        float ring=1.-smoothstep(.001,.005,abs(disc-.015));
        c+=vec3(.063,.081,.094)*(ghost+.29*ring)*visible*practical.z*amplitude;
      }
    }
    // Small display-referred camera response, not a second tone mapper.
    vec3 grade=mix(c,vec3(level),.18);
    grade*=exposure*(vec3(1.)+whiteBias*vec3(.05,.005,-.06));
    grade+=mix(vec3(-.013,.023,.027),vec3(.039,.01,-.019),level);
    grade=(grade-.038)*1.118;
    grade-=max(grade-.882,0.)*.33;
    c=mix(c,clamp(grade,0.,1.),amplitude);
    float vignette=smoothstep(.055,1.,r);
    c*=1.-amplitude*(.18*r+.50*vignette);
    // Decorrelated animated sensor noise; stronger and more colourful in shadows.
    vec3 hash=fract(vec3(gl_FragCoord.xyx)*vec3(.1031,.1030,.0973)+sensorFrame*.0397);
    hash+=dot(hash,hash.yzx+33.33);
    vec3 noise=fract((hash.xxy+hash.yzz)*hash.zyx)-.5;
    c+=(noise.xxx+.30*noise.yzx)*(.016+.052*(1.-level)*(1.-level)+blocks*.035)*amplitude;
    gl_FragColor=vec4(c,1.);
  }`;

// Touch: the image plane, including the foreground, is curved in one draw.
// Base path: one filtered fetch. With headroom a second sample contributes
// edge-only colour separation. No sensor plate, motion stack or readPixels.
// Keep the centre exactly fixed even mid-pan; the DOM never gets distorted.
const touchGlass=`
  varying vec2 p;
  uniform sampler2D source;
  uniform vec2 pan;
  uniform float ratio,amplitude,warp,exposure,whiteBias;
  uniform bool economy;
  void main(){
    vec2 sensor=p*vec2(ratio,1.);
    float r=dot(sensor,sensor)/(1.+ratio*ratio);
    float scale=1.-warp*(.275-r*(.19+.085*r));
    vec2 uv=.5+.5*p*scale+pan*p.y*.0025;
    vec3 c=texture2D(source,clamp(uv,0.,1.)).rgb;
    if(!economy){
      vec3 offset=texture2D(source,clamp(uv+p*r*.00255,0.,1.)).rgb;
      c+=vec3(.72,.14,0.)*(offset-c)*(amplitude*r);
    }
    float y=dot(c,vec3(.2126,.7152,.0722));
    vec3 response=mix(c,vec3(y),.115)*exposure;
    response*=vec3(1.)+whiteBias*vec3(.05,.005,-.06);
    response=(response-.031)*1.092+mix(vec3(-.008,.008,.014),vec3(.017,.006,-.012),y);
    response-=max(response-.89,0.)*.34;
    float falloff=.16*r+.40*smoothstep(.13,.94,r)+.38*smoothstep(.78,1.,r);
    gl_FragColor=vec4(mix(c,clamp(response,0.,1.),amplitude)*(1.-amplitude*falloff),1.);
  }`;

const neutral={};
export function createPresentationLens(T,renderer){
  if(typeof renderer.copyFramebufferToTexture!=='function')return null;
  const size=new T.Vector2(),scene=new T.Scene(),camera=new T.Camera();
  let screen=null,disabled=false;
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  const u={
    source:{value:null},plate:{value:null},energy:{value:0},ratio:{value:1},amplitude:{value:1},warp:{value:1},
    pan:{value:new T.Vector2()},pitchPx:{value:new T.Vector2()},practical:{value:new T.Vector3()},
    sensorFrame:{value:0},blocks:{value:0},exposure:{value:1},whiteBias:{value:0},
    wet:{value:0},damage:{value:0},economy:{value:false}
  };
  const mat=new T.ShaderMaterial({
    uniforms:u,depthTest:false,depthWrite:false,toneMapped:false,
    vertexShader:`varying vec2 p;void main(){p=position.xy;gl_Position=vec4(p,0.,1.);}`,
    fragmentShader:glass
  });
  let touchMat;
  const mesh=new T.Mesh(geo,mat);mesh.frustumCulled=false;scene.add(mesh);
  const budget={};
  function reset(){
    screen?.dispose();screen=null;u.source.value=null;
  }
  function resolve(energy,state=neutral){
    if(disabled)return false;
    const clear=renderer.autoClear;
    try{
      renderer.getDrawingBufferSize(size);
      budget.width=size.x;budget.height=size.y;
      budget.mobile=state.mobile;budget.quiet=state.quiet;budget.strength=state.strength;
      budget.low=state.low;budget.preset=state.preset;budget.pressured=state.pressured;
      const touch=state.mobile===true;
      if(!(touch?allowMobileLens(budget):allowLens(budget))||renderer.getRenderTarget?.()){reset();return false}
      if(touch)touchMat??=new T.ShaderMaterial({
        uniforms:u,depthTest:false,depthWrite:false,toneMapped:false,
        vertexShader:mat.vertexShader,fragmentShader:touchGlass
      });
      mesh.material=touch?touchMat:mat;
      if(!screen||screen.image.width!==size.x||screen.image.height!==size.y){
        reset();screen=new T.FramebufferTexture(size.x,size.y);
        screen.minFilter=screen.magFilter=T.LinearFilter;
        u.source.value=screen;u.pitchPx.value.set(1/size.x,1/size.y);
        u.ratio.value=size.x/size.y;
      }
      u.economy.value=!!state.economy;
      if(!touch&&!u.economy.value&&!u.plate.value)u.plate.value=plateTexture(T);
      const strength=unit(state.strength,1);
      u.amplitude.value=strength;u.warp.value=strength*(1-.78*unit(state.focus));
      u.energy.value=unit(energy);
      const dx=limit(state.panX/3.5,-1,1),dy=limit(state.panY/3,-1,1);
      u.pan.value.set(dx*strength,dy*strength);
      const tick=Math.floor(limit(state.time,0,1e7)*30);
      u.sensorFrame.value=tick%4096;
      u.blocks.value=tick%67<2&&tick>0?unit((dx*dx+dy*dy-.43)*1.9)*strength*.51:0;
      u.damage.value=unit(state.damage);u.wet.value=unit(state.wet);
      u.exposure.value=limit(state.exposure,.76,1.35,1);
      u.whiteBias.value=limit(state.whiteBalance,-1,1);
      const x=state.flareX,y=state.flareY;
      u.practical.value.set(limit(x,-1,1),limit(y,-1,1),Math.abs(x)<=1&&Math.abs(y)<=1?unit(state.flarePower):0);
      // Three reuses texture bindings. If the plate was the last sampler
      // bound, a cached source on unit zero won't select that unit again.
      // Keep the framebuffer copy directed at the source, never the plate.
      renderer.state?.activeTexture?.(renderer.getContext().TEXTURE0);
      renderer.copyFramebufferToTexture(screen);
      renderer.autoClear=false;renderer.render(scene,camera);
      return true;
    }catch{disabled=true;reset();return false}
    finally{renderer.autoClear=clear}
  }
  function dispose(){
    disabled=true;reset();u.plate.value?.dispose();u.plate.value=null;mat.dispose();touchMat?.dispose();geo.dispose();
  }
  return {resolve,reset,dispose,get available(){return !disabled}};
}
