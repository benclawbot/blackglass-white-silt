// WHITE SILT • Stations 03–01, an abandoned aggregate wash on the edge of a storm.
// All dimensions are metres; the route follows -Z. Materials are entirely local.
export function buildWorld(T, scene, renderer, terrainManager) {
  const V = (x=0,y=0,z=0)=>new T.Vector3(x,y,z);
  const C = c=>new T.Color(c);
  let seed=0x3C3C8A6;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const rand=(a,b)=>a+(b-a)*rnd(), pick=a=>a[Math.floor(rnd()*a.length)];
  const {sin,cos,abs,max,min,PI,exp,pow}=Math;
  const clamp=(a,l=0,h=1)=>max(l,min(h,a));
  const soft=(l,h,v)=>{const t=clamp((v-l)/(h-l));return t*t*(3-2*t)};
  const envelope=(z,a,b)=>soft(a-2,a,z)*(1-soft(b,b+2,z));
  const field=(x,z)=>sin(x*1.37+z*.55)*.37+cos(z*1.16-x*.61)*.39+sin(4*x+z*2.49)*.14+sin(z*6.7-x*2.34)*.1;
  // Two real side yards branch off the old tramway. The ramps are graded
  // into the same mesh as the road, so the alternate paths work both ways.
  const west=z=>soft(-48,-43,z)*(1-soft(-25,-20,z));
  const east=z=>soft(-69,-65,z)*(1-soft(-55,-51,z));
  function width(s,z) {
    const curve = 1.17*sin(.198*z+.8*s)+.7*cos(.45*z-.13*s)+.48*s*sin(.1*z+.24);
    const w = clamp(4.42+curve,3.22,6.3);
    const throat=max(envelope(z,-28,-22),envelope(z,-57,-49),envelope(z,-72,-67));
    const old=s===1 ? w+(6.48-w)*envelope(z,-44,-36) : w;
    const bank=max(old,w+(6.68-w)*throat);
    return s<0 ? bank+(10.32-bank)*west(z) : bank+(8.49-bank)*east(z);
  }
  function bed(z) {
    return .3*sin(.131*z-1.1)+.16*cos(.323*z)+.004*z-.65*soft(4,20,-z)+.6*soft(48,72,-z);
  }
  // The two spoil benches have independent profiles. The north wall recedes
  // behind the silos while the high exposed slate face comes close to the
  // wash on its west side. All cuts are beyond the old walkable surface.
  function cliffToe(s,z) {
    return 14.2+(s<0?3.22*west(z):0)+1.66*sin(.156*z+2.62*s)+1.04*cos(.267*z+s)
      +.78*field(z*.43,s*1.7)+ (s>0?5.6*envelope(z,-19,2):0);
  }
  function bench(x,z,old) {
    const a=abs(x),s=Math.sign(x),rear=max(z-11,-z-76);
    if(a<=8 && rear<=0)return old;
    const f=field(x*.36,z*.29),j=field(x*1.12,z*.87);
    const toe=cliffToe(s,z),grade=soft(max(8,width(s,z)+.1),toe,a);
    const near=a-toe+.15*j;
    const spur=s<0 ? 5.28*soft(10,24,-z)*(1-soft(45,59,-z))
                   : 3.37*soft(31,49,-z)*(1-soft(66,78,-z));
    const drop=4.19+1.64*sin(z*.196+s*2.5)+1.2*f+spur;
    // A narrow seam close to the foot and a wide, broken snow shelf
    // separate the two benches. Strata share their dip, not a heightmap.
    const ledge=soft(0,1.23,near)*drop*.56+soft(1.61,2.9,near)*drop*.44;
    const upper=soft(6,8.06,near)*(6.8+2.1*cos(.113*z+2.4*s)+1.82*f)
              +soft(10,15,near)*(2.45+2.62*f+1.53*j);
    const foot=4.21+.6*sin(z*.32+s)+.59*f+.55*j+.46*field(x*2.64,z*1.45);
    let y=old+(foot+ledge+upper-old)*grade;
    // Return view: a nearer broken shoulder, a separate cut and a distant rim.
    if(rear>0){
      const low=field(x*.114,z*.097);
      const t=rear+.69*low+.7*sin(x*.29);
      const face=3.39+1.26*low+.63*f+soft(6,8,t)*(3.6+.08*x+1.47*low)
        +soft(12,14,t)*(3.3+1.64*low)+soft(16,23,t)*(4.26+1.82*low);
      y+=max(0,face-y)*soft(0,5,rear);
    }
    return y;
  }
  function ground(x,z) {
    const s=x<0?-1:1, w=width(s,z), dx=abs(x)-w;
    const m=field(x*.42,z*.33), h=field(x,z), erosion=.15*field(x*1.38,z*1.89);
    const bank=soft(-.45,3.4,dx+.39*m);
    const shoulder=soft(-1.8,.55,dx);
    const track=abs(x-.39*sin(z*.18)-.19*cos(z*.26));
    const rut=exp(-pow((track-.86)*2.8,2));
    const valley=bed(z)+.02*h+.023*m-.028*rut+shoulder*(.24+.13*m+.12*h);
    const mound=bank*(2.16+.79*s*sin(z*.22)+.51*cos(.58*z+s)+.58*m+.27*h+erosion)+
      soft(1.8,8.3,dx)*(1.46+.98*m+.46*h)+soft(5,22,dx)*(3.1+3*m+1.58*cos(.16*z+x*.45));
    const end=soft(74,86,-z)*(3+2*m)+soft(11,18,z)*(3+1.25*h);
    // Scarps and broken ledges only outside the playable ground.
    const scar=soft(-.052,1.12,dx)*(.38*field(x*.92,z*.64)+.23*field(x*2.93,z*.84)+.11*field(x*4.37,z*2.25));
    const shelf=soft(.15,1.18,dx)*(1-soft(1.25,3.21,dx))*(.45+.56*m);
    return bench(x,z,valley+mound+end+scar+shelf);
  }
  // The cast and the walk collision query use the same solid portal cheeks.
  // [inner edge, outer edge, centre z]; darker trim is non-structural.
  const entranceWalls=[[-3.08,-5.95,-23],[3.08,5.95,-23],[3.08,5.95,-26.75],
    [-3.08,-6.4,-52],[3.08,6.4,-52],[-2.92,-6.4,-68.5],[2.92,6.4,-68.5]];
  function open(x,z) {
    if(!Number.isFinite(x+z)||z>9.6||z< -73.8||abs(x)>width(x<0?-1:1,z)-.25)return false;
    if(x>3.19 && ((z> -37.46 && z< -36.5)||(z> -43.56 && z< -42.58)))return false;
    if(x>5.55 && z>=-43.15 && z<=-36.85)return false;
    if(x< -3.1 && x> -6.5 && z< -28.75 && z> -39.25)return false;
    if(x>3.2 && x<4.54 && z< -58.3 && z> -62.85)return false;
    if(x>7.77 && z< -54.79 && z> -66.36)return false;
    if(x< -9.86 && z< -28.79 && z> -39.21)return false;
    if(abs(x)>2.81)for(let i=0;i<entranceWalls.length;i++){
      const wall=entranceWalls[i];
      if(abs(z-wall[2])<.24 && x>min(wall[0],wall[1])-.1 && x<max(wall[0],wall[1])+.1)return false;
    }
    return true;
  }
  open.entranceWalls=entranceWalls;
  const world=new T.Group();world.name='White Silt / the wash';scene.add(world);
  const load=new T.TextureLoader(terrainManager);
  function texture(name,color=true,repeat=1) {
    const t=load.load(new URL('./assets/terrain/'+name+'.webp',import.meta.url).href);
    if(color)t.colorSpace=T.SRGBColorSpace;
    t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.setScalar(repeat);
    t.anisotropy=min(4,renderer?.capabilities?.getMaxAnisotropy?.()||1);return t;
  }
  const gravel=texture('brown_mud_rocks_01'), gravelN=texture('brown_mud_rocks_01_n',false);
  const panel=texture('concrete_layers'),panelN=texture('concrete_layers_n',false);
  const skyMap=texture('overcast');skyMap.wrapT=T.ClampToEdgeWrapping;
  const fogColor=C(0x909baa);
  scene.background=fogColor;scene.fog=new T.FogExp2(fogColor,.0285);
  const fill=new T.HemisphereLight(0xdbe7ff,0xa4aecc,1.62);
  const sun=new T.DirectionalLight(0xe5ecff,1.01);sun.position.set(-18,16,-26);
  world.add(fill,sun);
  // A storm front on a sky shell, locked to the viewpoint. Near the horizon
  // the cloud tint agrees with the same air column as the valley fog.
  const sky = new T.Mesh(new T.SphereGeometry(1,36,20),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,depthTest:false,
    uniforms:{sky:{value:skyMap},air:{value:fogColor}},
    vertexShader:`varying vec3 dir; void main(){dir=position; vec4 q=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=q.xyww;}`,
    fragmentShader:`uniform sampler2D sky; uniform vec3 air; varying vec3 dir;
      void main(){vec3 d=normalize(dir);
      vec2 uv=vec2(atan(d.z,d.x)*.15915494+.37,asin(d.y)*.31830989+.553);
      vec3 cloud=texture2D(sky,uv).rgb;
      float r=dot(cloud,vec3(.32,.56,.12));
      vec3 col=mix(air, (.027+pow(max(.001,r),1.35)*.58)*vec3(.81,.92,1.14), smoothstep(-.04,.25,d.y));
      gl_FragColor=vec4(col,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`}));
  sky.frustumCulled=false;sky.renderOrder=-100;world.add(sky);
  // Original 360° relief atlas: lower half is a glaciated divide, upper
  // half a nearer shoulder with a broken tree line. Both share the sky draw.
  // Sample along world-space sight lines into two fixed cylinders, rather
  // than painting scenery onto the clouds. The two rims then move relative
  // to each other as the viewer walks, even in the puddle reflection.
  const rim=texture('frost-rim',false);
  rim.wrapT=T.ClampToEdgeWrapping;
  rim.anisotropy=1;
  rim.minFilter=T.LinearFilter;
  rim.generateMipmaps=false;
  sky.material.customProgramCacheKey=()=>'white-silt-rims-1';
  // Cinema installs its storm shader after world creation. Composite into
  // the linear sky colour it actually compiles (or the uncoated fallback).
  sky.material.onBeforeCompile=shader=>{
    shader.uniforms.wsRim={value:rim};
    shader.fragmentShader=`
      uniform sampler2D wsRim;
      vec2 wsRelief(vec2 eye, vec2 ray, float slope, float radius, float row) {
        float b=dot(eye,ray);
        float t=sqrt(radius*radius+b*b-dot(eye,eye))-b;
        vec2 p=eye+t*ray;
        float u=atan(p.y,p.x)*.159154943+.5;
        float h=(cameraPosition.y+t*slope)/radius;
        float v=row+clamp(h*.625,.001,.499);
        vec2 raw=texture2D(wsRim,vec2(u+.018-.028*row,v)).ra;
        return vec2(raw.x/max(raw.y,.06),raw.y);
      }
    `+shader.fragmentShader.replace('gl_FragColor=vec4(col,1.);',`
      if(d.y>.035 && d.y<.76){
        vec2 eye=cameraPosition.xz+vec2(0.,32.);
        float l=length(d.xz);
        vec2 ray=d.xz/l;
        vec2 divide=wsRelief(eye,ray,d.y/l,330.,0.);
        vec2 shoulder=wsRelief(eye,ray,d.y/l,131.,.5);
        // The storm light spills into the mist but retains a bright sky
        // opening. Lose contrast and detail in the low cloud of the pass.
        float clearAir=smoothstep(.04,.4,d.y);
        float glow=dot(col,vec3(.28,.55,.17));
        vec3 fogLight=air*(.65+.33*glow);
        vec3 stone=mix(vec3(.033,.054,.085),vec3(.47,.51,.55),smoothstep(.38,1.,divide.x));
        vec3 face=mix(fogLight,stone,.51*clearAir);
        col=mix(col,face,divide.y*smoothstep(.04,.18,d.y)*(.46+.36*clearAir));
        vec3 ledge=mix(vec3(.032,.057,.082),vec3(.31,.35,.39),smoothstep(.34,1.,shoulder.x));
        vec3 shelf=mix(air*.74,ledge,.37+.38*clearAir);
        col=mix(col,shelf,shoulder.y*smoothstep(.045,.26,d.y)*.89);
      }
      gl_FragColor=vec4(col,1.);
    `);
  };
  const weather=texture('scree',false);
  // A local one-byte ambient light field is baked from the positions of the
  // actual props below. Long contact shadows on the mud require no shadow pass.
  const occW=384, occH=1536, occData=new Uint8Array(occW*occH).fill(255);
  const occlusion=new T.DataTexture(occData,occW,occH,T.RedFormat);
  occlusion.minFilter=occlusion.magFilter=T.LinearFilter;
  occlusion.generateMipmaps=false;occlusion.needsUpdate=true;
  function settle(x,z,u,v,strength,angle=0) {
    u*=16;v*=16;
    const a=cos(angle),b=sin(angle),cx=(x+12)*16-.5,cy=(z+80)*16-.5;
    const dx=abs(u*a)+abs(v*b),dy=abs(v*a)+abs(u*b);
    const y1=max(0,Math.ceil(cy-dy)),y2=min(occH-1,Math.floor(cy+dy));
    const x1=max(0,Math.ceil(cx-dx)),x2=min(occW-1,Math.floor(cx+dx));
    for(let j=y1;j<=y2;j++)for(let i=x1;i<=x2;i++){
      const h=(i-cx)*a-(j-cy)*b,k=(i-cx)*b+(j-cy)*a;
      const falloff=1-h*h/(u*u)-k*k/(v*v);
      if(falloff>0){
        const t=j*occW+i;
        occData[t]=Math.max(22,Math.round(occData[t]*(1-strength*falloff*falloff)));
      }
    }
  }
  // Packed field generated for this exact stretch of valley, not a repeating
  // decal. R stores the local thaw level. GB are the two slopes of the
  // displaced aggregate. One bilinear sample controls snow, roughness and relief.
  const washDepth=texture('wash-depth',false);
  washDepth.wrapS=washDepth.wrapT=T.ClampToEdgeWrapping;
  const terrain=new T.MeshStandardMaterial({map:gravel,normalMap:gravelN,normalScale:new T.Vector2(.78,.78),vertexColors:true,roughness:.75,metalness:.017});
  // One terrain pass mixes aggregate, rut sediment, refrozen melt and snow.
  // R = retained snow mass; G = horizon visibility; B = practical light spill.
  terrain.onBeforeCompile=shader=>{
    shader.uniforms.ambientField={value:occlusion};
    shader.uniforms.washDepth={value:washDepth};
    shader.uniforms.scree={value:weather};
    shader.vertexShader='varying vec3 siltPos;varying float siltUp;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nsiltPos=position;siltUp=normal.y;');
    shader.fragmentShader='varying vec3 siltPos;varying float siltUp; uniform sampler2D ambientField,scree,washDepth;\n'+shader.fragmentShader
    .replace('#include <color_fragment>',`
      vec3 raw = diffuseColor.rgb;
      vec3 frost=texture2D(scree,siltPos.xz*.131 + .025*siltPos.y).rgb;
      vec3 grit=texture2D(scree,vMapUv.yx*.66).rgb;
      float detail=texture2D(map,vMapUv*2.82+frost.rg*.06).r;
      float lum=dot(raw,vec3(.33,.57,.10));
      float incidence=clamp(siltUp,.0,1.);
      float roadField=(1.-smoothstep(4.4,5.9,abs(siltPos.x)))*smoothstep(.69,.96,incidence);
      vec3 bed=texture2D(washDepth,(siltPos.xz+vec2(6.,80.))/vec2(12.,96.)).rgb;
      // Keep a neutral dry material while this asynchronous texture is missing.
      roadField*=step(.035,bed.g+bed.b)*(1.-smoothstep(45.,48.,abs(siltPos.z+32.)));
      // Water reaches between the pebbles before submerging their crowns.
      // Use the same photometric detail for masking and reflected highlights.
      float level=mix(.19,bed.r,roadField);
      float ridge=clamp((lum-.062)*.72+(detail-.068)*.44,.0,.25);
      float waterline=level-ridge+.068*(grit.g-.5)+.07*(frost.r-.4);
      // Low ridges and wind-scoured hollows retain snow differently. The
      // texture coordinates intentionally break alignment across the slopes.
      float coverage = vColor.r + (frost.r-.5)*.36+(grit.g-.5)*.27+lum*.55+
                  detail*.71-.189*(1.-incidence);
      // A granular foot at the snow line, with darker capillary meltwater
      // immediately below the white rim. Tie its scale to the actual ground
      // so the mixture remains still while walking up the wash.
      float shoulder=smoothstep(.87,3.42,abs(siltPos.x))*(1.-smoothstep(7.,10.,abs(siltPos.x)));
      float pack=detail*.92+.32*grit.r+.35*grit.g+.24*frost.b-.484;
      float lace=1.-smoothstep(.0,.17,abs(coverage-.397));
      coverage+=(pack*.36+.025)*shoulder*lace;
      // Gravel carried across the snow by the thaw, thin crusts stranded
      // between the two depressions, and dirt ridges at the receding edge.
      coverage+=roadField*(.32*(.32-level)+.094*(frost.r-.36)+.18*(grit.r-.38));
      float crust=smoothstep(.29,.474,coverage);
      float lip=shoulder*(1.-smoothstep(.008,.109,abs(coverage-.346)));

      float wet=(1.-crust)*smoothstep(.23,.52,waterline+.08*lip);
      float puddle=wet*smoothstep(.50,.602,waterline);
      float edge=wet*(1.-smoothstep(.008,.084,abs(waterline-.519)));
      float contact=texture2D(ambientField,(siltPos.xz+vec2(12.,80.))/vec2(24.,96.)).r;
      // Dirty snow catches against sheltered feet of posts and thresholds.
      float seam=smoothstep(.22,.73,1.-contact+.23*grit.g-.17*frost.r);
      crust*=1.-.55*seam;
      wet=max(wet,seam*.72);
      vec3 mud=mix(raw,vec3(lum),.56)*vec3(.83,.81,.83)*(.65+frost.g*.93)*(.82+.42*grit.r);
      vec3 ice=mix(vec3(.15,.17,.20),vec3(.53,.59,.69),smoothstep(.31,.64,coverage+.11*grit.g));
      ice*=clamp(.71+lum*.72+detail*.57+.27*frost.r,.65,1.28);
      mud+=vec3(.008,.009,.011)*grit.r+vec3(.064,.077,.094)*(.9+grit.g)*(1.-incidence);
      // Brown washed fines are caught against the outer snow tongues.
      float fines=smoothstep(.32,.58,.42*grit.r+.31*frost.g+.27*detail)*smoothstep(1.1,2.4,abs(siltPos.x));
      mud+=fines*vec3(.094,.054,.023);
      mud*=1.-.44*lip;
      ice*=1.-(.33+.34*grit.g)*lip;
      ice+=vec3(.21,.163,.11)*lip*grit.r;
      float wash=roadField*(1.-smoothstep(.03,.37,level+.13*grit.g));
      mud+=vec3(.055,.044,.033)*wash*(.32+grit.g);
      mud*=1.+.21*wash-.63*wet-.21*edge;
      diffuseColor.rgb=mix(mud,ice,crust)*vColor.g;
      // Tilted mineral seams are in world space. Only the exposed faces
      // take this dark rock colour. Shelves keep their wind-packed snow.
      float outcrop=max(abs(siltPos.x)-8.,max(siltPos.z-11.,-siltPos.z-76.));
      if(outcrop>0.){
        float fault=siltPos.y+.124*siltPos.z-.053*siltPos.x+.44*frost.r+.31*grit.g;
        fault+=.196*sin(fault*.71+siltPos.x*.18)+.37*sin(siltPos.z*.33+fault*.51);
        float parting=abs(fract(.57*fault)-.5);
        float band=abs(fract(1.62*fault)-.5);
        vec3 slate=vec3(.15,.167,.19)*(.39+.63*frost.g+1.34*lum+.61*detail);
        slate=mix(slate,vec3(.235,.18,.136),smoothstep(.33,.51,parting)*.57*grit.r);
        slate*=.43+.27*smoothstep(.01,.18,parting)+.30*smoothstep(.03,.15,band);
        float mass=(1.-smoothstep(.23,.74,incidence+.4*detail-.13*grit.r))*smoothstep(0.,2.5,outcrop);
        diffuseColor.rgb=mix(diffuseColor.rgb,slate*vColor.g,mass);
      }
    `)
    .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(mix(.89,.39,wet)-.115*lip,.158,puddle);')
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      // Wind-packed snow takes broad, shallow facets. Flooded pockets
      // become optically flatter while the wet banks retain tooth.
      vec2 slope=(bed.gb-.5)*roadField;
      normal=normalize(mix(normal,nonPerturbedNormal,.35*crust)
               +mat3(viewMatrix)*vec3(slope.x,0.,slope.y)*.81);
      normal=normalize(mix(normal,mat3(viewMatrix)*vec3(0.,1.,0.),.928*puddle));
    `)
    .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      vec3 sight=normalize(cameraPosition-siltPos);
      float glint=pow(clamp(1.-sight.y,0.,1.),3.);
      float puddleSky=pow(clamp(1.-abs(dot(normal,normalize(vViewPosition))),0.,1.),2.);
      totalEmissiveRadiance+=vec3(.023,.03,.043)*glint*wet*(.40+2.2*detail);
      totalEmissiveRadiance+=vec3(.045,.063,.093)*puddleSky*puddle;
      totalEmissiveRadiance+=vColor.b*vec3(1.48,.42,.088)*(.15+.19*wet+.84*detail+.28*crust+1.55*puddle);
    `)
    .replace('#include <opaque_fragment>','outgoingLight*=mix(.064,1.,contact);\n#include <opaque_fragment>');
  };
  const lights=[];
  function lamp(x,y,z,power=1) {lights.push({x,y,z,power})}
  lamp(-width(-1,-4)+.38,ground(0,-4)+2.35,-4,.66);
  lamp( width(1,-14)+.2,ground(0,-14)+1.3,-14,.76);
  lamp(-width(-1,-25),ground(0,-25)+2.2,-25,.58);
  lamp(3.81,ground(0,-40)+2.85,-40,.24);
  lamp( width(1,-54),ground(0,-54)+2.15,-54,.65);
  lamp(-width(-1,-65),ground(0,-65)+2.48,-65,.95);
  const positions=[],uvs=[],colors=[],index=[];
  // Keep the old grid exactly on the route. Reinvest the far strips in
  // crest lines and in the industrial skyline instead of invisible flats.
  const cuts=[-1,0,.55,1.22,1.63,2.21,2.91,4.71,6,6.95,8.11,9.6,12,15,23];
  const stride=69+2*cuts.length;
  for(let row=0;row<=216;row++) {
    const z=row<8?17+(8-row)*2.48:17-(row-8)*.535;
    for(let j=0;j<stride;j++){
      const i=j-(stride-1)/2,s=Math.sign(i),a=abs(i);
      // Redistribute columns locally under the works. Maintain the original
      // grid density at the centre and another metre beyond each walking lane.
      const extent=s<0 ? 2.46*west(z) : .86*east(z);
      const x=s*(a<=34?a*.235+extent*soft(15,34,a):cliffToe(s,z)+cuts[a-35]);
      const y=ground(x,z),w=width(x<0?-1:1,z),r=abs(x)-w;
      const t=abs(x-.39*sin(z*.18)-.19*cos(z*.26));
      const fan=soft(.94,2.27,abs(x)+.55*field(x*.59,z*.33))*(1-soft(-1.96,.14,r));
      const crust=.166+fan*(.089+.222*field(x*.56,z*.38)+.121*field(x*2,z*1.7))+.064*field(x*.7,z*.76)+.093*field(x*.35,z*.28)+.038*field(x*2.36,z*1.94)
        +.237*soft(-3.3,.1,r)+.076*soft(-.45,1.6,r)-.31*exp(-pow((t-.86)*2.4,2))-.09*exp(-pow((t-.22)*2.4,2));
      const shadow=.77-.05*fan-.179*soft(-2,.2,r)+.34*soft(.25,2.6,r)-.33*envelope(z,-43,-37)*soft(1.2,3.9,x)+.12*field(x*.3,z*.54);
      let warmth=0;
      for(const l of lights) {
        const d=(l.z-z)**2 + 2*(x-l.x)**2;
        warmth+=l.power*(exp(-d*.42)*.39+exp(-d*.108)*.11);
      }
      // Wind rolls snow diagonally across the old cut in uneven tongues.
      // Only the retention channel changes; wheel ruts and grade stay put.
      const drift=soft(.38,1.53,t)*(1-soft(2.73,4.05,t));
      const lee=.85*sin(z*.29+.53*x)+.46*cos(.41*z-.22*x)+.48*field(.83*x,.57*z);
      const wind=drift*(.126*soft(-.15,.98,s*lee)-.047*soft(.21,1.26,-s*lee));
      const walkway=x<0 ? west(z)*(1-soft(.9,1.52,abs(x+8.18)))
                        : east(z)*(1-soft(.76,1.54,abs(x-5.89)));
      positions.push(x,y,z);
      colors.push(clamp(crust+wind-.31*walkway),clamp(shadow-.08*walkway,.13),warmth);
      // Project uphill on both sides. Adding +y to X on the left used to
      // cancel the U gradient on steep faces, drawing long vertical streaks.
      const bankHeight=max(0,y-bed(z)-.13);
      const end=soft(1,6,max(z-11,-z-76))*(1-soft(8,19,abs(x)));
      uvs.push(x*.32+y*.126+bankHeight*(Math.sign(x)*.222*(1-end)-.126),
               -z*.32+y*.19-bankHeight*(.144+end*Math.sign(z)*.25));
      if(j && row){const i=row*stride+j;index.push(i-stride-1,i-stride,i,i-stride-1,i,i-1)}
    }
  }
  const geom=new T.BufferGeometry();
  geom.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geom.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  geom.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geom.setIndex(index);geom.computeVertexNormals();
  const road=new T.Mesh(geom,terrain);road.receiveShadow=true;road.name='Wet aggregate, silt and slush';world.add(road);
  // The cut is sampled much more sparsely off the walkable strip. Vegetation
  // has to meet the *drawn* face, not a small peak in the analytic heightfield.
  // Locate the row, then the two columns flanking x at this z; the diagonal
  // runs from the back-left corner to front-right in that trapezoid.
  function surface(x,z) {
    const row=clamp(8+(17-z)/(z>17?2.48:.535),0,216);
    const j=min(215,Math.floor(row)),f=row-j,step=stride*3,start=j*step;
    const at=(i)=>positions[start+3*i]*(1-f)+positions[start+3*i+step]*f;
    let left=0,right=stride-1;
    while(right-left>1){
      const mid=(left+right)>>1;
      if(at(mid)<x)left=mid;else right=mid;
    }
    const a=start+left*3,b=a+3,c=a+step,d=b+step;
    const diag=positions[a]*(1-f)+positions[d]*f;
    if(x<=diag){
      const u=clamp((x-at(left))/(positions[d]-positions[c]),0,f);
      return positions[a+1]*(1-f)+positions[c+1]*(f-u)+positions[d+1]*u;
    }
    const u=clamp((x-diag)/(positions[b]-positions[a]),0,1-f);
    return positions[a+1]*(1-f-u)+positions[b+1]*u+positions[d+1]*f;
  }
  // Static objects are queued by shape/material and drawn as instances.
  const batches=new Map(), dummy=new T.Object3D();
  const mat=(o={})=>new T.MeshStandardMaterial(o);
  const cube=new T.BoxGeometry(), barrel=new T.CylinderGeometry(1,1,1,12);
  const pole=new T.CylinderGeometry(.63,1,1,6);
  const stone=new T.OctahedronGeometry(1,0);
  const boulder=new T.IcosahedronGeometry(1,1);
  const ba=boulder.attributes.position;
  for(let j=0;j<ba.count;j++){
    const x=ba.getX(j),y=ba.getY(j),z=ba.getZ(j),m=1+.39*field(x*2.3+y*1.4,z*1.5+y);
    ba.setXYZ(j,x*m,(y*.83+.17*x-.09*abs(z))*m,z*m);
  }
  boulder.computeVertexNormals();
  const bn=boulder.attributes.normal, normal=V(), radial=V();
  for(let j=0;j<ba.count;j++){
    normal.fromBufferAttribute(bn,j).lerp(radial.fromBufferAttribute(ba,j).normalize(),.51).normalize();
    bn.setXYZ(j,normal.x,normal.y,normal.z);
  }
  // Leave the chip silhouettes and contacts intact, but wrap the lighting
  // partway round each chip instead of rendering eight mirror-flat faces.
  const chip=stone.attributes;
  for(let j=0;j<chip.position.count;j++){
    normal.fromBufferAttribute(chip.normal,j).lerp(radial.fromBufferAttribute(chip.position,j),.48).normalize();
    chip.normal.setXYZ(j,normal.x,normal.y,normal.z);
  }
  const gateGauge=.309;
  const steel=mat({roughness:.62,metalness:.39});
  const concrete=mat({map:panel,normalMap:panelN,normalScale:new T.Vector2(1.36,1.36),roughness:.76,emissive:0x151a1f});
  const rock=mat({map:gravel,roughness:.86,emissive:0x0e1318});
  const timber=mat({map:panel,normalMap:panelN,roughness:.8,emissive:0x090e13});
  // Colour the retaining-wall edges, slag and uprights in world space. The
  // same packed texture provides ridged buildup, fine grit and vertical runs.
  function exposed(material,kind) {
    material.customProgramCacheKey=()=>('wash-'+kind);
    material.onBeforeCompile=shader=>{
      shader.uniforms.scree={value:weather};
      shader.vertexShader='varying vec3 washPos; varying vec3 localPos; varying float incline,chunkScale;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        washPos=(instanceMatrix*vec4(position,1.)).xyz;localPos=position;chunkScale=length(instanceMatrix[1].xyz);
        incline=(vec4(normalize(transformedNormal),0.)*viewMatrix).y;
      `);
      shader.fragmentShader='uniform sampler2D scree; varying vec3 washPos; varying vec3 localPos; varying float incline,chunkScale;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',kind===0?`
        // Fragment projection on all three planes eliminates the pole and
        // seam smears of the stock spherical UVs at grazing camera angles.
        vec3 n=normalize(cross(dFdx(washPos),dFdy(washPos)));
        vec3 weight=n*n;weight*=weight;
        weight/=max(.0001,weight.x+weight.y+weight.z);
        vec3 basalt=texture2D(map,washPos.zy*.93).rgb*weight.x+
                    texture2D(map,washPos.xz*.84).rgb*weight.y+
                    texture2D(map,washPos.xy*.93).rgb*weight.z;
        diffuseColor.rgb*=basalt;
      `:'#include <map_fragment>')
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec2 grainUV=vec2(washPos.x*.54-washPos.z*.78,washPos.y*.79+washPos.z*.22+washPos.x*.17);
        vec3 patina=texture2D(scree,grainUV*.31).rgb;
        vec3 grain=texture2D(scree,grainUV*.85).rgb;
        float film=patina.r*.52+grain.g*.34+patina.b*.14;
        float up=smoothstep(.18,.88,incline);
        float low=1.-smoothstep(-.51,.16,localPos.y-.12*film);
        // Only the second-largest coordinate lies near the radius on an
        // actual edge. The old max(Y,...) labelled every horizontal face.
        vec3 axis=abs(localPos);
        float edge=max(min(axis.x,axis.z),min(axis.y,max(axis.x,axis.z)));
        float rim=smoothstep(.458,.498,edge);
        ${kind===0?`
          vec3 mineral=texture2D(scree,washPos.zy*.81).rgb*weight.x+
                       texture2D(scree,washPos.xz*.92).rgb*weight.y+
                       texture2D(scree,washPos.xy*.81).rgb*weight.z;
          float fragment=mineral.g;
          float silica=dot(basalt,vec3(.30,.54,.16));
          float pocket=mineral.r*.51+mineral.b*.34+fragment*.15;
          float cap=smoothstep(.524,.773,.461*incline+.84*pocket+.58*silica+.04*localPos.y-.107)*
                 (.09+.91*smoothstep(.064,.323,chunkScale));
          vec3 gritCol=diffuseColor.rgb*vec3(.52,.59,.69)*(.41+1.55*mineral.r)+
                   vec3(.033,.038,.049)*(.31+1.2*fragment);
          vec3 ice=vec3(.368,.426,.501)*(.16+.61*pocket+.39*fragment+.92*silica);
          // Fracture laminae run across the slopes, not along the mesh
          // normals. The broken bright stone edge carries a dark undercut.
          float bedding=washPos.y+.21*washPos.x-.136*washPos.z+.12*mineral.r+.04*fragment;
          float shift=fract(bedding*5.82+.21*film+.14*grain.g);
          float seam=smoothstep(.02,.22,shift)*(1.-smoothstep(.78,.99,shift));
          float face=smoothstep(.08,.37,chunkScale)*(1.-cap)*(1.-.66*up);
          float vein=face*smoothstep(.76,.91,shift)*smoothstep(.24,.61,fragment);
          gritCol*=1.+face*(.47*seam-.16+.35*mineral.r);
          gritCol+=vec3(.118,.093,.073)*vein;
          float rimWet=1.-smoothstep(.0,.31,abs(cap-.34));
          gritCol*=1.04+.51*fragment-.48*rimWet;
          diffuseColor.rgb=mix(gritCol,ice,cap)*(.59+.41*smoothstep(-.55,.31,localPos.y-.11*pocket));
        `:kind===1?`
          float streak=smoothstep(.57,.74,patina.b+.13*grain.g);
          float corner=rim*step(.35,grain.r);
          diffuseColor.rgb*=.90+.39*patina.r-.49*streak-.56*low+.16*corner;
          diffuseColor.rgb+=vec3(.113,.06,.027)*streak*patina.g*(.14+corner);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.375,.436,.50)*(.45+.82*grain.g),up*smoothstep(.19,.61,film));
        `:kind===2?`
          vec3 stain=vec3(.22,.069,.025)*grain.g;
          float oxide=smoothstep(.44,.63,film+.21*rim-.079*up);
          diffuseColor.rgb=mix(diffuseColor.rgb*(.52+patina.b*.66),stain,oxide*.81);
          diffuseColor.rgb+=vec3(.19,.20,.21)*rim*(.23+.77*up)*smoothstep(.5,.72,grain.g);
          diffuseColor.rgb*=1.-low*.48;
        `:`
          diffuseColor.rgb=diffuseColor.rgb*(.58+.81*patina.b+.47*grain.b)*(1.-.64*low);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.22,.27,.31)*grain.g,up*smoothstep(.43,.67,film));
        `}
      `);
      if(kind===2){
        // The glazed battens above the steel gates are too small to warrant
        // extra lights. A local strip footprint follows their shared panel
        // gauge and transform, fading down the face and across each edge.
        shader.vertexShader='varying float gateLamp;\n'+shader.vertexShader.replace(
          '#include <begin_vertex>',`#include <begin_vertex>
           gateLamp=1.-step(.0001,abs(instanceMatrix[2].z-${gateGauge})+abs(instanceMatrix[1].y-2.41));`);
        shader.fragmentShader='varying float gateLamp;\n'+shader.fragmentShader.replace(
          '#include <opaque_fragment>',`
           if(gateLamp>.5&&localPos.z>.49){
             float down=.91-2.41*localPos.y;
             float wing=max(0.,abs(localPos.x)-.21);
             float pool=smoothstep(-.12,.08,down)/(1.+3.8*down*down+65.*wing*wing);
             float rib=abs(fract((localPos.x+.5)*11.)-.5);
             vec3 fixture=mix(vec3(.54,.78,1.),vec3(1.,.58,.22),1.-step(.5,abs(washPos.z+52.)));
             outgoingLight+=fixture*pool*(.034+2.75*diffuseColor.rgb);
             outgoingLight*=1.-.43*smoothstep(.39,.49,rib);
           }
           #include <opaque_fragment>`);
      }
      if(kind===0){
        // Recover the tangent gradient of the projected mineral layer from
        // its screen derivatives. No UV seams and no extra triplanar reads.
        shader.fragmentShader=shader.fragmentShader
          .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
            roughnessFactor=clamp(.74+.16*fragment-.32*rimWet-.13*vein+.14*cap,.32,.96);
          `)
          .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
            float relief=(.009*silica+.004*fragment+.005*pocket+.004*face*seam)*(1.-.73*cap);
            vec3 tx=dFdx(-vViewPosition),ty=dFdy(-vViewPosition);
            vec3 cx=cross(ty,normal),cy=cross(normal,tx);
            float det=dot(tx,cx);
            vec3 down=(cx*dFdx(relief)+cy*dFdy(relief))*sign(det)/max(abs(det),.000016);
            normal=normalize(normal-down*inversesqrt(max(1.,4.*dot(down,down))));
          `);
      }
    };
  }
  exposed(rock,0); exposed(concrete,1); exposed(steel,2); exposed(timber,3);
  const lit=new T.MeshBasicMaterial({toneMapped:false});
  function add(g,m,c,x,y,z,w,h,d,rx=0,ry=0,rz=0,q=null){
    const key=g.id+':'+m.id;let b=batches.get(key);
    if(!b){b={g,m,transforms:[],colors:[]};batches.set(key,b)}
    dummy.position.set(x,y,z);dummy.scale.set(w,h,d);
    if(q)dummy.quaternion.copy(q);else dummy.rotation.set(rx,ry,rz);
    dummy.updateMatrix();b.transforms.push(dummy.matrix.clone());b.colors.push(c?.isColor?c:C(c));
  }
  const box=(m,...args)=>add(cube,m,...args);
  const up=V(0,1,0);
  function beam(a,b,r,m=steel,c=0x42474b,shape=cube,thick=r) {
    const d=b.clone().sub(a),p=a.clone().add(b).multiplyScalar(.5),len=d.length();
    if(len<.0001)return;
    const q=new T.Quaternion().setFromUnitVectors(up,d.normalize());
    add(shape,m,c,p.x,p.y,p.z,r,len,thick,0,0,0,q);
  }
  function cable(a,b,sag,r=.022,c=0x24262a) {
    let p=a;
    for(let i=1;i<=12;i++) {
      const t=i/12,v=a.clone().lerp(b,t);v.y-=sag*4*t*(1-t);beam(p,v,r,steel,c);p=v;
    }
  }
  // The gravel breaks into fans rather than uniformly covering the route.
  // Bank rocks are set into the slope, with smaller stones at their feet.
  const avoidHut=(x,z)=> x>2.28&&z< -35.95&&z> -44.07;
  const panelRows=[[-1,3.9,6],[1,-6.7,6],[-1,-18,6],[1,-27.2,4],[-1,-35,4],[-1,-49,6],[1,-53,5],[-1,-66,3]];
  const slabTints=[0xdbd4ce,0x9a9a97,0xadaab0,0xad9883,0x8b8b89,0xd6d1c9];
  // Keep exposed boulders beyond the existing walkable boundary. Project
  // the actual irregular hull rather than shrinking the whole route.
  const hull=[...new Map(Array.from({length:ba.count},(_,i)=>{
    const v=V().fromBufferAttribute(ba,i);
    return [v.toArray().join(','),v];
  })).values()];
  const tip=V(), stoneRot=new T.Quaternion(), stoneEuler=new T.Euler();
  function talus(x,z,r,isBlock=false){
    if(avoidHut(x,z))return;
    const w=r*rand(.87,1.51),h=r*rand(.54,.93),d=r*rand(.94,1.7);
    const foot=ground(x,z),yaw=rand(-3.14,3.14),tint=pick(slabTints),rx=rand(-.56,.51),rz=rand(-.55,.56);
    if(isBlock){
      const s=Math.sign(x);
      // Don't leave an isolated rounded tip projecting out through a slab.
      // The tint and rotation were consumed above to keep the set deterministic.
      if(abs(x)-width(s,z)<.56+.82*w &&
        panelRows.some(([side,start,n])=>s===side && z<start+.92+d*.83 && z>start-(n-1)*1.78-.92-d*.83))return;
      stoneRot.setFromEuler(stoneEuler.set(rx,yaw,rz));
      for(const v of hull){
        tip.set(v.x*w,v.y*h,v.z*d).applyQuaternion(stoneRot);
        x=s*max(abs(x),width(s,z+tip.z)-.20-s*tip.x);
      }
      if(avoidHut(x,z))return;
    }
    const base=ground(x,z);
    const k=min(base,ground(x-w*.5,z),ground(x+w*.5,z),ground(x,z-d*.5),ground(x,z+d*.5));
    const y=isBlock ? min(foot-.29*h,k-.12*h) : max(k-.11*h,base-.68*h)-h*.075;
    // Pebbles below a finger's width read as isolated, flashing triangles
    // at this scale. Keep their dark imprints, but spend the triangles on
    // near-tree roots and forks instead. Bigger talus retains its full hull.
    if(isBlock || h>.044)
      add(isBlock?boulder:stone,rock,tint,x,isBlock?y:min(y,surface(x,z)-.08*h),z,w,h,d,rx,yaw,rz);

    settle(x,z,w*1.68+.055,d*1.62+.055,r<.11?.64:.87,yaw);
    if(r>.13)settle(x+.72*h,z+.87*h,w*1.64,d*1.46,.48,yaw);
  }
  for(let i=0;i<208;i++){
    const s=rnd()<.5?1:-1,z=rand(-77,10),x=s*(width(s,z)+rand(-.05,3.25)),r=rand(.23,.94);
    talus(x,z,r,true);
    for(let j=0;j<4;j++)talus(x-s*rand(.31,1.33),z+rand(-1.05,1.05),r*rand(.13,.43));
  }
  for(let i=0;i<148;i++){
    const z=rand(-75,10),s=rnd()<.5?1:-1,x=s*rand(.39,width(s,z)+.3);
    for(let j=0;j<5;j++)talus(x+rand(-.32,.32),z+rand(-.4,.4),rand(.023,.099)*(abs(x)>2?1.3:.57));
  }
  // Drainage cut: broken precast panels, staggered angle irons, tie plates,
  // thin flakes of concrete at the toe and exposed rod at the damaged ends.

  for(const [s,z1,n] of panelRows){
    for(let i=0;i<n;i++){
      const z=z1-i*1.78,x=s*(width(s,z)+.31),y=ground(0,z)-.27;
      const yaw=Math.atan(s*(width(s,z+.85)-width(s,z-.85))/1.7);
      const split=(i===1||i===n-1||rnd()<.18), h=split?rand(.7,1.06):rand(1.24,1.83);
      const pitch=split?rand(-.24,.19):rand(-.067,.067), roll=s*rand(-.17,.013);
      const q=new T.Quaternion().setFromEuler(new T.Euler(pitch,yaw,roll));
      const axis=(u,v,w)=>V(u,v,w).applyQuaternion(q).add(V(x,y,z));
      const block=(m,color,u,v,w,a,b,c)=> {
        const p=axis(u,v,w);add(cube,m,color,p.x,p.y,p.z,a,b,c,0,0,0,q);
      };
      const tone=pick([0xbac0c3,0xcabfae,0xe2dacc,0xaaa7a5]);
      block(concrete,tone,0,h*.5-.15,0,.52,h+.30,1.83);
      block(concrete,0xa0998d,-s*.24,.30,.01,.35,.58,1.77);
      block(steel,0x53463c,-s*.288,h*.5,.71,.114,h+.28,.13);
      block(steel,0x585553,-s*.351,h*.5,.71,.04,h+.28,.192);
      for(let j=0;j<2;j++){
        const f=.62+j*(h-.74);
        block(steel,0x414448,-s*.263,f,-.26,.058,.163,.225);
        block(steel,0x92928d,-s*.30,f,-.26,.047,.063,.063);
        if(h>1.33)block(steel,0x888985,-s*.38,f,.706,.036,.058,.056);
      }
      // Thermal cracking and a dragged iron cap settle into the panels.
      if(!split){
        block(concrete,0xc6cdd8,.005*s,h+.024,.11,.534,.075,1.60);
        if(i%3===0){
          const a=axis(-s*.365,h-.07,.728),b=axis(-s*.39,.37,-.72);
          beam(a,b,.083,steel,0x57483e);
        }
      } else {
        for(let j=0;j<5;j++){
          const r=rand(.13,.35),p=axis(rand(-.14,.14),h-.027,rand(-.8,.8));
          add(stone,rock,0xb4b7b7,p.x,p.y,p.z,r,rand(.09,.17),r*.86,rand(-.22,.22),rand(-.6,.6),rand(-.23,.23));
        }
        for(let t=0;t<4;t++){
          const a=axis(-.13*s,h-.09,t*.33-.58),b=a.clone().add(V(rand(-.25,.21),rand(.22,.57),rand(-.13,.08)));
          beam(a,b,.021,steel,0x634537);
          if(t===2)beam(b,b.clone().add(V(-.19*s,.055,.06)),.021,steel,0x634537);
        }
      }
      settle(x-s*.16,z,1.01,1.73,.92,yaw);
      settle(x-s*.31,z+.45,1.08,1.55,.41,yaw);
      for(let j=0;j<6;j++){
        const p=axis(-s*rand(.45,1.04),0,rand(-.86,.82));
        talus(p.x,p.z,rand(.086,.32));
      }
    }
  }
  // Wet broken sleepers resting along contours of the cut, not floating props.
  for(const s of [-1,1])for(let i=0;i<65;i++){
    const z=rand(-73,8),x=s*(width(s,z)+rand(-.2,2.21));
    if(avoidHut(x,z))continue;
    const len=rand(.71,2.77),r=rand(.048,.17),ux=rand(-.81,.81),uz=Math.sqrt(1-ux*ux);
    const a=V(x,ground(x,z)-.028,z), b=V(x+ux*len,0,z+uz*len);
    b.y=ground(b.x,b.z)+r*.21;
    beam(a,b,r*1.1,timber,pick([0xb6a08d,0x9c8b7c,0x8c8077,0x6a6053]),cube,r*1.52);
    settle(x+ux*len*.5,z+uz*len*.5,r*3.1,len*.82,.71,Math.atan2(ux,uz));
  }
  settle(4.22,-40,3.25,5.55,.74);
  settle(5.5,-39.99,1.22,4.21,.9);
  for(const z of [-43.04,-36.96]) settle(4.58,z,2.06,.77,.86);
  // Old handrails, caged service lights and buckled runs of conduit. These
  // are tucked into the shoulder; the wash lane itself remains unobstructed.
  for(const [s,z,n] of [[-1,1.15,4],[1,-6.35,6],[-1,-17.45,4],[1,-26.2,3],[-1,-36.1,3],[-1,-48.3,5],[1,-54.02,3]]){
    let prior=null;
    for(let i=0;i<=n;i++){
      const p=z-i*1.48,x=s*(width(s,p)+.78),foot=ground(0,p)-.37;
      const top=V(x+s*.11*sin(p),max(ground(0,p)+1.74,foot+1.33)+.23*cos(p*1.45),p);
      beam(V(x,foot,p),top,.061,steel,0x805943);
      beam(top.clone().add(V(-.06,-.08,0)),top.clone().add(V(.06,-.08,0)),.095,steel,0x5e473a);
      if(prior){
        if(i!==2)beam(prior,top,.054,steel,0xb37743);
        else beam(prior,prior.clone().lerp(top,.78).add(V(.17,-.56,0)),.051,steel,0x694a3b);
        const a=prior.clone().add(V(0,-.27,0)),b=top.clone().add(V(0,-.27,0));
        const mid=a.clone().lerp(b,.5).add(V(-s*.08,i===2?-.58:-.057,0));
        beam(a,mid,.021,steel,0x685c50);beam(mid,b,.021,steel,0x685c50);
      }
      prior=top;
    }
  }
  // Insulated drain sections, interior shadow and chipped bright outer lip.
  for(const [s,z,r,length] of [[1,.3,.26,2.51],[-1,-6.4,.23,3.2],[1,-20,.32,3.8],[-1,-31,.28,2.7],[-1,-45,.29,3.9],[1,-65,.34,4.2]]){
    const x=s*(width(s,z)+.09),y=ground(x,z)+.09;
    const a=V(x,y,z),b=V(s*(width(s,z-length)+.66),y+.24,z-length),d=b.clone().sub(a).normalize();
    beam(a,b,r,steel,0x985331,barrel);
    for(const k of [.012,.14,.69,.95]){
      const p=a.clone().lerp(b,k);beam(p,p.clone().addScaledVector(d,.074),r*1.21,steel,0x655545,barrel);
    }
    beam(a,a.clone().addScaledVector(d,-.027),r*.85,lit,0x080a0e,barrel);
    settle(x,z-length*.5,r*2.42,length*.89,.77);
  }
  for(const l of lights){
    if(l.z===-40)continue;
    const s=Math.sign(l.x),a=V(l.x+s*.13,l.y+.185,l.z),b=a.clone().add(V(-s*.18,.13,.11));
    beam(a,b,.044,steel,0x574c3f);
    for(const j of [-.088,0,.088]){
      box(steel,0x4c4039,l.x,l.y+j,l.z,.214,.015,.37);
    }
    for(const t of [-1,1])box(steel,0x433e35,l.x+t*.093,l.y,l.z+.182,.017,.23,.016);
    settle(l.x,l.z,.57,.47,.81);
  }
  // Warm service shed; enter through the open long side.
  const sy=ground(3,-40);
  box(concrete,0x908371,5.97,sy+1.47,-40,.25,3.3,6.24);
  for(const z of [-43.04,-36.96]) {
    box(concrete,0xaaa69a,4.7,sy+1.48,z,2.59,3.24,.24);
    box(steel,0x474343,3.4,sy+1.45,z,.19,3.46,.27);
  }
  box(steel,0x303437,4.05,sy+3.18,-40,4.94,.22,6.99);
  for(let i=0;i<16;i++)box(steel,0x645143,4.04,sy+3.03,-43.18+i*.42,4.8,.16,.075);
  for(const z of [-42,-40,-38])box(lit,z===-40?0xffbc72:0xb2cada,3.6,sy+2.84,z,1.93,.086,.092);
  const shedLight=new T.PointLight(0xff9b48,15,3.68,1.9);shedLight.position.set(4.89,sy+2.56,-39.4);world.add(shedLight);
  // Follow the aggregate, not a kit of repeated towers. A sheeted weighing
  // house feeds a tall classifier; only the far transfer still has open bins.
  // These are all in the existing steel / concrete / lit instance batches.
  const iron=0x43464b, tar=0x26292f, dust=0x979484, oxide=0x995531, brass=0xc19052;
  const girder=(c,...args)=>box(steel,c,...args);
  const tube=(x,z,lo,hi,r,c,m=steel)=>add(barrel,m,c,x,(hi+lo)*.5,z,r,hi-lo,r);
  function edgeRail(a,b,bays=3) {
    for(let i=0;i<=bays;i++){
      const v=a.clone().lerp(b,i/bays);
      beam(v,v.clone().add(V(0,.98,0)),.056,steel,iron);
    }
    for(const h of [.48,.96])beam(a.clone().add(V(0,h,0)),b.clone().add(V(0,h,0)),.053,steel,h>.5?brass:iron);
  }
  function gallery(a,b,n,d,h,cover=false) {
    const axis=b.clone().sub(a).normalize(),across=V(-axis.z,0,axis.x).normalize();
    const above=across.clone().cross(axis);
    const q=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(axis,above,across));
    const p=(t,side,y)=>a.clone().lerp(b,t).addScaledVector(across,side*d*.5).addScaledVector(above,y);
    function run(t1,t2,side,y,w,height,c) {
      const v=p((t1+t2)*.5,side,y);
      add(cube,steel,c,v.x,v.y,v.z,a.distanceTo(b)*(t2-t1),height,w,0,0,0,q);
    }
    // The return belt is recessed between the lower chords. Open bays
    // reveal it through the braces and the broken dust hoods above.
    run(0,1,0,.22,d*.71,.29,tar);
    for(const s of [-1,1]){
      run(0,1,s,.02,.18,.24,iron);
      run(0,1,s,h,.16,.15,cover?oxide:iron);
      for(let i=1;i<n;i++){
        const point=p(i/n,s,0);
        beam(point,p(i/n,s,h),.103,steel,iron);
        if(i<n-1)beam(p(i/n,s,i%2?h:0),p((i+1)/n,s,i%2?0:h),.101,steel,i%3?iron:oxide);
      }
    }
    for(let i=1;i<n;i++)beam(p(i/n,-1,0),p(i/n,1,0),.138,steel,tar);
    if(cover){
      // Hood sections, service walkway, dropped trim, amber maintenance lamps.
      for(const [l,r,tone] of [[.04,.25,0x626966],[.25,.414,0x888579],[.515,.67,0x576364],[.68,.96,0x79786c]]){
        run(l,r,0,h-.33,d*.89,.85,tone);
        run(l,r,0,h+.12,d*1.16,.13,0x9b9e9e);
        run(l,r,1,h-.61,.089,.47,tone);
      }
      run(.04,.96,1.17,.21,.59,.128,tar);
      edgeRail(p(.074,1.425,.27),p(.922,1.425,.27),10);
      for(const i of [3,5,8,10]){
        const v=p(i/n,.4,-.18);
        girder(iron,v.x,v.y,v.z,.72,.18,.45);
        box(lit,i===5?0xf0bc7c:0x8d8572,v.x,v.y-.092,v.z,.52,.05,.29);
      }
      cable(p(.245,1.2,0),p(.496,1.2,0),1.16,.048);
      cable(p(.245,1.2,0),p(.515,1.2,0),.89,.037);
      beam(p(.413,1,h),p(.466,1.15,h-.57),.098,steel,oxide);
    }
  }
  // Four anchored columns, knee braces and a platform deep enough to seat
  // the machines. Base pads follow the hillside independently of deck level.
  function gantry(x,z,y,w,d){
    girder(tar,x,y-.17,z,w+.96,.33,d+1.06);
    for(const s of [-1,1]){
      girder(oxide,x,y-.082,z+s*(d*.5+.54),w+.98,.155,.091);
      for(const k of [-1,1]){
        const u=x+s*w/2,v=z+k*d/2,base=min(y-1.8,ground(u,v)+.52);
        box(concrete,0x998c79,u,base-1.09,v,.92,2.18,.92);
        settle(u,v,1.51,1.84,.91);
        if(abs(u)<11)settle(u+.25,v+.38,1.69,1.72,.43);
        girder(iron,u,base+.079,v,.65,.16,.61);
        girder(iron,u,(base+y)/2,v,.30,y-base,.31);
        beam(V(u,y-1.67,v),V(u-1.19*s,y-.24,v),.173,steel,iron);
        beam(V(u,y-1.67,v),V(u,y-.24,v-1.19*k),.164,steel,iron);
        if(k>0)beam(V(u,base,v),V(u,y-1,z-d/2),.147,steel,0x624b3a);
        if(s>0)beam(V(u,y-.39,v),V(x-w/2,ground(x-w/2,v),v),.141,steel,iron);
      }
    }
  }
  // Tall slotted panels, weathered transoms, and a few mismatched panes.
  function lightsBay(x,y,z,n,pitch,height,side,warm) {
    const part=(m,tone,u,v,out,w,h,d)=>{
      if(side)box(m,tone,x+out,y+v,z+u,d,h,w);
      else box(m,tone,x+u,y+v,z+out,w,h,d);
    };
    part(steel,tar,0,0,0,n*pitch+.15,height+.22,.12);
    for(let i=0;i<n;i++){
      const col=warm[i];
      part(col?lit:steel,col||0x313538,(i-(n-1)*.5)*pitch,0,.065,pitch-.079,height,.044);
    }
    part(steel,iron,0,height*.09,.093,n*pitch+.05,.056,.06);
    part(steel,dust,0,-height*.5-.09,.098,n*pitch+.29,.08,.29);
  }
  function cowl(x,z,y,h,r) {
    tube(x,z,y,y+h,r,iron);
    tube(x,z,y+h-.23,y+h,r*1.26,0x927157);
    tube(x,z,y+h,y+h+.26,r*.88,tar);
    tube(x,z,y+h+.25,y+h+.36,r*1.31,iron);
  }
  // Station furniture is baked into the existing stone, steel and lamp
  // batches. One printed atlas serves both exits and all route markers.
  const signs=[],panes=[];
  function sign(x,y,z,w,label,arrow) {
    w*=.82; const h=w*.185;
    girder(tar,x,y,z,w+.072,h+.063,.082);
    signs.push({x,y,z,w,h,label,arrow});
  }
  // Recessed sliding doors at the transfer houses. The wide central arch
  // remains walkable; the shadow at each wing is backed by real geometry.
  for(const [inner,outer,z] of entranceWalls){
    const x=(inner+outer)*.5, grade=ground(0,z), span=abs(outer-inner);
    const paint=z===-23||z===-26.75?0x365564:z===-52?0x97543b:0x746952;
    box(concrete,0x858078,x,grade+1.105,z,span,3.29,.28);
    girder(paint,x,grade+1.34,z,span-.18,2.41,gateGauge);
    girder(iron,x,grade+.095,z,span,.34,.375);
    for(const side of [-1,1]){
      girder(tar,x+side*(span*.5-.067),grade+1.27,z,.134,3.13,.42);
      girder(iron,x+side*.53,grade+1.32,z,.066,2.48,.354);
    }
    girder(oxide,x,grade+2.68,z,span+.035,.16,.445);
    girder(0xd4dada,x,grade+2.79,z,span+.044,.07,.453);
    girder(0xd8b766,x,grade+.83,z,span-.21,.118,.361);
    girder(iron,x,grade+2.37,z+.206,1.33,.15,.25);
    box(lit,z===-52?0xf6c485:0xc2d3dc,x,grade+2.317,z+.246,1.21,.072,.215);
    // Hinges, sunken handle, latch rod, laminated service badge. Reuse
    // steel and timber batches, never widen the solid or the navigation map.
    const direction=Math.sign(inner),u=x-.77*direction;
    girder(iron,u,grade+1.22,z+.179,.194,.42,.051);
    girder(0x9d9a89,u,grade+1.2,z+.225,.05,.28,.06);
    girder(0x797671,x,grade+1.31,z+.179,.036,1.875,.055);
    for(const dv of [.52,1.64]){
      girder(0x777068,x,grade+dv,z+.204,.17,.10,.043);
      girder(iron,x+direction*(span*.5-.184),grade+dv,z+.215,.31,.15,.06);
    }
    girder(0xbcb9a3,x-.287*direction,grade+1.75,z+.162,.316,.202,.012);
    girder(0x972915,x-.287*direction,grade+1.79,z+.17,.31,.065,.011);
    girder(tar,x-.287*direction,grade+1.714,z+.17,.245,.021,.011);
    settle(x,z,span*.84,1.2,.79);
    for(let i=0;i<3;i++){
      const a=x+.68*cos(z*5+i+inner),b=z+.61+.24*sin(2*z+i);
      const yaw=i*1.2+x;
      box(timber,0xbb8c59,a,surface(a,b)+.009,b,.26+.104*i,.047,.083,0,yaw,.042);
      settle(a,b,.46,.15,.83,yaw);
    }
  }
  // Offset pipes and a pair of enamel route blades above each junction.
  for(const z of [-23,-52]){
    const deck=ground(0,z)+2.76;
    girder(iron,0,deck,z,6.38,.26,.38);
    girder(oxide,0,deck+.179,z,6.4,.1,.49);
    for(const s of [-1,1])beam(V(3.11*s,deck-.5,z),V(2.37*s,deck,z),.167);
    if(z===-23){
      // Snow-capped header is part of the wall, not another route prompt.
      for(const side of [-1,1])girder(iron,side*1.09,deck+.71,z-.061,.078,1.43,.16);
      girder(tar,0,deck+1.03,z,3.17,.815,.134);
      girder(0xd1d2ce,0,deck+1.465,z,3.24,.081,.213);
      beam(V(-4,deck+.41,z),V(4,deck+.41,z),.143,steel,0x7e6d59,barrel);
      sign(-1.06,deck+.03,z+.285,2.44,'WEST WORKS','left');
      sign(.97,deck+.03,z+.285,2.16,'PUMPS','up');
    }else if(z===-52){
      edgeRail(V(-4,deck+.22,z),V(4,deck+.22,z),5);
      sign(-.96,deck+.03,z+.285,2.18,'LIFT','up');
      sign(1.055,deck+.03,z+.285,2.45,'FREIGHT BAY','right');
    }
  }

  // The west works: a bank of air washers with two intake hoods. The
  // covered drain walk wraps all the way round to the warm breaker bay.
  {
    const x=-4.8,z=-34,y=ground(x,z);
    box(concrete,0xa99785,x,y+.865,z,3.18,2.53,10.22);
    girder(0x3f5559,x,y+2.028,z,3.13,2.14,10.25);
    girder(0x35383b,x,y+3.15,z,3.58,.206,10.67);
    girder(0xc8cdd3,x,y+3.28,z,3.55,.092,10.53);
    for(const d of [-1,1]){
      const face=z+5.16*d;
      girder(tar,x,y+1.64,face,2.48,1.8,.061);
      for(let i=0;i<7;i++)girder(0x717872,x,y+.947+i*.225,face+.052*d,2.45,.117,.127,-.18*d);
      girder(oxide,x,y+.54,face,2.9,.116,.14);
      const axis=z+2.48*d;
      tube(x,axis,y+3.15,y+4.48,1.19,0x687370);
      tube(x,axis,y+4.43,y+4.62,1.25,iron);
      tube(x,axis,y+4.59,y+4.69,1.21,0xb4c0cb);
      settle(x,axis,2.79,4.33,.95);
    }
    // Capped steel runs hug the inside wall. A break in the corrugated
    // rain screen lets daylight through the middle of the covered walk.
    for(const u of [-6.416,-3.184]){
      for(const h of [.52,1.65]){
        beam(V(u,y+h,z-5),V(u,y+h,z+5),.074,steel,h<1?iron:oxide,barrel);
      }
      for(const k of [-4.9,-2.45,0,2.45,4.9]){
        girder(0x655f51,u,y+1.36,z+k,.141,3.35,.132);
      }
    }
    for(const k of [-1,1]){
      girder(0x464e53,-8.21,y+2.99,z+2.98*k,4.18,.125,4.22);
      girder(0xb5c3c9,-8.21,y+3.088,z+2.98*k,4.13,.088,4.1);
      settle(-8.2,z+2.98*k,3.26,3.39,.52);
    }
    girder(iron,-10.012,y+2.87,z,.18,.32,10.41);
    for(const k of [-5,-2.5,0,2.5,5]){
      girder(iron,-10.012,y+1.2,z+k,.175,3.52,.175);
      girder(oxide,-8.18,y+2.84,z+k,3.89,.205,.159);
      beam(V(-10,y+2.2,z+k),V(-9.18,y+2.85,z+k),.135);
      girder(tar,-8.15,y+2.7,z+k,1.52,.113,.204);
      box(lit,k===0?0xe79b5f:0xc4dbe8,-8.15,y+2.641,z+k,1.38,.073,.15);
    }
    sign(-8.13,y+2.681,-28.867,2.7,'WEST WORKS','up');
    sign(-8.13,y+2.672,-38.86,2.61,'PUMPS','right');
    // Frost-crusted service face: louvres between the deep ribs and a
    // raised stamped frame repeated under the hoods on each side.
    for(const u of [-6.429,-3.171])for(let i=0;i<4;i++){
      const t=z-3.675+2.45*i;
      girder(iron,u,y+2.19,t,.073,.77,1.99);
      for(const h of [2.01,2.23,2.45])girder(0x666d67,u,y+h,t,.123,.092,1.86);
      girder(0xb4a176,u,y+1.02,t,.061,.139,2.32);
    }
  }

  // East freight apron. A narrow, strapped freight pod divides a short
  // open crossing from the window-lit crane shed, both leading to the cage.
  {
    const z=-60.575, y=ground(3.87,z), sky=3.095;
    girder(0x884e36,3.87,y+.74,z,1.18,2.02,4.36);
    for(const u of [3.292,4.448]){
      for(let k=-6;k<=6;k++)girder(k%5?0x9b6145:0x6e493a,u,y+.84,z+.328*k,.125,1.68,.083);
    }
    for(const k of [-2.135,-.886,.886,2.135]){
      girder(iron,3.87,y+.773,z+k,1.305,2.074,.1);
    }
    girder(0x444646,3.87,y+1.779,z,1.36,.127,4.51);
    girder(0xc7c7c2,3.84,y+1.865,z,1.246,.087,4.47);
    settle(3.87,z,1.46,3.56,.96);
    // Freight bay wall and high transom. The roof has two windows missing;
    // the strips of sky break up the silhouette without transparent surfaces.
    box(concrete,0x8c8272,8.64,.53,z,1.06,3.89,11.54);
    girder(iron,8.236,2.62,z,.38,1.05,11.54);
    for(let i=0;i<5;i++){
      const t=z+2.26*(i-2);
      girder(tar,8.017,1.78,t,.174,1.22,2.11);
      for(const p of [-.467,.467]){
        panes.push({z:t+p,kind:((i===0||i===3)?2:0)+(p<0?0:1)});
        girder(iron,7.895,1.78,t+p,.083,.057,.883);
      }
      girder(iron,7.904,1.248,t,.191,.073,2.12);
      girder(0xa1a099,7.88,1.287,t,.192,.031,2.07);
      girder(oxide,7.974,.107,t,.197,.147,2.34);
      if(i!==1 && i!==3)girder(0x555b5d,6.024,sky+.32,t,4.37,.129,2.28,0,0,-.11);
    }
    for(let i=0;i<6;i++){
      const t=z+2.26*(i-2.5);
      girder(iron,8.016,.89,t,.22,4.38,.21);
      beam(V(8.11,sky+.07,t),V(3.75,sky+.55,t),.162,steel,oxide);
      beam(V(8.04,sky-.9,t),V(6.69,sky+.204,t),.134,steel,iron);
    }
    girder(0xb47536,3.76,sky+.324,z,.234,.65,11.87);
    girder(iron,3.76,sky+.666,z,.362,.096,11.92);
    for(const t of [z-5.65,z+5.65]){
      girder(iron,6.02,sky+.034,t,4.58,.376,.21);
      box(lit,0xffd397,6.03,sky-.18,t,1.26,.065,.16);
    }
    sign(5.99,sky+.026,z+5.84,2.84,'FREIGHT BAY','up');
    sign(5.99,sky+.026,z-5.44,2.63,'LIFT','left');
    // Bridge crane and idle travelling carriage meet both walls without
    // a pillar inside either walkable lane.
    girder(oxide,1.1,sky+.256,z,13.92,.54,.484);
    girder(iron,1.1,sky+.527,z,14.04,.105,.59);
    girder(iron,-5.79,sky*.5-.55,z,.346,sky+1.74,.46);
    girder(0xbb8442,2.14,sky+.018,z,1.57,.638,.998);
    for(const u of [1.61,2.67])girder(tar,u,sky-.364,z,.169,.228,.91);
    beam(V(-5.76,sky-1,z),V(-4.24,sky+.13,z),.246,steel,iron);
    settle(6.19,z,2.96,6.34,.4);
  }

  function printWayfinding(){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
    const q=canvas.getContext('2d');if(!q?.fillText)return;
    const p=[],uv=[],idx=[];
    // Eight 42px rows, a 112px strip of door stock, four frosted panes.
    // Print in the old 56px drawing coordinates so arrows retain their shape.
    q.save();q.scale(1,.75);
    for(const [i,{x,y,z,w,h,label,arrow}] of signs.entries()){
      const y0=i*56, left=arrow!=='right';
      q.fillStyle='#1c2529';q.fillRect(0,y0,512,56);
      q.fillStyle='#f3ead3';q.textAlign='center';q.textBaseline='middle';
      q.font='bold 47px DejaVu Sans, sans-serif';q.fillText(label,left?297:215,y0+30,384);
      const cx=left?48:464;
      q.fillStyle='#e3a951';q.fillRect(cx-39,y0+2,78,52);
      q.save();q.translate(cx,y0+28);
      q.rotate(arrow==='up'?0:arrow==='left'?-Math.PI*.5:Math.PI*.5);
      q.fillStyle='#182429';q.beginPath();
      for(const [u,v] of [[0,-22],[25,1],[15,7],[6,-2],[6,22],[-6,22],[-6,-2],[-15,7],[-25,1]])q.lineTo(u,v);
      q.fill();q.restore();
      q.fillStyle='#806a5155';
      for(let j=0;j<177;j++)q.fillRect((j*263+i)%512,y0+(j*j+j*5)%55,2+j%8,.4+j%2);
      const a=p.length/3;
      for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
        p.push(x+(u-.5)*w,y+(v-.5)*h,z+.044);
        uv.push(u,1-(y0+54-v*52)*.75/512);
      }
      idx.push(a,a+1,a+2,a,a+2,a+3);
    }
    q.restore();
    const ink='#18242b',paper='#d7c9a9',amber='#cb8531';
    function inkBlock(color,x,y,w,h){q.fillStyle=color;q.fillRect(x,336+y,w,h)}
    function inkType(color,text,x,y,px,width){
      q.fillStyle=color;q.font='bold '+px+'px DejaVu Sans, sans-serif';
      q.textAlign='center';q.textBaseline='middle';q.fillText(text,x,336+y,width);
    }
    inkBlock(ink,0,0,512,112);
    // Enameled three-stack factory mark, scratched frame, fasteners.
    inkBlock(paper,6,7,337,98);inkBlock('#223b49',9,10,331,92);
    inkBlock(amber,20,21,56,70);
    for(let i=0;i<3;i++)inkBlock(ink,28+i*15,54-i*9,10,26+i*9);
    inkType(paper,'WASH PLANT',205,50,50,240);
    inkBlock('#71858b',90,76,229,2);
    inkType(paper,'04    /    TRANSFER WORKS',203,87,12,217);
    for(const x of [13,336])for(const y of [15,96])inkBlock('#a78b62',x,y,4,4);
    // Warning tags and clipped inspection sheets live on the actual doors.
    inkBlock(paper,350,0,88,61);inkBlock('#922f1e',353,3,82,24);
    inkType('#e9d9bd','CAUTION',394,16,17,74);
    inkType(ink,'ISOLATED',394,40,17,76);inkBlock(ink,360,51,66,3);
    inkBlock('#b5a78c',442,3,68,105);inkBlock('#d4caad',445,5,62,100);
    inkBlock('#6a4f38',465,5,20,6);
    inkType(ink,'SHIFT  04',476,21,11,55);
    for(let i=0;i<9;i++){
      inkBlock('#888678',450,31+i*7,52,1);
      inkBlock(i===6?'#a14124':'#52555d',452,28+i*7,9+(i*13)%23,2);
      inkBlock('#565755',492,27+i*7,8,2);
    }
    for(let j=0;j<563;j++)inkBlock(j%3?'#181a1745':'#bd9a7147',
      (67*j+29)%504,(j*37+j*j*3)%108,1+j%7,1);
    const panel=(x,y,z,w,h,l,t,r,b,tilt=0)=>{
      const a=p.length/3,c=cos(tilt),s=sin(tilt);
      for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
        const dx=(u-.5)*w,dy=(v-.5)*h;
        p.push(x+c*dx-s*dy,y+c*dy+s*dx,z);
        uv.push((l+(r-l)*u)/512,1-(336+b-(b-t)*v)/512);
      }
      idx.push(a,a+1,a+2,a,a+2,a+3);
    };
    panel(0,ground(0,-23)+3.79,-23+.071,3.105,.777,2,2,347,110);
    for(const [inner,outer,z] of entranceWalls){
      const dir=Math.sign(inner),x=(inner+outer)*.5,y=ground(0,z);
      panel(x-.287*dir,y+1.75,z+.179,.312,.199,351,1,437,60);
      panel(x+.295*dir,y+1.49,z+.161,.301,.471,443,4,509,107,.064*dir);
    }
    // Four frosted panes share the spare strip beneath the printed signs.
    // Backlights are baked; no new lights or blend layers for the crane bay.
    for(let f=0;f<4;f++){
      const x=f*128;
      q.fillStyle=['#45515b','#5a6770','#a66a3e','#975635'][f];q.fillRect(x,448,128,64);
      for(let k=0;k<25;k++){
        q.fillStyle=f<2?'#b9c7d70d':'#ffcf780e';
        q.fillRect(x+k,448+k*.51,128-2*k,64-k*1.44);
      }
      q.fillStyle=f<2?'#24303870':'#44201172';
      for(let k=0;k<56;k++)q.fillRect(x+18+(f%2?55-k:k),452+k,10,1);
      for(let k=0;k<365;k++){
        q.fillStyle=k%2?'#261f193d':'#c5cecd24';
        q.fillRect(x+((k*73+11*f)%125),448+((k*k+23*f)%52),1+k%3,1+k%11);
      }
      q.fillStyle='#242a2bc0';
      for(const off of [42,84])q.fillRect(x+off,448,3,64);
    }
    for(const {z,kind} of panes){
      const a=p.length/3;
      for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
        p.push(7.913,1.78+(v-.5)*.948,z+(u-.5)*.859);
        uv.push((kind*128+2+124*u)/512,(2+v*60)/512);
      }
      idx.push(a,a+1,a+2,a,a+2,a+3);
    }
    const geom=new T.BufferGeometry();geom.setIndex(idx);
    geom.setAttribute('position',new T.Float32BufferAttribute(p,3));
    geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=2;
    const boards=new T.Mesh(geom,new T.MeshBasicMaterial({map,toneMapped:false}));
    boards.name='Route blades • works and freight';world.add(boards);
  }
  printWayfinding();
  // The scale house is offset to the west to clear the feed gallery.
  gantry(-9.84,-19,7.41,4.98,4.34);
  box(concrete,0x978472,-10.16,9.05,-19.22,4.92,3.31,4.46);
  girder(0x59564e,-10.15,10.73,-19.21,5.77,.28,5.08,0,0,-.031);
  girder(0xbac2c4,-10.18,10.91,-19.21,5.61,.109,5,0,0,-.031);
  for(const x of [-12.53,-11.5,-8.13,-7.79])girder(oxide,x,9.06,-16.96,.142,3.3,.15);
  girder(0x435051,-10.16,8.02,-16.95,4.84,.98,.097);
  lightsBay(-9.82,9.28,-16.94,6,.51,1.14,false,[0,0xc5864e,0xffc282,0xffd89c,0xd49354,0]);
  lightsBay(-7.67,9.38,-18.12,3,.51,.88,true,[0xe0a05c,0x996c46,0]);
  edgeRail(V(-12.55,7.42,-16.39),V(-7.23,7.42,-16.39),4);
  girder(0x726f60,-11.71,11.58,-19.5,1.84,1.8,3.67);
  girder(iron,-11.71,12.49,-19.5,2.21,.18,3.98);
  for(let j=0;j<5;j++)girder(tar,-11.71,11.29+j*.196,-17.64,1.38,.11,.19,-.28);
  cowl(-11.78,-20.28,12.49,1.11,.47);cowl(-8.55,-20.21,10.76,1.57,.26);
  beam(V(-10.47,10.77,-18.42),V(-10.47,14.24,-18.42),.068);
  box(lit,0xff6731,-10.47,14.25,-18.42,.164,.191,.159);
  girder(oxide,-9.89,6.52,-19.9,3.49,1.67,2.65);
  beam(V(-9.89,6.24,-19.9),V(-8.9,2.9,-18.95),.72,steel,0x604137,barrel);
  // The tall screen has twin lower throats and a railed projecting deck.
  gantry(12.16,-33,9.7,6.14,5.06);
  for(const x of [10.72,13.61]){
    tube(x,-33,6.71,9.57,1.39,0x757570);
    add(pole,steel,oxide,x,5.84,-33,1.39,1.93,1.39,PI);
    tube(x,-33,1.15,4.96,.72,iron);
    tube(x,-33,6.66,6.87,1.48,iron);
  }
  girder(0x76766a,12.35,12.31,-33.58,6.09,5.3,4.96);
  for(let k=0;k<14;k++)girder(k%4?0x60615c:0x969386,9.42+k*.45,12.38,-31.06,.114,5.23,.162);
  girder(tar,12.31,15.08,-33.61,6.64,.3,5.62,0,0,.046);
  girder(dust,12.31,15.29,-33.61,6.59,.132,5.46,0,0,.046);
  lightsBay(12.35,13.28,-30.91,9,.56,.94,false,[0,0,0,0x8a866e,0,0xc3b594,0xaaa389,0,0]);
  edgeRail(V(8.72,9.7,-30.02),V(15.58,9.7,-30.02),5);
  girder(0x994c32,9.25,12.53,-34.53,1.27,5.85,2.81);
  girder(iron,9.19,15.54,-34.53,1.76,.184,3.03);
  for(const z of [-32.38,-33.03])tube(9.04,z,9.66,15.67,.132,oxide);
  cowl(14.6,-34.23,15.19,3.91,.51);cowl(13.16,-34.21,15.2,2.82,.41);
  // The final transfer is a pair of open framed surge bins rather than
  // another copy of the weigh house. Lower spouts meet a discharge tray.
  gantry(-10.24,-62.6,8.7,5.27,4.12);
  for(const x of [-11.74,-8.73]){
    tube(x,-62.57,8.67,13.12,1.44,0x978a74);
    tube(x,-62.57,12.98,13.23,1.51,iron);
    tube(x,-62.57,10.82,11.17,1.45,oxide);
    add(pole,steel,0x916849,x,7.34,-62.57,1.43,2.34,1.43,PI);
    tube(x,-62.57,5.43,6.19,.72,tar);
  }
  girder(0x693f2d,-10.23,5.5,-62.57,4.46,.46,1.46);
  girder(iron,-10.24,13.44,-62.61,6.85,.49,1.42);
  edgeRail(V(-13.59,13.69,-61.98),V(-6.9,13.69,-61.98),4);
  girder(0x63594f,-11.78,14.29,-62.6,2.01,1.36,1.88);
  girder(tar,-11.78,15.02,-62.6,2.34,.185,2.15);
  beam(V(-11.75,14.35,-62.6),V(-12.41,15.86,-81.5),.52,steel,iron);
  gallery(V(-10.13,7.58,-19),V(12.23,9.84,-33),12,1.91,1.78,true);
  gallery(V(-14.94,5.45,4.2),V(-10,7.49,-19),9,1.68,1.44);
  gallery(V(12,9.84,-33),V(10.91,5.35,-65.1),11,1.63,1.33);
  gallery(V(-10.24,8.85,-62.6),V(10.91,5.35,-65.1),10,1.59,1.41);
  for(const [x,z,y] of [[-14.94,4.2,5.45],[10.91,-65.1,5.35]]){
    box(concrete,0x877565,x,y*.5-1,z,3.76,y+2,3.65);
    girder(oxide,x,y,z,4.12,.28,4.06);
    girder(0x606665,x,y+.83,z,2.45,1.41,2.48);
  }
  // Flat bottom silos are paired, with a common gallery and risers;
  // their roofs, collar heights and weathering belong to each bank.
  for(const [x,z,y,r,side] of [[14.96,-10.56,16.3,2.37,true],[-12.41,-81.5,15.51,2.65,false]]){
    const gap=r*2+.51;
    for(let i=0;i<2;i++){
      const u=side?x:x+i*gap,v=side?z+i*gap:z;
      tube(u,v,-1,y,r,i?0xa29984:0xbeb39e,concrete);
      for(const h of [y-.11,y-1.74,y-6.18])tube(u,v,h-.12,h+.079,r+.063,iron);
      tube(u,v,y-2.49,y-1.87,r+.024,oxide);
      tube(u,v,y,y+.52,r*.6,0x817c72);
      for(const k of [-.39,.36])tube(u+(side?-r-.15:k),v+(side?k:r+.15),1,y+.94,.126,k>0?iron:0x78513b);
      girder(iron,u,y+.74,v,side?r*2+.7:1.16,.47,side?1.16:r*2+.7);
      // Anchor the paired risers back into the tank with band brackets.
      for(let j=0;j<4;j++)girder(0x745744,u-(side?r+.15:0),y-3.27*j-1.01,v+(side?0:r+.15),
        side?.48:1.27,.148,side?1.27:.48);
    }
    const a=V(x,y+.97,z),b=V(x+(side?0:gap),y+.97,z+(side?gap:0));
    beam(a,b,.97,steel,0x625e57);
    const offset=side?V(-.57,.52,0):V(0,.52,.57);
    edgeRail(a.add(offset),b.add(offset),4);
    cowl(x,z,y+.96,1.41,.48);
  }
  // Keep the power run and ground flora deterministic when dressing the
  // industrial layer. Silos no longer take eight random height samples.
  for(let i=0;i<8;i++)rnd();
  // The abandoned west spur and the two different eras of service pole are
  // deliberately asymmetric. Crossarms sit on the leaning shafts; cable ends
  // follow the individual ceramic heads instead of a generic overhead offset.
  for(const s of [-1,1]){
    let prev=null;
    for(let i=0;i<7;i++){
      const z=5-13*i+rand(-2.5,2.5)+s*1.5,x=s*(width(s,z)+rand(1.2,2.5)),y=ground(x,z);
      const t=V(x+rand(-1,1),y+rand(3.95,6.2),z+rand(-.5,.5));
      // Keep the same random sequence for all the valley flora.
      const sags=i?[rand(.71,1.65),rand(.71,1.65),rand(.71,1.65)]:null;
      if(s<0 && i>1 && i<6){prev=null;continue}
      const foot=V(x,surface(x,z)-.49,z);
      if(s>0 && (i===1 || i===2))t.x+=.52;
      if(s<0 && i===6)t.lerp(foot,.49);
      if(s>0 && i===1){t.x+=.58;t.y+=.36}
      if(s>0 && i===2){t.x+=.22;t.y-=.51}
      const down=h=>t.clone().lerp(foot,h/(t.y-foot.y));
      beam(foot,t,.13,steel,0x745d4b,pole);
      settle(x,z,.62,.48,.77);
      beam(foot.clone().lerp(t,.088),foot.clone().lerp(t,.224),.246,steel,0x423930);
      const old=s<0 || i===1 || i===5;
      const slope=old?(s>0?.176:-.1):.045*cos(i*4.23);
      const arm=down(old?.57:.33);
      const pin=d=>arm.clone().add(V(d,d*slope,.22*d*sin(i*2.17)));
      const left=old?-1.05:-.74,right=old?.88:.75;
      beam(pin(left),pin(right),.127,timber,old?0x685342:0x776551);
      const ties=[];
      for(const d of [left+.13,right-.13]){
        const base=pin(d),cap=base.clone().add(V(0,.235,0));
        beam(base,cap,.064,steel,0x49372f);
        box(steel,0x59615e,cap.x,cap.y,cap.z,.131,.119,.136);
        beam(down(old?1.14:.74),base,.044,steel,0x4c443d);
        ties.push(cap);
      }
      if(s<0 || i<=2){
        const anchor=down(1.34),hook=anchor.clone().add(V(-s*.355,-.06,.042));
        beam(anchor,hook,.097,steel,0x6a4b3d);
        ties.push(hook);
      }
      // The span across the roof has been torn away. The severed tails
      // curl under two remaining brackets; neither passes through the hut.
      if(prev && i!==4)for(let j=0;j<ties.length;j++){
        cable(prev[j],ties[j],sags[j],j===2?.033:.023);
      }
      if(s>0 && (i===3 || i===4)){
        let a=ties[0];
        for(let k=1;k<=9;k++){
          const b=ties[0].clone().add(V(.62*k/9,-1.24*sin(PI*k/12)-.31*k/9,.14*sin(PI*k/9)));
          beam(a,b,.029,steel,0x373431);a=b;
        }
        beam(a,down(1.55),.029,steel,0x373431);
      }
      prev=ties;
    }
  }
  // A few closely spaced amber lamps guide the route.
  function gradient() {
    const c=document.createElement('canvas');c.width=c.height=128;const q=c.getContext('2d');
    const g=q.createRadialGradient(64,64,0,64,64,64);
    for(const [k,a] of [[0,1],[.07,.66],[.23,.26],[.52,.081],[1,0]])g.addColorStop(k,'rgba(255,255,255,'+a+')');
    q.fillStyle=g;q.fillRect(0,0,128,128);return new T.CanvasTexture(c);
  }
  const halo=gradient();
  for(const l of lights){
    const {x,y,z,power}=l,s=Math.sign(x);
    if(z!==-40)box(steel,0x3b3935,x+s*.13,y-1.34,z,.081,2.9,.082);
    box(steel,0x474135,x,y+.12,z,.31,.09,.51);
    box(lit,0xffda9a,x,y,z,.2,.21,.36);
    const glow=new T.Sprite(new T.SpriteMaterial({map:halo,transparent:true,opacity:.71,color:0xff8434,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}));
    glow.position.set(x-s*.17,y,z+.14);glow.scale.setScalar(2.6*power);world.add(glow);
  }
  // Eight individually drawn winter silhouettes. A batched double cross gives
  // depth against the quarry skyline even when the route is viewed from behind.
  {
    const needles=texture('spruce');
    needles.wrapS=needles.wrapT=T.ClampToEdgeWrapping;
    const p=[],uv=[],idx=[],vertexColors=[];
    const tree=(x,z,h,k,young=false)=>{
      const base=surface(x,z)-.62, w=h*rand(.173,.314)*(young?.88:1), yaw=rand(-.6,.6),lean=rand(-.075,.075);
      const u=(k%4)/4, v=k>=4?0:.5, tint=C(young?0xc6c5c4:0xcad3dd).multiplyScalar(rand(.52,1.02));
      if((x>8 && z>-21 && z<1 && x<21) || (x>8 && x<18 && z<-28 && z>-66) ||
         (x< -6 && x>-17 && (abs(z+19)<6 || abs(z+63)<7 || z< -76)))return;
      for(let j=0;j<2;j++){
        const a=yaw+j*PI*.5,dx=w*cos(a),dz=w*sin(a),o=p.length/3;
        p.push(x-dx,base,z-dz,x+dx,base,z+dz,x+dx+h*lean,base+h,z+dz,x-dx+h*lean,base+h,z-dz);
        // Atlas gutter: keep the adjacent pine skirt out of the bare
        // crown, especially in the low resolution mips used on phones.
        const cap=v+(k>=4?.469:.495);
        uv.push(u+.008,v+.008,u+.242,v+.008,u+.242,cap,u+.008,cap);
        idx.push(o,o+1,o+2,o,o+2,o+3);
        for(let i=0;i<4;i++){
          const gain=i<2?.55:1.21;vertexColors.push(tint.r*gain,tint.g*gain,tint.b*gain);
        }
      }
    };
    for(let i=0;i<78;i++) {
      const s=rnd()<.5?-1:1,z=rand(-80,9),x=s*(width(s,z)+rand(6.3,22));
      const k=Math.floor(rand(0,4));
      tree(x,z,rand(4.5,12.3),k);
    }
    for(let i=0;i<45;i++)tree(rand(-21,19),rand(-89,-77.6),rand(7,16),Math.floor(rand(0,4)));
    const keep=seed;
    for(const [u,v,r] of [[-8,16.8,8],[-4,21,11],[8,15,7],[5,23,6],[1,26,9],[-13,19,6],
                           [-23,-38,13],[18,-43,9],[12,-21,13],[-15,-6,9],[9,-72,7]]){
      for(let i=0;i<r;i++)tree(u+rand(-3.5,3.5),v+rand(-2.7,2.7),rand(4.93,10.1),Math.floor(rand(0,4)));
    }
    // Regrowth climbs the broken edges of the wash rather than filling the
    // entire skyline with identical mature spruces. Narrow frost-killed trees
    // use the previously unused bottom half of the shared canopy atlas.
    const islands=[[-7.6,5,5], [8,2,4],[-8.1,-10,4],[8.45,-16.7,3],[-10.3,-26,7],
      [7.7,-24.5,3],[-8.4,-35,6],[-8.9,-45,5],[7.4,-48,4],[-8.9,-54.6,4],
      [8.7,-61,5],[6,-70,7],[-6.7,-72,4],[-4,14,9],[6,15,9]];
    for(const [x,z,n] of islands)for(let i=0;i<n;i++){
      const s=Math.sign(x),b=z+rand(-2.4,2.4);
      const a=s*max(width(s,b)+2.52,abs(x)+rand(-.73,1.72));
      const dead=rnd()<.41;
      const h=dead?rand(4.8,12.4):rand(2.5,9.1);
      tree(a,b,h,(dead?4:0)+Math.floor(rnd()*4),true);
    }
    seed=keep;
    const g=new T.BufferGeometry();
    for(const [n,arr,m] of [['position',p,3],['uv',uv,2],['color',vertexColors,3]])g.setAttribute(n,new T.Float32BufferAttribute(arr,m));
    g.setIndex(idx);
    const mesh=new T.Mesh(g,new T.MeshBasicMaterial({map:needles,transparent:false,depthWrite:true,alphaTest:.22,vertexColors:true,side:T.DoubleSide}));
    mesh.material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>',`
        vec2 local=fract(vMapUv*vec2(4.,2.));
        vec2 edge=min(local,1.-local);
        diffuseColor.a*=smoothstep(.025,.079,min(edge.x,edge.y));
        #include <alphatest_fragment>
      `);
    };
    mesh.name='Wind broken spruce';world.add(mesh);
  }
  // Actual tapered, broken trunks near the cut replace flat impostors
  // around the player's head. Thin branches use a joined triangle strip.
  {
    const p=[],col=[];
    function limb(a,b,ra,rb,c) {
      const axis=b.clone().sub(a).normalize(),u=V(0,0,1).cross(axis).normalize(),v=axis.clone().cross(u).normalize();
      const k=ra>.16?9:ra>.069?5:3;
      let prevA,prevB,prevTone;
      const emit=(point,t)=>{p.push(point.x,point.y,point.z);col.push(c.r*t,c.g*t,c.b*t)};
      for(let j=0;j<=k;j++){
        const r=j*2*PI/k,dir=u.clone().multiplyScalar(cos(r)).addScaledVector(v,sin(r));
        const a1=a.clone().addScaledVector(dir,ra),b1=b.clone().addScaledVector(dir,rb);
        const tone=.95-.43*dir.x-.22*dir.z+max(0,dir.y)*1.29;
        if(j){
          emit(prevA,prevTone*.87);emit(a1,tone*.91);emit(prevB,prevTone);
          emit(a1,tone*.91);emit(b1,tone);emit(prevB,prevTone);
        }
        prevA=a1;prevB=b1;prevTone=tone;
      }
    }
    // Author the silhouette of a winter snag in the round. A single dead limb
    // carries two forks and hanging terminal shoots, not a row of straight spikes.
    // Crossed tapers keep the fine shoots legible without alpha overdraw.
    function spur(a,b,r,c){
      const axis=b.clone().sub(a).normalize(),u=V(0,0,1).cross(axis).normalize();
      for(const n of [u,axis.clone().cross(u)]){
        const d=r*.84;
        p.push(a.x-n.x*d,a.y-n.y*d,a.z-n.z*d,a.x+n.x*d,a.y+n.y*d,a.z+n.z*d,b.x,b.y,b.z);
        for(const k of [.76,1.13,.94])col.push(c.r*k,c.g*k,c.b*k);
      }
    }
    function branch(from,to,r,tone){
      const h=to.clone().sub(from),len=h.length();
      const side=V(h.z,0,-h.x).normalize();
      const knee=from.clone().lerp(to,.61).addScaledVector(side,rand(-.13,.13)*len);
      knee.y-=rand(.025,.14)*len;
      limb(from,knee,r,r*.46,tone);
      spur(knee,to,max(.008,.61*r),tone);
      const out=knee.clone().addScaledVector(h,rand(.09,.36)).addScaledVector(side,len*rand(.11,.4));
      out.y+=len*rand(-.32,.26);
      spur(knee,out,max(.009,r*.46),tone);
      const tip=from.clone().lerp(knee,rand(.44,.87));
      const end=tip.clone().addScaledVector(h,rand(.18,.5)).addScaledVector(side,-len*rand(.06,.35));
      end.y-=len*rand(.04,.37);
      spur(tip,end,max(.008,r*.43),tone);
      if(len>1.2){
        const fork=knee.clone().lerp(to,.58),k=fork.clone().addScaledVector(side,-.13*len);
        k.y+=len*rand(-.14,.24);
        spur(fork,k,.009,tone);
      }
    }
    function snag(x,z,h,r,lean,broken=false) {
      const a=V(x,surface(x,z)-.48,z),b=a.clone().add(V(lean,h,rand(-.075,.075)*h));
      const mid=a.clone().lerp(b,.53).add(V(rand(-.19,.19),0,rand(-.19,.19)));
      const tone=C(pick([0x453a32,0x4b4039,0x403b36,0x332f32,0x45443f]));
      const at=t=>t<.53?a.clone().lerp(mid,t/.53):mid.clone().lerp(b,(t-.53)/.47);
      // Root flare and short radiating buttresses disappear into the bank.
      const collar=at(min(.25,.97/h));
      limb(a,collar,r*1.64,r*1.02,tone);limb(collar,mid,r*1.02,r*.72,tone);
      limb(mid,b,r*.73,broken?r*.48:.017,tone);
      for(let j=0;j<(broken?4:8);j++){
        const t=rand(.13,.97),tip=at(t);
        const dx=rand(-1,1),dz=rand(-1,1),d=rand(.34,1.1)*min(1.35,h*.11);
        const next=tip.clone().add(V(dx,rand(-.53,.46),dz).normalize().multiplyScalar(d));
        const radius=r*rand(.1,.23);
        const before=seed;
        if(!broken&&d>.48)branch(tip,next,radius,tone);
        else limb(tip,next,radius,.009,tone);
        seed=before;
      }
      if(broken)for(let j=0;j<3;j++){
        const tip=b.clone().add(V(rand(-.4,.4)*r,0,rand(-.4,.4)*r));
        limb(tip,tip.clone().add(V(rand(-.13,.12),rand(.14,.55),rand(-.13,.13))),r*.26,.008,C(0x77685b));
      }
      const keep=seed;
      for(let j=0;j<4&&r>.12;j++){
        const angle=j*1.57+rand(-.5,.5),u=x+r*2.8*cos(angle),v=z+r*2.8*sin(angle);
        const toe=V(u,surface(u,v)-.15,v);
        if(Math.abs(toe.y-a.y)<.79)limb(collar,toe,r*.43,r*.91,tone);
      }
      if(!broken){
        const a0=rand(-PI,PI),count=abs(x)<8?13:6;
        for(let j=0;j<count;j++){
          const t=.33+.65*(j+rnd())/count;
          const origin=at(t),angle=a0+j*2.39+rand(-.42,.42);
          const length=min(2,h*.24)*rand(.55,1.08)*(1.41-t);
          const tip=origin.clone().add(V(cos(angle),rand(-.43,.18)+t*.42,sin(angle)).multiplyScalar(length));
          branch(origin,tip,min(.042,.013+.019*length),tone);
        }
      }
      seed=keep;
      settle(x,z,r*8,r*7,.88);
      settle(x+.5,z+.74,r*2.1,1.83,.53,.54);
    }
    for(const [x,z,h,r,t,f] of [[5.3,-1.4,7.5,.208,-1.34],[-5.7,-2.6,8.9,.22,.39],[-6,-8,3.51,.23,1.28,true],[4.84,-5.8,2.42,.17,-.39,true],[7.11,-13,11.1,.28,-1.83],[-12.28,-24,7.27,.23,-.41],[4.8,-31.5,9.1,.25,1.4],[-13.08,-33,6.03,.19,.93,true],[-12.82,-43,8.62,.17,.74],[10.38,-57,9.34,.21,-.7]]) snag(x,z,h,r,t,f);

    for(let i=0;i<66;i++){
      const z=rand(-82,7),s=rnd()>.5?1:-1,x=s*(width(s,z)+rand(1.72,8.91));
      if(avoidHut(x,z))continue;
      if((s<0 && z>-27 && z<-5) || (s>0 && z>-45 && z<0) || z<-58)continue;
      const f=rnd()<.29;
      snag(x,z,f?rand(1.64,4.78):rand(6.7,15.3),rand(.066,.19),rand(-1.97,1.97),f);
    }
    // Windthrow fans run diagonally down the bank. The thick snapped root
    // stays outside the walkable shoulder; only flat debris crosses its toe.
    // These crooked silhouettes and all the upright snags share one batch.
    const fans=[
      [-1,2.8, .86,1.29],[1,.33,-2.99,1.24],[-1,-7.76,-2.77,.79],
      [1,-11.08,2.7,.68],[-1,-16.6,-2.94,1.71],[1,-21.04,-2.22,1.21],
      [-1,-26.32,3.15,1.52],[1,-29.62,-2.26,1.25],[-1,-34.34,-2.82,.73],
      [-1,-43.48,3.28,1.08],[1,-46.23,-1.84,.66],[-1,-53.07,-3.51,1.19],
      [1,-57.66,-2.76,1.67],[-1,-62.1,2.15,.77],[1,-69.24,2.95,.98]
    ];
    for(const [s,z,reach,size] of fans){
      const x=s*(width(s,z)+.49+.27*size),y=surface(x,z),r=.124*size;
      const bark=C(pick([0x30292a,0x373031,0x433933]));
      const foot=V(x,y-.41,z),head=V(x+s*.13,y+.53*size,z+.23);
      limb(foot,head,r*1.46,r*.84,bark);
      for(let i=0;i<4;i++){
        const p=head.clone().add(V(rand(-.64,.64)*r,0,rand(-.64,.64)*r));
        limb(p,p.clone().add(V(rand(-.12,.12),rand(.07,.42)*size,rand(-.13,.1))),r*.31,.006,C(0x654831));
      }
      settle(x,z,r*8,r*9,.86);
      // A panel catches large timber on its uphill side. Leave only the
      // fallen tip on the lane side, resting against the foot of the slab.
      const caught=panelRows.some(([side,start,n])=>s===side && z<start+1 && z>start-(n-1)*1.78-1);
      const baseX=caught?s*(width(s,z)-.43):x;
      let prev=V(baseX,surface(baseX,z)+.03,z);
      for(let i=1;i<=5;i++){
        const t=i*.2,w=z+reach*t,u=s*(width(s,w)+(caught?-.43:.54+.27*size)*(1-t)-1.52*t*size);
        const next=V(u,surface(u,w)+r*(.41-.3*t),w);
        limb(prev,next,r*(1.17-t),r*(1.01-t),bark);
        const mid=next.clone().lerp(prev,.47);
        settle(mid.x,mid.z,.65*size,.72,.74);
        // A few partially buried limbs still carry their side shoots.
        if(i<4){
          const tip=mid.clone().add(V(rand(-.73,.72),(.12+.3*(1-t))*size,reach*rand(.16,.45)));
          limb(mid,tip,.044,.014,bark);
          limb(tip,tip.clone().add(V(-s*.14,.167,reach*.081)),.014,.003,bark);
        }
        prev=next;
      }
      // Shingled flakes embedded at grade, with smaller chips at their ends.
      for(let i=0;i<5;i++){
        const w=z+rand(-.55,1.12)*reach;
        const u=s*max(1.75,width(s,w)-size*rand(.23,1.86));
        if(avoidHut(u,w))continue;
        const r=rand(.19,.54)*min(size,1.3),a=rand(-.81,.67);
        if(i<3) add(boulder,rock,pick(slabTints),u,ground(u,w)-.037,w,
          r*.78,r*.251,r*1.28,rand(-.11,.13),a,rand(-.147,.14));
        settle(u,w,r*1.56,r*1.83,.81,a);
        for(let j=0;j<7;j++){
          const dx=rand(-.58,.55),dz=rand(-.94,.94),k=r*rand(.08,.32);
          talus(u+dx,w+dz,k);
        }
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));
    const bark=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
    bark.onBeforeCompile=shader=>{
      shader.uniforms.scree={value:weather};
      shader.vertexShader='varying vec3 bole;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nbole=position;');
      shader.fragmentShader='varying vec3 bole; uniform sampler2D scree;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        vec3 grain=texture2D(scree,vec2(.36*bole.x+.23*bole.z,.32*bole.y)).rgb;
        vec3 cracks=texture2D(scree,bole.zy*vec2(.73,.48)+vec2(.6*bole.x,.0)).rgb;
        vec3 n=normalize(cross(dFdx(bole),dFdy(bole)));
        float flute=texture2D(scree,vec2(1.37*bole.x-1.57*bole.z,.36*bole.y)+grain.r*.036).b;
        float ridges=.46*flute+.34*cracks.b+.20*grain.g;
        float face=.52+.48*max(0.,dot(n,vec3(-.48,.7,-.53)));
        float split=1.-smoothstep(.31,.48,ridges);
        float barkHigh=smoothstep(.52,.89,ridges+.13*grain.r);
        vec3 rind=diffuseColor.rgb*(.76-.61*split+1.33*barkHigh)*(.43+.87*face);
        float windward=smoothstep(.83,1.28,n.y*.72+grain.g*.49+cracks.r*.38);
        float frost=smoothstep(.58,.94,cracks.g*.48+grain.r*.41+.19*flute);
        diffuseColor.rgb=mix(rind,vec3(.232,.257,.29),.81*windward*(.52+.5*flute)+.193*frost);
      `);
    };
    const snags=new T.Mesh(g,bark);
    snags.name='Rime-blackened trunks';world.add(snags);
  }
  {
    const twigs=texture('bracken');twigs.wrapS=twigs.wrapT=T.ClampToEdgeWrapping;
    const p=[],uv=[],idx=[],colors=[];
    function tuft(x,z,h,k,yaw){
      const y=surface(x,z)-h*.13,w=h*rand(.45,.82);
      const u=(k%4)/4,v=k>=4?0:.5,tint=C(pick([0xe3d7cc,0xa6acbb,0x9fa7b2,0xd9dfe2,0x918d84]));
      for(let i=0;i<(h>.4?2:1);i++){
        const a=yaw+i*PI/2,dx=w*cos(a),dz=w*sin(a),o=p.length/3;
        p.push(x-dx,y,z-dz,x+dx,y,z+dz,x+dx+.023,y+h,z+dz,x-dx+.023,y+h,z-dz);
        uv.push(u+.004,v+.004,u+.246,v+.004,u+.246,v+.496,u+.004,v+.496);
        idx.push(o,o+1,o+2,o,o+2,o+3);
        for(let j=0;j<4;j++){const f=j<2?.4:1.37;colors.push(f*tint.r,f*tint.g,f*tint.b)}
      }
      settle(x,z,w*.87,w*.84,.54);
    }
    for(let i=0;i<268;i++){
      const s=rnd()>.5?1:-1,z=rand(-78,10),x=s*(width(s,z)+rand(-1.36,3.92));
      if(avoidHut(x,z))continue;
      const low=rnd()<.52;
      tuft(x,z,low?rand(.33,.9):rand(.77,1.96),Math.floor(rnd()*4)+(low?4:0),rand(-1.3,1.3));
      for(let j=0;j<2;j++)tuft(x+rand(-.58,.54),z+rand(-.75,.75),rand(.23,.73),4+Math.floor(rnd()*4),rand(-.73,.73));
    }
    const g=new T.BufferGeometry();g.setIndex(idx);
    for(const [k,arr,n] of [['position',p,3],['uv',uv,2],['color',colors,3]])g.setAttribute(k,new T.Float32BufferAttribute(arr,n));
    const brush=new T.Mesh(g,new T.MeshBasicMaterial({map:twigs,alphaTest:.34,side:T.DoubleSide,vertexColors:true}));
    brush.name='Drowned gorse and bracken';world.add(brush);
  }
  for(const b of batches.values()){
    const meshes=new T.InstancedMesh(b.g,b.m,b.colors.length);
    if(b.g===cube&&b.m===concrete)meshes.name='Wash / fixed masonry';
    b.transforms.forEach((m,i)=>{meshes.setMatrixAt(i,m);meshes.setColorAt(i,b.colors[i])});
    meshes.computeBoundingSphere();world.add(meshes);
  }
  // surface() needs construction precision while planting. Once all
  // vegetation is seated, the scene owns packed attributes; never retain
  // thousands of matrix/color builders through draw and ground callbacks.
  positions.length=0;
  batches.clear();
  return {ground,open,
    shadeOutcrop(x,z,radius,strength) {
      settle(x,z,radius,.64,strength);
      occlusion.needsUpdate=true;
    },
    update(dt,time) { shedLight.intensity=14.5+.45*sin(time*5.13)+.23*sin(time*12.9) }};
}
