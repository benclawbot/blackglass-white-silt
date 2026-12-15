// Cage Nine / static stage scenery. The rim, open web, and hub are one
// quarter of a cast silhouette; repeated in the existing opaque drum batch.
// Keep the back relief modelled so the return journey is not a flat decal.
const quarter=Math.PI/2;
export function wheelQuarter(T){
  const xyz=[],rgb=[],index=[];
  const colour=new T.Color();
  function vertex(r,y,a,ink,shade=1){
    const i=xyz.length/3;
    xyz.push(r*Math.cos(a),y,r*Math.sin(a));
    colour.setHex(ink).multiplyScalar(1.72*shade);
    rgb.push(colour.r,colour.g,colour.b);
    return i;
  }
  const quad=(a,b,c,d)=>index.push(a,b,c,a,c,d);
  function band(r,u,s,v,ink,tint=ink){
    const first=xyz.length/3;
    for(let i=0;i<=4;i++){
      const shade=[.96,.84,1.07,.90,.96][i],a=quarter*i/4;
      const p=vertex(r,u,a,ink,shade);
      vertex(s,v,a,tint,shade);
      if(p!==first)quad(p-2,p,p+1,p-1);
    }
  }
  const oxide=0xbe672c,iron=0x2c3643,amber=0xf5b762,lip=0x9ba5ae;
  band(.598,-.126,.598,.126,iron,0x653722);
  band(.598,.126,.755,.19,oxide,amber);
  band(.755,.19,.856,.158,lip,0xc7c4af);
  band(.856,.158,.856,-.158,0x202733,iron);
  band(.856,-.158,.755,-.19,0x9babae,lip);
  band(.755,-.19,.598,-.126,amber,oxide);
  // The openings between the spokes are negative space, not alpha.
  for(const a of [quarter*.25,quarter*.75]){
    const start=xyz.length/3;
    for(const [r,k] of [[.168,.25],[.619,.103]]){
      vertex(r,.075,a-k,oxide);vertex(r,.075,a+k,amber);
      vertex(r,-.075,a+k,0x814523);vertex(r,-.075,a-k,oxide);
    }
    for(let i=0;i<4;i++){
      const j=start+i,k=start+(i+1)%4;
      quad(j,k,k+4,j+4);
    }
  }
  band(.211,.19,.211,-.19,0x674637,iron);
  for(const side of [-1,1]){
    if(side>0)band(.098,.271,.211,.19,0xe3c696,iron);
    else band(.211,-.19,.098,-.271,iron,0xe3c696);
    const cap=vertex(0,.271*side,0,lip);
    for(let i=0;i<=4;i++){
      const p=vertex(.098,.271*side,i*quarter/4,0xb99053);
      if(i)index.push(cap,side>0?p:p-1,side>0?p-1:p);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.setIndex(index);g.computeVertexNormals();
  return g;
}

export function liftArtwork(part,cells){
  const iron=0x25313f,brass=0xcf7d31,silver=0xcad1d6,wire=0x141c28;
  // Decorative wheels are confined to the existing lit runs over open
  // cells. Retain the original light strips beyond and along either wall.
  for(let k=-3;k<=3;k++)for(let j=-4;j<=0;j++){
    const x=-13.6+k*13.6,z=6+j*13.6;
    const visible=cells.some(c=>Math.abs(c.x-x)<.01&&Math.abs(c.z-z)<.01);
    part('light',0xffb540,x,3.37,z,.09,.093,2.6);
    if(!visible){
      part('beam',brass,x,5.1,z,.31,.42,4.31);
      for(const d of [-1,1])part('beam',iron,x,4.07,z+d*1.18,.084,1.42,.08);
      continue;
    }
    for(let i=0;i<4;i++)
      part('drum',0xffffff,x,4.45,z,1,1,1,0,-quarter,0,i*quarter);
    part('beam',brass,x,5.47,z,.39,.23,4.31);
    part('beam',iron,x-.236,4.94,z,.12,1.01,.237);
    part('beam',iron,x,3.473,z,.26,.125,2.72);
    for(const d of [-1,1]){
      part('beam',wire,x,4.00,z+d*.858,.063,.994,.062);
      part('beam',silver,x,3.61,z+d*.858,.097,.213,.105);
      part('beam',wire,x,4.463,z+d*1.226,.06,1.96,.067);
    }
  }

  // All carriage footprints, ceiling attachment points and lowest lamps
  // follow the previous scene dressing. The interactive gates are separate.
  for(const {row,col,x,z} of cells)if(row%4===2&&col%4===2){
    const beam=(shade,u,y,v,a,b,d,roll=0,pitch=0)=>
      part('beam',shade,x+u,y,z+v,a,b,d,0,roll,pitch);
    for(const sign of [-1,1]){
      for(const end of [-1,1]){
        beam(wire,sign*.81,11.42,end*.47,.068,7.04,.068);
        beam(iron,sign*.985,6.31,end*.996,.143,3.24,.145);
      }
      beam(silver,sign*.79,8.053,0,.217,.277,1.33);
      beam(brass,0,5.37,sign*1.015,2.10,1.19,.135);
      // Low-value reflectors pick up the existing amber strip in shadow;
      // reuse the unlit strip batch rather than a transparent decal quad.
      part('light',0x302b2c,x,5.43,z+sign*1.096,1.51,.35,.026);
      for(const off of [-.19,0,.19])
        part('light',0xc99348,x+off,5.43,z+sign*1.118,.102,.32,.018,0,-sign*.48);
      beam(iron,0,5.978,sign*1.015,2.18,.109,.19);
      beam(silver,0,6.89,sign*1.036,2.53,.093,.094,sign*.733);
      beam(brass,sign*1.001,5.34,0,.113,1.20,1.92);
      beam(iron,sign*1.001,6.91,0,.10,.098,2.61,0,sign*.728);

    }
    beam(iron,0,4.69,0,2.21,.19,2.24);
    beam(brass,0,7.91,0,2.21,.19,2.24);
    beam(iron,0,7.763,0,2.17,.145,2.17);
    part('light',0xffaa42,x,4.52,z,1.6,.12,.11);
  }
}
