// WHITE SILT • The outer works. Layout coordinates are shared with navigation;
// no centerline bounds, invisible dividers or random obstacles in the streets.
// Original geometry and signage. Bundled surface resources: assets/terrain/CREDITS.md.
import { glassRoof, foliageFinish, relaySector } from './yard-detail.js';
import { iceFinish, paintYardParts, shelfCrown, yardFinish } from './near-relief.js';
import { bakeDistrictRim, hasDistrictRim } from './sky-relief.js';
import { stationArt } from './station-art.js';
import { sectorFittings } from './fieldcraft.js';
import { worksAtlas } from './works-patina.js';
import { dressing } from './ground-dressing.js';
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

// Each place is a light rig + horizon, surface response and construction kit.
// fog, base, trim, key, density, snow, sky fill, bounce, fill power, key power, zenith
const yards={
  relay:     [0xaecbe0,0x785847,0xff4b24,0xffffdd,.020,.89,0xc7dcff,0xa1bad8,1.69,2.32,0x5185b8],
  pumps:     [0x275166,0x447777,0xfb9734,0xc1ffff,.044,0,0x99eaff,0x20a9cb,1.17,.86,0x081b26],
  kilns:     [0x954e32,0xab6045,0xff740d,0xffbc64,.035,0,0xe6b0a4,0xff8b4f,.86,1.2,0x291f2c],
  glass:     [0xcbe6e0,0xb0cbd0,0xdbf1f4,0xfff9cf,.017,.03,0xb0e6ed,0x8aae96,2.06,2.32,0x489ace],
  freight:   [0xb1bccc,0x975f38,0xecc246,0xffc383,.020,.04,0xe5edff,0xb3a69b,1.24,2.65,0x335581],
  turbine:   [0xefd0a2,0x867048,0xeee9df,0xffe599,.018,.03,0xc6d8f3,0xcfb280,1.43,2.23,0x426998],
  reservoir: [0x255374,0x92c3da,0x77f2df,0x95ecff,.028,.58,0x9ab7ff,0x329add,1.33,1.68,0x040c27],
  archive:   [0x604433,0x885030,0xb59055,0xffd3a2,.029,0,0xffd692,0xcc9063,1.42,1.16,0x422d28],
  lift:      [0x35303a,0x706d6a,0xffaa21,0xffe7c2,.038,0,0x999ed4,0xb69c8f,.82,1.1,0x161625],
  beacon:    [0xe7a499,0x6a7783,0xf84435,0xffbe81,.022,.66,0xafbcff,0x856cb2,1.21,1.32,0x362664]
};
const interior=theme=>['pumps','archive','lift'].includes(theme);
const openAir=theme=>['relay','turbine','beacon','reservoir'].includes(theme);

// One compiled floor variant per loaded scene. Keep scene-specific shader
// branches out of the other sectors' programs.
function groundStyle(theme){
  const street=`
    vec2 stripe=abs(fract((yardPos-vec2(0.,6.))/3.4)-.5);
    float lane=1.-smoothstep(.009,.019,abs(stripe.y-.33));
  `;
  switch(theme){
    case 'pumps': return `
     vec2 ripple=mat2(.8,.6,-.6,.8)*yardPos;
     float swell=sin(ripple.x*6.+yardTime*1.35+bed.g*4.+sin(ripple.y+yardTime*.63)*.4)*.03;
     float streak=smoothstep(.94,1.,cos((yardPos.y-6.)*.924+.4*swell+grain.r*.22));
     vec2 grate=fract(yardPos*vec2(3.,.45));
     float lip=smoothstep(.80,.95,grate.x)*step(.2,grate.y);
     vec3 water=vec3(.021,.096,.142)*(.73+frost.g)*(.4+.6*lip);
     float ring=sin(ripple.y*34.+yardTime*.83+sin(ripple.x*12.)+4.8*grain.r);
     float dith=sin(ripple.x*14.+yardTime*.69+sin(ripple.y*2.4)+2.05*frost.g);
     water+=vec3(.021,.074,.096)*max(0.,dith*ring+grain.b*.37);
     diffuseColor.rgb=mix(water,vec3(.31,.82,.94),streak*(.19+.25*grain.r)*(.62+.38*bed.r))+swell*.52;
     ice=0.;puddle=1.;
    `;
    case 'kilns': return `
      vec2 brick=yardPos*vec2(1.6,3.2);
      brick.x+=.5*mod(floor(brick.y),2.);
      vec2 f=abs(fract(brick)-.5);
      float seam=smoothstep(.432,.486,max(f.x,f.y));
      diffuseColor.rgb=(vec3(.23,.108,.046)+mud*.57)*(.69+.6*bed.r- .42*seam);
      diffuseColor.rgb+=vec3(.86,.17,.013)*pow(lightField.b,2.)*(.4+frost.r);
      ice=.5;puddle=.12;
    `;
    case 'glass': return `
      vec2 tile=abs(fract(yardPos*.97)-.5);
      vec2 p=abs(fract((yardPos+vec2(.1,2.4))*vec2(.365,.181))-.5);
      float shadow=1.-.38*smoothstep(.47,.5,max(p.x,p.y));
      float seam=smoothstep(.48,.499,max(tile.x,tile.y));
      diffuseColor.rgb=vec3(.35,.4,.37)*(.72-.43*seam+.47*grain.r)*shadow;
      ice=0.;puddle=.77;
    `;
    case 'freight': return street+`
      float worn=lane*smoothstep(.24,.51,grain.g+stone*.44);
      vec2 slots=abs(fract(yardPos*vec2(.7,.68))-.5);
      float ridges=smoothstep(.47,.499,max(slots.x,slots.y));
      diffuseColor.rgb=mix((vec3(.064,.084,.10)+mud*.77)*(.9+.25*grain.g-.36*ridges),vec3(.81,.52,.13),worn);
      ice=.18;puddle=.24;
    `;
    case 'turbine': return `
      float lane=abs(fract((yardPos.y-6.+.21*bed.r)/6.8+.5)-.5)*6.8;
      float rut=1.-smoothstep(.10,.35,abs(lane-.88)+.095*grain.g);
      float grass=smoothstep(.38,.61,bed.r*.48+frost.g*.31+grain.g*.31-rut*.44);
      vec3 dirt=.55*mud+vec3(.125,.098,.064)+stone*.26;
      vec3 straw=vec3(.30,.218,.084)*(.26+.64*grain.g+.63*frost.r);
      diffuseColor.rgb=mix(dirt,straw,grass)*(.92-.34*rut+.15*bed.g);
      ice=.05;puddle=rut*.09;
    `;
    case 'reservoir': return `
      vec2 fiss=driftUV+bed.rg*.84+frost.gr*.3;
      float edge=abs(sin(fiss.x*1.7+.7*sin(fiss.y*2.3))+.50*sin(1.02*fiss.y));
      float split=(1.-smoothstep(.006,.052,edge))*smoothstep(.34,.56,bed.r);
      diffuseColor.rgb=mix(vec3(.045,.165,.23)*(.64+bed.r),vec3(.42,.73,.83),.42*ice+.58*split);
      puddle=1.-split*.78;
    `;
    case 'archive': return `
      vec2 tile=yardPos*1.26;
      float check=mod(floor(tile.x)+floor(tile.y),2.);
      float shade=fract(dot(floor(tile),vec2(.641,.819)));
      vec2 ff=abs(fract(tile)-.5);
      float gap=max(ff.x,ff.y);
      float wear=smoothstep(.32,.77,.46*grain.r+.53*frost.g+.58*bed.r-.51*stone+.17*lightField.b);
      float seam=smoothstep(.458,.497,gap+(.5-grain.g)*.043);
      // Inlaid runners, oxidised edges and wax rubbed away by wheeled carts.
      vec2 course=abs(fract((yardPos-vec2(0.,6.))/3.4)-.5);
      float line=abs(course.x-.278);
      float inlay=1.-smoothstep(.004,.013,line);
      float tread=1.-smoothstep(.013,.056,line);
      vec3 marble=mix(vec3(.075,.052,.045),vec3(.34,.295,.226),check);
      marble*=.63+.47*grain.g+.28*shade-.37*seam;
      marble=mix(marble,vec3(.14,.109,.082),.66*wear);
      marble=mix(marble,vec3(.39,.213,.067),inlay*grain.r);
      diffuseColor.rgb=marble*(1.-.28*tread);
      ice=0.;puddle=clamp(.98-.59*wear+.18*shade-.11*seam,0.,1.);

    `;
    case 'lift': return `
      vec2 s=abs(fract((yardPos-vec2(0.,6.))/3.4)-.5);
      vec2 grate=abs(fract(yardPos*vec2(4.,8.))-.5);
      float hole=1.-smoothstep(.27,.48,max(grate.x,grate.y));
      float stripe=1.-smoothstep(.013,.021,abs(s.x-.33));
      diffuseColor.rgb=mix(vec3(.13,.15,.18)*(1.-hole*.85)*(.52+grain.g),vec3(.95,.44,.05),stripe*.8);
      ice=.18;puddle=.6;
    `;
    case 'beacon': return `
      vec2 board=abs(fract(yardPos*vec2(2.4,.36))-.5);
      float gaps=smoothstep(.466,.495,max(board.x,board.y));
      vec3 plank=vec3(.24,.16,.125)*(.77+.45*frost.r-.59*gaps);
      diffuseColor.rgb=mix(plank,crust,ice*.6+.44*lightField.b);
      puddle*=.53;
    `;
    default:return '';
  }
}

// Local-coordinate masonry, corrugation and veneer. Avoid a new texture atlas
// per chapter: the same source roughness survives under the new surface.
function wallStyle(theme){
  switch(theme){
    case 'archive': return `
      vec2 shelf=vMapUv*vec2(2.3,7.14);
      vec2 slot=fract(shelf);
      float key=fract(sin(dot(floor(shelf),vec2(13.,37.)))*134.5);
      float edge=max(abs(slot.x-.5),abs(slot.y-.5));
      float paper=step(.12,key)*step(edge,.438);
      float ink=step(abs(slot.x-.5),.185)*step(abs(slot.y-.62),.112);
      float dash=step(abs(slot.y-.625),.023)*step(abs(slot.x-.478),.109);
      diffuseColor.rgb=mix(diffuseColor.rgb*.43,vec3(.27,.18,.1)*(.8+key)*(.68+scale.g),paper);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.68,.51,.36),ink*paper*(1.-dash*.82));
      diffuseColor.rgb*=.77+slot.y*.24;
    `;
    case 'freight': return `
      float rib=fract(16.*vMapUv.x);
      diffuseColor.rgb*=.54+.74*smoothstep(.12,.27,rib)-.41*smoothstep(.62,.78,rib);
    `;
    case 'kilns': return `
      vec2 course=vMapUv*vec2(7.,17.);
      course.x+=.5*mod(floor(course.y),2.);
      vec2 joint=abs(fract(course)-.5);
      diffuseColor.rgb*=.73+.35*fract(sin(dot(floor(course),vec2(14.,29.)))*120.);
      diffuseColor.rgb*=1.-.62*smoothstep(.419,.485,max(joint.x,joint.y));
    `;
    case 'pumps': return `
      vec2 f=abs(fract(vMapUv*14.)-.5);
      diffuseColor.rgb*=1.8-.75*smoothstep(.43,.5,max(f.x,f.y));
      float scum=1.-smoothstep(.23,.6,face.y+scale.r*.23);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.018,.26,.36),scum);
      float band=1.-smoothstep(.04,.06,abs(face.y-1.03));
      float notch=step(fract(face.y*6.),.16)*step(fract(vMapUv.x*3.),.13);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.85,.72,.46),(.52*notch+.27*band)*scale.r);
    `;
    case 'relay': case 'beacon': case 'turbine':return `
      // Board-end fissures and pooled rime under open skies.
      float lap=abs(fract(vMapUv.x*9.83+.023*scale.r)-.5);
      diffuseColor.rgb*=.71+.59*scale.g-.41*smoothstep(.42,.49,lap);
      float frost=clamp(face.y+${theme==='turbine'?'-.81':theme==='beacon'?'-.88':'-1.03'}+.31*scale.r,0.,.39);
      diffuseColor.rgb+=vec3(.42,.47,.49)*frost;
    `;
    case 'glass': return `
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.1,.18,.12)*(.62+1.17*scale.g),smoothstep(.4,.84,face.y));
      float pot=abs(fract(vMapUv.x*3.)-.5);
      diffuseColor.rgb*=.9+.3*scale.g-.40*smoothstep(.41,.46,pot);
    `;
    case 'reservoir': return iceFinish+`
      diffuseColor.rgb=depthTint;
    `;
    case 'lift': return `
      vec2 grid=mod((vMapUv.x+vec2(1.,-1.)*vMapUv.y)*16.,1.);
      // Oxidised diamond plate with ribbed safety edges and captive bolts.
      float flange=max(grid.x,grid.y);
      diffuseColor.rgb*=.53+.65*smoothstep(.83,.94,flange);
      vec2 stock=abs(fract(vec2(vMapUv.x*3.94,face.y*2.))-.5);
      float stud=1.-smoothstep(.046,.083,length(stock-vec2(.37)));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.32,.30,.24),stud);
      float caution=step(.51,fract((vMapUv.x*2.8-face.y*.6)*5.));
      float rail=1.-smoothstep(.046,.063,abs(face.y-.34));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.51,.24,.045),rail*caution);
    `;
    default:return '';
  }
}

function fieldMap(T,rows,height,theme,{cx,cz,w:span,h:depth}){
  const inside=interior(theme);
  const nearest=(u,pitch)=>u-pitch*Math.round(u/pitch);
  const pool=(u,v,spread)=>Math.exp(-(u*u+v*v)*spread);
  const cover=(u,r)=>clamp(1-Math.abs(u)/r);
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
    if(!inside)for(let i=1;i<=17;i++){
      const roof=at(col-i*.102,row+i*.13);
      if(roof>0)shade=Math.max(shade,clamp((roof-i*.44+.5)*1.1));
    }
    const X=cx+col*CELL-span/2,Z=cz+depth/2-row*CELL;
    // The roof members in span() project onto the same field as the walls.
    // Bake the penumbra here so a mobile floor still reads one RGBA sample.
    if(theme==='glass'){
      const beam=nearest(X-cx-6.2*10.2/13,6.8);
      const rail=nearest(X-cx-7.42*10.2/13-1.7,3.4);
      const crossing=nearest(Z-cz-6.2,5.1);
      shade=Math.max(shade,.85*cover(beam,.54),.67*cover(rail,.41),.8*cover(crossing,.58));
    }
    if(theme==='freight'){
      for(let i=0;i<3;i++){
        const off=X-11.6-i*17-12*10.2/13;
        shade=Math.max(shade,.92*cover(Math.abs(off)-1,1.06));
      }
    }
    bytes[k]=255*(1-.78*Math.exp(-d*3.5)-.18*Math.exp(-d*.64));
    bytes[k+1]=255*shade;
    bytes[k+2]=255*clamp(1-d*.71);
    // Packed practical-light mask. The fixtures themselves emit separately;
    // this channel paints their soft pool without an extra light or draw call.
    const u=col-c-.5,v=row-r-.5;
    let practical=0;
    if(theme==='pumps') practical=pool(0,nearest(Z-6,6.8),.39);
    if(theme==='archive'){
      // Only actual suspended lamps over open cells throw pools. Keep the
      // corners in warm shadow; a checkerboard of fake lamps looked tiled.
      const a=2*Math.round((col-.5)/2),b=2*Math.round((row-.5)/2);
      if(passable(rows[b]?.[a]))practical=pool(col-a-.5,row-b-.5,2.41);
    }
    if(theme==='lift') practical=Math.max(.76*pool(nearest(X-cx,6.8),0,.41),
      pool(nearest(X,13.6),nearest(Z-6,13.6)*.77,.36));
    if(theme==='kilns') practical=Math.exp(-d*.69)*(.62+.38*Math.cos((col+row)*3.3));
    if(theme==='glass') practical=Math.exp(-u*u*47)*Math.exp(-v*v*3);
    bytes[k+3]=255*clamp(practical);
  }
  const t=new T.DataTexture(bytes,w,h);
  t.name='Baked yard contact, sun and snow shelter';
  t.needsUpdate=true; t.minFilter=t.magFilter=T.LinearFilter;
  return t;
}

function makeFloor(T,ground,size,palette,maps,rows){
  const {w,h,cx,cz}=size;
  // A level floor needs no sub-tiles. Retain the complete outdoor grade
  // and its smooth normals; trim only the triangles under opaque slabs.
  const split=interior(maps.theme)?1:4;
  const nx=rows[0].length*split,ny=rows.length*split;
  const geo=new T.PlaneGeometry(w,h,nx,ny);
  geo.rotateX(-Math.PI/2).translate(cx,0,cz);
  const p=geo.attributes.position;
  for(let i=0;i<p.count;i++)p.setY(i,ground(p.getX(i),p.getZ(i)));
  geo.computeVertexNormals();
  const openIndices=[];
  for(let j=0;j<ny;j++){
    const line=rows[rows.length-1-Math.floor(j/split)];
    for(let i=0;i<nx;i++)if(passable(line[Math.floor(i/split)])){
      const at=(j*nx+i)*6;
      for(let k=0;k<6;k++)openIndices.push(geo.index.array[at+k]);
    }
  }
  geo.setIndex(openIndices);
  const mat=new T.MeshStandardMaterial({map:maps.mud,normalMap:maps.ruts,
    normalScale:new T.Vector2(.64,.64),roughness:.83});
  mat.customProgramCacheKey=()=> 'silt-yard-floor-v2-'+maps.theme;
  mat.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{yardTime:maps.clock,yardProjection:{value:maps.worldUV},yardLight:{value:maps.field},yardWeather:{value:maps.grit},yardSnow:{value:palette[5]},yardShift:{value:maps.offset}});
    s.vertexShader='varying vec2 yardUV; varying vec2 yardPos;\n'+s.vertexShader.replace(
      '#include <uv_vertex>','#include <uv_vertex>\nyardUV=uv; yardPos=position.xz; vMapUv=yardPos*.283;vNormalMapUv=vMapUv;');
    s.fragmentShader='varying vec2 yardUV;varying vec2 yardPos;uniform vec4 yardProjection; uniform vec2 yardShift; uniform float yardSnow,yardTime;uniform sampler2D yardLight,yardWeather;\n'+s.fragmentShader
      .replace('#include <color_fragment>',`
        vec4 lightField=texture2D(yardLight,yardUV);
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
        ${groundStyle(maps.theme)}
        // Damp scouring follows the actual wall footprint; rough fines at
        // the edge break up the otherwise mirror-smooth tile and wet plate.
        float scuff=smoothstep(.38,.91,lightField.b+.33*grain.g+.32*bed.r-.17*frost.g);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.08,.066,.052)*(.5+grain.r),.52*scuff);
        puddle*=1.-.73*scuff;
        ${maps.theme!=='relay'?`
          // Irregular wear crosses tile boundaries and interrupts repetition.
          float track=abs(fract((yardPos.x+yardPos.y*.073)/6.8)-.5);
          float traffic=clamp(1.4-6.*abs(track-.24),0.,1.);
          diffuseColor.rgb*=.73+.28*grain.g+.29*bed.g-.18*traffic*frost.r;
          puddle*=.67+.33*frost.r;
        `:''}
      `)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(.80,.19,puddle);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(mix(normal,nonPerturbedNormal,.41*ice+.90*puddle));')
      .replace('#include <opaque_fragment>',`
        float glint=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
        outgoingLight+=vec3(.20,.26,.32)*puddle*glint;
        ${maps.theme==='kilns'?'outgoingLight+=vec3(.42,.053,.006)*pow(lightField.b,.62)*grain.g;':''}
        ${interior(maps.theme)?'outgoingLight*=.30+1.02*lightField.a;':''}
        ${maps.theme==='pumps'?'outgoingLight+=vec3(.012,.08,.105)*streak*(.23+frost.g);':''}
        outgoingLight*=mix(vec3(1.),vec3(.34,.42,.56),lightField.g);
        ${({
          pumps:`
            outgoingLight+=lightField.a*vec3(.058,.225,.27)*(.22+.78*glint);
            // Analytic reflection of the hanging maintenance lights. The
            // distorted horizon line tracks the eye, not the floor UVs.
            vec2 image=yardPos+(yardPos-cameraPosition.xz)*3.237/max(.38,cameraPosition.y);
            vec2 drag=vec2(.064*ring+.038*dith+swell*3.7,.25*dith-.14*ring);
            vec2 d=image+drag-vec2(0.,6.);
            vec3 dx=abs(d.x-vec3(-6.8,6.8,13.6));
            float band=min(dx.x,min(dx.y,dx.z));
            float amount=(1.-smoothstep(.0,.28,band))+.27*(1.-smoothstep(.0,1.09,band));
            outgoingLight+=vec3(.77,.32,.085)*amount*puddle*
              (1.-smoothstep(.91,1.67,abs(d.y)))*(.28+.44*grain.g);
            // The three illuminated dials on the entrance wall are close
            // to the water. Intersect the reflected eye ray with their
            // actual plane and shear the resulting imprint with ripples.
            float k=clamp((15.126-cameraPosition.x)/max(.02,yardPos.x-cameraPosition.x),1.,48.);
            vec2 panel=vec2(cameraPosition.z-6.+(yardPos.y-cameraPosition.z)*k,
                            cameraPosition.y*(k-1.))+drag*.47;
            float cabinet=(1.-smoothstep(1.22,1.92,abs(panel.x)))*(1.-smoothstep(2.83,3.25,panel.y));
            vec2 gauge=vec2(panel.x-1.25*clamp(floor(.5+panel.x*.8),-1.,1.),panel.y-1.78);
            float face=1.-smoothstep(.051,.206,dot(gauge,gauge));
            float lamp=1.-smoothstep(.012,.104,abs(panel.y-2.984));
            outgoingLight=mix(outgoingLight,outgoingLight*.45+
              vec3(.46,.34,.19)*face+vec3(.12,.35,.38)*lamp,cabinet*puddle*(.31+.35*grain.r));
          `,
          kilns:'outgoingLight+=lightField.a*vec3(.22,.052,.01)*(.50+.5*grain.g);',
          glass:'outgoingLight+=lightField.a*vec3(.23,.23,.173)*(.24+.76*grain.g);',
          archive:`
            // Trace a virtual, mirrored lamp plane; sample only the fixtures
            // that actually exist. No second camera or reflection buffer.
            vec2 reflection=yardPos+(yardPos-cameraPosition.xz)*4.37/max(.38,cameraPosition.y);
            vec2 uvMirror=(reflection+vec2(grain.r-.5,bed.g-.5)*.66)*yardProjection.xy+yardProjection.zw;
            float visible=step(0.,min(uvMirror.x,uvMirror.y))*step(max(uvMirror.x,uvMirror.y),1.);
            float lamps=texture2D(yardLight,uvMirror).a*visible;
            outgoingLight+=vec3(.92,.58,.265)*(.18*lightField.a*(.28+.72*grain.r)+
              pow(lamps,6.)*puddle*(.08+.80*glint)*(.35+grain.g));
          `,
          lift:'outgoingLight+=lightField.a*vec3(.25,.103,.02)*(.31+.69*grain.r);'
        })[maps.theme]||''}
        outgoingLight*=lightField.r;
        #include <opaque_fragment>
      `);
  };
  const mesh=new T.Mesh(geo,mat);
  mesh.name='Works / frozen aggregate';
  return mesh;
}

function weathered(T,maps,metal){
  const finish=yardFinish(maps.theme,metal);
  const archive=maps.theme==='archive',printed=!metal&&maps.panels;
  const mat=new T.MeshStandardMaterial({map:maps.wall,normalMap:maps.relief,
    normalScale:new T.Vector2(metal?.17:.57,metal?.17:.57),roughness:metal?.42:.86,metalness:metal?.31:0});
  mat.customProgramCacheKey=()=>(metal?'yard-enamel-':'yard-surface-')+maps.theme;
  mat.onBeforeCompile=s=>{
    if(printed)s.uniforms.records={value:maps.panels};
    s.uniforms.chips={value:maps.grit};
    s.uniforms.paint={value:metal?1:0};
    s.uniforms.floorLight={value:maps.field};
    s.uniforms.worldUV={value:maps.worldUV};
    s.vertexShader=(finish?'attribute float finish; varying vec4 surfaceTag;\n':'')+'varying vec2 fileUv; varying vec2 lampUV; uniform sampler2D floorLight; uniform vec4 worldUV; varying vec2 spill; varying vec3 face; varying float upFace;\n'+s.vertexShader
      .replace('#include <uv_vertex>',`#include <uv_vertex>
        face=(instanceMatrix*vec4(position,1.)).xyz;
        vec3 N=normalize(mat3(instanceMatrix)*normal);
        upFace=N.y;
        ${printed?`
          // Project hardware locally, independently of the tiled roughness.
          float code=floor(4.*fract(dot(instanceMatrix[3].xz,vec2(.179,.343))+dot(N.xz,vec2(.18,.39))));
          vec2 tile=vec2(mod(code,2.),floor(code*.5));
          fileUv=.5*(tile+vec2(uv.x,${archive?'0.':'uv.y'}));
        `:''}
        ${archive?'lampUV=(face.xz+1.7*N.xz)*worldUV.xy+worldUV.zw;':''}
        // One vertex fetch, not another full-screen material sample. Move
        // outward to avoid sampling a wall's own dark footprint.
        spill=texture2D(floorLight,(face.xz+.79*N.xz)*worldUV.xy+worldUV.zw).ga;
        vec2 panel=abs(N.x)>.68?face.zy:(abs(N.z)>.68?face.xy:face.xz);
        ${finish?.vertex||''}
        ${maps.theme==='reservoir'&&!metal?'panel=vec2(panel.x+face.y*.48,face.y*1.4-panel.x*.51);':''}
        vMapUv=panel*vec2(.30,.28);
        vNormalMapUv=vMapUv;
      `);
    s.fragmentShader=(finish?'varying vec4 surfaceTag;\n':'')+'varying vec2 fileUv; varying vec2 lampUV; uniform sampler2D records,floorLight; varying vec2 spill; varying vec3 face; varying float upFace; uniform sampler2D chips;uniform float paint;\n'+s.fragmentShader
      .replace('#include <color_fragment>',`
        vec3 scale=texture2D(chips,vMapUv*vec2(1.7,.52)).rgb;
        vec3 concrete=diffuseColor.rgb;
        float grit=smoothstep(.51,.71,scale.g+concrete.b*.24);
        diffuseColor.rgb=mix(concrete*3.20,vec3(.94)+concrete*.53,paint);
        #include <color_fragment>
        ${finish?'vec3 finishColor=diffuseColor.rgb;':''}
        ${printed?(archive?`
          vec3 ink=texture2D(records,fileUv+vec2(0.,clamp((face.y-.009)*.125,.002,.498))).rgb;
          diffuseColor.rgb=mix(ink*(.79+.50*scale.g+.23*concrete.r),diffuseColor.rgb,abs(upFace));
        `:`
          vec3 ink=texture2D(records,fileUv).rgb;
          diffuseColor.rgb*=.48+1.43*ink.g;
          // Cool excess is a packed stencil mask. It survives mip
          // filtering so the small type doesn't vanish at room distance.
          float stencil=smoothstep(.013,.52,ink.b-ink.r);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.91,.83,.68)*(.79+.24*scale.g),.87*stencil);
        `):metal?'':wallStyle(maps.theme)}
        ${metal?`
          // Oxidation and paint chips follow the material grain.
          float wear=smoothstep(.47,.75,scale.r+.23*concrete.b);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.26,.22,.17),wear*.25);
        `:''}
        ${maps.theme!=='relay'?`
          float runoff=clamp(1.33-.35*face.y,0.,1.)*scale.g;
          diffuseColor.rgb*=.96-.16*scale.r-.22*runoff*(1.-abs(upFace));
        `:''}
        float humid=1.-smoothstep(.06,.79,face.y-.26*scale.r);
        float tide=1.-smoothstep(.055,.24,abs(face.y-.29-.11*scale.r-.08*concrete.g));
        diffuseColor.rgb*=1.-.53*humid-.24*grit;
        ${archive?'':'diffuseColor.rgb+=vec3(.088,.076,.054)*tide*scale.b*(1.-abs(upFace));'}
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.18,.088,.044),grit*paint*.38);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.38,.43,.52),smoothstep(.72,.99,upFace)*(.17+.67*scale.b)*${Number(maps.theme==='relay'||maps.theme==='beacon'||maps.theme==='reservoir').toFixed(1)});
        ${finish?.fragment||''}
      `)
      .replace('#include <opaque_fragment>',`
        outgoingLight+=vec3(.003,.006,.012)*(.9+.4*scale.b);
        ${maps.theme==='kilns'?`outgoingLight+=vec3(.28,.038,.003)*max(0.,1.-abs(face.y-1.14)*.89)*(.15+.74*scale.r);`:''}
        ${maps.theme==='pumps'?`
          outgoingLight+=vec3(.013,.064,.086)*(.29+.73*scale.r)*smoothstep(1.25,2.46,face.y)*(1.-smoothstep(2.46,4.3,face.y));
        `:''}
        ${maps.theme==='reservoir'?`
          float rim=1.-max(dot(normalize(vViewPosition),normal),0.);
          outgoingLight+=vec3(.035,.16,.27)*(.23+scale.b)*(.43+.57*rim)*smoothstep(.46,2.1,face.y);
        `:''}
        ${maps.theme==='lift'?`outgoingLight+=vec3(.19,.053,.012)*smoothstep(.83,.96,abs(cos((face.x-1.)*.4619)))*smoothstep(1.4,3.,face.y);`:''}
        ${interior(maps.theme)?'outgoingLight*=.48+1.04*spill.y;':
          'outgoingLight*=mix(vec3(1.),vec3(.47,.54,.68),spill.x*(1.-smoothstep(.18,3.4,face.y)));'}
        ${archive?`
          float bounce=texture2D(floorLight,lampUV).a;
          float pane=smoothstep(.1,3.8,face.y);
          float shade=1.-.77*smoothstep(4.05,4.8,face.y);
          outgoingLight*=mix(.76,1.51,pane);
          outgoingLight+=diffuseColor.rgb*(vec3(.17,.15,.14)+vec3(1.43,.80,.36)*bounce*(.20+.80*pane));
          outgoingLight*=shade;
        `:'outgoingLight*=mix(.52,1.13,smoothstep(-.28,2.5,face.y));'}
        #include <opaque_fragment>
      `);
  };
  return mat;
}

// A small baked angular profile supplies a different distant horizon to
// each outdoor district: two ridgelines and one layer of distant landmarks.
function horizonProfile(T,theme){
  if(hasDistrictRim(theme))return bakeDistrictRim(T,theme);
  const profile=new Uint8Array(512*4),tau=Math.PI*2;
  const shapes={
    glass:[.093,.032,.10,7],freight:[.072,.027,.065,11]
  };
  const [alt,relief,features,bays]=shapes[theme];
  for(let i=0;i<512;i++){
    const a=i*tau/512;
    const mountain=alt+relief*(.5*Math.sin(a*5+2.1)+.35*Math.cos(a*9)+.20*Math.sin(a*19));
    const nearer=mountain*.56+relief*(.38*Math.cos(a*7+1)+.21*Math.sin(a*27));
    const f=(i*bays/512)%1;
    const run=Math.floor(i*bays/512);
    const vary=.28+.72*(.5+.5*Math.cos(run*13.3));
    let landmark=0;
    switch(theme){
      case 'glass':
        landmark=features*(1-Math.abs(f-.5)*2)*vary;
        if(f>.38&&f<.52)landmark+=.025;
        break;
      case 'freight':
        landmark=f>.63&&f<.71?features*1.11*vary:f>.17&&f<.82?.010*vary:0;
        break;
    }
    profile[i*4]=255*clamp(mountain*2.8);
    profile[i*4+1]=255*clamp(nearer*2.8);
    profile[i*4+2]=255*clamp((nearer*.66+landmark)*2.8);
    profile[i*4+3]=255;
  }
  const t=new T.DataTexture(profile,512,1);
  t.name='District skyline profile';t.wrapS=T.RepeatWrapping;
  t.needsUpdate=true;t.minFilter=t.magFilter=T.LinearFilter;return t;
}
function makeSky(T,maps,air,size){
  const glazed=maps.theme==='glass';
  const night=maps.theme==='reservoir',sunset=maps.theme==='beacon',industrial=maps.theme==='kilns';
  const extraSky=maps.theme!=='relay';
  const sky=new T.Mesh(new T.SphereGeometry(1,24,12),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,depthTest:false,
    uniforms:{...(glazed?{roofOrigin:{value:new T.Vector2(size.cx,size.cz)}}:{}),atmosphere:{value:air},high:{value:new T.Color(yards[maps.theme][10])},
      clouds:{value:maps.sky},ridge:{value:maps.rim||null},profile:{value:maps.horizon||null},yardTime:maps.clock},
    vertexShader:`varying vec3 ray;
      void main(){ray=position;gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;}`,
    fragmentShader:`varying vec3 ray;uniform vec3 atmosphere,high;uniform sampler2D clouds,ridge,profile;uniform float yardTime;
      ${glazed?'uniform vec2 roofOrigin;':''}
      ${night||sunset||maps.theme==='turbine'?`
        // atan jumps by one turn due west. Use the short wrapped gradient
        // there: otherwise the mip selector blurs an entire strip of sky.
        vec4 skySample(sampler2D skyMap,vec2 coord){
          vec2 dx=dFdx(coord),dy=dFdy(coord);
          dx.x-=floor(dx.x+.5);dy.x-=floor(dy.x+.5);
          return textureGrad(skyMap,coord,dx,dy);
        }
      `:`
        #define skySample texture2D
      `}
      void main(){
        vec3 d=normalize(ray);
        float u=atan(d.z,d.x)*.159155+.50;
        float h=asin(clamp(d.y,-1.,1.));
        vec3 cloud=skySample(clouds,vec2(u-.14,h*.31831+.55)).rgb;
        float l=dot(cloud,vec3(.27,.6,.13));
        vec3 col=mix(atmosphere,high,smoothstep(-.12,.66,h));
        col*=.68+1.14*l;
        ${extraSky?`
          float edge=smoothstep(.37,.65,l+h*.18);
          col=mix(col*.77,col*1.12+atmosphere*.095,edge);
        `:''}
        ${sunset?`
          float streak=skySample(clouds,vec2(u*3.,h*1.67+.42)).r;
          float ember=exp(-abs(h-.09)*4.1);
          col=mix(col,vec3(1.13,.36,.15),ember*clamp(.31+streak*.74,0.,1.));
          col*=.64+streak*.86;
        `:''}
        ${night?`
          float angle=u*6.2831853;
          float band=.29+.085*sin(3.*angle+yardTime*.04)+.064*sin(2.*angle+yardTime*.069);
          float q=h-band;
          float curtain=exp(-abs(q)*5.2)*smoothstep(-.007,.05,q)*(.64+.27*sin(14.*angle)+.14*sin(angle*44.+yardTime*.17));
          col+=curtain*mix(vec3(.046,.66,.53),vec3(.48,.13,.75),smoothstep(.09,.29,q));
          vec2 uvStar=vec2(u,h)*vec2(1420.,218.);
          vec2 cell=floor(uvStar);
          float star=step(.991,fract(sin(dot(cell,vec2(12.23,37.12)))*32445.));
          col+=.46*star*smoothstep(.1,.5,h)*(1.-smoothstep(.06,.37,length(fract(uvStar)-.5)));
        `:`
          float sun=max(dot(d,normalize(vec3(1.,.17,-.17))),0.);
          col+=vec3(1.,.57,.26)*(${sunset||industrial?'1.1':'.28'}*pow(sun,12.)+.6*pow(sun,170.)+3.*smoothstep(${sunset?'.9973,.9982':'.99925,.9996'},sun));
        `}
        ${(maps.theme==='relay'||night||maps.theme==='turbine'||sunset)?`
          vec4 rim=skySample(ridge,vec2(u,clamp(h*${maps.theme==='relay'?'.74':'1.9'},.001,.499)));
          col=mix(col,atmosphere*(.56+rim.r*.65),rim.a*.62);
        `:''}
        ${hasDistrictRim(maps.theme)?`
          vec4 skyTile=texture2D(profile,vec2(u,clamp(h*2.91,0.,1.)));
          col=mix(col,skyTile.rgb*skyTile.rgb,skyTile.a);
        `:extraSky?`
          vec3 horizon=texture2D(profile,vec2(u,.5)).rgb/2.8;
          vec3 air=atmosphere*(.49+.17*l);
          col=mix(col,air,1.-smoothstep(-.004,.009,h-horizon.r));
          col=mix(col,air*.70,1.-smoothstep(-.004,.005,h-horizon.g));
          col=mix(col,air*.58,1.-smoothstep(-.003,.003,h-horizon.b));
        `:''}
        ${glazed?glassRoof:''}
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  sky.frustumCulled=false;sky.renderOrder=-100;sky.name='Works / winter rim';
  return sky;
}

// A single plan for the suspended beds and their leaves. Garlands follow
// the actual roof joints; neither new textures nor per-frame billboards.
function hangingBeds({cx,cz},place){
  for(const k of [4,2,-1,-4,-5])for(const d of [-1,1]){
    const x=cx+d*(k%2===0?2.65:4.7),z=cz+5.1*k;
    place(x,3.74+.42*Math.cos(k*3.91+d*1.7),z,d);
  }
}
function winterEdges(T,group,maps,random,size,clumps,forest){
  const pos=[],uv=[],tone=[],index=[];
  function atlas(x,y,z,h,tile,shade,leaf=false){
    const width=h*(.19+random()*.10),start=random()*TAU;
    const u=(tile%4)*.25,v=tile<4?.5:0;
    for(let i=0;i<2;i++){
      const a=start+i*TAU/4,dx=Math.cos(a)*width,dz=Math.sin(a)*width,base=pos.length/3;
      // Pairs of leaves fan out away from a shared root in the planter.
      const bend=leaf?h*(.34+.095*(tile%4)):0;
      const reach=leaf?h*(.64+.06*(tile%7)-i*.09):h;
      const tipX=x-Math.sin(a)*bend,tipZ=z+Math.cos(a)*bend;
      pos.push(x-dx,y,z-dz,x+dx,y,z+dz,tipX+dx,y+reach,tipZ+dz,tipX-dx,y+reach,tipZ-dz);
      if(leaf)uv.push(-2,0,-1,0,-1,1,-2,1);
      else uv.push(u+.009,v+.009,u+.241,v+.009,u+.241,v+.472,u+.009,v+.472);
      index.push(base,base+1,base+2,base,base+2,base+3);
      for(let j=0;j<4;j++){
        const s=(j<2?.26:1.06)*shade;
        if(leaf)tone.push((.63+.052*tile)*s,(.77+.023*tile)*s,(.96-.053*tile)*s);
        else if(maps.theme==='glass')tone.push(.78*s,1.02*s,.55*s);
        else if(maps.theme==='turbine')tone.push(1.75*s,1.28*s,.72*s);
        else tone.push(.86*s,.92*s,s);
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
    if(maps.theme==='glass'&&map===maps.weed){
      mesh.material.customProgramCacheKey=()=> 'winter-house-leaves';
      mesh.material.onBeforeCompile=s=>{
        s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',foliageFinish);
      };
    }
    mesh.name=name; group.add(mesh);
    pos.length=uv.length=tone.length=index.length=0;
  }
  for(let i=0;i<(maps.theme==='relay'?120:0);i++){
    const side=(i%2)*2-1,offset=i%4<2,along=random()-.5;
    const x=size.cx+(offset?side*(size.w/2+random()*6):along*size.w);
    const z=size.cz+(offset?along*size.h:side*(size.h/2+random()*6));
    atlas(x,-.87,z,5+random()*12,Math.floor(random()*5),.42+random()*.62);
  }
  for(const {x,z,h} of forest)
    atlas(x,h-.3,z,maps.theme==='glass'?1.7+random()*2.48:4.4+random()*9,Math.floor(random()*4),.65+random()*.73);
  finish(maps.pine,'Works / breakline spruce');
  for(const {x,z} of clumps)atlas(x,-.054,z,maps.theme==='glass'?.96+random()*1.25:.81+random()*1.07,Math.floor(random()*8),.92+random()*.71);
  if(maps.theme==='glass')hangingBeds(size,(x,y,z,d)=>{
    for(let j=-3;j<=3;j++){
      const a=.84+.70*random(),u=x+j*.337;
      atlas(u,y+.111,z,a,Math.floor(random()*8),1.56,true);
      // Smaller trailing fronds wrap over the edge.
      if(j!==d)atlas(u,y+.02,z+.357,-Math.min(a*.85,y-2.3),Math.floor(random()*8),1.31,true);
    }
  });
  finish(maps.weed,'Works / seam grass');
}

// A single draw for each shape/material across the whole yard. Thin frame
// members sit inside the player's 24 cm padding, never across an open cell.
function workshops(T,root,theme,palette,maps){
  const shapes={slab:new T.BoxGeometry(),beam:new T.BoxGeometry(),light:new T.BoxGeometry(),
    drum:theme==='relay'?relaySector(T):new T.CylinderGeometry(.5,.5,1,12),jet:new T.CylinderGeometry(.39,.5,1,12),crag:new T.CylinderGeometry(.16,.58,1,5),cargo:new T.BoxGeometry(),rotor:new T.BoxGeometry()};
  paintYardParts(T,theme,shapes);
  const paint=weathered(T,maps,true),masonry=weathered(T,maps,false);
  const glow=new T.MeshBasicMaterial({toneMapped:false});
  // Old furnace backing used two overlapping flat boxes. Give the flame bed
  // its own moving emissive surface; the same control clock freezes motion.
  if(theme==='kilns'){
    glow.customProgramCacheKey=()=>'works-hearth-v1';
    glow.onBeforeCompile=s=>{
      s.uniforms.embers={value:maps.grit};
      s.uniforms.fireTime=maps.clock;
      s.vertexShader='varying vec3 heatPos;\n'+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n heatPos=(instanceMatrix*vec4(position,1.)).xyz;');
      s.fragmentShader='varying vec3 heatPos; uniform sampler2D embers; uniform float fireTime;\n'+s.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        if(heatPos.y<2.1){
          float side=heatPos.x+heatPos.z;
          vec2 q=vec2(side*.47,heatPos.y*.38-fireTime*.15);
          float coals=texture2D(embers,q).g;
          float flame=texture2D(embers,q*vec2(2.3,1.7)+vec2(coals*.24,-fireTime*.17)).r;
          float fuel=clamp(1.27-heatPos.y*.65+(coals-.46)*1.58+(flame-.42)*1.28,0.,1.);
          diffuseColor.rgb=mix(vec3(.07,.010,.004),vec3(.99,.14,.009),smoothstep(.05,.53,fuel));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.65,.16),smoothstep(.60,1.,fuel));
        }
      `);
    };
  }
  const batches=new Map();
  const oil=0x283138,flint=0x65737b,ice=0xdce3e7,accent=palette[2];
  const rotors=[];let rotorMesh=null;
  const scratch=new T.Object3D();
  function part(kind,color,x,y,z,w,h,d,yaw=0,roll=0,pitch=0,spin=0){
    if(!batches.has(kind))batches.set(kind,[]);
    scratch.position.set(x,y,z);scratch.scale.set(w,h,d);
    scratch.rotation.set(pitch,yaw,roll,'YXZ');
    if(spin)scratch.rotateY(spin);
    scratch.updateMatrix();
    batches.get(kind).push([scratch.matrix.clone(),new T.Color(color)]);
  }
  function build(){
    for(const [kind,items] of batches){
      const mat=kind==='drum'&&theme==='relay'
        ?new T.MeshStandardMaterial({vertexColors:true,roughness:.56,metalness:.13})
        :(kind==='slab'||kind==='cargo')?masonry:kind==='light'?glow:paint;
      const mesh=new T.InstancedMesh(shapes[kind],mat,items.length);
      mesh.name='Works / '+kind;
      items.forEach(([m,color],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,color);});
      mesh.computeBoundingSphere();
      if(kind==='rotor'){rotorMesh=mesh;mesh.boundingSphere.radius+=5;}
      root.add(mesh);
    }
    batches.clear();
  }
  // Distinct construction kits, always inside the solid boundary. Overhead
  // frames have a minimum clearance of 2.2m and never occupy a walkable tile.
  function frontage(x,z,dx,dz,h,v,clumps){
    const yaw=Math.atan2(dx,dz);
    function trim(color,u,y,depth,w,height,thick,roll=0,kind='beam'){
      part(kind,color,x+u*dz+dx*depth,y,z-u*dx+dz*depth,w,height,thick,yaw,roll);
    }
    const post=(u,c=oil)=>trim(c,u,h/2,1.737,.12,h,.08);
    const band=(c,y,t=.09)=>trim(c,0,y,1.746,3.35,t,.088);
    const light=(c,u,y,w,a)=>trim(c,u,y,1.794,w,a,.027,0,'light');
    switch(theme){
      case 'relay':
        // The low retaining wall bounds an evergreen thicket.
        for(let i=-1;i<=1;i++)trim(0x5b4535,i*1.24,h*.52,1.768,.17,h+.07,.12);
        band(0xe5edf5,h,.15);band(0x6a4130,h*.6,.23);
        if(v===0){post(0,accent);light(0xffe6ab,0,h+.08,.15,.13);}
        break;
      case 'pumps':
        post(-1.58);band(0x20555c,.64,.19);
        if(v<2){
          trim(0x423d35,1.18,1.36,1.759,.33,2.08,.115);
          for(let j=0;j<8;j++)trim(0xd8c591,1.156, .47+j*.231,1.839,j%2?.169:.25,.047,.029);
        }
        for(let i=0;i<2;i++){
          trim(i===0?accent:flint,-1.27+i*.29,h*.5,1.774,.176,h,.176,0,'drum');
          trim(0x172935,-1.27+i*.29,1.4,1.787,.215,.13,.215,0,'drum');
        }
        if(v%2===0){
          trim(0x142435,.2,1.61,1.75,1.02,1.1,.088);
          for(let i=0;i<4;i++)trim(0x335865,.2,1.27+i*.23,1.797,.95,.073,.055);
          light(0x80f9ff,.2,2.42,1.95,.09);
        }
        break;
      case 'kilns':
        post(-1.56);band(oil,.28,.24);band(oil,2.51,.17);
        trim(oil,0,1.33,1.741,2.58,1.81,.11);
        trim(0x160e15,0,2.245,1.746,1.47,.21,.11);
        if(v!==4){
          light(v%2?0xf46c20:0xf35019,0,1.242,2.23,1.28);
          trim(0x341f19,0,.592,1.837,2.33,.12,.08);
        }
        for(let i=-2;i<=2;i++)trim(0x372221,i*.42,1.29,1.841,.093,1.62,.061);
        trim(oil,0,1.47,1.848,2.52,.12,.07);
        break;
      case 'glass':
        post(-1.61,0xb8dcda);
        for(let k=-1;k<=1;k++)trim(0x758f89,k*.83,h/2,1.733,.05,h,.064);
        band(0xa2c3b0,.59);band(0xa2c3b0,h-.13);
        for(let i=0;i<6;i++)clumps.push({x:x+dx*1.826-dz*(i*.52-1.31),z:z+dz*1.826+dx*(i*.52-1.31)});
        break;
      case 'freight':
        post(-1.61);band(oil,.14,.15);band(oil,2.558,.164);
        if(v===1||v===4){
          for(let k=-1;k<=1;k++)trim(0x283035,k*1.21,1.31,1.774,.108,2.44,.102);
          trim(ice,.8,1.9,1.784,.48,.36,.05);
          trim(oil,.8,1.9,1.813,.37,.08,.036);
        }else if(v===2){
          trim(ice,0,1.42,1.743,2.28,.43,.076);
          trim(0xce4c25,-.56,1.42,1.79,.92,.18,.037);
        }
        break;
      case 'turbine':
        post(-1.52,0x493527);band(0x8b6742,.43,.14);band(0xc3ac7d,.91,.13);
        for(let i=0;i<5;i++)clumps.push({x:x+dx*1.87-dz*(i*.61-1.31),z:z+dz*1.87+dx*(i*.61-1.31)});
        break;
      case 'reservoir':
        // Uneven interlocking faces instead of three vertical pickets.
        for(const i of [-1,1]){
          const t=h*(1.02+.085*((i+v+2)%5));
          trim(i===1?0x84cce1:0x5693ac,i*.66,t/2-.075,1.754,1.76,t+.15,.30,(i+v-2)*.059,'crag');
        }
        if(v%3===0)light(0x9bddea,-.55,h*.66,.037,h*.59);
        break;
      case 'archive':
        post(-1.65,0x613c27);post(.018,0x613c27);
        for(let i=0;i<Math.floor(h*2.);i++)band(0x5e3d29,.018+i*.5,.031);
        if(v===1){
          trim(0x321f1b,0,2.78,1.807,.91,.26,.08);
          light(0xffd89c,0,2.81,.388,.055);
        }
        break;
      case 'lift':
        post(-1.58);post(1.58);
        band(0x453932,.13,.19);band(0xe79a20,2.45,.17);
        for(const dir of [-1,1])trim(flint,0,1.34,1.785,3.90,.12,.1,dir*.637);
        if(v===2){
          trim(0x1d2026,-1.31,1.4,1.774,.23,2.77,.12);
          for(let i=0;i<5;i++)trim(accent,-1.31,.56+i*.39,1.874,.25,.17,.04,-.41);
          light(0xffaf42,-1.32,3.21,.146,.36);
        }
        break;
      case 'beacon':
        post(-1.55,0x555567);band(0xe1dacf,h,.095);
        if(v%3===0){trim(accent,.027,.9,1.771,.088,1.79,.087);light(0xffcd72,.027,1.8,.11,.24);}
        break;
    }
  }
  // Authored focal assemblies on selected solid façades. Keep the shared
  // geometry/material batches and do not change mission or collision bounds.
  function exhibit(x,z,dx,dz,h){
    const yaw=Math.atan2(dx,dz);
    const b=(c,u,y,w,a,d=.14,o=1.82,k='beam',roll=0)=>{
      const edge=1.7+(o-1.7)*.40;
      part(k,c,x+u*dz+dx*edge,y,z-u*dx+dz*edge,w,a,d*.40,yaw,roll);
    };
    const lamp=(c,u,y,w,a)=>b(c,u,y,w,a,.068,1.99,'light');
    switch(theme){
      case 'pumps':
        b(0x182832,0,1.62,2.9,2.7,.23);
        for(const u of [-.96,0,.96]){
          b(0x427f85,u,1.63,.38,2.77,.37,1.96,'drum');
          b(0x954822,u,1.12,.55,.21,.55,1.99,'drum');
          b(0x2c4149,u,2.72,.48,.16,.47,1.98,'drum');
        }
        b(0x9a4d30,0,3.01,2.86,.27,.29,2.0);
        lamp(0x9effff,0,3.32,2.82,.09);
        break;
      case 'kilns':
        b(0x25212a,0,1.49,3.16,2.57,.22);
        b(0x7e3820,0,1.49,2.55,2.13,.25);
        b(0x271b1a,0,1.50,2.17,1.83,.27);
        for(const u of [-.91,-.61,-.30,0,.30,.61,.91]){
          b(0x813619,u,.87,.15,.53,.14,2.01);
          lamp(0xffb46b,u,.94,.068,.37);
        }
        for(const u of [-1.31,1.31])b(0x838079,u,1.49,.14,2.29,.20,2.02);
        break;
      case 'glass':
        b(0x526655,0,h+.12,3.32,.24,.60);
        for(const u of [-1.28,0,1.28]){
          b(0x4a5f54,u,(h+5.6)*.5,.13,5.6-h,.13,1.64);
          b(0x8ca097,u,2.27,.041,2.3,.048,1.74);
        }
        b(0x577367,0,3.18,3.22,.09,.095,1.64);
        b(0x8eaea1,0,5.57,3.22,.12,.16,1.66);
        b(0x77948a,0,4.21,2.77,.07,.069,1.64,'beam',.64);
        break;
      case 'freight':
        b(0x231e20,0,1.27,3.11,2.34,.095);
        b(0xc18846,0,1.28,2.84,2.22,.11);
        for(const u of [-1.28,-.64,0,.64,1.28]){
          b(0x473d36,u,1.26,.074,2.22,.12,1.89);
          if(Math.abs(u)>.2)b(0xb1a193,u,1.19,.053,1.89,.079,1.96,'drum');
        }
        b(0xe4d6ad,-.74,1.71,.51,.35,.037,1.96);
        b(0x6a423c,.75,.51,.40,.17,.049,1.96);
        break;
      case 'turbine':
        b(0x333834,.01,.51,2.82,1.02,.26);
        b(0x657669,-.65,.55,1.07,.73,.16,2.01);
        b(0x75806d,.68,.55,1.19,.73,.16,2.01);
        for(const y of [.37,.48,.59,.70])b(0x242f2d,.68,y,.86,.05,.063,2.11);
        lamp(0xd9e6a2,-.97,.75,.082,.065);
        break;
      case 'reservoir':
        for(const [u,height,color,roll] of [[-1.08,2.19,0x447f9d,-.16],[-.46,2.64,0x619eb2,.17],[.34,2.42,0x39768c,-.26],[.97,1.81,0x82b9c6,.28]]){
          b(color,u,height*.5,.78,height,.28,1.77,'crag',roll);
        }
        b(0x9aafba,0,h-.21,1.6,.119,.11,2.0);
        break;
      case 'lift':
        b(0x222b35,0,1.4,3.16,2.71,.15);
        for(const u of [-1.23,-.82,-.41,0,.41,.82,1.23])b(0x56616b,u,1.4,.102,2.57,.129,1.89);
        for(const y of [.18,1.38,2.65])b(0x87602e,0,y,3.18,.15,.17,1.97);
        for(let i=-2;i<=2;i++)b(0xcb9432,i*.46,1.38,.23,.18,.05,2.08,'beam',.45);
        lamp(0xf8a443,0,2.86,1.85,.114);
        break;
      case 'beacon':
        b(0x3d4249,0,.52,2.92,.99,.23);
        b(0x9a9385,0,.71,2.56,.19,.12,2.02);
        for(const u of [-1,0,1]){
          b(0x65423a,u,1.01,.14,1.85,.18,1.90);
          b(0x65352e,u,1.82,.26,.22,.24,1.88);
          lamp(0xffd591,u,1.86,.093,.079);
        }
        break;
    }
  }
  function roof(x,z,h,v){
    const box=(color,dx,y,dz,w,a,d,roll=0)=>part('beam',color,x+dx,y+h,z+dz,w,a,d,0,roll);
    const drum=(color,dx,y,dz,w,a)=>part('drum',color,x+dx,y+h,z+dz,w,a,w);
    switch(theme){
      case 'relay':{
        const t=8.7+v*3;
        for(const side of [-1,1]){
          for(const n of [-1,1])box(ice,side*.48,t/2,n*.55,.113,t,.113);
          for(let i=0;i<8;i++) {
            const y=(i+.5)*t/8,col=i%2?accent:ice;
            box(col,0,y,.51*side,.104,t*.15,.096,(i%2?1:-1)*.56);
            part('beam',col,x+.49*side,h+y,z,.115,t*.15,.10,0,0,(i%2?1:-1)*.56);
          }
        }
        // Guy plates, an aerial comb and a compact maintenance stage.
        for(let tier=1;tier<4;tier++){
          const height=t*tier*.25;
          box(oil,0,height,0,1.17,.074,1.17);
          if(tier!==3)continue;
          box(0x81462a,0,height+.041,0,1.87,.071,1.64);
          for(let n of [-1,1]){
            box(oil,n*.81,height+.43,0,.062,.76,.058);
            box(oil,n*.81,height+.84,0,.062,.05,1.67);
          }
        }
        for(const i of [-2,-1,1,2])box(flint,i*.17,t+.64,0,.048,.047,.64-.071*i);
        box(flint,0,t+.49,0,.09,1.03,.09);
        box(accent,0,t-.15,0,1.32,.26,1.35);
        part('light',0xff3304,x,h+t+1,z,.22,.26,.23);
        // One rolled receiver per mast, facing out from a heavy clamp.
        // The outer end of the cross-arm stops behind the bowl.
        const dir=x<=0?1:-1,y=t*(.46+.084*v),span=1.91+.23*v;
        box(oil,dir*.46,y,0,.89,.18,.16);
        box(flint,dir*.49,y,0,.14,.24,1.29);
        for(let i=0;i<3;i++)part('drum',0xffffff,x+dir*1.01,h+y,z,span,span,span,dir*.34,-dir*1.52,0,TAU*i/3);
        break;
      }
      case 'kilns':{
        const t=5+v*9;
        part('jet',0x80372b,x,h+t*.5,z,1.65,t,1.92);
        drum(oil,0,t-.07,0,1.91,.32);
        drum(0xe4c09a,0,t-1.1,0,1.61,.56);
        drum(oil,0,t-.14,0,1.8,.195);
        part('light',0xff8b2c,x,h+t+.059,z,.93,.09,.93);break;
      }
      case 'freight':{
        const color=v<.33?0xdeaa37:v<.56?0x3c6379:0xa54227;
        part('cargo',color,x,h+1.295,z,3.374,2.58,3.374);
        box(oil,0,2.58,0,3.4,.085,3.4);
        for(const dir of [-1,1])box(oil,dir*1.58,1.31,0,.093,2.63,3.39);
        break;
      }
      case 'turbine':{
        const y=6.4+v*2.4;
        part('jet',ice,x,h+y*.5,z,.58,y,.58);
        box(0xe1e2df,0,y,0,1.74,.67,.72);
        box(0x455260,0,y-.336,0,1.54,.066,.64);
        drum(oil,0,.14,0,.75,.26);
        drum(0x8b4522,0,1.31,0,.574,.28);
        box(oil,.55,y,0,.61,.39,.734);
        for(let n=0;n<3;n++)box(flint,.35+n*.17,y,0,.049,.40,.747);
        part('light',0xff5c2f,x+.6,h+y+.4,z,.127,.11,.11);
        const hub=new T.Vector3(x-.98,h+y,z);
        for(let i=0;i<3;i++){
          const a=i*TAU/3+v*6;
          const parts=batches.get('rotor')?.length||0;
          part('rotor',ice,hub.x,hub.y+Math.sin(a)*2,hub.z+Math.cos(a)*2,4.13,.235,.13,Math.PI/2,a);
          rotors.push({parts,hub,a});
        }
        part('drum',accent,x-1.04,h+y,z,.66,.53,.66,0,1.57);
        break;
      }
      case 'reservoir':{
        shelfCrown(part,x,z,h,v);
        break;
      }
      case 'lift':{
        for(const side of [-1,1])box(flint,side*1.31,4.3,0,.29,8.6,.32);
        for(let i=0;i<4;i++)box(accent,0,1.1+2.11*i,0,3.32,.18,.19,i%2?.67:-.67);
        box(accent,0,8.5,0,3.2,.4,1.1);
        break;
      }
      case 'beacon':{
        const t=6+v*4.4;
        part('jet',0xe3d3c1,x,h+t*.5,z,1.81,t,1.81);
        drum(oil,0,t*.07,0,1.83,.105);drum(oil,0,t,0,2.4,.39);
        part('light',0xffda8c,x,h+t+.82,z,1.56,1.31,1.54);
        for(let i=0;i<6;i++)box(oil,.83*Math.cos(i*TAU/6),t+.85,.83*Math.sin(i*TAU/6),.078,1.36,.078);
        for(let j=0;j<8;j++){
          const a=(j+.5)*TAU/8,dx=Math.cos(a),dz=Math.sin(a);
          box(oil,dx*1.36,t+.34,dz*1.36,.049,.89,.049);
          for(let y of [.32,.77])part('beam',flint,x+dx*1.247,h+t+y,z+dz*1.247,
            .038,.047,1.09,-a);
        }
        // Rounded lantern cap, service rail and fuse cabinet, no extra draw.
        drum(flint,0,t-.14,0,2.76,.135);
        drum(accent,0,t+1.59,0,2.32,.26);
        drum(oil,0,t+1.77,0,1.87,.148);
        drum(accent,0,t+1.91,0,1.37,.173);
        box(oil,0,.81,.886,.74,1.79,.175);
        box(0x9c5038,0,.83,.956,.55,1.56,.086);
        for(let i=0;i<4;i++)box(oil,0,.81+i*.11,1.012,.46,.033,.044);
        drum(flint,0,t+1.98,0,.095,.68);
        break;
      }
    }
  }
  function span({cx,cz,w,h},cells){
    const steel=0x24313c,timber=0x542d1b;
    const bar=(color,x,y,z,a,b,d,kind='beam',yaw=0,roll=0,pitch=0)=>part(kind,color,x,y,z,a,b,d,yaw,roll,pitch);
    if(theme==='pumps'||theme==='archive'){
      const wet=theme==='pumps',top=wet?6.2:5.35;
      const c=wet?steel:timber;
      bar(c,cx,top,cz,w,.26,h);
      for(let n=-5;n<=5;n++){
        const x=cx+n*6.8;
        bar(c,x,top-.33,cz,.25,.41,h);
        if(wet){
          for(let s of [-1,1])bar(s>0?accent:0x337b91,x+s*.36,top-.72,cz,.34,h,.34,'drum',0,0,Math.PI*.5);
        }
      }
      for(let n=-6;n<=6;n++){
        const z=6+n*6.8;
        bar(c,cx,top-.47,z,w,.29,.25);
        if(wet){
          bar(0x4f7882,cx,top-.88,z,w,.27,.22);
          bar(0x82efff,cx,top-1.07,z,w,.11,.12,'light');
          bar(0x2e5360,cx,top-.98,z,w,.14,.22);
          for(let d of [-1,1])bar(0x45687a,cx,top-1.3,z+d*.38,w,.32,.32,'drum',0,Math.PI/2);
        }
      }
      if(wet){
        // The entrance corridor's cyan pipes drop through a travelling
        // service saddle. The bypass returns into the main, not thin air.
        for(const x of [6.8,13.6,-6.8]){
          for(const d of [-1,1]){
            const z=6+d*.38;
            bar(0x8f9793,x,4.91,z,.5,.3,.5,'drum',0,Math.PI/2);
            for(const u of [-.25,.25])bar(0x845236,x+u,4.91,z,.46,.12,.46,'drum',0,Math.PI/2);
            const a=6+1.94*d;
            bar(steel,x,4.54,a,.084,2.49,.085);
            bar(0x899da1,x,5.48,a,.14,.16,.17);
            bar(0x738785,x,3.49,a,.21,.38,.16);
            bar(0xe97824,x,4.21,6+1.52*d,.26,1.29,.26,'drum');
            bar(0xda7128,x,4.81,6+.95*d,.27,1.22,.27,'drum',0,0,Math.PI/2);
            for(const y of [3.69,4.74])bar(0xab5c34,x,y,6+1.52*d,.37,.27,.37,'drum');
          }
          bar(0xe37825,x,3.62,6,.28,3.12,.28,'drum',0,0,Math.PI/2);
          bar(0x304c57,x,3.4,6,.37,.145,4.2);
          bar(0xc2d6d2,x,3.295,6,.26,.066,2.9);
          bar(0xffce84,x,3.237,6,.17,.063,2.68,'light');
          for(const d of [-1,1])bar(0x809799,x,3.615,6+.59*d,.36,.151,.36,'drum',0,0,Math.PI/2);
        }
      }else{
        // Inset coffers frame the amber work lamps without flattening
        // the deep wood ceiling into a single unbroken dark plane.
        for(let n=-6;n<=6;n++){
          const z=6+n*6.8;
          bar(0x91562a,cx,4.72,z,w,.09,.422);
          for(const d of [-1,1])bar(0xc29858,cx,4.77,z+d*.189,w,.038,.048);
        }
        for(let i=-5;i<=5;i++){
          const x=cx+i*6.8;
          bar(0x91562a,x,4.816,cz,.44,.067,h);
          for(const d of [-1,1])bar(0xc29858,x+d*.211,4.8,cz,.04,.04,h);
        }
        for(const {row,col,x,z} of cells)if(row%2===0&&col%2===0){
          bar(0x372214,x,4.94,z,.05,.8,.05);
          bar(0xba8c51,x,4.5,z,.64,.22,.64,'jet');
          bar(0xffdb95,x,4.37,z,.52,.13,.52,'light');
          bar(0x584530,x,4.46,z,.68,.042,.68,'jet');
          for(let j=0;j<4;j++)bar(0x483424,x+.291*Math.cos(j*1.57),4.43,z+.291*Math.sin(j*1.57),.035,.35,.035);
        }
      }
    }
    if(theme==='glass'){
      for(let i=-5;i<=5;i++){
        const x=cx+i*6.8;
        bar(ice,x,6.2,cz,.14,.21,h);
        for(let dir of [-1,1]){
          bar(0xb8dae1,x+dir*1.7,7.42,cz,.07,.067,h);
          for(let k=-7;k<=7;k++){
            bar(0x819899,x+dir*1.7,7.42,cz+5.1*k,4.14,.096,.1,'beam',0,-dir*.605);
          }
        }
      }
      for(let n=-8;n<=8;n++)bar(0x7a9b97,cx,6.2,cz+n*5.1,w,.09,.075);
      hangingBeds({cx,cz},(x,y,z)=>{
        bar(0x805334,x,y,z,2.55,.275,.62);
        bar(0x463a2c,x,y+.129,z,2.64,.075,.684);
        bar(0xffe6bc,x,y-.151,z,1.81,.04,.286,'light');
        for(const d of [-1,1]){
          bar(0x384440,x+d*1.065,(6.2+y)/2,z,.039,6.2-y,.04);
          bar(0x384440,x+d*1.065,y,z,.084,.359,.721);
        }
      });
      for(const {x,z,row,col} of cells)if((3*row+col)%11===1){
        const rail=4.35+.39*Math.sin(x+z);
        for(let side of [-1,1])bar(0x344844,x+side*.98,(6.2+rail)/2,z,.035,6.2-rail,.035);
        bar(0x425f55,x,rail,z,2.2,.17,.47);
        bar(0xffe6bc,x,rail-.09,z,2.02,.064,.32,'light');
      }
    }
    if(theme==='freight'){
      // Looking west from the loading shed: a low travelling spreader
      // crosses the whole berth. Both feet land on solid apron cells;
      // the lower steelwork hangs clear of the stacked containers.
      const x=-9.9,z=2.67,yellow=0xe9982e;
      for(const side of [-1,1]){
        const a=x+side*.68;
        for(const foot of [12.8,-14.4]){
          bar(yellow,a,5.62,foot,.55,6.3,.56);
          bar(oil,a,2.79,foot,.77,.34,.78);
          bar(0xc46a2b,a,7.8,foot-Math.sign(foot)*1.1,.27,.35,3.05,'beam',0,0,Math.sign(foot)*.64);
        }
        bar(yellow,a,8.7,-.8,.38,.81,28.2);
        bar(oil,a,8.27,-.8,.51,.086,28.3);
        bar(0xbb6025,a,9.92,-.8,.13,.145,28.2);
        for(let i=0;i<11;i++)bar(yellow,a,9.5,12-i*2.56,.112,.13,2.73,'beam',0,0,i%2?.31:-.31);
        for(const d of [-1,1]){
          const b=z+1.18*d;
          bar(steel,a,7.99,b,.53,.63,.89);
          bar(oil,a,6.99,b,.048,2.35,.053);
          bar(0x826548,a,6.99,b+.114,.034,2.35,.034);
          bar(0x392e26,a,5.82,b,.249,.84,.28);
          bar(oil,a,5.31,b,.26,.32,.46);
        }
        bar(yellow,a,5.71,z,.32,.64,3.98);
        for(let j=-3;j<=3;j++)bar(steel,a,5.705,z+j*.542,.341,.681,.204,'beam',0,0,.49);
      }
      bar(0x824021,x,8.04,z,2.13,.49,4.36);
      bar(oil,x,7.72,z,2.1,.23,3.41);
      bar(yellow,x,5.66,z,1.65,.23,3.44);
      bar(0x373235,x,5.573,z,1.68,.2,3.19);
      for(const side of [-1,1]){
        bar(0xffdda8,x+.96,7.83,z+1.87*side,.163,.19,.32);
        bar(oil,x,5.61,z+side*1.858,1.71,.267,.147);
      }
      // Three deep orange portal cranes: runway, truss, trolley and hook.
      for(let k=0;k<3;k++){
        const x=11.6+k*17;
        for(const z of [6+h*.08,6-h*.86]){
          for(let s of [-1,1]){
            bar(accent,x+s*2.16,6.56,z,.67,13.8,.89,'beam',0,s*.165);
          }
        }
        for(let d of [-1,1]){
          bar(0xd97620,x+d,12,cz,.54,1.23,h);
          bar(oil,x+d,12.78,cz,.54,.21,h);
          for(let i=-7;i<=7;i++)bar(0xdf7a26,x+d,13.8,cz+i*5.1,.26,.29,5.69,'beam',0,0,i%2?.37:-.37);
          bar(0xdd7724,x+d,14.87,cz,.28,.27,h);
        }
        for(let n=-2;n<=2;n++){
          const z=6+n*18.4;
          bar(oil,x,11.51,z,2.62,.78,3.14);
          bar(0xd38d4a,x+1.51,10.7,z,1.24,1.3,1.86);
          bar(0x1e2a34,x+1.51,10.76,z,1.27,.89,1.89);
          for(let d of [-1,1])bar(oil,x,9.02,z+d*.61,.045,4.75,.042);
          bar(accent,x,6.66,z,.52,.34,1.63);
        }
      }
    }
    if(theme==='lift'){
      // Visible double pulley and suspension lines directly above the first passage.
      for(let k=-3;k<=3;k++){
        const x=-13.6+k*13.6;
        for(let j=-4;j<=0;j++){
          const z=6+j*13.6;
          bar(accent,x,5.1,z,.31,.42,4.31);
          bar(steel,x,4.45,z,1.76,.37,1.76,'drum',0,Math.PI/2);
          bar(accent,x+.32,4.45,z,1.48,.27,1.48,'drum',0,Math.PI/2);
          bar(steel,x+.45,4.45,z,.51,.34,.51,'drum',0,Math.PI/2);
          bar(0xffb540,x,3.37,z,.09,.093,2.6,'light');
          for(let d of [-1,1])bar(steel,x,4.07,z+d*1.18,.084,1.42,.08);
        }
      }
      bar(0x12101c,cx,15.19,cz,w,.32,h);
      // Terminate rail runs inside the shaft, not against the fog clear
      // colour. The perimeter starts above every walkable route.
      for(const dir of [-1,1]){
        bar(0x2c3642,cx+dir*(w*.5-.6),9.16,cz,.48,11.7,h);
        bar(0x2c3642,cx,9.16,cz+dir*(h*.5-.6),w,11.7,.48);
        for(const level of [5.4,10.48]){
          bar(0x4e443d,cx+dir*(w*.5-1.04),level,cz,.42,.27,h);
          bar(0x4e443d,cx,level,cz+dir*(h*.5-1.04),w,.27,.42);
        }
      }

      for(let k=-6;k<=6;k++){
        const x=cx+k*6.8;
        for(let y of [5.4,10.48,14.8])bar(steel,x,y,cz,.34,.35,h);
        bar(0xffc379,x,5.16,cz,.053,.054,h,'light');
        for(let p=-4;p<=4;p++){
          const z=cz+p*6.8;
          bar(0x20232c,x,5.41,z,.43,.46,.52);
          bar(0xd28b47,x,5.37,z,.49,.13,.55);
        }
        bar(steel,cx,7.9,cz+k*6.8,w,.53,.61);
        const z=cz+k*6.8;
        for(let d of [-1,1])bar(0x211f28,cx,12.7+d*.27,z,w,.15,.20);
      }
      for(const {row,col,x,z} of cells)if(row%4===2&&col%4===2){
        for(let d of [-1,1]){
          bar(oil,x+d,10.84,z,.08,8.2,.08);
          bar(accent,x+d,6.31,z,.12,3.29,.11);
        }
        for(let y of [4.69,7.91])bar(accent,x,y,z,2.21,.19,2.24);
        for(let i=-3;i<=3;i++)bar(flint,x+i*.29,6.31,z+1,.046,3.16,.043);
        bar(0xffaa42,x,4.52,z,1.6,.12,.11,'light');
      }
    }
  }
  function animate(t){
    if(!rotorMesh)return;
    for(const {parts,hub,a} of rotors){
      const angle=a+t*.43;
      scratch.position.set(hub.x,hub.y+2*Math.sin(angle),hub.z-2*Math.cos(angle));
      scratch.scale.set(4.13,.235,.13);scratch.rotation.set(0,Math.PI/2,angle,'YXZ');scratch.updateMatrix();
      rotorMesh.setMatrixAt(parts,scratch.matrix);
    }
    rotorMesh.instanceMatrix.needsUpdate=true;
  }
  return {part,build,frontage,exhibit,roof,span,animate};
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
  const {ring,select}=stationArt(T,root,work,plan.theme,cell,label,ground,horizontal);
  const order=exit?4:Number(tile);
  return (active,states)=>{
    const state=states?.[tile];
    const current=state?state==='active':active===order,passed=state?state==='done':active>order;
    const available=state==='available';
    select(current?0:available?1:passed?2:3);
    ring.material.color.setHex(current?0xffa630:available?0xf9d06c:passed?0x68a5bd:0x67727a);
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
  const key=new T.DirectionalLight(palette[3],palette[9]);key.position.set(-10.2,13,-13);
  root.add(key,new T.HemisphereLight(palette[6],palette[7],palette[8]));
  let seed=17331;
  for(const c of plan.id||theme||'works')seed=Math.imul(seed,31)+c.charCodeAt(0);
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const ground=interior(theme)?()=>0:(x,z)=>.045*Math.sin(.31*x+.14*z)+.031*Math.cos(.21*z-.19*x)+.006*Math.sin(1.46*x+.81*z);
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
    const base={relay:1.22,pumps:6.04,kilns:3.41,glass:1.23,freight:2.63,
      turbine:.86,reservoir:1.9,archive:4.06,lift:3.45,beacon:1.08}[theme];
    return base+((theme==='kilns'||theme==='reservoir')&&!perimeter?(shift%5)*.29:0);
  }));
  const maps={
    theme,panels:worksAtlas(T,theme),clock:{value:0},offset:new T.Vector2(random()*33,random()*51),
    mud:tex('brown_mud_rocks_01',true),ruts:tex('brown_mud_rocks_01_n'),
    wall:tex('concrete_layers',true),relief:tex('concrete_layers_n'),
    grit:tex('scree'),sky:!interior(theme)&&tex('overcast',true,true),
    rim:openAir(theme)&&tex('frost-rim',false,true),
    pine:['relay','glass'].includes(theme)&&tex('spruce',true,true),
    weed:['turbine','glass'].includes(theme)&&tex('bracken',true,true),
    horizon:theme!=='relay'&&!interior(theme)&&horizonProfile(T,theme),
    field:fieldMap(T,rows,roofHeights,theme,size),
    worldUV:new T.Vector4(1/w,-1/h,-left/w,south/h)
  };
  if(!interior(theme))root.add(makeSky(T,maps,air,size));
  root.add(makeFloor(T,ground,size,palette,maps,rows));
  const work=workshops(T,root,theme,palette,maps),clumps=[],forest=[];
  work.span(size,cells);
  const fittings=sectorFittings(T,root,theme,work.part,rows);
  const {width:fw,height:fh,data}=maps.field.image;
  function stamp(x,z,u,v,power,angle){
    if(angle)[u,v]=[v,u];
    const a=(x-left)*fw/w-.5,b=(south-z)*fh/h-.5;
    u*=fw/w;v*=fh/h;
    for(let j=Math.max(0,Math.ceil(b-v));j<=Math.min(fh-1,b+v);j++)
      for(let i=Math.max(0,Math.ceil(a-u));i<=Math.min(fw-1,a+u);i++){
        const val=clamp(1-((i-a)/u)**2-((j-b)/v)**2);
        data[(j*fw+i)*4]*=1-power*val*val;
      }
  }
  // Bake the gantry and tray shadows into the existing floor field. No
  // alpha planes, dynamic light, shadow map or extra material sample.
  if(theme==='freight'){
    for(let z=-14;z<=13;z+=1.25)stamp(-7.92,z+4,1.31,1.51,.31);
    stamp(-8.02,6.37,1.79,3.07,.59);
    stamp(-8.12,6.37,1.12,2.41,.27);
  }
  if(theme==='glass')hangingBeds(size,(x,y,z)=>stamp(x+1.01,z+1.72,2.61,.84,.51));
  const traces=dressing(T,root,theme,ground,stamp);
  const silhouettes={relay:.06,kilns:.21,freight:.51,turbine:.074,reservoir:.85,lift:.19,beacon:.084};
  const cargo=[0xb22e1f,0xc99938,0x31567a,0x992c1c,0x345f70,0x748287];
  for(let r=0;r<rows.length;r++)for(let c=0;c<rows[r].length;c++){
    const top=roofHeights[r][c]; if(!top)continue;
    const x=(c-s.col)*CELL,z=6-(r-s.row)*CELL;
    const faces=directions.filter(([dx,dz])=>passable(rows[r-dz]?.[c+dx]));
    const tone=new T.Color(theme==='freight'?cargo[(Math.floor(c/3)+Math.floor(r/3)*5)%6]:palette[1]).multiplyScalar(.84+.31*random());
    work.part('slab',tone,x,(top-.22)*.5,z,CELL,top+.22,CELL);
    if(!faces.length)continue;
    if(theme==='relay'||theme==='glass'){
      const dx=random()-.5,dz=random()-.5;
      if(theme==='glass'||(r!==s.row&&Math.abs(x)>1)){
        forest.push({x:x+dx,z:z+dz,h:top});
        if(theme==='relay')forest.push({x:x+.56,z:z+.66,h:top});
      }
    }
    if(!openAir(theme))work.part('beam',theme==='archive'?0x372118:0x596570,x,top,z,CELL-.002,.146,CELL-.002);
    for(const [dx,dz] of faces){
      const variation=(Math.floor(random()*5)+c+r*3)%5;
      const bay=fittings.at(r,c,dx,dz);
      if(bay)fittings.fit(bay,x,z,dx,dz,top);
      else work.frontage(x,z,dx,dz,top,variation,clumps);
      const spawnFront=Math.abs(x)<=CELL&&z>=6-CELL*2&&z<=6+CELL&&dz===1;
      const key=(r*rows[0].length+c)*4+directions.findIndex(([a,b])=>a===dx&&b===dz);
      const near=Math.abs(x)<=CELL*2&&z<6&&z>=6-CELL*5;
      if((near&&dz===1&&c%2===s.col%2)||(near&&dx!==0&&variation<2)||((key*97+7)%11<2)){
        traces.cluster(x+dx*HALF,z+dz*HALF,dx,dz,key);
      }
      if(!bay&&theme!=='archive'&&theme!=='relay'&&(spawnFront||((r*7+c*11+dx-dz)%13+13)%13===0)){
        work.exhibit(x,z,dx,dz,top);
      }
    }
    const signature=(Math.abs(x)<1&&z<6&&faces.some(([,dz])=>dz===1))||
       (r===s.row&&faces.some(([dx])=>dx!==0));
    if(silhouettes[theme]&&(signature||random()<silhouettes[theme]))work.roof(x,z,top,random());
  }
  fittings.build();
  traces.build();
  winterEdges(T,root,maps,random,size,clumps,forest);
  const signs=stations.map(cell=>station(T,root,work,plan,cell,ground));
  work.build();
  const quiet=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion:reduce)').matches;
  let current=0,previousStatus='',disposed=false,initialized=false;
  let sampledAt=0,frozenAt=null,motionOffset=0;
  function update(_dt,_time,state,reduced=quiet){
    const t=state?.station;
    const goal=t?stations.find(p=>Math.abs(p.x-t.x)<.4&&Math.abs(p.z-t.z)<.4):null;
    const active=goal?(goal.tile==='X'?4:Number(goal.tile)):current||1;
    const statuses=state?.stationStates;
    const key=statuses?statuses[1]+statuses[2]+statuses[3]+statuses.X:'';
    if(current!==active||previousStatus!==key){
      current=active;previousStatus=key;
      for(const set of signs)set(active,statuses);
    }
    const now=Number.isFinite(_time)?_time:0;
    if(reduced)frozenAt??=sampledAt;
    else if(frozenAt!=null){motionOffset+=Math.max(0,now-frozenAt);frozenAt=null}
    sampledAt=now;
    // Freeze the current visual pose; don't jump to the opening angle
    // when an accessibility preference changes while the run is active.
    const t0=Math.max(0,(frozenAt??now)-motionOffset);
    if(!initialized||maps.clock.value!==t0)work.animate(t0);
    initialized=true;maps.clock.value=t0;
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
    for(const t of textures)if(t?.isTexture)t.dispose();
    root.removeFromParent();
    if(scene.background===air){scene.background=oldBackground;scene.fog=oldFog;}
  }
  const world={open,ground,surface:ground,update,dispose,
    visualContact:(origin,dir,max)=>visibleContact(world,origin,dir,max)};
  return world;
}
