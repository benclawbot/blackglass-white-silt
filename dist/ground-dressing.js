// Static, non-solid detail. All pieces in a sector share an opaque draw.
// Positions sample the built surface at each corner, not a single rigid plane.
// Colours include baked occlusion inside folded edges and beneath fragments.
const stock={
  relay:[0x403938,0x68737c,0x47413b,0x904223],
  kilns:[0x522a1d,0x943727,0x4e4a48,0xca7842],
  glass:[0xb49346,0x605523,0x895729,0x674935],
  reservoir:[0x788e98,0x456976,0xc2d3db,0x636872],
  freight:[0x795637,0xb47e4c,0x654128,0x614835],
  turbine:[0x594e3b,0x8e7942,0x846b3e,0xad8952],
  beacon:[0x64412c,0x6c4831,0xb5895c,0x925a31],
  pumps:[0x272527,0x344453,0x26363c,0x775230],
  lift:[0x19171a,0x59565d,0x4a4043,0x70422d],
  archive:[0x865933,0xaa7837,0xbf9b66,0xe3ca97]
};

export function dressing(T,root,theme,ground,stamp){
  const vertex=[],tints=[],indices=[],tone=new T.Color();
  const paper=theme==='archive', cable=theme==='pumps'||theme==='lift';
  const timber=['freight','turbine','beacon'].includes(theme);
  function face(color,brightness,...points){
    const n=vertex.length/3;
    tone.setHex(color).multiplyScalar(brightness);
    for(const pt of points){
      vertex.push(pt[0],ground(pt[0],pt[1])+pt[2],pt[1]);
      tints.push(tone.r,tone.g,tone.b);
    }
    indices.push(n,n+1,n+2);
    if(points.length===4)indices.push(n,n+2,n+3);
  }

  function cluster(x,z,dx,dz,key){
    // Local RNG: changes to this layer must never reshuffle the original set.
    let seed=Math.imul(key,0x9e3779b1);
    const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const u=rand()*1.1-.55;
    x+=dz*u+dx*.46;z+=dz*.46-dx*u;
    stamp(x,z,1.16,.68,.47,dx*Math.PI/2);
    if(cable){
      // Loose cover strip and exposed insulation tracing a disconnected arc.
      const start=rand()*6.28,arc=3.7+rand()*3.2,width=.29+.18*rand();
      let last;
      for(let i=0;i<=13;i++){
        const t=i/13,angle=arc*t+start;
        const p=(w,h)=>{
          const a=.79*t+Math.cos(angle)*(width+w)-.4;
          const b=.34*t+Math.sin(angle)*(.25+w);
          return [x+dz*a+dx*b,z-dx*a+dz*b,h];
        };
        const next=[p(-.042,.009),p(-.009,.037),p(.023,.009)];
        if(last){
          face(0x13161a,.82,last[0],next[0],next[1],last[1]);
          face(i===4||i===11?0xe39b37:0x3e494e,.94,last[1],next[1],next[2],last[2]);
        }
        last=next;
      }
    }
    for(let i=0;i<(paper?5:cable?4:9);i++){
      const a=(rand()-.5)*(i===0?.19:1.23),b=rand()*(i===0?.15:1.19)-.1;
      const angle=rand()*6.28,c=Math.cos(angle),s=Math.sin(angle);
      const cx=x+dz*a+dx*b,cz=z-dx*a+dz*b;
      const p=(u,v,h)=>[cx+c*u-s*v,cz+c*v+s*u,h];
      const color=stock[theme][Math.floor(rand()*4)],strength=.61+.49*rand();
      if(paper){
        const w=i===0?.159:.109,d=w*1.42,h=.009+i*.003;
        face(0x331e15,.75,p(-w,-d,.005),p(w+.018,-d,.005),p(w+.018,d+.018,.005),p(-w,d+.018,.005));
        face(i===0?0xaa6633:color,strength,p(-w,-d,h),p(w,-d,h),p(w,d,h),p(-w,d,h));
        face(0xe3c99a,.96,p(-w,d,h+.001),p(-w+.077,d,h+.029),p(-w,d-.08,h+.002));
        for(const y of [-.095,-.065,.043]){
          face(0x39261b,.84,p(-.081,y,h+.002),p(.054,y,h+.002),p(.054,y+.009,h+.002),p(-.081,y+.009,h+.002));
        }
        continue;
      }
      const long=timber;
      const w=long?(i===0?.4:.08+.17*rand()):.036+.094*rand();
      const d=w*(long?.15:.41+.43*rand());
      const h=theme==='glass'?.022:Math.min(.11,d*.97+.023);
      const A=p(-w,-d*.77,.007),B=p(.69*w,-d,.007),C=p(w,.64*d,.007),D=p(-.83*w,d,.007);
      const L=p(-.74*w,.36*d,h*.68),R=p(.72*w,-.13*d,h);
      face(0x241f21,.82,A,B,p(w+.027,d+.022,.005),p(-.91*w,d+.03,.005));
      face(color,strength*.39,D,C,R,L);
      face(color,strength,A,L,R,B);
      face(color,strength*1.3,L,A,D);
      face(color,strength*.58,C,B,R);
    }
  }

  function build(){
    const geo=new T.BufferGeometry();
    geo.setIndex(indices);
    geo.setAttribute('position',new T.Float32BufferAttribute(vertex,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(tints,3));
    const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
    mesh.name='Ground traces / '+theme;
    root.add(mesh);
    return mesh;
  }
  return {cluster,build};
}
