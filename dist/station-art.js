// Original enamel, hazard paint and room-specific suspension hardware.
// A four-sided marker and a ground inlay remain two opaque draws. All
// brackets share the yard's existing immutable beam batch.
const tau=Math.PI*2;
const kits={
  // legend, body, ink, metal, edge, width, height, corner, taper, ticks
  relay:     ['FIELD RELAY',       '#273a48','#f4ebe0','#c55533',0xa9432d,1.83,.744,.071,.059,16],
  pumps:     ['PUMP CONTROL',      '#12353d','#d2f2ea','#44858a',0x5c999e,1.61,.915,.121,-.046,32],
  kilns:     ['FURNACE YARD',      '#3a2521','#ffe3bf','#b85523',0xab411c,1.84,.858,.091,.118,12],
  glass:     ['BOTANICAL HOUSE',   '#294b45','#f0ead6','#a68d4d',0x92b5ad,1.96,.726,.192,.045,20],
  freight:   ['DOCK OPERATIONS',   '#323135','#ffe4a0','#b8522e',0xd48a2f,1.98,.73,.046,0,8],
  turbine:   ['WIND SERVICE',      '#d6d4bc','#182939','#a95624',0xe0dbca,1.67,.84,.11,.13,24],
  reservoir: ['ICE SURVEY',        '#1b3151','#d7f3fa','#33688c',0x9ec6d8,1.81,.80,.185,-.065,36],
  archive:   ['MUNICIPAL RECORDS', '#3c251e','#ffdda4','#866336',0xb78a4d,1.67,.914,.084,.025,8],
  lift:      ['HOIST CONTROL',     '#302c36','#ffdfa7','#a15725',0xbd7b2e,1.49,.931,.064,-.043,16],
  beacon:    ['COAST WATCH',       '#243548','#f8eadd','#b33b25',0xa53024,1.62,.816,.133,.076,12]
};
const signals=[['ACTIVE','#ffb650'],['OPEN','#f9d06c'],['DONE','#8fd0e0'],['LOCKED','#88949f']];

function enamel(T,theme,kit,tile,label){
  if(!globalThis.document?.createElement)return null;
  const sheet=document.createElement('canvas');sheet.width=384;sheet.height=288;
  const pen=sheet.getContext('2d');if(!pen?.fillText)return null;
  const [title,body,ink,paint]=kit;
  const rect=(c,x,y,w,h)=>{pen.fillStyle=c;pen.fillRect(x,y,w,h)};
  function text(c,s,x,y,f,w,align='center'){
    pen.textAlign=align;pen.textBaseline='middle';pen.fillStyle=c;
    pen.font='bold '+f+'px DejaVu Sans, sans-serif';pen.fillText(s,x,y,w);
  }
  rect('#10181c',0,0,384,288);
  rect(body,0,0,384,240);rect(paint,6,6,372,228);rect(body,10,10,364,220);
  const old=theme==='archive',hazard=['lift','freight','kilns'].includes(theme);
  if(old){
    rect(ink,14,14,356,212);rect(body,17,17,350,206);
  }
  if(hazard)for(let j=0;j<15;j++)for(let k=0;k<12;k++)
    rect(j%2?'#181d21':'#e4983b',19+24*j-k,215+k,24,1);
  if(theme==='reservoir'||theme==='pumps')for(let j=0;j<32;j++)
    rect(ink,170+j*6.1,202,j%4===0?4:2,j%4===0?20:10);
  if(theme==='glass'||theme==='beacon')for(let j=0;j<4;j++)
    rect(paint,165,204+j*6,192-j*15,3);
  rect(paint,23,24,125,183);
  rect('#211d2277',23,194,125,13);
  const number=tile==='X'?'↗':'0'+tile;
  text('#ffeed3',number,85,113,tile==='X'?129:124,115);
  text(ink,title,169,48,20,188,'left');
  rect(ink,169,69,188,3);
  const words=label.toUpperCase().replace(' · ',' ').split(' ');
  if(words.length===1)text(ink,words[0],263,135,67,194);
  else{
    text(ink,words[0],168,108,51,190,'left');
    text(ink,words.slice(1).join(' '),168,166,51,190,'left');
  }
  for(let i=0;i<15;i++)rect('#16191a09',0,180+i*4,384,4);
  for(let i=0;i<420;i++)rect(i%3?'#23190f23':'#fde7c01f',
    (191*i+33)%379,(131*i+i*i*3)%232,1+i%6,1+i%2);
  for(const x of [14,369])for(const y of [16,216]){
    rect('#0c1010',x-5,y-4,10,10);rect('#abada6',x-4,y-4,8,7);rect('#3d4644',x-3,y,6,2);
  }
  // All live states are baked once. Select a slot when the mission status
  // changes; no canvas repaint, texture upload, or clock-dependent flash.
  signals.forEach(([status,color],i)=>{
    const x=96*i;
    rect(color,x+2,244,92,35);
    text('#12202a',status,x+48,262,22,83);
  });
  rect('#ffffff',0,281,384,7);
  const map=new T.CanvasTexture(sheet);
  map.name='Bay enamel / '+theme+' / '+tile;
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=2;
  return map;
}

// Build real clipped corners and a tapered underside instead of projecting
// the texture over a cube. Front reads correctly from all four approaches.
function casing(T,kit){
  const [,,,,edge,w,h,cut,taper]=kit,bottom=-h/2,top=h/2;
  const pos=[],uv=[],color=[],index=[],status=[],rgb=new T.Color();
  function vertex(p,c,value,u=15,v=284){
    pos.push(...p);uv.push(u/384,1-v/288);
    rgb.setHex(c).multiplyScalar(value);color.push(rgb.r,rgb.g,rgb.b);
  }
  const X=[0,1,0,-1],Z=[1,0,-1,0];
  const shape=(i,d,u,y)=>{
    const dx=X[i],dz=Z[i];
    return [dx*d+dz*u,y,dz*d-dx*u];
  };
  function panel(i,y0,y1,d0,d1,a0,a1,c,flag=''){
    const k=pos.length/3,tint=[.96,.82,.9,.78][i];
    for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
      const p=shape(i,v?d1:d0,(v?a1:a0)*(u*2-1),v?y1:y0);
      if(flag==='face')vertex(p,c,tint*(v?1:.75),2+380*u,237-235*v);
      else if(flag==='light'){
        status.push(uv.length);
        vertex(p,c,.96,u?90:6,v?246:277);
      }else vertex(p,c,tint*(v?1:.58));
    }
    index.push(k,k+1,k+2,k,k+2,k+3);
  }
  const d=w/2,b=d-taper;
  function band(y0,y1,d0,d1,c,skin=false){
    for(let i=0;i<4;i++){
      panel(i,y0,y1,d0,d1,d0-cut,d1-cut,c,skin?'face':'');
      const k=pos.length/3;
      for(const [j,y,l] of [[i,y0,d0],[i+1,y0,d0],[i+1,y1,d1],[i,y1,d1]])
        vertex(shape(j%4,l,(l-cut)*(j===i?1:-1),y),skin?edge:c,y===y1?.84:.48);
      index.push(k,k+1,k+2,k,k+2,k+3);
    }
  }
  band(bottom,top,b,d,0xffffff,true);
  band(top,top+.062,d+.029,d+.014,edge);
  band(bottom-.071,bottom,b+.021,b+.031,0x263038);
  band(bottom-.254,bottom-.071,b-.102,b+.02,0x192932);
  for(let i=0;i<4;i++)panel(i,bottom-.236,bottom-.089,b-.079,b+.017,.305,.305,0xffffff,'light');
  for(const [height,depth,reverse] of [[top+.062,d+.014,false],[bottom-.254,b-.102,true]]){
    const k=pos.length/3;
    for(let i=0;i<4;i++)for(const side of [-1,1])
      vertex(shape(i,depth,side*(depth-cut),height),reverse?0x24272a:0x737b80,1);
    for(let i=1;i<7;i++)reverse?index.push(k,k+i+1,k+i):index.push(k,k+i,k+i+1);
  }
  const geo=new T.BufferGeometry();
  geo.setIndex(index);
  for(const [n,arr,size] of [['position',pos,3],['uv',uv,2],['color',color,3]])
    geo.setAttribute(n,new T.Float32BufferAttribute(arr,size));
  let last=0;
  function select(n){
    if(last===n)return;
    for(const [j,q] of status.entries())geo.attributes.uv.array[q]=(n*96+((j%4===1||j%4===2)?90:6))/384;
    geo.attributes.uv.needsUpdate=true;last=n;
  }
  return {geo,select};
}

// At 2.35 m and above. All fastening geometry shares the solid beam
// batch, so changing sector never needs a special sign render pass.
function suspension(work,theme,x,z,kit,horizontal){
  const [,,,,edge,w,h]=kit,a=h/2+.05,b=-h/2-.247;
  const frame=0x27343c,zinc=0x999890;
  function bar(c,u,y,v,width,height,depth,tilt=0){
    work.part('beam',c,x+(horizontal?u:v),3.21+y,z+(horizontal?-v:u),
      width,height,depth,horizontal?0:Math.PI/2,tilt);
  }
  for(const s of [-1,1]){
    bar(frame,0,.88,s*.32,1.43,.114,.113);
    for(const n of [-1,1])bar(edge,n*.54,(a+.89)/2,s*.32,.081,.91-a,.09);
  }
  switch(theme){
    case 'relay':
      for(const d of [-1,1]){
        bar(frame,d*(w/2+.04),a+.063,0,.123,.189,1.12);
        bar(edge,d*(w/2+.04),a+.042,0,.152,.054,1.14);
        bar(zinc,d*.445,a+.067,0,.917,.086,.095,d*.087);
      }
      for(const s of [-1,1])for(let j=-1;j<=1;j++)
        bar(j?zinc:frame,.48*s,b-.04+j*.05,0,j?.21:.12,.055,j?.21:.12);
      break;
    case 'pumps':
      for(const d of [-1,1]){
        bar(0x36484b,0,a+.108,d*.631,1.726,.172,.148);
        for(const n of [-1,1]){
          bar(edge,d*.872,-.016,n*.642,.158,h+.19,.14);
          bar(0xbc7431,d*.87,.247,n*.642,.207,.131,.179);
        }
      }
      for(const s of [-1,1]){
        bar(edge,.57*s,a+.127,0,.145,.192,1.15);
        bar(0xbd772d,.57*s,a+.13,.19,.2,.22,.11);
      }
      bar(0x76999d,0,b-.03,0,.75,.086,.75);
      break;
    case 'kilns':
      for(let i=-2;i<=2;i++)bar(i%2?frame:0xb86534,0,b-.05,i*.18,1,.12,.116);
      bar(frame,0,a+.124,0,1.52,.139,1.04);
      break;
    case 'glass':
      for(const s of [-1,1])for(const n of [-1,1])
        bar(zinc,.477*s,a+.17,n*.59,.864,.049,.062,-s*.399);
      bar(edge,0,b-.01,0,.78,.066,.78);
      break;
    case 'freight':
      for(const s of [-1,1]){
        bar(0x844022,0,a+.19,s*.32,1.491,.295,.32);
        bar(frame,s*.57,a+.18,0,.172,.272,1.19);
        bar(0x9b6633,s*.53,b-.03,0,.22,.081,1.18);
      }
      break;
    case 'turbine':
      bar(edge,0,a+.115,0,1.44,.184,.321);
      for(const s of [-1,1])bar(0xbd602b,.635*s,a+.11,0,.149,.196,.338);
      bar(zinc,0,b-.025,0,.56,.072,.56);
      break;
    case 'reservoir':
      bar(0xc2d9e4,0,a+.02,0,w+.06,.098,w+.06);
      for(let i=-2;i<=2;i++){
        const len=.113+.066*Math.cos(1.7*i);
        bar(edge,i*.29,b-len*.5,.54,.071,len+.039,.089);
      }
      break;
    case 'archive':
      for(const side of [-1,1])bar(0xc69960,0,.852,side*.322,1.66,.074,.158);
      bar(0x76442b,0,a+.06,0,w+.108,.133,w+.108);
      bar(0xbd9054,0,a+.123,0,w+.149,.039,w+.149);
      bar(0x51351e,0,b-.026,0,1.346,.078,1.346);
      bar(0x9b7044,0,b-.102,0,.422,.11,.422);
      break;
    case 'lift':
      for(const d of [-1,1]){
        bar(0x715131,0,a+.049,d*.786,1.933,.156,.17);
        for(const n of [-1,1]){
          bar(0xb47731,d*.87,-.012,n*.776,.094,h+.24,.094);
          bar(0x333235,d*.875,-.393,n*.776,.146,.17,.126);
        }
      }
      for(const s of [-1,1]){
        bar(edge,.39*s,a+.12,0,.42,.266,1.03);
        bar(frame,.39*s,a+.135,0,.096,.301,1.152);
        bar(0x8e8172,.38*s,b-.042,0,.12,.12,1.08);
      }
      break;
    case 'beacon':
      for(const s of [-1,1])for(const d of [-1,1]){
        bar(0x8f4232,d*.7,a+.11,s*.7,.082,.26,.067);
        bar(0xb17b57,d*.7,a+.206,0,.067,.048,1.47);
      }
      for(const s of [-1,1]){
        bar(0xf2d99b,0,a+.203,s*.518,1.01,.218,.065);
        bar(0xf2d99b,s*.518,a+.203,0,.065,.218,1.01);
      }
      bar(edge,0,a+.296,0,1.31,.067,1.31);
      bar(0x923e2c,0,b-.048,0,.86,.106,.86);
      break;
  }
}

// A broken enamel ring in the old contact footprint. Vertex shading is
// static, including the dark backing; gameplay still sets the state tint.
function inlay(T,x,z,ground,ticks){
  const pos=[],color=[],index=[];
  const add=(r0,r1,a,b,value)=>{
    const k=pos.length/3;
    for(const [r,theta] of [[r0,a],[r1,a],[r1,b],[r0,b]]){
      const u=x+r*Math.sin(theta),v=z+r*Math.cos(theta);
      pos.push(u,ground(u,v)+.014,v);
      const q=(r===r1?1:.87)*value;
      color.push(q,q,q);
    }
    index.push(k,k+1,k+2,k,k+2,k+3);
  };
  const n=ticks*Math.ceil(48/ticks),step=tau/n;
  for(let i=0;i<n;i++){
    const a=i*step,notch=i%(n/4)===0;
    // Small tonal changes suggest abrasion. Preserve the bright core and
    // cardinal registration marks against both snow and dark decking.
    add(1.092,1.193,a,a+step,notch?.31:.88+.11*Math.cos(i*9.21));
    add(1.193,1.22,a,a+step,.037);
  }
  for(let i=0;i<ticks;i++){
    const a=tau*i/ticks,axis=i%(ticks/4)===0;
    add(axis?.897:1.005,1.078,a+.003,a+(axis?.091:.032),axis?1:.74);
  }
  const g=new T.BufferGeometry();g.setIndex(index);
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(color,3));
  return g;
}

export function stationArt(T,root,work,theme,cell,label,ground,horizontal){
  const {tile,x,z}=cell,kit=kits[theme];
  const {geo,select}=casing(T,kit),map=enamel(T,theme,kit,tile,label);
  const sign=new T.Mesh(geo,new T.MeshBasicMaterial({map,vertexColors:true,toneMapped:false}));
  sign.name='Station '+tile+' / '+label;sign.position.set(x,3.21,z);root.add(sign);
  suspension(work,theme,x,z,kit,horizontal);
  const ring=new T.Mesh(inlay(T,x,z,ground,kit[9]),new T.MeshBasicMaterial({
    vertexColors:true,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2
  }));
  ring.name='Station '+tile+' / inlay';root.add(ring);
  return {ring,select};
}
