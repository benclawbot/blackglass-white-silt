// Painted in angle space once, at level load. The three ridges, light on the
// relief and the tiny waterfront/yard silhouettes share the same sky sample.
// The first and last columns are neighbours, including lines crossing north.
const W=2048,H=112,MASK=W-1;
const districts={
  reservoir:{seed:17,alt:[68,40,20],relief:[31,14,8],air:[45,84,123],
    rock:[[24,54,86],[12,42,68],[7,27,49]],light:[86,131,163],ink:[12,32,57]},
  turbine:{seed:84,alt:[52,34,18],relief:[21,13,8],air:[205,177,146],
    rock:[[145,117,96],[108,95,79],[73,70,60]],light:[177,146,105],ink:[66,59,51]},
  beacon:{seed:93,alt:[46,28,8],relief:[25,14,4],air:[213,154,134],
    rock:[[149,110,115],[100,79,92],[60,50,66]],light:[195,140,121],ink:[54,46,63]},
  kilns:{seed:57,alt:[55,34,16],relief:[23,18,6],air:[158,77,50],
    rock:[[113,57,50],[83,43,39],[60,33,36]],light:[195,88,48],ink:[65,36,38]}
};
export function hasDistrictRim(theme){return Object.hasOwn(districts,theme);}

function hash(i,s){
  let n=Math.imul(i^s,0x45d9f3b);
  n=Math.imul(n^(n>>>16),0x45d9f3b);
  return ((n^(n>>>16))>>>0)/4294967296;
}
function wave(u,count,seed){
  const f=u*count,i=Math.floor(f),t=f-i;
  const a=hash(i,seed),b=hash((i+1)%count,seed);
  return a+(b-a)*t*(3-2*t);
}
function ridge(seed,height,relief,icy){
  const top=new Float32Array(W);
  for(let x=0;x<W;x++){
    const u=(x+.5)/W;
    const main=.6*wave(u,13,seed)+.4*wave(u,29,seed+1);
    const crags=.58*wave(u,77,seed+2)+.27*wave(u,179,seed+3)+.15*wave(u,465,seed+4);
    const detail=icy?1.2:.52;
    top[x]=height+relief*((main-.5)*1.6+(crags-.5)*detail)
      +(wave(u,992,seed+5)-.5)*(icy?2.8:1.4);
  }
  return top;
}

export function bakeDistrictRim(T,theme){
  const p=districts[theme],data=new Uint8ClampedArray(W*H*4);
  const ice=theme==='reservoir',port=theme==='beacon',kiln=theme==='kilns';
  // Three vertical colour ramps with different amounts of aerial haze.
  // Sample the slope progressively farther away below the crest so the
  // light reads as ribs of rock, not evenly spaced vertical streaks.
  const top=p.alt.map((a,i)=>ridge(p.seed+i*23,a,p.relief[i],ice));
  for(let x=0;x<W;x++){
    let layer=2;
    const limit=Math.ceil(Math.max(top[0][x],top[1][x],top[2][x]));
    const rake=.32+(wave(x/W,44,p.seed+73)-.5)*.52;
    for(let y=0;y<=limit;y++){
      while(layer>0&&y>top[layer][x])layer--;
      const hill=top[layer],depth=Math.max(0,hill[x]-y);
      const j=(x+Math.round(depth*rake))&MASK;
      const slope=(hill[(j+2)&MASK]-hill[(j-2)&MASK])*.23;
      const facets=ice?.65*wave(((j+(y>>2))&MASK)/W,115,p.seed+28):0;
      const face=Math.max(0,Math.min(1,.18+slope*.83+facets-.19));
      const grit=(hash(y*W+x,p.seed)-.5)*(ice?8:5);
      const glow=face*(ice?.73:.34)*Math.max(.14,1-depth/(ice?35:22));
      const haze=Math.min(.74,depth*.011+(2-layer)*.12);
      const k=(y*W+x)*4;
      for(let c=0;c<3;c++){
        const base=p.rock[layer][c];
        data[k+c]=base+(p.light[c]-base)*glow+(p.air[c]-base)*haze+grit;
      }
      data[k+3]=y===limit?0:[176,207,238][layer];
    }
  }
  function dot(x,y,rgb,alpha=228){
    if(y<0||y>=H)return;
    const k=(y*W+(x&MASK))*4;
    data[k]=rgb[0];data[k+1]=rgb[1];data[k+2]=rgb[2];data[k+3]=alpha;
  }
  // Coverage samples for cables and trusses narrower than a pixel.
  function mark(x,y,col,alpha,weight){
    if(weight<=0||y<0||y>=H)return;
    const k=(y*W+(x&MASK))*4;
    const old=data[k+3]*(1-weight),total=old+alpha*weight;
    for(let c=0;c<3;c++)data[k+c]=(data[k+c]*old+col[c]*alpha*weight)/total;
    data[k+3]=total;
  }
  function line(x,y,X,Y,col=p.ink,alpha=229){
    const dx=X-x,dy=Y-y,steps=Math.max(1,Math.abs(dx),Math.abs(dy));
    if(!dx||!dy){
      for(let i=0;i<=steps;i++)dot(x+Math.sign(dx)*i,y+Math.sign(dy)*i,col,alpha);
    }else for(let i=0;i<=steps;i++){
      const a=x+dx*i/steps,b=y+dy*i/steps;
      if(Math.abs(dx)>Math.abs(dy)){
        const by=Math.floor(b);
        mark(Math.round(a),by,col,alpha,by+1-b);mark(Math.round(a),by+1,col,alpha,b-by);
      }else{
        const ax=Math.floor(a);
        mark(ax,Math.round(b),col,alpha,ax+1-a);mark(ax+1,Math.round(b),col,alpha,a-ax);
      }
    }
  }
  const lamp=ice?[168,218,241]:kiln?[255,130,51]:[255,207,140];
  function light(x,y){
    dot(x,y,lamp,245);
    if(!ice){dot(x-1,y,p.light,200);dot(x+1,y,p.light,200);}
  }
  const base=x=>Math.floor(top[2][x&MASK]);
  // A discontinuous shoreline of sheds, lit windows and power sheds.
  for(let i=0;i<(ice?14:port?68:kiln?51:22);i++){
    const x=Math.floor(hash(i,p.seed+70)*W),height=base(x)+2+Math.floor(hash(i,49)*(kiln?20:port?14:5));
    const span=4+Math.floor(hash(i,102)*16);
    for(let dx=0;dx<span;dx++){
      const roof=height+(dx>span*.55&&i%3===0?2:0);
      line(x+dx,base(x+dx)-1,x+dx,roof,p.ink,222);
      if(dx%3===1&&hash(i+dx,78)>.58)dot(x+dx,roof-2,lamp,226);
    }
  }
  if(port){
    // The tilted derricks and their hanging lines stand clear of the piers.
    for(const x of [-83,66,113,311,351,540,578,825,1050,1096,1454,1610,1848]){
      const side=x%2?1:-1,y=base(x),r=y+23+Math.floor(hash(x,7)*16);
      for(let d=-1;d<=1;d++)line(x+5*d,y-2,x+d,r);
      line(x-6,r-2,x+6,r-2);line(x-6,r-1,x+6,r-1);
      line(x,r,x,r+12);line(x-side*8,r,x+side*20,r+5);
      line(x-side*8,r,x,r+12);line(x,r+12,x+side*20,r+5);
      line(x+side*20,r+5,x+side*20,r-5);light(x,r+12);
    }
    for(let x=0;x<W;x++)if(hash(x,872)>.84)dot(x,base(x)+1,lamp,200);
  }else if(kiln){
    for(let i=0;i<25;i++){
      const x=Math.floor((i+.42*hash(i,61))*W/25),y=base(x),r=37+Math.floor(hash(i,33)*51);
      for(let d=-2;d<=2;d++)line(x+d,y,x+d,r-(Math.abs(d)===2?3:0));
      line(x-2,r-5,x+2,r-5,p.light);light(x,r+1);
      for(let h=r+2;h<H-1;h++){
        const width=2+(h-r)*.42,mid=x+(h-r)*.6+wave(h/H,13,i)*3;
        for(let xx=Math.floor(mid-width);xx<=mid+width;xx++){
          const falloff=(1-Math.abs(xx-mid)/width)*(H-1-h)/(H-1-r);
          if(falloff>.06&&data[(h*W+(xx&MASK))*4+3]<100)
            dot(xx,h,p.ink,falloff*(98+hash(xx+h,43)*36));
        }
      }
    }
  }else if(!ice){
    for(let x=0;x<W;x++){
      const grove=wave(x/W,48,21);
      if(grove>.32&&hash(x,36)>.69){
        const y=base(x)-1,r=Math.floor(grove*(5+hash(x,64)*9));
        line(x,y,x,y+r,p.ink,214);
        for(let w=1;w<3;w++)for(const side of [-1,1])
          line(x+w*side,y,x+w*side,y+Math.floor((r-w*3)*.93),p.ink,189);
      }
    }
    // Fine cables sag between distant twin-crossbar masts.
    for(const run of [-152,312,663,1174,1530]){
      let previous;
      for(let i=0;i<4;i++){
        const x=run+i*98,y=base(x),r=y+24+Math.round(hash(x,8)*17);
        line(x-3,y,x,r);line(x+3,y,x,r);
        for(const h of [r-8,r-4])line(x-6,h,x+6,h);
        if(previous)for(let a=0;a<98;a++){
          const t=a/98;
          const h=previous*(1-t)+r*t-34*t*(1-t),rise=Math.floor(h),v=h-rise;
          for(const crossarm of [4,8]){
            mark(x-98+a,rise-crossarm,p.ink,155,1-v);
            mark(x-98+a,rise+1-crossarm,p.ink,155,v);
          }
        }
        previous=r;
      }
    }
  }else{
    for(let i=0;i<14;i++){
      const x=Math.floor(hash(i,22)*W),y=base(x);
      line(x,y,x,y+14);line(x-3,y+10,x+3,y+10);
      light(x,y+15);
    }
  }
  // Beyond the lower sample bound the clamped first row must be flat,
  // otherwise every tiny light or shadow stretches into a vertical stripe.
  for(let y=0;y<8;y++)for(let x=0;x<W;x++){
    const k=(y*W+x)*4,t=y/8;
    for(let c=0;c<3;c++){
      const mist=.52*p.air[c]+.48*p.rock[2][c];
      data[k+c]=data[k+c]*t+mist*(1-t);
    }
    data[k+3]=data[k+3]*t+236*(1-t);
  }
  const texture=new T.DataTexture(new Uint8Array(data.buffer),W,H);
  texture.name='District skyline profile';
  texture.wrapS=T.RepeatWrapping;
  texture.minFilter=texture.magFilter=T.LinearFilter;
  texture.generateMipmaps=false;texture.needsUpdate=true;
  return texture;
}
