// Original painted surfaces. Four arrangements, with a separate finish for
// each yard. Bake into one mipmapped atlas only for the level that needs it.
// The long strips and hardware run in physical coordinates on the front.
export function worksAtlas(T,theme) {
  if(!['archive','freight'].includes(theme)||!globalThis.document?.createElement)return null;
  const paper=theme==='archive',canvas=document.createElement('canvas');
  canvas.width=canvas.height=1024;
  const c=canvas.getContext('2d');
  if(!c?.fillText)return null;
  let seed=25051;
  const rnd=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  let x,y;
  const paint=(c0,u,v,w,h)=>{c.fillStyle=c0;c.fillRect(x+u,y+v,w,h)};
  const mark=(ink,txt,u,v,w,n)=>{
    c.fillStyle=ink;c.font='bold '+n+'px sans-serif';c.fillText(txt,x+u,y+v,w);
  };
  const pick=palette=>palette[Math.floor(rnd()*palette.length)];
  const grain=(n,w,h)=>{
    for(let i=0;i<n;i++)paint(rnd()>.5?'#ffdda522':'#140e132b',rnd()*w,rnd()*h,rnd()*w*.38,.5+rnd());
  };
  const fill=['#7e5a3c','#76614b','#8a6743','#926742','#75634c','#896954'];
  const cards=['#cdc29f','#ac9d80','#a7916f','#a28c71','#796449','#c4af87'];
  const tabs=['#d2b284','#bb573d','#98733c','#51757c','#b39361'];
  const brass='#c29d5e',dark='#292323',ivory='#e2d9bc';
  for(let tile=0;tile<4;tile++){
    const a=(tile%2)*512,b=tile<2?0:512;
    x=a;y=b;
    if(paper){
      paint('#211819',0,0,512,512);
      for(let row=0;row<8;row++)for(let col=0;col<4;col++){
        x=a+col*128;y=b+row*64;
        // Credenza drawers, slack bundles, stacks of folded manifests and
        // bound ledgers give each stretch of filing a different silhouette.
        const kind=rnd();
        if(kind<.46 || row===0){
          paint('#402e22',3,4,122,59);paint(pick(fill),4,6,119,53);
          paint('#b9986a',5,5,118,1);paint('#cca47899',5,6,2,50);
          grain(33,121,59);
          const t=rnd()>.72?12:44;
          paint(dark,t-2,12,45,21);paint(brass,t,12,41,17);
          paint('#4b3223',t+2,14,37,13);paint(pick(cards),t+3,15,35,11);
          mark('#33261f','F'+(tile+3)+' – '+(col+row*4+12),t+5,24,32,9);
          paint('#170c0dbb',47,40,37,10);paint(brass,48,37,35,6);
          paint(ivory,48,37,35,1);paint('#734833',52,40,27,6);
          if(rnd()<.27)paint(pick(tabs),98,11,16,6);
        }else if(kind<.81){
          let u=7;
          while(u<105){
            const w=7+Math.floor(rnd()*10),ht=29+Math.floor(rnd()*21);
            paint('#483930',u-1,59-ht,w,ht);
            paint(pick(cards),u,61-ht,w-2,ht-2);
            paint('#f8e5bc99',u,61-ht,w-2,2);
            paint(pick(tabs),u,47,w-2,6);
            if(rnd()<.69)paint('#30231ccc',u+3,32,1.2,9);
            if(rnd()<.55)paint('#35241a7d',u+1,55,w-2,1);
            u+=w;
          }
        }else if(kind<.96){
          for(let pile=0;pile<2;pile++){
            let v=57;
            const limit=8+rnd()*30;
            while(v>limit){
              const h=2+rnd()*5,u=9+pile*56+4*rnd();
              paint(pick(cards),u,v-h,37+7*rnd(),h);
              paint('#483734',u,v-1,39,1);v-=h;
            }
          }
        }
        paint('#281e1f72',4,2,120,10);paint('#211a1888',4,3,124,3);
        paint('#1a111261',4,1,4,62);paint('#e9cca340',5,61,119,1);
      }
      if(tile!==3){
        x=a+15;y=b+66;
        paint('#150e10a0',-4,-3,205,55);paint('#663326',-1,0,201,50);
        paint('#b4774a',2,3,195,44);paint('#53271c',3,4,193,42);
        mark('#e8cea5',['PERSONNEL','SHIFT CARDS','LEDGERS'][tile],14,36,172,30);
      }
    }else{
      paint('#d4cfc0',0,0,512,512);
      for(let k=0;k<16;k++){
        paint('#7f7a73',k*32,0,9,512);paint('#e9e5df',k*32+10,0,2,512);
        paint('#998d83',k*32+28,0,4,512);
        for(let i=0;i<13;i++)paint('#48373930',k*32+rnd()*23,0,1+4*rnd(),rnd()*227);
      }
      for(const u of [6,490]){
        paint('#554e47',u,0,17,512);paint('#e0c7a5',u+2,1,3,512);
        for(let i=0;i<6;i++)paint('#382c24',u+5,24+i*89,6,5);
      }
      if(tile===1||tile===2)mark('#fcf6ec',['','SILT','NORTH',''][tile],55,278,388,118);
      paint('#151e24',324,60,140,67);mark(ivory,'WSU 4632'+tile+'9',328,88,126,21);
      mark('#b7bdba','G1 / 3620',328,117,119,18);
      for(let i=0;i<36;i++)paint('#2e2e2c86',36+rnd()*442,493-rnd()*46,2+rnd()*11,4+16*rnd());
      for(let i=0;i<7;i++){
        paint('#984e2870',rnd()*500,0,4+rnd()*5,30+rnd()*81);
        paint('#25222699',335,160+i*15,49+rnd()*51,5);
      }
    }
  }
  const map=new T.CanvasTexture(canvas);
  map.name=paper?'Works / filing faces':'Works / freight stamps';
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=2;
  return map;
}
