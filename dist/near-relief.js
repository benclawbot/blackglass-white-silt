// Close yard relief. All vertices belong to the existing instanced batches;
// no extra draw, texture sample, dynamic object or collision surface.
const faceted=(T,points,faces,convex=true)=>{
  const geo=new T.BufferGeometry(),v=[],uv=[],indices=[];
  const a=new T.Vector3(),b=new T.Vector3(),n=new T.Vector3();
  for(const [ia,ib,ic] of faces){
    const A=points[ia],B=points[ib],C=points[ic];
    a.fromArray(A);b.fromArray(B).sub(a);n.fromArray(C).sub(a);
    // Orient each triangle outward from the interior origin.
    const reverse=convex&&b.cross(n).dot(a)<0;
    const start=v.length/3;
    v.push(...A,...B,...C);uv.push(0,0,1,0,0,1);
    indices.push(start,start+Number(reverse)+1,start+Number(!reverse)+1);
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(v,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);geo.computeVertexNormals();
  return geo;
};

function iceShelf(T){
  // Pentagonal foot, split ledge, pair of unequal peaks. Twenty triangles,
  // the same as the old tapered cylinder, without the flat circular top.
  const p=[
    [-.50,-.50,-.26],[.19,-.50,-.49],[.50,-.50,.10],[.26,-.50,.48],[-.38,-.50,.40],
    [-.39,.19,-.21],[.17,.29,-.36],[.41,.10,.04],[.11,.04,.35],[-.32,.31,.27],
    [-.19,.50,.04],[.20,.34,-.02]
  ];
  const f=[[0,1,2],[0,2,3],[0,3,4],[5,6,10],[6,10,11],[6,7,11],[7,8,11],[8,10,11],[8,9,10],[9,5,10]];
  for(let i=0;i<5;i++){
    const j=(i+1)%5;
    f.push([i,j,i+5],[j,i+5,j+5]);
  }
  return faceted(T,p,f);
}

function windBlade(T){
  const points=[],faces=[];
  // The broad chord is slightly outboard of the hub; the tip narrows,
  // twists and sweeps back. The old moving matrices and clearance remain.
  for(const [x,lead,trail,half,twist] of [
    [-.50,.36,-.41,.47,.1],[-.24,.82,-.67,.32,.06],[.5,-.14,-.52,.11,-.02]
  ])points.push([x,lead,half+twist],[x,trail,half-twist],[x,trail,-half-twist],[x,lead,-half+twist]);
  for(let ring=0;ring<=4;ring+=4)for(let i=0;i<4;i++){
    const k=ring+i,j=ring+(i+1)%4;
    faces.push([k,j,k+4],[j,j+4,k+4]);
  }
  // Explicit winding on the twisted, non-convex root; a direction from
  // the origin is not a reliable facing test for this swept profile.
  faces.push([0,2,1],[0,3,2],[8,9,10],[8,10,11]);
  return faceted(T,points,faces,false);
}

export function paintYardParts(T,theme,shapes){
  if(theme==='reservoir')shapes.crag=iceShelf(T);
  else if(theme==='turbine')shapes.rotor=windBlade(T);
  else if(theme==='beacon')shapes.jet=new T.CylinderGeometry(.39,.5,1,20);
  else return;
  // Vertex-constant tag, not an instance attribute: built-in mobile
  // compaction can continue moving only matrices and colours.
  const styles={crag:1,jet:2,drum:3,rotor:4};
  for(const kind of ['beam','crag','jet','drum','rotor']){
    const geo=shapes[kind],n=geo.attributes.position.count;
    geo.setAttribute('finish',new T.BufferAttribute(new Float32Array(n).fill(styles[kind]||0),1));
  }
}

export function shelfCrown(part,x,z,h,v){
  // Local phase only: changing these fractures cannot advance the layout RNG.
  const phase=x*1.81+z*.77+v*24;
  for(let i=0;i<3;i++){
    const angle=phase+2.0944*i,frac=.5+.5*Math.cos(phase*4.31+i*19.58);
    const dx=Math.cos(angle)*.50,dz=Math.sin(angle)*.50;
    const len=.88+h*.27+(i===0?2.07:1.19)*frac+(i===0?v*.86:0);
    const width=1.85-.57*frac;
    part('crag',[0x83c2d3,0x427d9a,0xa5c8d8][i],x+dx,h+len*.5-.32,z+dz,
      width,len,1.31+v*.21,angle,dx*.18,dz*.13);
  }
}

export const iceFinish=`
  // Thick sediment sheets, trapped air, cold green inclusions and a
  // chipped white crest. World height stitches adjacent faces together.
  float rake=face.x*.14+face.z*.13;
  float cut=face.y+scale.g*.15+.22*concrete.r;
  float lens=abs(fract(cut*.71+rake*.41)-.5);
  float strata=abs(fract(cut*3.14+rake*1.4)-.5);
  float joint=abs(fract(rake*1.7+face.y*.31+.48*scale.r+.24*concrete.b)-.5);
  float fracture=(1.-smoothstep(.004,.026,joint))*smoothstep(.30,.58,scale.b);
  float frostLine=smoothstep(.49,.81,scale.g+concrete.b*.61);
  vec3 depthTint=mix(vec3(.018,.085,.17),vec3(.138,.42,.49),
    clamp(.44*scale.b+.52*concrete.r+face.y*.057,0.,1.));
  depthTint*=.61+.72*lens+.31*strata+.18*scale.g;
  depthTint+=vec3(.34,.52,.57)*(.61*frostLine+.62*fracture+
    .14*(1.-smoothstep(.012,.057,strata))+.72*smoothstep(.18,.87,upFace));
`;

export function yardFinish(theme,metal){
  if(!metal||!['turbine','beacon','reservoir'].includes(theme))return null;
  const vertex=`
    surfaceTag=vec4(uv,finish,position.x+.5);
    if(finish==2.||finish==3.){
      panel=vec2(uv.x*length(instanceMatrix[0].xyz)*3.14159,face.y);
    }
    if(finish==1.)panel=vec2(face.x+face.z*.67+face.y*.31,face.y-face.z*.24);
  `;
  let fragment;
  if(theme==='reservoir'){
    fragment=`if(surfaceTag.z>.5&&surfaceTag.z<1.5){ ${iceFinish}
      diffuseColor.rgb=depthTint*(.76+finishColor*.49);
    }`;
  }else{
    const lighthouse=theme==='beacon';
    fragment=`
      if(surfaceTag.z>1.5){
        // Wrapped paint follows the tower rather than changing UV axis
        // halfway around the cylinder. Salt marks concentrate at joints.
        float t=surfaceTag.y;
        vec3 enamel=finishColor*(.93+.13*scale.b+.07*concrete.r);
        if(surfaceTag.z<2.5){
          float seam=abs(fract(t*${lighthouse?'7.':'5.'})-.5);
          float narrow=1.-smoothstep(.006,.017+fwidth(t),seam);
          float rust=1.-smoothstep(.015,.124,seam);
          ${lighthouse?`
            float red=smoothstep(.522,.526,t)*(1.-smoothstep(.696,.700,t));
            enamel=mix(enamel,vec3(.76,.044,.023)*(.84+.24*scale.r),red);
            float q=abs(fract(surfaceTag.x*4.+.5)-.5);
            float y=abs(t-.365);
            // Recessed bronze-rimmed windows on four sides.
            float cutout=max(q*5.8,y*16.);
            enamel=mix(enamel,vec3(.31,.215,.124),1.-smoothstep(.92,1.02,cutout));
            enamel=mix(enamel,vec3(.008,.023,.039),1.-smoothstep(.70,.82,cutout));
            float bar=1.-smoothstep(.012,.024,min(q,4.*abs(t-.365)));
            enamel=mix(enamel,vec3(.19,.16,.13),bar*(1.-smoothstep(.67,.81,cutout)));
            float streak=smoothstep(.55,.78,scale.g)*smoothstep(.15,.35,t);
            enamel*=1.-.079*streak;
            enamel*=.65+.35*smoothstep(.012,.12,1.-t);
          `:`
            float stripe=1.-smoothstep(.012,.015,abs(t-.90));
            enamel=mix(enamel,vec3(.67,.096,.033),stripe);
            float hatch=max(abs(fract(surfaceTag.x+.5)-.5)*7.,abs(t-.25)*9.2);
            enamel*=1.-.54*(1.-smoothstep(.86,1.,hatch));
          `}
          enamel*=1.-.37*narrow-.13*rust*scale.g;
        }
        if(surfaceTag.z>3.5){
          float tip=surfaceTag.w;
          float band=step(.83,tip)-step(.885,tip)+step(.948,tip);
          enamel=mix(enamel,vec3(.84,.102,.026),band);
        }
        diffuseColor.rgb=enamel;
      }
    `;
  }
  return {vertex,fragment};
}
