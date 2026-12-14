// Fieldcraft • original, fixed scenery. Enamel, paper and instrument glass
// share one 512-square print sheet per active place. No fetched assets,
// transparent layers, per-frame paint, gameplay hooks or interaction targets.
const tau = Math.PI * 2;
const stock = {
  relay:     ['WESTERN RELAY', 'LOWER SWITCHBOARD', 'LINE', 'SIGNAL', '#314858', '#cb6235'],
  pumps:     ['PUMP HALL', 'FLOOD LINE', 'FLOW', 'INLET', '#173d45', '#cb652e'],
  kilns:     ['FURNACE ROW', 'HOT SURFACE', 'HEAT', 'THERMAL', '#452925', '#e59939'],
  glass:     ['WINTER HOUSE', 'CROP REGISTER', 'HUMIDITY', 'BOTANY', '#305c54', '#c8a258'],
  freight:   ['COLD FREIGHT', 'KEEP DRY', 'TEMP', 'MANIFEST', '#283440', '#bf593c'],
  turbine:   ['WIND SERVICE', 'TRANSFORMER', 'LOAD', 'POWER', '#343939', '#d79432'],
  reservoir: ['ICE SURVEY', 'WATER LEVEL', 'DEPTH', 'STILLING', '#1a3448', '#ce6332'],
  archive:   ['SHIFT RECORDS', 'RETURNS', 'CLOCK', 'PERSONNEL', '#482d22', '#aa653f'],
  lift:      ['CAGE NINE', 'LOWER LANDING', 'LOAD', 'LIFT LOG', '#282633', '#d7972b'],
  beacon:    ['COAST WATCH', 'LIFE RING', 'WIND', 'WEATHER', '#313749', '#b84630'],
  wash:      ['WASH PLANT', 'ISOLATED', 'HEAT', 'SERVICE', '#203440', '#ad532d']
};
const prints = {
  sector:[3,3,506,116], tag:[3,125,506,109], dial:[2,258,252,252],
  slip:[261,257,121,251], warning:[387,257,122,251], white:[7,241,4,4]
};

function printSheet(T, theme) {
  if(!globalThis.document?.createElement)return null;
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
  const pen=canvas.getContext('2d');if(!pen?.fillText)return null;
  const [title,tag,meter,staff,base,accent]=stock[theme];
  let seed=731;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const ink='#272324',cream='#eadfc0';
  const fill=(c,x,y,w,h)=>{pen.fillStyle=c;pen.fillRect(x,y,w,h)};
  const text=(c,s,x,y,f,w,align='center')=>{
    pen.fillStyle=c;pen.font='bold '+f+'px DejaVu Sans, sans-serif';pen.textAlign=align;
    pen.textBaseline='middle';pen.fillText(s,x,y,w);
  };
  const disc=(c,x,y,r)=>{
    if(pen.arc){
      pen.fillStyle=c;pen.beginPath();pen.arc(x,y,r,0,tau);pen.fill();
    }else fill(c,x-r,y-r,2*r,2*r);
  };
  fill(ink,0,0,512,512);
  // Baked enamel and corrosion. Large lettering is legible from the aisle;
  // order numbers and paper entries only become visible up close.
  for(let i=0;i<2;i++){
    const y=i*121;
    fill(base,0,y,512,120);fill(i?accent:cream,7,y+6,498,107);
    fill(i?cream:base,10,y+9,492,101);
    if(i){
      for(let j=0;j<15;j++)for(let k=0;k<13;k++)
        fill(j%2?accent:ink,27+j*31-k,y+11+k,32,1);
    }else{
      fill(accent,22,y+18,64,84);
      for(let j=0;j<3;j++)fill(cream,32+j*16,y+39-j*8,9,49+j*8);
    }
    text(i?ink:cream,i?tag:title,i?256:289,y+(i?66:64),71,i?441:374);
    for(const x of [17,495])for(const v of [17,102]){
      disc(ink,x,y+v,5);disc('#a29a85',x-1,y+v-1,3);
    }
    for(let j=0;j<1100;j++)fill(rnd()>.4?'#25190c3a':'#eee5c13a',rnd()*512,y+rnd()*117,rnd()*6,.5+rnd()*1.6);
    for(let k=0;k<28;k++)fill('#3825121c',rnd()*511,y+11,.7+rnd()*4,8+rnd()*64);
  }
  // A real round face, not a little screen. Index marks, red sector,
  // cast rim, overpainted pointer and a dim reflection in the glass.
  const clock=theme==='archive',x=128,y=384;
  disc('#171b1d',x,y,128);disc('#8e7759',x,y-1,122);disc('#372f25',x,y+1,116);
  disc('#857a61',x,y,111);disc('#c3b395',x,y+3,108);disc(cream,x,y+4,103);
  const hand=(a,r0,r1,r,c)=>{
    for(let k=r0;k<=r1;k+=Math.max(1,r))disc(c,x+Math.sin(a)*k,y-Math.cos(a)*k,r);
  };
  for(let i=0;i<60;i++){
    if(!clock&&i>21&&i<39)continue;
    const a=tau*i/60;
    hand(a,i%5?93:84,99,i%5?1.4:2.6,(!clock&&i>13&&i<23)?'#ba462f':ink);
    if(i%5===0)text(ink,String(clock?(i/5||12):((i+20)%60)/5),x+Math.sin(a)*71,y-Math.cos(a)*71,clock?22:17,29);
  }
  if(!clock)text(ink,meter,x,y+49,19,117);
  else hand(-1.12,0,56,7,ink);
  hand(clock?.61:.91,-17,88,clock?5:3.8,clock?ink:'#952916');disc(ink,x,y,8);
  for(let i=0;i<4;i++)disc('#ffffff11',x+22,y-44,40-i*6);
  // Shift card and inspection tag on different stocks; no external font.
  for(let i=0;i<2;i++){
    const a=i?386:260;
    fill(i?'#ba955a':'#ccc19e',a,256,124,254);
    fill(i?accent:base,a+5,264,114,29);
    text('#fff6da',i?'INSPECT':staff,a+62,279,20,101);
    text(ink,i?'C / 41':'S – 164',a+62,317,29,101);
    for(let k=0;k<15;k++){
      fill('#675b4e91',a+7,337+k*10,108,1);
      fill('#282526a3',a+10,340+k*10,12+rnd()*33,3);
      fill('#28252691',a+59,340+k*10,7+rnd()*36,3);
    }
    fill('#624c3964',a+52,333,1,146);
    fill('#a52e228d',a+32,426,76,32);
    text('#f4d4ab',i?'HOLD':'FILED',a+70,443,15,60);
    for(let k=0;k<245;k++)fill('#42301d24',a+3+rnd()*110,257+rnd()*242,3+rnd()*6,1);
  }
  fill('#ffffff',0,239,24,15);
  const map=new T.CanvasTexture(canvas);map.name='Fieldcraft / '+theme;
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=2;
  return map;
}

// All field-note surfaces are in local façade coordinates: +D faces the aisle.
// The same basis is used for both enamel and solid support hardware. This
// prevents mirrored print at east/west joins and keeps backing plates aligned.
function fieldNotes(T,root,theme) {
  const vertex=[],uv=[],rgb=[],index=[],tint=new T.Color();
  const atlas=printSheet(T,theme);
  function mount(x,y,z,dx,dz){
    const put=(u,v,d,a,b,c,shade)=>{
      vertex.push(x+u*dz+dx*d,y+v,z-u*dx+dz*d);
      uv.push(a/512,1-b/512);
      tint.setHex(c).multiplyScalar(shade);rgb.push(tint.r,tint.g,tint.b);
    };
    function print(key,u,v,d,w,h,shade=1,angle=0,pigment=0xffffff){
      const i=vertex.length/3,[a,b,sw,sh]=prints[key],c=Math.cos(angle),s=Math.sin(angle);
      for(const [p,q] of [[0,0],[1,0],[1,1],[0,1]]){
        const U=(p-.5)*w,V=(q-.5)*h;
        put(u+c*U-s*V,v+c*V+s*U,d,a+sw*p,b+sh*(1-q),atlas?pigment:0x80725d,shade*(q?.99:.71));
      }
      index.push(i,i+1,i+2,i,i+2,i+3);
    }
    function ring(u,v,d,r,inside,color,n=24,finish=null){
      const i=vertex.length/3;
      for(let j=0;j<n;j++){
        const a=tau*j/n,b=tau*(j+1)/n,col=finish?.(j,n)||color;
        const k=i+j*4;
        for(const [angle,R] of [[a,r],[b,r],[b,inside],[a,inside]]){
          const strength=(R===r?.87:.73)+.24*Math.sin(angle+.52);
          put(u+R*Math.cos(angle),v+R*Math.sin(angle),d,9,243,col,strength);
        }
        index.push(k,k+1,k+2,k,k+2,k+3);
      }
    }
    function dial(u,v,d,r,shade){
      const [a,b,w,h]=prints.dial;
      const i=vertex.length/3,n=28;
      put(u,v,d,a+w*.5,b+h*.5,atlas?0xffffff:0xb0a281,shade);
      for(let j=0;j<n;j++){
        const theta=j*tau/n,c=Math.cos(theta),s=Math.sin(theta);
        put(u+r*c,v+r*s,d,a+w*(1+c)*.5,b+h*(1-s)*.5,atlas?0xffffff:0xb0a281,shade*(.8+.17*s));
        index.push(i,i+j+1,i+(j+1)%n+1);
      }
    }
    return {print,ring,dial};
  }
  function build(){
    if(!index.length){atlas?.dispose();return}
    const geo=new T.BufferGeometry();
    geo.setIndex(index);
    for(const [key,data,stride] of [['position',vertex,3],['uv',uv,2],['color',rgb,3]])
      geo.setAttribute(key,new T.Float32BufferAttribute(data,stride));
    const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({map:atlas,vertexColors:true,toneMapped:false}));
    mesh.name='Works / field notes';root.add(mesh);
    return mesh;
  }
  return {mount,build};
}

// Mark bays on three approach axes and one actual wall beside each station.
// No guessed points, routing changes, billboards facing the player, or RNG.
export function fieldBays(rows) {
  const bays=new Map();
  const key=(r,c,dx,dz)=>[r,c,dx,dz].join('/');
  const bearing=[[0,1],[-1,0],[1,0],[0,-1]];
  for(const target of 'S123X'){
    const r=rows.findIndex(line=>line.includes(target));if(r<0)continue;
    const c=rows[r].indexOf(target), candidates=[];
    for(const [dx,dz] of bearing){
      if(target==='S'&&dz<0)continue;
      let n=1;
      while(rows[r+n*dz]?.[c-n*dx] && rows[r+n*dz][c-n*dx]!=='#')n++;
      if(rows[r+n*dz]?.[c-n*dx]!=='#')continue;
      candidates.push({dist:n,id:key(r+n*dz,c-n*dx,dx,dz),dx,dz});
    }
    if(target!=='S')candidates.sort((a,b)=>a.dist-b.dist);
    for(const a of candidates){
      if(bays.has(a.id))continue;
      bays.set(a.id,{target,hero:target==='S',north:a.dz===1});
      if(target!=='S')break;
    }
  }
  return {at:(r,c,dx,dz)=>bays.get(key(r,c,dx,dz)),count:bays.size};
}

export function sectorFittings(T,root,theme,part,rows) {
  const notes=fieldNotes(T,root,theme),bays=fieldBays(rows);
  const dark=0x20282c,zinc=0x879397,bronze=0xbb8350,clay=0xa64d2d,white=0xe4ddd1;
  function fit(bay,x,z,dx,dz,h){
    const X=x+1.7*dx,Z=z+1.7*dz,yaw=Math.atan2(dx,dz);
    const {hero,north}=bay;
    const {print,dial,ring}=notes.mount(X,0,Z,dx,dz);
    const box=(c,u,v,d,w,a,t=.045,roll=0,kind='beam')=>
      part(kind,c,X+u*dz+dx*d,v,Z-u*dx+dz*d,w,a,t,yaw,roll);
    const line=(c,u1,v1,u2,v2,d,w,t)=>box(c,(u1+u2)/2,(v1+v2)/2,d,Math.hypot(u2-u1,v2-v1),w,t,Math.atan2(v2-v1,u2-u1));
    const light=(u,v,d,w,a,c)=>box(c,u,v,d,w,a,.016,0,'light');
    const board=(key,u,v,w,a,d=.137,shade=.84)=>{
      box(dark,u,v,d-.042,w+.07,a+.072,.08);
      print(key,u,v,d,w,a,shade);
    };
    const note=(u,v,tilt,size=.49,d=.152,key='slip')=>{
      box(0x463527,u,v,d-.025,size*.55,size*1.06,.044,tilt);
      print(key,u,v,d,size*.49,size,.86,tilt);
      box(0xb7a884,u-Math.sin(tilt)*size*.45,v+size*.45,d+.008,.10,.037,.016,tilt);
    };
    const tube=(u,v,w,a,d=.095,c=zinc)=>box(c,u,v,d,w,a,.086);
    const supports=(w,a,c=dark)=>{
      for(const u of [-w,w]){
        box(c,u,(a-.14)*.5,.016,.107,a+.14,.124);
        box(zinc,u,h,.047,.154,.178,.142);
      }
    };
    if(!hero){
      // Local inspection furniture near work sites, not extra objectives.
      // Preserve the rest of the wall's silhouette and foot clearance.
      const high=Math.max(1.54,Math.min(2.13,h-.41));
      const u=bay.target==='1'||bay.target==='X'?-.57:.57;
      box(dark,u,(high-.07)/2,.014,1.34,high+.18,.087);
      box(theme==='archive'?0x75462a:0x536269,u,high*.5,.074,1.21,high-.06,.059);
      box(zinc,u,high+.064,.075,1.45,.058,.23);
      if(bay.target==='1'||bay.target==='3'){
        board('tag',u,high-.25,1.03,.24);
        note(u-.21,high-.81,-.061,.58);
        note(u+.17,high-.75,.083,.51,.166,'warning');
      }else{
        dial(u-.2,high-.44,.146,.242,.85);
        for(let j=0;j<5;j++)box(dark,u+.29,high-.31-j*.079,.123,.31,.044,.037);
        note(u+.03,high-1.01,-.064,.48);
      }
      return;
    }
    switch(theme){
      case 'relay':{
        supports(1.27,2.36,0x704332);
        box(0x43565b,0,1.11,.032,2.41,2.14,.095);
        board('sector',0,1.85,2.18,.49,.133,.92);
        for(const dir of [-1,1]){
          const u=dir*.54;
          box(dark,u,.93,.084,.93,1.13,.063);
          for(let k=0;k<4;k++){
            box(0x67787f,u,1.35-.17*k,.146,.86,.127,.047);
            for(const off of [-.33,-.22,.26])box(dark,u+off,1.35-.17*k,.177,.06,.044,.041);
            light(u+.34,1.35-.17*k,.189,.044,.032,k%3?0xffad47:0xb3d5ce);
          }
          ring(u,.59,.151,.19,.142,0x12191f);
          ring(u,.59,.159,.148,.126,clay);
        }
        box(white,0,2.183,.024,2.85,.107,.29);
        for(const u of [-1.08,1.08])
          line(dark,u,2.23,u*.61,2.70,-.13,.058,.07);
        box(0x48575d,0,2.73,-.13,1.44,.098,.11);
        for(let k=0;k<7;k++)box(k===2?clay:0x8b9695,-.63+.21*k,2.73,-.13,.034,.038,1.35-.1*k);
        break;
      }
      case 'pumps':{
        box(0x172b32,0,1.53,.02,3.19,3.43,.088);
        for(let j=0;j<5;j++){
          const u=-1.32+j*.66;
          tube(u,1.48,.215,3.08,.07,j%2?0x55828a:0x954a2b);
          for(const v of [.31,1.11,2.57])box(zinc,u,v,.139,.29,.095,.065);
        }
        for(const u of [-1.25,0,1.25]){
          box(dark,u,1.78,.126,.73,.76,.082);
          dial(u,1.78,.174,.328,.95);
        }
        board('sector',0,2.65,2.21,.51,.18,.93);
        box(0x33545c,0,3.04,.073,3.27,.172,.27);
        light(0,2.984,.212,2.94,.074,0x86e2e5);
        ring(0,.878,.18,.418,.353,0xdb5129);
        for(const a of [0,1.047,2.094])box(0xad4528,0,.878,.199,.714,.041,.028,a);
        ring(0,.878,.217,.104,.01,0xb79a72,12);
        note(.65,1.16,.108,.52,.20,'warning');
        break;
      }
      case 'kilns':{
        // A curved ochre firebrick arch frames the exposed firebed. The
        // original animated hearth stays behind the individual voussoirs.
        box(0x251d1b,0,1.27,.032,3.24,2.67,.09);
        light(0,1.17,.104,2.13,1.42,0xff861c);
        for(const dir of [-1,1]){
          box(0x7e3f2c,dir*1.21,.78,.101,.27,1.66,.17);
          for(let j=0;j<4;j++)box(0xb9a07f,dir*1.21,.24+j*.4,.188,.28,.034,.055);
        }
        for(let i=0;i<15;i++){
          const a=(i+.5)*Math.PI/15;
          box([0xb6603e,0x713c2f,0x894a34][i%3],1.215*Math.cos(a),1.55+1.215*Math.sin(a),.118,.29,.241,.171,a);
        }
        for(let k=-3;k<=3;k++)box(dark,k*.293,1.16,.162,.059,1.6,.067);
        box(dark,0,.493,.178,2.31,.104,.075);
        board('tag',0,2.156,1.29,.29,.218,.94);
        box(dark,0,3.13,.064,3.31,.12,.265);
        dial(-1.32,2.66,.194,.225,.79);
        break;
      }
      case 'glass':{
        // Belt guards, flared six-blade circulation fan and overhead hooks.
        supports(1.24,3.48,0x345144);
        box(0x476f5f,0,2.067,.022,2.45,2.57,.109);
        box(0x182e2c,0,2.067,.089,2.10,2.10,.049);
        ring(0,2.067,.137,1.037,.941,0x87a198,32);
        for(let k=0;k<6;k++){
          const a=k*tau/6+.27;
          box(0x85978a,Math.cos(a)*.521,2.067+Math.sin(a)*.521,.14,.73,.231,.046,a+.28);
        }
        ring(0,2.067,.169,.22,.035,0x41645c,20);
        for(let j=-4;j<=4;j++){
          const end=Math.sqrt(.941*.941-j*j*.039);
          box(0x293a35,j*.197,2.067,.19,.025,end*2,.032);
          box(0x354c40,0,2.067+j*.197,.198,end*2,.021,.023);
        }
        box(0x6f867a,0,3.29,.065,2.82,.13,.24);
        board('sector',0,.78,1.92,.46,.192,.91);
        for(const u of [-.81,.81])line(0x424f45,u,3.36,u*1.47,4.15,.025,.074,.085);
        break;
      }
      case 'freight':{
        box(0x683831,0,1.27,.01,3.27,2.52,.093);
        for(const dir of [-1,1]){
          box(0x943d2a,dir*.799,1.27,.049,1.51,2.32,.063);
          for(let j=0;j<5;j++)box(0x662f24,dir*.808,.43+j*.427,.087,1.42,.22,.027);
          for(const u of [dir*1.42,dir*.156]){
            tube(u,1.29,.046,2.45,.119,0xb9aea0);
            for(const y of [.256,1.235,2.254])box(dark,u,y,.161,.183,.108,.067);
            box(0xcbba94,u-dir*.108,.92,.171,.28,.052,.043);
          }
          for(const y of [.137,2.48])box(zinc,dir*1.55,y,.11,.209,.161,.17);
        }
        board('tag',-.769,1.84,.98,.28,.159,.91);
        note(.716,1.585,-.043,.691,.175);
        note(.98,1.274,.094,.512,.196,'warning');
        for(let i=0;i<5;i++)box(0xc5af80,-1.052,.963-.073*i,.116,.39-.05*(i%3),.041,.022);
        box(0x764631,0,2.58,.06,3.36,.085,.187);
        board('sector',.04,2.34,1.98,.455,.212,.78);
        break;
      }
      case 'turbine':{
        // The transformer enclosure lives entirely on the retaining sill.
        supports(1.39,1.86,0x6e604b);
        box(0x4c5e5c,0,.83,-.021,2.78,1.77,.196);
        for(const dir of [-1,1]){
          const x=dir*.814;
          box(dark,x,.829,.094,.836,1.353,.061);
          for(let i=-3;i<=3;i++)box(0x819395,x+i*.105,.82,.138,.041,1.19,.11);
          box(0x332c29,x,2.022,-.086,.116,.74,.132);
          for(let i=0;i<5;i++)box(i===4?bronze:0x69422b,x,1.78+i*.121,-.086,.286,.069,.283);
        }
        box(0x75857d,0,1.716,-.075,2.99,.13,.49);
        dial(0,1.17,.171,.248,.84);
        note(-.031,.54,.083,.48,.133,'warning');
        board('tag',0,1.67,1.68,.369,.209);
        break;
      }
      case 'reservoir':{
        supports(1.34,2.62,0x93512b);
        box(dark,0,1.86,.049,2.66,.65,.083);
        board('sector',0,1.884,2.52,.55,.138,.76);
        for(const dir of [-1,1]){
          tube(dir*.882,.847,.218,1.64,.068,0xe3d697);
          for(let k=0;k<11;k++)box(k%5?dark:clay,dir*.855,.17+k*.131,.135,k%5?.132:.22,.026,.033);
          light(dir*1.34,2.59,.095,.097,.307,0xffbc64);
          for(let k=0;k<4;k++)box(0x9bbbd4,dir*(.91+.132*k),1.45-.034*k,.083,.043,.27+.088*k,.055);
        }
        box(0x385063,0,1.037,.036,1.15,.86,.132);
        dial(-.141,1.023,.131,.325,.75);
        note(.33,1.03,.067,.46,.143,'warning');
        box(white,0,2.24,.055,2.94,.122,.29);
        break;
      }
      case 'archive':{
        // Roller ladder, brass rail, a shelf of returns and overlapping
        // curled staff notes. The blackened lower rail meets the aisle.
        box(0x472919,0,3.64,.066,3.36,.218,.13);
        box(bronze,0,3.625,.143,3.36,.061,.054);
        for(const u of [-1.24,-.55]){
          box(0xb58454,u,1.79,.135,.1,3.58,.078);
          // Baked brass highlights from the aisle lamp stay legible at the
          // entry; keep the wooden core and back edge in shadow.
          print('white',u-.016,1.87,.176,.048,3.41,.74,0,0xe2aa6d);
          ring(u,3.63,.19,.104,.043,0xbe9760,12);
          box(dark,u,.071,.146,.136,.142,.083);
        }
        for(let i=0;i<11;i++){
          const v=.26+i*.306;
          box(0x91703e,-.895,v,.139,.635,.063,.099);
          print('white',-.895,v+.014,.19,.594,.032,.48+.039*i,0,0xe8be84);
        }
        box(0x38251d,.587,1.616,.066,1.774,1.45,.086);
        box(0x725038,.587,1.615,.114,1.657,1.33,.031);
        board('tag',.586,2.08,1.382,.324,.171,.98);
        note(.095,1.418,-.097,.738,.158);
        note(.561,1.476,.114,.81,.165,'warning');
        note(1.04,1.327,-.169,.698,.169);
        box(0x4b3424,.58,.916,.071,1.933,.105,.26);
        box(bronze,.58,.926,.2,1.939,.043,.023);
        if(north){
          ring(.59,2.948,.121,.59,.523,0xc09760);
          dial(.59,2.948,.129,.532,1.12);
        }
        break;
      }
      case 'lift':{
        box(dark,0,1.476,.033,3.22,3.08,.109);
        for(let j=-5;j<=5;j++)box(j%3?0x777066:0x9c6731,j*.219,1.36,.11,.073,2.56,.092);
        for(const dir of [-1,1])line(0x7c614a,dir*1.17,.21,-dir*1.17,2.48,.139,.09,.06);
        box(0x9c682f,-1.324,1.42,.104,.438,1.254,.119);
        for(let j=0;j<3;j++)ring(-1.324,1.10+j*.31,.172,.107,.026,j===1?0xfac575:0x3c464b,16);
        note(.748,1.096,-.008,.629,.19,'warning');
        board('sector',0,2.83,2.47,.54,.186,.96);
        light(0,3.196,.15,2.785,.047,0xffc063);
        box(0x535354,0,3.273,.056,3.34,.116,.322);
        break;
      }
      case 'beacon':{
        supports(1.19,2.044,0x684733);
        for(let i=-3;i<=3;i++)box(i%2?0x714832:0x79533e,i*.317,1.07,.036,.311,1.812,.082);
        board('tag',0,1.793,1.87,.392,.151,.85);
        ring(-.268,.934,.121,.664,.482,0x382822,32);
        ring(-.268,.964,.157,.624,.403,0xce4526,32,j=>j%8<2?0xe4d8b9:null);
        ring(-.268,.964,.183,.576,.549,0xd78646,32,j=>j%8<2?0xe7d6af:null);
        ring(-.268,.964,.145,.692,.667,0xb9926a,32);
        note(.704,.814,-.064,.521,.136);
        dial(.699,1.292,.131,.209,.87);
        box(white,0,2.072,.032,2.61,.101,.243);
        break;
      }
    }
  }
  return {at:bays.at,fit,build:notes.build};
}
