// WHITE SILT • The outer works. Layout coordinates are shared with navigation;
// no centerline bounds, invisible dividers or random obstacles in the streets.
// Original geometry and signage. Bundled surface resources: assets/terrain/CREDITS.md.
import { visibleContact } from './visible_contact.js';

const CELL=3.4, HALF=CELL/2, TAU=Math.PI*2;
const directions=[[1,0],[-1,0],[0,1],[0,-1]];
const clamp=x=>Math.min(1,Math.max(0,x));
const passable=tile=>tile!==undefined && tile!=='#';

function origin({rows}){
  const row=rows.findIndex(line=>line.includes('S'));
  if(row<0) throw new Error('Campaign start missing');
  return {row,col:rows[row].indexOf('S')};
}
export function campaignPosition(plan,row,col){
  const s=origin(plan);
  return {x:(col-s.col)*CELL,z:6-(row-s.row)*CELL};
}
export function campaignCells(plan){
  const s=origin(plan), cells=[];
  plan.rows.forEach((line,row)=>{
    for(let col=0;col<line.length;col++){
      if(passable(line[col]))cells.push({tile:line[col],row,col,x:(col-s.col)*CELL,z:6-(row-s.row)*CELL});
    }
  });
  return cells;
}

// The factory still has one climate; the changing light, skyline and trade
// of each yard define its identity. Fog, masonry, enamel, sun, density, snow.
const yards={
  relay:     [0xa0acba,0x969999,0xca5426,0xffeddb,.030,.45],
  pumps:     [0x839cad,0x7b9da2,0x3788a2,0xddeaff,.035,.34],
  kilns:     [0xbc9f93,0xa58372,0xc8502d,0xffc082,.033,.20],
  glass:     [0xc0d2de,0x9daeb1,0x487985,0xfffcf5,.026,.59],
  freight:   [0x939ca6,0x8a8180,0xb63e24,0xffe3c2,.028,.30],
  turbine:   [0x8a929e,0x9b9d9c,0xd69925,0xf2f6ff,.032,.41],
  reservoir: [0x8bafc7,0x82969b,0x306683,0xe9f6ff,.036,.61],
  archive:   [0x98919b,0x967d75,0x9e5534,0xffd1a3,.029,.39],
  lift:      [0xb2b6b7,0x908d85,0xd78321,0xffe0bd,.031,.55],
  beacon:    [0x687e98,0x78808a,0xc33e28,0xe2edff,.034,.48]
};

function fieldMap(T,rows,height){
  // R: soft contact and bounced light. G: occlusion toward the directional
  // source, projected from actual roof heights. B: how close the snow bank
  // lies to a structure. Sampled once per floor pixel, never per frame on CPU.
  const rate=10,w=rows[0].length*rate,h=rows.length*rate,bytes=new Uint8Array(w*h*4);
  const at=(x,y)=>height[Math.floor(y)]?.[Math.floor(x)]||0;
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){
    const col=(x+.5)/rate,row=(y+.5)/rate,k=(x+y*w)*4;
    const c=Math.floor(col),r=Math.floor(row);
    let d=1.5,shade=0;
    for(let i=c-1;i<=c+1;i++) for(let j=r-1;j<=r+1;j++){
      if(height[j]?.[i]){
        const u=Math.max(0,Math.abs(col-i-.5)-.5),v=Math.max(0,Math.abs(row-j-.5)-.5);
        d=Math.min(d,u*u+v*v);
      }
    }
    d=Math.sqrt(d)*CELL;
    for(let i=1;i<=17;i++){
      const roof=at(col-i*.102,row+i*.13);
      if(roof>0)shade=Math.max(shade,clamp((roof-i*.44+.5)*1.1));
    }
    bytes[k]=255*(1-.78*Math.exp(-d*3.5)-.18*Math.exp(-d*.64));
    bytes[k+1]=255*shade;
    bytes[k+2]=255*clamp(1-d*.71);
    bytes[k+3]=255;
  }
  const t=new T.DataTexture(bytes,w,h);
  t.name='Baked yard contact, sun and snow shelter';
  t.needsUpdate=true; t.minFilter=t.magFilter=T.LinearFilter;
  return t;
}

function makeFloor(T,ground,size,palette,maps){
  const {w,h,cx,cz}=size;
  const geo=new T.PlaneGeometry(w,h,Math.round(w/CELL)*4,Math.round(h/CELL)*4);
  geo.rotateX(-Math.PI/2).translate(cx,0,cz);
  const p=geo.attributes.position;
  for(let i=0;i<p.count;i++)p.setY(i,ground(p.getX(i),p.getZ(i)));
  geo.computeVertexNormals();
  const mat=new T.MeshStandardMaterial({map:maps.mud,normalMap:maps.ruts,
    normalScale:new T.Vector2(.64,.64),roughness:.83});
  mat.customProgramCacheKey=()=> 'silt-yard-floor-v1';
  mat.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{yardLight:{value:maps.field},yardWeather:{value:maps.grit},yardSnow:{value:palette[5]},yardShift:{value:maps.offset}});
    s.vertexShader='varying vec2 yardUV; varying vec2 yardPos;\n'+s.vertexShader.replace(
      '#include <uv_vertex>','#include <uv_vertex>\nyardUV=uv; yardPos=position.xz; vMapUv=yardPos*.283;vNormalMapUv=vMapUv;');
    s.fragmentShader='varying vec2 yardUV;varying vec2 yardPos;uniform vec2 yardShift; uniform float yardSnow;uniform sampler2D yardLight,yardWeather;\n'+s.fragmentShader
      .replace('#include <color_fragment>',`
        vec3 lightField=texture2D(yardLight,yardUV).rgb;
        vec2 driftUV=mat2(.81,.5864,-.5864,.81)*(yardPos+yardShift);
        vec3 bed=texture2D(yardWeather,driftUV*.084).rgb;
        vec3 frost=texture2D(yardWeather,driftUV.yx*.146+bed.rg*.08).rgb;
        vec3 grain=texture2D(yardWeather,yardPos.yx*.40).rgb;
        float stone=texture2D(map,yardPos.yx*.91+bed.rg*.059).g;
        float drift=(bed.r-.49)*.67+(frost.g-.43)*.5+(grain.r-.45)*.37+stone*.84+yardSnow+.19*lightField.b;
        float ice=smoothstep(.52,.67,drift);
        float puddle=(1.-ice)*smoothstep(.46,.60,bed.r+.43*grain.g-stone*1.26);
        vec3 mud=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.30,.58,.12))),.51)*vec3(.77,.86,.92)+stone*.26;
        vec3 crust=vec3(.38,.46,.55)*(.60+.62*grain.r+stone);
        diffuseColor.rgb=mix(mud*(1.-.44*puddle),crust,ice);
        diffuseColor.rgb*=.80+.43*grain.g;
      `)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(.80,.19,puddle);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(mix(normal,nonPerturbedNormal,.41*ice+.90*puddle));')
      .replace('#include <opaque_fragment>',`
        float glint=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
        outgoingLight+=vec3(.20,.26,.32)*puddle*glint;
        outgoingLight*=mix(vec3(1.),vec3(.49,.55,.69),lightField.g)*lightField.r;
        #include <opaque_fragment>
      `);
  };
  const mesh=new T.Mesh(geo,mat);
  mesh.name='Works / frozen aggregate';
  return mesh;
}

function weathered(T,maps,metal){
  const mat=new T.MeshStandardMaterial({map:maps.wall,normalMap:maps.relief,
    normalScale:new T.Vector2(metal?.17:.57,metal?.17:.57),roughness:metal?.42:.86,metalness:metal?.31:0});
  mat.customProgramCacheKey=()=>metal?'yard-enamel-v1':'yard-concrete-v1';
  mat.onBeforeCompile=s=>{
    s.uniforms.chips={value:maps.grit};
    s.uniforms.paint={value:metal?1:0};
    s.vertexShader='varying vec3 face; varying float upFace;\n'+s.vertexShader
      .replace('#include <uv_vertex>',`#include <uv_vertex>
        face=(instanceMatrix*vec4(position,1.)).xyz;
        vec3 N=normalize(mat3(instanceMatrix)*normal);
        upFace=N.y;
        vec2 panel=abs(N.x)>.68?face.zy:(abs(N.z)>.68?face.xy:face.xz);
        vMapUv=panel*vec2(.30,.28);
        vNormalMapUv=vMapUv;
      `);
    s.fragmentShader='varying vec3 face; varying float upFace; uniform sampler2D chips;uniform float paint;\n'+s.fragmentShader
      .replace('#include <color_fragment>',`
        vec3 scale=texture2D(chips,vMapUv*vec2(1.7,.52)).rgb;
        vec3 concrete=diffuseColor.rgb;
        float grit=smoothstep(.51,.71,scale.g+concrete.b*.24);
        diffuseColor.rgb=mix(concrete*3.20,vec3(.94)+concrete*.53,paint);
        #include <color_fragment>
        float humid=1.-smoothstep(.06,.79,face.y-.26*scale.r);
        diffuseColor.rgb*=1.-.47*humid-.24*grit;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.18,.088,.044),grit*paint*.38);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.38,.43,.52),smoothstep(.72,.99,upFace)*(.17+.67*scale.b));
      `)
      .replace('#include <opaque_fragment>',`
        outgoingLight+=vec3(.003,.006,.012)*(.9+.4*scale.b);
        outgoingLight*=mix(.39,1.14,smoothstep(-.28,2.5,face.y));
        #include <opaque_fragment>
      `);
  };
  return mat;
}

function makeSky(T,maps,air){
  // Parallax-free overcast panorama; the irregular quarry rim uses the same
  // atlas as the wash scene, with a second shoulder at a different depth.
  const sky=new T.Mesh(new T.SphereGeometry(1,24,12),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,depthTest:false,
    uniforms:{atmosphere:{value:air},clouds:{value:maps.sky},ridge:{value:maps.rim}},
    vertexShader:`varying vec3 ray;
      void main(){ray=position;gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;}`,
    fragmentShader:`varying vec3 ray;uniform vec3 atmosphere;uniform sampler2D clouds,ridge;
      vec2 edge(float u,float elevation,float row){
        vec4 raw=texture2D(ridge,vec2(u,clamp(elevation*.66,.001,.499)+row));
        return vec2(raw.r/max(.06,raw.a),raw.a);
      }
      void main(){
        vec3 d=normalize(ray);
        float u=atan(d.z,d.x)*.159155+.50;
        float h=asin(clamp(d.y,-1.,1.));
        vec3 cloud=texture2D(clouds,vec2(u-.14,h*.31831+.55)).rgb;
        float l=dot(cloud,vec3(.27,.6,.13));
        vec3 col=mix(atmosphere,atmosphere*(.43+1.33*l),smoothstep(.01,.35,h));
        vec2 farEdge=edge(u,h-.03,0.);
        vec2 nearEdge=edge(u+.33,h+.07,.5);
        col=mix(col,atmosphere*(.5+farEdge.x*.75),.60*farEdge.y);
        col=mix(col,atmosphere*(.12+nearEdge.x*.84),.87*nearEdge.y);
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  sky.frustumCulled=false;sky.renderOrder=-100;sky.name='Works / winter rim';
  return sky;
}

function winterEdges(T,group,maps,random,size,clumps){
  const pos=[],uv=[],tone=[],index=[];
  function atlas(x,y,z,h,tile,shade){
    const width=h*(.19+random()*.10),start=random()*TAU;
    const u=(tile%4)*.25,v=tile<4?.5:0;
    for(let i=0;i<2;i++){
      const a=start+i*TAU/4,dx=Math.cos(a)*width,dz=Math.sin(a)*width,base=pos.length/3;
      pos.push(x-dx,y,z-dz,x+dx,y,z+dz,x+dx,y+h,z+dz,x-dx,y+h,z-dz);
      uv.push(u+.009,v+.009,u+.241,v+.009,u+.241,v+.472,u+.009,v+.472);
      index.push(base,base+1,base+2,base,base+2,base+3);
      for(let j=0;j<4;j++){
        const s=(j<2?.26:1.06)*shade;
        tone.push(.86*s,.92*s,s);
      }
    }
  }
  function finish(map,name){
    if(!index.length)return;
    const geo=new T.BufferGeometry();
    for(const [key,arr,n] of [['position',pos,3],['uv',uv,2],['color',tone,3]])
      geo.setAttribute(key,new T.Float32BufferAttribute(arr,n));
    geo.setIndex(index.slice());
    const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({map,alphaTest:.35,vertexColors:true,side:T.DoubleSide}));
    mesh.name=name; group.add(mesh);
    pos.length=uv.length=tone.length=index.length=0;
  }
  for(let i=0;i<120;i++){
    const side=(i%2)*2-1,offset=i%4<2,along=random()-.5;
    const x=size.cx+(offset?side*(size.w/2+random()*6):along*size.w);
    const z=size.cz+(offset?along*size.h:side*(size.h/2+random()*6));
    atlas(x,-.87,z,5+random()*12,Math.floor(random()*5),.42+random()*.62);
  }
  finish(maps.pine,'Works / breakline spruce');
  for(const {x,z} of clumps)atlas(x,-.054,z,.26+random()*.61,Math.floor(random()*8),.65+random()*.51);
  finish(maps.weed,'Works / seam grass');
}

// A single draw for each shape/material across the whole yard. Thin frame
// members sit inside the player's 24 cm padding, never across an open cell.
function workshops(T,root,theme,palette,maps){
  const shapes={slab:new T.BoxGeometry(),beam:new T.BoxGeometry(),light:new T.BoxGeometry(),
    drum:new T.CylinderGeometry(.5,.5,1,12),jet:new T.CylinderGeometry(.5,.39,1,12)};
  const paint=weathered(T,maps,true),masonry=weathered(T,maps,false);
  const glow=new T.MeshBasicMaterial({toneMapped:false});
  const batches=new Map();
  const oil=0x37454c,flint=0x5b666d,ice=0xc7d0d4,accent=palette[2],window=0x233337;
  const amber=new T.Color(1.46,.61,.19);
  const scratch=new T.Object3D();
  function part(kind,color,x,y,z,w,h,d,yaw=0,roll=0,pitch=0){
    if(!batches.has(kind))batches.set(kind,[]);
    scratch.position.set(x,y,z);scratch.scale.set(w,h,d);
    scratch.rotation.set(pitch,yaw,roll,'YXZ');scratch.updateMatrix();
    batches.get(kind).push([scratch.matrix.clone(),new T.Color(color)]);
  }
  function build(){
    for(const [kind,items] of batches){
      const mat=kind==='slab'?masonry:kind==='light'?glow:paint;
      const mesh=new T.InstancedMesh(shapes[kind],mat,items.length);
      mesh.name='Works / '+kind;
      items.forEach(([m,color],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,color);});
      mesh.computeBoundingSphere(); root.add(mesh);
    }
    batches.clear();
  }
  function frontage(x,z,dx,dz,h,variant,clumps){
    const yaw=Math.atan2(dx,dz);
    function trim(color,u,y,depth,w,height,thick,roll=0,kind='beam'){
      part(kind,color,x+u*dz+dx*depth,y,z-u*dx+dz*depth,w,height,thick,yaw,roll);
    }
    // Painted expansion joint, water course, lintel and inset trade detail.
    trim(flint,-1.585,h*.5,1.728,.105,h,.061);
    trim(ice,-1.585,1.03,1.765,.105,.22,.028);
    trim(oil,0,.23,1.73,3.378,.28,.07);
    trim(accent,0,h-.32,1.72,3.36,.155,.061);
    if(variant===0||theme==='freight'){
      trim(theme==='freight'?accent:flint,0,1.28,1.727,2.48,1.76,.065);
      for(let i=-2;i<=2;i++)trim(oil,i*.48,1.26,1.77,.039,1.72,.043);
      trim(ice,.77,1.62,1.771,.29,.16,.046);
    }else if(variant===1||theme==='glass'||theme==='archive'){
      const frameH=theme==='glass'?1.44:.77;
      trim(window,0,1.71,1.72,2.71,frameH,.085);
      trim(flint,0,1.70-frameH*.5,1.76,2.82,.085,.11);
      for(let i=-1;i<=1;i++) trim(oil,i*.69,1.71,1.78,.061,frameH,.046);
      if(theme==='archive'||variant===1){
        trim(amber,-.35,1.74,1.769,.61,.71*frameH,.014,0,'light');
        trim(oil,-.35,1.76,1.784,.61,.044,.042);
      }
    }else if(variant===2||theme==='kilns'){
      trim(oil,.37,1.32,1.73,1.34,.97,.082);
      for(let i=0;i<5;i++)trim(flint,.37,.96+.18*i,1.80,1.28,.09,.082);
      trim(accent,-.73,1.27,1.755,.19,1.76,.089);
    }else if(variant===3||theme==='pumps'||theme==='reservoir'){
      for(let k=0;k<2;k++){
        trim(k===0?flint:accent,-.97+k*.26,h*.50,1.767,.124,h,.125,0,'drum');
      }
      trim(flint,-.84,1.08,1.822,.56,.095,.061);
      trim(oil,.46,.67,1.751,1.25,.22,.08);
    }else{
      trim(oil,0,1.43,1.736,3.10,.083,.08,.58);
      trim(oil,0,1.43,1.744,3.10,.083,.08,-.58);
    }
    if((variant===2||variant===4)&&h>3.75){
      // A staggered clerestory catches pale sky above the service floor.
      trim(oil,0,h-.92,1.727,2.93,.66,.067);
      trim(0x86979c,0,h-.93,1.765,2.80,.57,.036);
      for(let i=-1;i<=1;i++)trim(flint,i*.665,h-.93,1.797,.065,.60,.035);
      trim(flint,0,h-1.23,1.77,3,.095,.14);
    }
    if(variant%2===0){
      clumps.push({x:x+dx*1.91-dz*.62,z:z+dz*1.91+dx*.62});
      clumps.push({x:x+dx*1.98-dz*.43,z:z+dz*1.98+dx*.43});
    }
  }
  // Roof furniture is trade-specific, with materially different silhouettes.
  function roof(x,z,h,v){
    const box=(color,dx,y,dz,w,a,d,roll=0)=>part('beam',color,x+dx,y+h,z+dz,w,a,d,0,roll);
    const drum=(color,dx,y,dz,w,a)=>part('drum',color,x+dx,y+h,z+dz,w,a,w);
    const lamp=(dx,y,dz)=>part('light',amber,x+dx,y+h,z+dz,.14,.16,.14);
    switch(theme){
      case 'relay':
        drum(flint,0,2.1,0,.14,4.2);
        for(let i=0;i<3;i++)box(oil,0,2.31+i*.65,0,2.72-i*.45,.10,.10);
        lamp(0,4.25,0);break;
      case 'pumps':
        for(const side of [-1,1]){
          drum(flint,side*.95,.92,0,.54,1.84);
          drum(accent,side*.95,1.21,0,.64,.23);
        }
        part('drum',accent,x,h+1.77,z,.55,2.32,.55,0,TAU/4);break;
      case 'kilns': {
        const y=4.4+v*3;
        part('jet',0x7e4a39,x,h+y/2,z,.68,y,1.05);
        drum(flint,0,y-.07,0,.81,.23);
        drum(ice,0,y-.72,0,.76,.31);lamp(.32,y+.03,0);break;
      }
      case 'glass':
        for(const side of [-1,1]){
          box(0x6f939a,.78*side,.48,0,1.9,.11,3.28,-side*.54);
          box(oil,1.31*side,.22,0,.14,.32,3.27);
        }
        box(ice,0,.99,0,.15,.09,3.28);break;
      case 'freight':
        box(v>.5?0x486573:0x954530,0,1.13,0,3.14,2.25,2.85);
        for(const side of [-1,1])box(oil,side*1.49,1.14,0,.12,2.37,2.94);
        box(ice,0,2.31,0,3.15,.08,2.82);break;
      case 'turbine':
        box(oil,0,1.15,0,.26,2.3,.23);
        for(let i=0;i<6;i++){
          const a=i*TAU/6+.51;
          box(accent,Math.cos(a)*.74,2.1+Math.sin(a)*.74,0,1.33,.19,.12,a+.17);
        }
        part('drum',flint,x,h+2.1,z,.52,.46,.52,0,0,TAU/4);break;
      case 'reservoir':
        drum(flint,0,1.39,0,2.72,2.78);
        for(let i=0;i<3;i++)drum(i===2?ice:accent,0,.49+1.13*i,0,2.81,.17);
        drum(oil,.43,2.93,0,.44,.33);break;
      case 'archive':
        box(0x63453c,0,1.6,0,3.15,3.2,3.12);
        for(let i=0;i<3;i++)box(window,0,.54+.84*i,0,3.172,.49,3.14);
        box(ice,0,3.25,0,3.28,.10,3.30);break;
      case 'lift':
        for(const side of [-1,1]){
          box(oil,side*1.32,3,0,.32,6,.42);
          box(flint,side*.64,3,0,.19,6.14,.16,side*.21);
        }
        box(accent,0,5.93,0,3.3,.46,.96);
        box(flint,0,5.14,0,1.31,1.22,1.67);lamp(1.37,6.25,0);break;
      case 'beacon':
        part('jet',flint,x,h+2.1,z,.62,4.2,.88);
        drum(oil,0,4.32,0,1.52,.33);
        part('light',amber,x,h+4.9,z,.77,.94,.77);
        drum(accent,0,5.41,0,1.31,.21);break;
    }
  }
  return {part,build,frontage,roof};
}

// Identifiers hang above the routes like industrial bay signs. The four
// faces are one mesh per station; no invisible console blocks a crossing.
function station(T,root,work,plan,cell,ground){
  const {tile,x,z,row,col}=cell,exit=tile==='X';
  const label=exit?'EXIT':plan.objectives?.find(o=>o.symbol===tile)?.label||'STATION';
  const top=4.1;
  const reach=(dc,dr)=>{
    let n=1;
    while(passable(plan.rows[row+n*dr]?.[col+n*dc]))n++;
    return (n-.5)*CELL;
  };
  const west=reach(-1,0),east=reach(1,0),north=reach(0,1),south=reach(0,-1);
  const horizontal=west+east<north+south,L=horizontal?west:north,R=horizontal?east:south;
  const span=L+R,offset=(R-L)*.5;
  for(const n of [-1,1]){
    work.part('beam',0x222c32,x+(horizontal?offset:n*.32),top,z+(horizontal?n*.32:offset),
      horizontal?span:.048,.064,horizontal?.048:span);
    const d=(n<0?-L:R)+.08*n;
    work.part('beam',0x39454b,x+(horizontal?d:0),top*.5,z+(horizontal?0:d),
      horizontal?.15:.78,top+.1,horizontal?.78:.15);
  }
  work.part('beam',0x192731,x,top-.89,z,1.48,1.21,1.48);
  work.part('beam',0xaabcd0,x,top-.25,z,1.56,.11,1.56);
  work.part('beam',0x283034,x,top-.10,z,.52,.29,.52);
  const geo=new T.BoxGeometry(1.51,1.15,1.51);
  // Exclude top and bottom, leaving the enamel frame above and below.
  const idx=Array.from(geo.index.array);geo.setIndex([...idx.slice(0,12),...idx.slice(24)]);
  let map=null;
  if(globalThis.document?.createElement){
    const canvas=document.createElement('canvas');canvas.width=384;canvas.height=288;
    const pen=canvas.getContext('2d');
    if(pen){
      pen.fillStyle='#101821';pen.fillRect(0,0,384,288);
      pen.fillStyle='#ffffff';pen.fillRect(0,0,384,10);
      pen.textAlign='center';pen.font='900 173px sans-serif';pen.fillText(exit?'↗':'0'+tile,192,173,337);
      pen.font='bold 42px sans-serif';pen.fillText(label.toUpperCase(),192,245,347);
      map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=2;
    }
  }
  const sign=new T.Mesh(geo,new T.MeshBasicMaterial({map,toneMapped:false}));
  sign.name='Station '+tile+' / '+label;sign.position.set(x,top-.89,z);root.add(sign);
  const ringGeo=new T.RingGeometry(1.1,1.22,48);ringGeo.rotateX(-Math.PI/2);ringGeo.translate(x,0,z);
  const p=ringGeo.attributes.position;
  for(let i=0;i<p.count;i++)p.setY(i,ground(p.getX(i),p.getZ(i))+.014);
  const ring=new T.Mesh(ringGeo,new T.MeshBasicMaterial({toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}));
  ring.name='Station '+tile+' / inlay';root.add(ring);
  const order=exit?4:Number(tile);
  return active=>{
    const current=active===order,passed=active>order;
    sign.material.color.setHex(current?0xffc168:passed?0x89d3e9:0xaeb8be);
    ring.material.color.setHex(current?0xffa630:passed?0x68a5bd:0x67727a);
  };
}

export function buildCampaignWorld(T,scene,plan,manager){
  const {rows,theme}=plan,palette=yards[theme]||yards.relay;
  const s=origin(plan),w=rows[0].length*CELL,h=rows.length*CELL;
  const left=(-s.col-.5)*CELL,south=6+(s.row+.5)*CELL;
  const size={w,h,cx:left+w*.5,cz:south-h*.5};
  const cells=campaignCells(plan),stations=cells.filter(p=>'123X'.includes(p.tile));
  const root=new T.Group();root.name='Outer works / '+plan.title;scene.add(root);
  const oldFog=scene.fog,oldBackground=scene.background,air=new T.Color(palette[0]);
  scene.background=air;scene.fog=new T.FogExp2(air,palette[4]);
  const key=new T.DirectionalLight(palette[3],1.92);key.position.set(-10.2,13,-13);
  root.add(key,new T.HemisphereLight(0xe4efff,0xa5adb9,1.61));
  let seed=17331;
  for(const c of plan.id||theme||'works')seed=Math.imul(seed,31)+c.charCodeAt(0);
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const ground=(x,z)=>.045*Math.sin(.31*x+.14*z)+.031*Math.cos(.21*z-.19*x)+.006*Math.sin(1.46*x+.81*z);
  function open(x,z){
    if(!Number.isFinite(x+z))return false;
    const row=Math.floor((south-z)/CELL),col=Math.floor((x-left)/CELL);
    return passable(rows[row]?.[col]);
  }

  const loader=new T.TextureLoader(manager);
  function tex(name,color=false,clampY=false){
    const t=loader.load(new URL('./assets/terrain/'+name+'.webp',import.meta.url).href);
    if(color)t.colorSpace=T.SRGBColorSpace;
    t.wrapS=T.RepeatWrapping;t.wrapT=clampY?T.ClampToEdgeWrapping:T.RepeatWrapping;
    t.anisotropy=2;return t;
  }
  // Keep the lower frame solid at all eye heights. Facing cells vary in
  // groups instead of giving every 3.4 m panel a different height.
  const roofHeights=rows.map((line,r)=>Array.from(line,(tile,c)=>{
    if(tile!=='#')return 0;
    const perimeter=r===0||c===0||r===rows.length-1||c===line.length-1;
    const shift=Math.floor(c/3)*7+Math.floor(r/3)*13;
    return perimeter?2.83:(theme==='freight'?2.70:2.80+(shift%5)*.53);
  }));
  const maps={
    offset:new T.Vector2(random()*33,random()*51),
    mud:tex('brown_mud_rocks_01',true),ruts:tex('brown_mud_rocks_01_n'),
    wall:tex('concrete_layers',true),relief:tex('concrete_layers_n'),
    grit:tex('scree'),sky:tex('overcast',true,true),rim:tex('frost-rim',false,true),
    pine:tex('spruce',true,true),weed:tex('bracken',true,true),field:fieldMap(T,rows,roofHeights)
  };
  root.add(makeSky(T,maps,air),makeFloor(T,ground,size,palette,maps));
  const work=workshops(T,root,theme,palette,maps),clumps=[];
  for(let r=0;r<rows.length;r++)for(let c=0;c<rows[r].length;c++){
    const top=roofHeights[r][c]; if(!top)continue;
    const x=(c-s.col)*CELL,z=6-(r-s.row)*CELL;
    const faces=directions.filter(([dx,dz])=>passable(rows[r-dz]?.[c+dx]));
    const tone=new T.Color(palette[1]).multiplyScalar(.84+.31*random());
    work.part('slab',tone,x,(top-.22)*.5,z,CELL,top+.22,CELL);
    if(!faces.length)continue;
    work.part('beam',0x839296,x,top,z,CELL-.002,.146,CELL-.002);
    for(const [dx,dz] of faces){
      const variation=(Math.floor(random()*5)+c+r*3)%5;
      work.frontage(x,z,dx,dz,top,variation,clumps);
    }
    const signature=Math.abs(x)<1&&z<6&&faces.some(([,dz])=>dz===1);
    if(signature||random()<(theme==='glass'?.78:.26))work.roof(x,z,top,random());
  }
  winterEdges(T,root,maps,random,size,clumps);
  const signs=stations.map(cell=>station(T,root,work,plan,cell,ground));
  work.build();
  let current=0,disposed=false;
  function update(_dt,_time,state){
    const t=state?.station;
    const goal=t?stations.find(p=>Math.abs(p.x-t.x)<.4&&Math.abs(p.z-t.z)<.4):null;
    const active=goal?(goal.tile==='X'?4:Number(goal.tile)):current||1;
    if(current!==active){current=active;for(const set of signs)set(active);}
  }
  update();
  function dispose(){
    if(disposed)return;
    disposed=true;
    const geos=new Set(),mats=new Set(),textures=new Set(Object.values(maps));
    root.traverse(obj=>{
      if(obj.geometry)geos.add(obj.geometry);
      if(obj.material)mats.add(obj.material);
      if(obj.isInstancedMesh)obj.dispose();
    });
    for(const m of mats){if(m.map)textures.add(m.map);m.dispose();}
    for(const geo of geos)geo.dispose();
    for(const t of textures)if(t.isTexture)t.dispose();
    root.removeFromParent();
    if(scene.background===air){scene.background=oldBackground;scene.fog=oldFog;}
  }
  const world={open,ground,surface:ground,update,dispose,
    visualContact:(origin,dir,max)=>visibleContact(world,origin,dir,max)};
  return world;
}
