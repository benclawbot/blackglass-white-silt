// Flood Mark / overhead scenery, drawn in the existing opaque Works batches.
// The unit cylinder's long axis is local Y even after rotating the instance.
// Keep that convention in one place: swapping diameter and length here
// turns a distant ceiling pipe into a room-sized vertical disc.
const turn=Math.PI/2;
export function pumpOverhead(part,cells){
  const steel=0x24313c,steelBlue=0x447b95,cyan=0x66bdcf;
  const across=(ink,x,y,z,long,diameter)=>
    part('drum',ink,x,y,z,diameter,long,diameter,0,turn);
  const along=(ink,x,y,z,long,diameter)=>
    part('drum',ink,x,y,z,diameter,long,diameter,0,0,turn);

  // Every other occupied row is a paired band. Bury its ends in the
  // bordering wall rather than running through empty sky outside the map.
  const rows=new Map();
  for(const {row,x,z} of cells)if(row%2===0){
    const run=rows.get(row)||{lo:x,hi:x,z};
    run.lo=Math.min(run.lo,x);run.hi=Math.max(run.hi,x);
    rows.set(row,run);
  }
  for(const {lo,hi,z} of rows.values()){
    const middle=(hi+lo)*.5,length=hi-lo+4.4;
    for(const side of [-1,1])
      across(side>0?steelBlue:cyan,middle,4.91,z+side*.38,length,.32);
  }
  // Half-hidden in the upper shade, the interrupted cross-ties make the
  // long lines read as hung from the roof rather than floating in space.
  for(const {x,z,row,col} of cells)if(row>2&&row%2===0&&col%4===0){
    part('beam',0xc68f5d,x,4.726,z,.19,.092,1.42);
    for(const side of [-1,1])
      part('beam',0x779ca6,x,5.401,z+side*.61,.099,1.425,.093);
  }
  for(const x of [6.8,13.6,-6.8]){
    for(const side of [-1,1]){
      const z=6+side*.38;
      // Soft blue enamel against copper and pale worn collar edges.
      across(0x274650,x,4.91,z,.61,.438);
      across(0xa45d33,x,4.91,z,.212,.561);
      for(const off of [-.217,.217])
        across(0xb4c9c8,x+off,4.91,z,.113,.48);
      part('beam',0x7b979d,x,5.578,z,.118,1.10,.107);
      const end=6+1.94*side;
      part('beam',steel,x,4.54,end,.084,2.49,.085);
      part('beam',0x899da1,x,5.48,end,.14,.16,.17);
      part('beam',0x738785,x,3.49,end,.21,.38,.16);
      part('drum',0xe97824,x,4.21,6+1.52*side,.26,1.29,.26);
      along(0xda7128,x,4.81,6+.95*side,1.22,.27);
      for(const y of [3.69,4.74])
        part('drum',0xab5c34,x,y,6+1.52*side,.37,.27,.37);
    }
    along(0xe37825,x,3.62,6,3.12,.28);
    part('beam',0x304c57,x,3.4,6,.37,.145,4.2);
    part('beam',0xc2d6d2,x,3.295,6,.26,.066,2.9);
    part('light',0xffce84,x,3.237,6,.17,.063,2.68);
    for(const side of [-1,1])along(0x809799,x,3.615,6+.59*side,.151,.36);
  }
}
