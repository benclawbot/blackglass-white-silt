// WHITE SILT • Powder, clinker and hot enamel.
// One bounded transparent batch, anchored to presentation events only.
// The caller owns all contacts; nothing here queries or changes the mission.
const CLOUD=0, CHIP=1, EMBER=2, HALO=3, MARK=4, SPINDRIFT=5;
const kinds = new Set(['metal','signal','snow','grit','step']);
const finite=Number.isFinite, clamp=x=>Math.max(0,Math.min(x,1));
const TAU=2*Math.PI;

// A tile of fine, wind-torn material, baked locally once. Different tiers of
// detail are sampled by tiny snow flecks and by the larger wisps behind them.
function makeGrain(T) {
  let seed=11701;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const n=128, field=new Float32Array(n*n);
  for (let cells=4, amp=.59;cells<=n;cells*=2,amp*=.625) {
    const grid=Float32Array.from({length:cells*cells},()=>rand()-.5);
    const wrap=cells-1;
    for(let j=0;j<n;j++){
      const v=j*cells/n,row=v|0,f=v-row,vy=f*f*(3-2*f);
      const a=row*cells,b=((row+1)&wrap)*cells;
      for(let i=0;i<n;i++){
        const u=i*cells/n,l=u|0,r=(l+1)&wrap,g=u-l,ux=g*g*(3-2*g);
        const low=grid[a+l]*(1-ux)+grid[a+r]*ux,high=grid[b+l]*(1-ux)+grid[b+r]*ux;
        field[j*n+i]+=amp*(low*(1-vy)+high*vy);
      }
    }
  }
  const map=new T.DataTexture(Uint8Array.from(field,x=>255*clamp(.5+x)),n,n,T.RedFormat);
  map.name='Cryosilt / grain';
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.minFilter=T.LinearMipmapLinearFilter; map.magFilter=T.LinearFilter;
  map.generateMipmaps=true;map.needsUpdate=true;
  return map;
}

const vertexShader=`
attribute vec4 centerKind;
attribute vec4 extentTurn;
attribute vec4 tint;
attribute vec3 variation;
varying vec2 corner;
varying vec4 dye;
varying vec3 traits;
void main(){
  vec4 p=modelViewMatrix*vec4(centerKind.xyz,1.);
  float range=length(p.xyz);
  // Return a cue authored at a shell's pivot to the visible surface; keep
  // foreground objects in the depth test. Very close cues shrink, never veil.
  p.xyz*=1.-variation.z/max(range,1.);
  vec2 turn=extentTurn.zw;
  vec2 v=position.xy*extentTurn.xy;
  p.xy+=mat2(turn.x,turn.y,-turn.y,turn.x)*v*min(1.,range*.47);
  corner=position.xy;
  dye=vec4(tint.rgb,tint.a*smoothstep(.34,1.15,range)*(1.-smoothstep(15.,31.,range)));
  traits=vec3(centerKind.w,variation.xy);
  gl_Position=projectionMatrix*p;
}`;
const fragmentShader=`
uniform sampler2D pigment;
varying vec2 corner;
varying vec4 dye;
varying vec3 traits;
void main(){
  vec2 p=corner;
  float k=traits.x, seed=traits.y, age=traits.z;
  float r2=dot(p,p), a=dye.a;
  vec3 color=dye.rgb;
  bool luminous=false;
  if(k<.5){
    // Heterogeneous billows with open holes, a colder top, and a ragged rim.
    vec2 st=p*.54+vec2(seed,seed*.79);
    float f=texture2D(pigment,st+age*vec2(.12,-.035)).r;
    float g=texture2D(pigment,st.yx*2.84-age*vec2(.05,.12)).r;
    float mass=1.-smoothstep(.12,.91,r2+.77*(.5-f)+.52*(.49-g));
    float rim=1.-smoothstep(.76,1.,max(abs(p.x),abs(p.y)));
    a*=mass*rim*smoothstep(.095,.71,f+.57*g-.27);
    color*=.88+.20*p.y+.36*(f-.5);
  }else if(k<1.5){
    vec2 q=p;
    q.x+=p.y*(fract(seed*.63)-.5)*.52;
    q.y+=p.x*(fract(seed*2.13)-.5)*.33;
    float e=max(max(.85*abs(q.x-.17)+.45*q.y,.88*abs(q.y)-.17*q.x),.81*abs(q.x+q.y));
    e=max(e,.77*q.y-.86*q.x);
    e+=.18*(.5-texture2D(pigment,p*.39+seed).r);
    a*=1.-smoothstep(.47,.78,e);
    color*=(.61+.38*fract(seed*1.72))*mix(.41,1.18,smoothstep(-.15,.15,p.y-.53*p.x));
  }else if(k<2.5){
    // A sharply lit edge with a feathered undershine, not a long tracer.
    float glow=max(0.,1.-r2);
    float edge=(1.-smoothstep(.09,.62,abs(p.y)))*(1.-smoothstep(.36,.95,abs(p.x)));
    a*=(.33*glow*glow+.68*edge)*(.86+.14*p.x);
    color.gb*=(1.-age*vec2(.77,.93))*(.69+.31*p.x); luminous=true;
  }else if(k<3.5){
    float q=max(0.,1.-r2);
    a*=q*q*q*(.37+.63*exp(-29.*r2)); luminous=true;
  }else if(k<4.5){
    // Quiet mode: a small stationary paint scrape. No luminous blend or flicker.
    a*=(1.-smoothstep(.22,.84,r2))*(.62+.38*texture2D(pigment,p*.31+seed).r);
  }else{
    // Spindrift remains patchy at real scene depth. Stretched noise along
    // flow produces fine ragged ribs, not a solid fog sprite or screen tint.
    vec2 st=vec2(p.x*.87-age*.46,p.y*1.88+seed);
    float folds=texture2D(pigment,st).r;
    float veins=texture2D(pigment,vec2(st.x*1.52,st.y*4.03)+seed*.81).r;
    float fine=texture2D(pigment,vec2(st.x*6.2,st.y*11.3)+age*.17).r;
    float curve= .27*sin(p.x*3.1+age*2.25+seed)+(folds-.5)*.49;
    float body=1.-smoothstep(.21,.91,abs(p.y-curve)*1.29);
    float ends=1.-smoothstep(.46,1.,abs(p.x));
    a*=body*ends*smoothstep(.32,.71,folds*.69+veins*.25+fine*.18);
    color*=.91+.2*folds+.1*fine;
  }
  if(a<.002)discard;
  gl_FragColor=vec4(max(color,vec3(0.)),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor=vec4(gl_FragColor.rgb*a,luminous?0.:a);
}`;

// Presentation profiles use only the selected environment; stage labels
// and motions never drive gameplay. Closed buildings have no low air gust.
const climate={
  relay:    {dust:'frost',wind:[1.82,.22],tint:[.52,.66,.86]},
  pumps:    {dust:'silt'},
  kilns:    {dust:'ash',wind:[1.17,-.21],tint:[.31,.23,.18]},
  glass:    {dust:'silt'},
  freight:  {dust:'silt',wind:[1.65,.36],tint:[.42,.40,.37]},
  turbine:  {dust:'silt',wind:[1.78,.24],tint:[.50,.45,.37]},
  reservoir:{dust:'frost',wind:[1.46,-.31],tint:[.47,.63,.88]},
  archive:  {dust:'silt'},
  lift:     {dust:'silt'},
  beacon:   {dust:'silt',wind:[1.20,-.25],tint:[.52,.58,.62]}
};

export function createEffects(T,scene,world,{quiet=false,mobile=false,light=null,sector=null}={}) {
  const limit=mobile?64:112,ambient=climate[sector];
  let reduced=!!quiet;
  const g=new T.InstancedBufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0],3));
  g.setIndex([0,1,2,0,2,3]);
  function attribute(name,size){
    const a=new T.InstancedBufferAttribute(new Float32Array(size*limit),size);
    a.setUsage(T.DynamicDrawUsage);g.setAttribute(name,a);return a;
  }
  const center=attribute('centerKind',4),ext=attribute('extentTurn',4);
  const dye=attribute('tint',4),variation=attribute('variation',3);
  g.instanceCount=0;
  const grain=makeGrain(T);
  const mat=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms:{pigment:{value:grain}},
    transparent:true,depthWrite:false,depthTest:true,premultipliedAlpha:true});
  const mesh=new T.Mesh(g,mat);
  mesh.name='Cryosilt / loose powder, clinker and enamel';
  mesh.frustumCulled=false;mesh.renderOrder=6;mesh.visible=false;scene.add(mesh);
  const pool=Array.from({length:limit},()=>({}));
  let count=0,seed=957024,driftIn=.43,windClock=0,disposed=false;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const range=(a,b)=>a+(b-a)*rand();
  const spill=light?.isPointLight?light:null;
  const saved=spill?{position:spill.position.clone(),color:spill.color.clone(),intensity:spill.intensity,distance:spill.distance}:null;
  let spillTime=0,spillEnergy=0;
  const anchor=new T.Vector3();

  function restore(){
    if(!spill||!spillEnergy)return;
    spill.position.copy(saved.position);spill.color.copy(saved.color);
    spill.distance=saved.distance;spill.intensity=saved.intensity;
    spillTime=spillEnergy=0;
  }
  function reset(){
    restore();count=g.instanceCount=0;mesh.visible=false;
    seed=957024;driftIn=.43;windClock=0;
  }
  function setQuiet(value){
    const next=!!value;
    if(next===reduced||disposed)return;
    reduced=next;
    reset(); // Remove queued motion and restore any active lighting pulse.
  }

  // Low priority wind and footsteps never evict a contact. Under a burst,
  // recycle the faintest old cue, rather than growing the set of GPU objects.
  function put(k,x,y,z,w,h,angle,life,dx,dy,dz,bow,rgb,opacity,bias,priority=1){
    let idx=count;
    if(count===(reduced?16:limit)){
      if(!priority)return;
      let high=-1;
      for(let i=0;i<count;i++){
        const e=pool[i],weight=e.time/e.life+(e.priority?0:1);
        if(weight>high){high=weight;idx=i}
      }
    }else count++;
    const e=pool[idx];
    e.k=k;e.x=x;e.y=y;e.z=z;e.w=w;e.h=h;e.angle=angle;e.life=life;e.time=0;
    e.dx=dx;e.dy=dy;e.dz=dz;e.bow=bow;e.rgb=rgb;e.opacity=opacity;
    e.bias=bias;e.seed=rand()*6;e.priority=priority;
  }
  // Linear tints, chosen to take the same film curve as the surrounding scene.
  const frost=[.58,.69,.86],ice=[.91,1.,1.16],ash=[.094,.079,.077];
  const silt=[.28,.242,.218],slate=[.02,.022,.026],smoke=[.24,.27,.32];
  const cinder=[4.5,.69,.072],white=[4.5,2.2,.76],gold=[1.72,.407,.077];
  const chalk=[.78,.48,.215],amber=[1.04,.265,.042];

  function emit(kind,at,strength=1){
    if(disposed||!kinds.has(kind)||!finite(at?.x)||!finite(at.z)||!finite(strength)||strength<=0)return false;
    const x=at.x,z=at.z,y=at.y??world.ground(x,z);
    if(!finite(y))return false;
    const power=clamp(strength),scale=.56+.44*power;
    const signal=kind==='signal',metal=kind==='metal',snow=kind==='snow',step=kind==='step';
    if(reduced){
      if(step)return false;
      put(MARK,x,y+.015,z,.19,.103,-.41,.36,0,0,0,0,metal?chalk:signal?amber:snow?frost:silt,.84*power,metal||signal?.38:.09);
      return true;
    }
    if(metal||signal){
      const v=signal?.77:1;
      if(spill&&(!spillEnergy||metal)){
        anchor.set(x,y,z);spillTime=0;spillEnergy=power*v;
        spill.color.setHex(signal?0xff7231:0xffac5c);spill.distance=2.16;
      }
      put(HALO,x,y,z,.405*v,.343*v,0,.155,0,0,0,0,signal?gold:cinder,.47*power,.415);
      put(HALO,x,y,z,.143*v,.123*v,0,.116,0,0,0,0,white,.95*power,.425);
      const n=signal?2:mobile?7:11;
      for(let i=0;i<n;i++){
        const a=TAU*(i+rand())/n,spread=range(.37,.81)*scale*v;
        const width=range(.045,.12)*scale;
        put(EMBER,x,y,z,width,range(.013,.028),a,range(.23,.395)*v,
          Math.cos(a)*spread,Math.sin(a)*spread-.11,range(-.18,.18),range(.032,.116),
          i%3?cinder:white,range(.79,1)*power,.399);
      }
      if(metal){
        for(let i=0;i<(mobile?2:3);i++){
          put(CLOUD,x,y,z,range(.21,.35),range(.17,.30),range(-.4,.4),range(.48,.84),
             range(-.12,.29),range(.16,.36),range(-.06,.09),.054,smoke,.27*power,.26);
        }
      }
      return true;
    }
    // A low, spreading opaque skirt before the loose crystals settle.
    const s=(step?.38:1)*scale;
    const pale=snow||(step&&(ambient?ambient.dust==='frost':Math.abs(x)>1.59));
    const haze=pale?frost:step&&ambient?.dust==='ash'?ash:silt;
    for(let i=0;i<(step?1:mobile?3:5);i++){
      put(CLOUD,x,y+.033,z,range(.22,.48)*s,range(.17,.37)*s,range(-.72,.72),
        range(.52,.93)*(step?.65:1),range(-.51,.67)*s,range(.12,.4)*s,
        range(-.23,.23)*s,range(.05,.15)*s,i===0&&!pale&&(!step||!ambient)?ash:haze,
        (step?.31:.435)*power,.041,step?0:1);
    }
    const n=step?2:mobile?7:12;
    for(let i=0;i<n;i++){
      const a=TAU*(i+rand())/n,d=range(.13,.68)*s,v=range(.009,.032)*s;
      put(CHIP,x,y+.03,z,v*1.09,v*.8,range(-3,3),range(.27,.62)*(step?.71:1),
        Math.cos(a)*d,.018,Math.sin(a)*d,range(.087,.46)*s,
        pale?(i%2?ice:frost):(i%3?slate:silt),.85*power,.02,step?0:1);
    }
    return true;
  }

  function update(dt,player){
    if(disposed||!finite(dt)||dt<0)return;
    const viewer=finite(player?.x)&&finite(player.z);
    const yaw=finite(player?.heading)?player.heading:0;
    const rx=Math.cos(yaw),rz=-Math.sin(yaw);
    if(spillEnergy){
      spillTime+=dt;
      if(spillTime>=.145)restore();
      else{
        spill.position.copy(anchor);
        if(viewer){
          const dx=player.x-anchor.x,dz=player.z-anchor.z,d=.48/Math.max(1,Math.hypot(dx,dz));
          spill.position.x+=dx*d;spill.position.z+=dz*d;
        }
        spill.intensity=1.51*spillEnergy*(1-spillTime/.145)**2;
      }
    }
    if(!reduced&&viewer&&dt>0&&dt<.12&&(!ambient||ambient.wind)){
      windClock+=dt;
      if((driftIn-=dt)<=0){
        const wind=.5+.5*Math.sin(windClock*.99+Math.sin(windClock*.39));
        driftIn=range(.49,1.42)*(1.23-wind*.53);
        if(ambient){
          // Find a low pocket of wind in the visible district, not remotely
          // on the original quarry centerline. Motion stays world-anchored.
          const lead=range(4.2,9.2),side=range(-3.9,3.9),burst=mobile?2:3;
          for(let j=0;j<burst;j++){
            const x=player.x+rz*lead+rx*(side+j*.17)+range(-.4,.4);
            const z=player.z-rx*lead+rz*(side+j*.17)+range(-.4,.4);
            if(world.open&&!world.open(x,z))continue;
            const h=world.ground(x,z);
            if(!finite(h))continue;
            const [dx,dz]=ambient.wind;
            put(SPINDRIFT,x,h+.055+j*.056,z,range(.83,1.28),range(.059,.145),
              range(-.10,.10),range(1.35,1.95),dx*range(.75,1.25),.031,
              dz*range(.75,1.25),range(.022,.055),ambient.tint,.095+wind*.135,.006,0);
          }
        }else{
          // Authored exposure zones: the pass between the two big cuts
          // gets the strongest flow. The motor room stays clear.
          let nearest=null;
          for(const z of [3,-7,-18,-27,-33,-47,-60,-66]){
            const d=z-player.z;
            if(d>8||d< -23||Math.abs(d)<3.2)continue;
            const weight=rand()+Math.max(0,(17-Math.abs(d))*.046);
            if(!nearest||weight>nearest.weight)nearest={z,weight};
          }
          if(nearest){
            const base=nearest.z+range(-1.25,1.25),side=base<-37&&base> -44? -1 : (rand()<.72?-1:1);
            const burst=mobile?2:3,extent=side===-1?1:-1;
            for(let j=0;j<burst;j++){
              const x=side*(range(1.93,3.52)+j*.17),z=base+range(-.36,.36);
              const h=world.ground(x,z);
              if(!finite(h)||(world.open&&!world.open(x,z)))continue;
              const localLight=Math.max(0,1-Math.min(Math.abs(z+14),Math.abs(z+58))/3.4);
              const dye=[.52+localLight*.16,.66+localLight*.028,.86-localLight*.12];
              put(SPINDRIFT,x,h+.055+j*.065,z,range(.89,1.46),range(.074,.20),
                range(-.10,.10),range(1.48,2.14),extent*range(1.13,2.65),.035,range(-.36,.51),range(.02,.062),dye,.12+wind*.17,.006,0);
            }
          }
        }
      }
    }
    for(let i=0;i<count;){
      const p=pool[i];p.time+=dt;
      if(p.time>=p.life){pool[i]=pool[--count];pool[count]=p;continue}
      const k=p.k,t=p.time/p.life,m=t*(2-t),lift=4*t*(1-t);
      const spread=k===CLOUD||k===SPINDRIFT?t:m;
      const x=p.x+p.dx*spread,z=p.z+p.dz*spread;
      const bump=k===SPINDRIFT?world.ground(x,z)-world.ground(p.x,p.z):0;
      const y=p.y+p.dy*spread+p.bow*lift+(finite(bump)?Math.min(.45,Math.max(-.48,bump)):0);
      let w=p.w,h=p.h,a=p.opacity,angle=p.angle;
      if(k===CLOUD){
        w*=.48+.76*m;h*=.53+.69*m;angle+=t*.23;
        a*=clamp(t*(p.priority?14:5))*(1-t*t)**2;
      }else if(k===SPINDRIFT){
        w*=.67+.56*t;h*=.79+.43*m;
        a*=clamp(t*6)*(1-t)*(1-t*.65);
        if(world.open&&!world.open(x,z))a=0;
      }else if(k===CHIP){
        angle+=t*5.71;a*=1-clamp((t-.63)/.37);
      }else if(k===EMBER){
        const vx=(p.dx*rx+p.dz*rz)*(2-2*t),vy=p.dy*(2-2*t)+p.bow*(4-8*t);
        angle=Math.atan2(vy,vx); w*=1-.73*t;a*=1-t*t;
      }else if(k===HALO){
        a*=(1-t)**1.5;
      }else a*=1-clamp((t-.47)/.53);
      center.setXYZW(i,x,y,z,k);
      ext.setXYZW(i,w,h,Math.cos(angle),Math.sin(angle));
      dye.setXYZW(i,p.rgb[0],p.rgb[1],p.rgb[2],a);
      variation.setXYZ(i,p.seed,t,p.bias);
      i++;
    }
    g.instanceCount=count;mesh.visible=count>0;
    if(count)center.needsUpdate=ext.needsUpdate=dye.needsUpdate=variation.needsUpdate=true;
  }
  function dispose(){
    if(disposed)return;
    reset();disposed=true;scene.remove(mesh);g.dispose();mat.dispose();grain.dispose();
  }
  return {emit,update,reset,setQuiet,dispose};
}
