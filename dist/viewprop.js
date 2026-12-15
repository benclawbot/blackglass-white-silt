// White Silt — original game-only foreground sculpt and winter work gloves.
// The entire sculpt is baked to one indexed mesh at load time. No imported
// models, font, images or extra requests; the contact shading travels with it.
export function makeViewProp(T, viewScene) {
  const root=new T.Group(), xyz=[], colors=[], surface=[], triangles=[];
  // Four art channels in one draw. Each byte distinguishes the stationary
  // shell, near sleeve, far sleeve and removable fictional energy tile.
  const bands=[];
  let bandID=0;
  const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), tau=Math.PI*2;
  const {sin,cos,abs,max,min,PI}=Math;
  const stock=(hex,rough,metal=0,fibre=0,glow=0)=>[new T.Color(hex),rough,metal,fibre,glow];
  const shell=stock(0x394147,.50,.43), cold=stock(0x67747a,.44,.64), lip=stock(0x939690,.36,.65),
    black=stock(0x12191d,.81), gasket=stock(0x202629,.76), graphite=stock(0x2a3239,.41,.49),
    leather=stock(0x635a4a,.77,0,.35), hide=stock(0x514b41,.81,0,.57), suede=stock(0x48453d,.80,0,.50),
    cloth=stock(0x424a4a,.94,0,1), seam=stock(0x3f4442,.88,0,.76), thread=stock(0x867b63,.89,0,.61),
    strap=stock(0x222c30,.84,0,1), neoprene=stock(0x272f31,.85,0,.53), palm=stock(0x3a3d39,.84,0,.42);
  let transform=null;
  function local(x,y,z,rx,ry,rz,body) {
    const previous=transform;
    const mat=new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz)).setPosition(x,y,z);
    transform=previous?mat.premultiply(previous):mat;
    body(); transform=previous;
  }
  function taper(p) {
    // Camera-space art only. Keep the glove, frame and pane in the same
    // shaped space so changes to the silhouette never open seams.
    const u=max(0,min(1,(p.z+340)/520)), near=u*u*(3-2*u);
    p.x*=.86-.18*near;
    // Pinch the backplate away from the arch, not the arch itself. A
    // smooth change in section keeps the bevels and paint on the same skin.
    const v=max(0,min(1,(p.z+83)/90)),neck=v*v*(3-2*v);
    if(!bandID)p.x*=1-.30*neck;
    if(bandID===2&&p.x<0)p.x*=1-.15*neck;
    p.y=8+(p.y-8)*(.99-.10*near);
    return p;
  }
  function point(p,mat,occlusion=1,edge=0) {
    if(transform)p.applyMatrix4(transform);
    taper(p);
    xyz.push(p.x,p.y,p.z);bands.push(bandID);
    const [c,r,m,f,g]=mat;
    colors.push(c.r*occlusion,c.g*occlusion,c.b*occlusion,edge);
    surface.push(r,m,f,g);
    return xyz.length/3-1;
  }
  function join(a,b,closed=true) {
    for(let i=0;i<a.length-(closed?0:1);i++){
      const j=(i+1)%a.length;
      triangles.push(a[i],a[j],b[j], a[i],b[j],b[i]);
    }
  }
  function cap(row,back) {
    for(let i=1;i<row.length-1;i++) {
      if(back)triangles.push(row[0],row[i],row[i+1]);
      else triangles.push(row[0],row[i+1],row[i]);
    }
  }
  // Variable-section castings: each row is z, width, height, corner radius,
  // centre y, baked ambient visibility, centre x. End faces have hard normals.
  function casing(mat,rows,segments=3,closed=true){
    let prev;
    for(let r=0;r<rows.length;r++){
      const [z,w,h,rad,y=0,ao=1,x=0]=rows[r],ds=min(rad,w*.495,h*.495),ring=[];
      for(let k=0;k<4;k++){
        const cx=x+([0,3].includes(k)?1:-1)*(w/2-ds),cy=y+(k<2?1:-1)*(h/2-ds);
        for(let j=0;j<=segments;j++){
          const a=(k+j/segments)*PI*.5;
          ring.push(V(cx+ds*cos(a),cy+ds*sin(a),z));
        }
      }
      const row=ring.map((p,i)=>{
        const rounded=sin(PI*(i%(segments+1))/segments);
        return point(p.clone(),mat,ao,.67*rounded+(r===0||r===rows.length-1?.28:0)+(ao>1?.14:0));
      });
      if(prev)join(prev,row);
      if(closed&&(r===0||r===rows.length-1))cap(ring.map(p=>point(p,mat,ao*.87)),!!r);
      prev=row;
    }
  }
  function tile(mat,x,y,z,w,h,d,r=1,b=.5,seg=2) {
    b=min(b,d*.48,w*.23,h*.23);
    casing(mat,[[z-d/2,w-2*b,h-2*b,r-b*.45,y,.74,x],
      [z-d/2+b,w,h,r,y,.98,x],[z+d/2-b,w,h,r,y,.99,x],
      [z+d/2,w-2*b,h-2*b,r-b*.45,y,1.13,x]],seg);
  }
  // Sewn sections follow a three dimensional path; the moving frame prevents
  // creases and seam tracks from twisting as the thumb curves round the tool.
  function loft(mat,sections,steps=14,modify=null,axis=V(0,1,0)){
    const centers=sections.map(a=>V(...a));
    let prev,left;
    const coords=[];
    for(let i=0;i<sections.length;i++){
      const delta=centers[min(i+1,sections.length-1)].clone().sub(centers[max(0,i-1)]).normalize();
      if(!left)left=axis.clone().cross(delta).normalize();
      const up=delta.clone().cross(left).normalize();left=up.clone().cross(delta).normalize();
      const [,,,rx,ry=rx,vis=1]=sections[i],row=[],pts=[];
      for(let j=0;j<steps;j++){
        const a=j*tau/steps;
        const [dx=1,dy=1,dz=0,shade=1]=modify?modify(i,a):[];
        const p=centers[i].clone().addScaledVector(left,rx*dx*cos(a)).addScaledVector(up,ry*dy*sin(a)).addScaledVector(delta,dz);
        pts.push(p);row.push(point(p.clone(),mat,shade*vis));
      }
      if(prev)join(prev,row);
      if(i===0||i===sections.length-1)cap(row,!!i);
      prev=row;coords.push(pts);
    }
    return coords;
  }
  function cord(mat,r,pts,steps=6){
    const [x,y,z]=pts[0],d=V(...pts[1]).sub(V(x,y,z)).normalize();
    loft(mat,pts.map(p=>[...p,r]),steps,null,abs(d.y)<.87?V(0,1,0):V(1));
  }
  // Thread is narrower than a pixel. Flat woven strips retain the stitch
  // breaks without extruding a capped solid for every dash.
  function stitchStrip(a,b,r){
    const side=b.clone().sub(a).cross(V(-.28,.67,.84)).normalize().multiplyScalar(r);
    const ids=[a.clone().sub(side),a.clone().add(side),b.clone().add(side),b.clone().sub(side)]
      .map(p=>point(p,thread,.78));
    cap(ids,true);
  }
  function seamRun(line,diameter=.8,space=5){
    const curve=new T.CatmullRomCurve3(line);
    const count=max(1,Math.round(curve.getLength()/space));
    for(let j=0;j<count;j++){
      const a=curve.getPointAt((j+.08)/count),b=curve.getPointAt((j+.68)/count);
      stitchStrip(a,b,diameter);
    }
  }

  // Camera-only silhouette. Make one staggered contour wrap both shoulders
  // instead of stacking parts through each other; tint each chamfer separately.
  const basalt=stock(0x25292a,.59,.32), shellPaint=stock(0x353a3b,.52,.39),
    trim=stock(0x4f5453,.42,.57), soot=stock(0x0e1215,.77,.08),
    wash=stock(0x1a1f20,.57,.29), washed=stock(0x565750,.61,.28),
    mark=stock(0xb7b09f,.7,.11), oxide=stock(0xb16b32,.66,.08);
  function skin(mat,rows) {
    let prev;
    for(const [z,x,b,top,ao=1] of rows){
      const side=[[x,b+9,.42,0],[x,top-16,.77,0],[x-1,top-13,.98,.1],
        [x-6,top-7,1.02,.42],[x-7,top-6,.66,.1],[x-8,top-5,.67,.12],
        [x-10,top-2,1.04,.65],[x-13,top,1,.22]];
      const shape=[...side,...side.slice().reverse().map(([a,...p])=>[-a,...p]),[-x+9,b,.32,0],[x-9,b,.32,0]];
      const row=shape.map(([a,y,s,m])=>point(V(a,y,z),mat,ao*s,m));
      if(prev)join(prev,row);else cap(row,false);
      prev=row;
    }
    cap(prev,true);
  }
  // Small flush graphics cost two triangles for a stripe; no new material.
  function paint(mat,y,path,gain=1){
    cap(path.map(([x,z])=>point(V(x,y,z),mat,gain)),false);
  }
  function stripe(mat,y,x,z,w,d,gain=1){
    paint(mat,y,[[x-w,z-d],[x+w,z-d],[x+w,z+d],[x-w,z+d]],gain);
  }
  function inset(x,y,z,w,d,bevel=2,mat=wash) {
    const shape=(a,b)=>[[x-a+bevel,z-b],[x+a-bevel,z-b],[x+a,z-b+bevel],[x+a,z+b-bevel],
      [x+a-bevel,z+b],[x-a+bevel,z+b],[x-a,z+b-bevel],[x-a,z-b+bevel]];
    const outer=shape(w,d).map(([u,v])=>point(V(u,y,v),soot,.72));
    const inner=shape(w-.85,d-.85).map(([u,v],i)=>point(V(u,y+.82,v),mat,i<4?.45:1.2,i<4?0:.32));
    join(inner,outer); cap(inner,false);
  }
  function rivet(x,y,z,r){
    const circle=(m,h,s,gain)=>Array.from({length:12},(_,i)=>point(V(x+r*s*cos(i*tau/12),y+h,z+r*s*sin(i*tau/12)),m,gain));
    const outer=circle(soot,0,1.3,.59),head=circle(trim,.9,.94,1.18),face=circle(basalt,1.3,.74,.86);
    join(head,outer);join(face,head);cap(face,false);
    stripe(soot,y+1.58,x,z,r*.57,r*.2);
  }

  // Bridge the folded glove to a soft tapered front and an angular centre.
  casing(wash,[[-533,24,21,9,8,.62],[-528,30,26,10,8,1],[-503,31,27,10,8,.84],
    [-499,34,30,11,8,.86],[-464,35,31,12,8,.7],[-448,48,44,12,7,.6]],4);
  casing(black,[[-516,32,28,11,8,.66],[-514,33,30,12,8,1],[-508,33,30,12,8,.9]],3);
  skin(basalt,[[-459,25,-21,25,.51],[-445,34,-29,35,.87],[-437,35,-39,36,.98],
    [-366,36,-29,36,1],[-298,38,-33,36,.91],[-232,39,-38,36,.83],[-186,39,-37,36,.76],[-163,37,-35,34,.57]]);
  inset(0,36.4,-306,18,124,4,black);
  for(let i=0;i<9;i++){
    const z=-413+i*24;
    inset(0,37.4,z,12,6,2,soot);
    stripe(trim,38.35,0,z+4.6,8,.65,.86);
  }
  for(const side of [-1,1]) {
    stripe(trim,36.8,side*20.3,-300,.8,108,.78);
    for(let i=0;i<5;i++){
      local(side*(35.5+i*.64),7,-377+36*i,0,0,side*-.5*PI,()=>{
        inset(0,.8,0,7.5,13,4,black);
      });
    }
  }
  skin(wash,[[-193,34,-35,36,.60],[-184,43,-36,41,.9],[-179,43,-39,42,1],[-172,43,-39,42,.8],[-166,39,-36,40,.62]]);
  skin(shellPaint,[[-173,37,-37,39,.61],[-165,42,-38,47,.88],[-158,42,-36,48,.95],
    [-93,42,-33,48,.82],[-54,42,-30,48,.84],[-12,42,-30,48,1],[12,40,-32,48,.92],
    [22,38,-33,47,.92],[33,32,-30,45,.79],[40,30,-27,41,.66]]);
  // The inlaid channel is dark recess / warm worn corner / paint, not glow.
  inset(0,48.3,-11,22,31,7,basalt);
  inset(0,49.45,-12,17,23,4,wash);
  for(const s of [-1,1]){
    stripe(trim,48.8,s*25,-15,.85,25,.85);
    rivet(s*11,50.55,-27,3.35);
    rivet(s*11,50.55,4,3.35);
  }
  stripe(oxide,50.75,0,-13,12,4.7);
  for(let i=-1;i<=1;i++){
    const a=i*7;
    paint(wash,51.25,[[a-1,-18],[a+2,-18],[a-1,-8],[a-4,-8]]);
  }
  stripe(mark,50.9,0,-3,5.6,.66);
  local(-42,2,-65,0,0,.5*PI,()=>{
    inset(0,.45,0,18,76,9,basalt);
    inset(0,1.6,-1,12,63,5,soot);
    for(let i=0;i<4;i++)stripe(trim,2.8,0,16+i*9,7,1,.78);
    rivet(0,2.84,-51,4.3);
    stripe(mark,2.84,-4,-23,1.4,9,.79);
    stripe(oxide,2.84,1,-21,1.1,6);
  });
  // Worn twin side ribs and an inset stitched collar catch the grazing light.
  for (const side of [-1,1]){
    cord(black,2.35,[[side*31,46,-48],[side*31,46,-26],[side*31,46,8],[side*22,45,28],[side*16,42,37]],6);
    cord(trim,1.4,[[side*33,45,-44],[side*33,45,-12],[side*33,45,8],[side*24,44,29],[side*18,41,37]],6);
    cord(black,2.7,[[side*22,27,42],[side*18,28,52],[side*15,20,72],[side*13,11,89]],6);
    cord(trim,1.45,[[side*21,27,42],[side*17,31,52],[side*14,23,72],[side*12,14,89]],5);
  }
  local(0,39,42,1.16,0,0,()=>{
    inset(0,0,0,17,5,3,black);
    for(let i=-2;i<=2;i++)stripe(i===-2?oxide:trim,1.1,i*5,0,1,2.3);
  });
  // Interrupted negative space breaks up the old solid rectangular tail.
  // Embossed binding, narrow return rail and stitched rubber cheek pad.
  skin(black,[[18,32,-29,42,.5],[28,35,-29,44,.94],[35,31,-30,43,1],[46,27,-28,36,.62]]);
  casing(graphite,[[35,36,43,9,4,.5],[44,49,45,9,5,.76],[52,48,41,10,3,1],
    [89,42,29,11,-6,.83],[128,36,28,10,-18,.92],[178,42,26,8,-29,.74],[205,44,24,8,-36,.61]]);
  casing(soot,[[68,39,8,4,8,.7],[75,47,11,4,10,1],[122,44,15,5,3,.93],
    [163,46,14,5,-5,.88],[181,43,11,5,-10,.91],[186,37,6,3,-16,.63]],2);
  for(let i=0;i<4;i++){
    const z=86+i*18;
    local(0,14-i*3.2,z,.175,0,0,()=>stripe(trim,0,0,0,11,1,.67));
  }
  for(const side of [-1,1]) {
    cord(trim,2.3,[[side*22,11,50],[side*22,0,78],[side*18,-12,123],[side*20,-24,172]],5);
  }
  // A continuous soft loop, split finger space and a recessed orange accent
  // in silhouette only. There are no simulated internal components.
  loft(soot,[[0,-13,8,24,24,.46],[0,-37,13,26,27,.85],[0,-53,16,24,25,.70],
    [0,-119,38,26,30,.75],[0,-136,44,30,32,.94],[0,-145,45,27,31,.65]],12,null,V(0,0,1));
  loft(gasket,[[0,-26,-77,9,6,.52],[0,-53,-75,9,6,.85],[0,-67,-68,9,5,.89],
    [0,-72,-52,9,5,1.07],[0,-72,-15,9,5,.88],[0,-66,5,9,5,.5]],9,null,V(0,0,1));
  cord(oxide,3.7,[[0,-26,-30],[0,-44,-27],[0,-52,-30],[0,-56,-35]],6);
  // The side of the industrial power tile carries the same oxide stripe as
  // the recessed number panel. Its clipped corners stay legible at phone size.
  local(0,-26,-127,0,0,PI*.5,()=>{
    tile(basalt,-7,0,0,26,83,84,6,1,2);
    tile(soot,-17,0,0,10,75,78,5,1,2);
  });
  bandID=3;
  local(0,-92,-134,-.092,0,0,()=>{
    tile(washed,0,-4,0,57,124,65,7,3,2);
    tile(black,0,-63,0,63,17,70,6,2,2);
    tile(trim,0,-56,0,62,6,69,4,1,1);
    for(const side of [-1,1]){
      local(side*28,0,0,0,0,-side*PI*.5,()=>{
        inset(0,.7,0,48,28,4,basalt);
        for(let i=-1;i<=1;i++) inset(-side*4,1.8,14*i,37,4.8,3,soot);
        stripe(oxide,2.8,side*31,0,5,26);
        stripe(mark,2.85,side*39,0,1.3,20);
      });
    }
  });
  bandID=0;

  // A continuous round-corner surround follows the same clear window as V12.
  // The open centre is never capped. Four bevel bands share the silhouette.
  function rim(z,pad,mat,ao,edge){
    const ring=[];
    for(let i=0;i<4;i++){
      const sx=i===0||i===3?1:-1,sy=i<2?1:-1;
      for(let j=0;j<=7;j++){
        const a=(i+j/7)*PI*.5,rad=(sy>0?11:5),cy=sy*(18-rad);
        ring.push(point(V(sx*(23-rad)+(rad+pad)*cos(a),84.8+cy+(rad+pad)*sin(a),z),mat,ao,edge));
      }
    }
    return ring;
  }
  const rings=[rim(-99,0,soot,.67,0),rim(-99,3.2,basalt,.74,0),rim(-97,4.1,trim,1,.43),
    rim(-87,4.1,basalt,.95,.12),rim(-85,3.1,trim,1.11,.64),rim(-85,.64,black,.86,0),
    rim(-86,-.4,wash,.9,.23),rim(-97,-.4,soot,.52,0)];
  rings.forEach((row,i)=>join(row,rings[(i+1)%rings.length]));
  casing(wash,[[-135,36,8,4,51,.62],[-129,45,12,5,54,.86],[-108,51,19,7,56,.95],
    [-93,59,25,8,58,1],[-85,57,23,7,58,.89],[-77,50,16,6,55,.91],[-64,42,10,4,52,.55]],3);
  for(const side of [-1,1]){
    local(side*25,66,0,0,0,side*.2,()=>{
      casing(basalt,[[-108,8,12,3,0,.8],[-98,11,20,5,0,1],[-87,11,22,5,0,.97],[-83,9,20,4,0,.65]],3);
    });
    local(side*25,64,-83,PI/2,0,0,()=>rivet(0,0,0,3.1));
  }
  inset(0,48.4,-54,19,5,2,soot);
  stripe(trim,49.48,0,-54,10,.91,.97);

  // Work glove. The heel and thumb are distinct, non-spherical forms; small
  // crease changes, a piped edge and darker double leather reduce the mitten look.
  bandID=1;
  const hand=loft(suede,[
    [-54,-37,-321,19,20,.48],[-67,-39,-315,29,29,.74],[-84,-37,-295,41,39,.94],
    [-95,-33,-272,45,49,.87],[-103,-34,-249,46,56,.94],[-107,-38,-224,48,58,.99],
    [-111,-46,-199,45,54,.82],[-118,-56,-183,43,46,.78],[-130,-64,-163,43,42,.59],
    [-147,-69,-144,38,39,.40]],22,(i,a)=>{
      const tuck=(.75+.25*cos(3*a+.4))*sin(2.13*i+.82*sin(a*3));
      return [1+.045*tuck,1+.048*tuck,1.5*cos(3*a+i),1+.15*tuck];
    });
  const thumb=loft(leather,[
    [-24,39,-302,6,4,.55],[-34,43,-297,13,12,.91],[-47,44,-290,18,15,.98],
    [-60,40,-277,19,16,.96],[-65,37,-270,18,15,.61],[-68,35,-266,20,18,1],
    [-74,30,-253,22,19,.96],[-85,27,-241,23,21,.87],[-100,24,-233,21,20,.70],
    [-103,19,-226,24,23,.83],[-111,8,-217,24,23,.64],[-113,-9,-210,23,26,.52],
    [-117,-18,-201,20,23,.53]],18,(i,a)=>[1+.025*sin(3*a+i),1+.027*sin(3*a+i),1.3*sin(a),1+.06*sin(2*a)]);
  // Follow the actual section rather than laying loose thread through air.
  function raised(row,idx,h) {
    const center=row.reduce((c,p)=>c.add(p),V()).divideScalar(row.length);
    const p=row[(idx+row.length)%row.length];
    return p.clone().addScaledVector(p.clone().sub(center).normalize(),h);
  }
  function pad(section,first,last,left,right,h,mat){
    let prev;
    for(let i=first;i<=last;i++){
      const contour=[];
      for(let j=left;j<=right;j++){
        const rim=min(i-first,last-i,j-left,right-j);
        const height=rim===0?.65:rim===1?h*.75:h;
        const pos=raised(section[i],j,height);
        contour.push(point(pos,mat,rim===0?.57:rim===1?.92:1));
      }
      if(prev)join(prev,contour,false);
      prev=contour;
    }
  }
  pad(thumb,0,4,0,9,2.5,neoprene);
  pad(thumb,8,11,2,8,2.6,palm);
  pad(thumb,4,9,1,8,2.2,hide);
  pad(hand,2,8,3,9,2.8,hide);
  const tuft=thumb.slice(1,9).map(points=>raised(points,7,1.3));
  cord(palm,1.7,tuft.map(p=>p.toArray()));
  seamRun(thumb.slice(2,9).map(pts=>raised(pts,6,2.25)),.69,4.5);
  for(let i of [3,4,7]) {
    const arc=thumb[i].slice(2,8).map((_,j)=>raised(thumb[i],j+2,i<4?3:2.4));
    cord(i<5?strap:suede,i<5?1.6:1.24,arc.map(v=>v.toArray()));
  }
  // Raised palm overlay and three compression pleats where fingers gather.
  for(let i=0;i<3;i++) {
    const row=hand[i+3];
    cord(suede,1.15,row.slice(4,13).map((_,k)=>raised(row,k+4,k<5?2.5:.45).toArray()));
  }
  const stitch=hand.slice(2,9).map(p=>raised(p,9,.94));
  cord(neoprene,1.48,stitch.map(p=>p.toArray()));
  seamRun(hand.slice(3,8).map(p=>raised(p,8,3.8)),.71,4.9);
  loft(palm,[[-61,-42,-322,24,19,.45],[-58,-40,-298,33,35,.5],
    [-62,-43,-245,39,41,.47],[-62,-51,-211,36,34,.47],[-72,-53,-188,29,25,.38]],13);
  for(let i=0;i<4;i++){
    const z=-301+i*30;
    loft(palm,[[-91,-45,z,20,17,.51],[-68,-67,z,20,16,.70],[-42,-72,z,16,16,.86],
      [2,-70,z,15,14,.7],[40,-65,z,16,14,.61],[62,-48,z,13,13,.74],[67,-33,z,7,8,.65]],10);
  }
  // A folded winter oversleeve. Each channel drifts around the arm so folds
  // run on a bias, pinching near the cuff instead of forming stacked rings.
  const sleeveRows=[];
  for(let i=0;i<=27;i++){
    const u=i/27;
    const spread=58+36*Math.pow(u,.62);
    sleeveRows.push([-154-u*225,-69-88*u+13*sin(PI*u),-129+u*307,spread*1.12,spread, .64+.35*min(1,i/6)]);
  }
  const jacket=loft(cloth,sleeveRows,22,(i,a)=>{
    const t=i*.88+4.1*sin(a*2+i*.13)+1.65*cos(a-.6)+.30*sin(i*1.09+a*4);
    const crease=.047*sin(t)+.02*sin(2.12*t+.6)+.019*cos(a*8-i*.2)+.012*sin(2.94*t+a);
    return [1+crease,1+crease,2.5*sin(t*.96),.90+min(.22,2.85*crease)+.08*sin(a*6+i*.23)];
  });
  pad(jacket,1,23,6,9,1.65,seam);
  for(const lane of [6,9]){
    const path=jacket.slice(1,24).map(row=>raised(row,lane,1.4));
    cord(lane===6?strap:seam,1.05,path.map(p=>p.toArray()));
    for(let i=1;i<path.length;i++) {
      const a=path[i-1],b=path[i],seg=a.distanceTo(b);
      const n=Math.max(1,Math.round(seg/6.4));
      for(let j=0;j<n;j++){
        const h=V(0,1.3,-.52);
        const p=a.clone().lerp(b,(j+.05)/n).add(h),q=a.clone().lerp(b,(j+.69)/n).add(h);
        stitchStrip(p,q,.65);
      }
    }
  }
  const band=loft(strap,[[-128,-62,-168,45,46,.46],[-132,-63,-162,52,51,1],[-136,-64,-156,54,52,.78],
    [-141,-66,-148,55,54,.78],[-153,-67,-132,60,60,.88],[-161,-68,-122,64,63,.92],
    [-165,-69,-118,65,64,1.07],[-168,-70,-114,59,59,.6]],32,(i,a)=>[1+.017*cos(a*6),1+.019*sin(a*6),2*sin(2*a),1+.11*cos(a*5)]);
  for(const i of [2,5]) {
    const p=band[i].slice(2,16).map(p=>p.clone().add(V(-1,1,0)));
    cord(neoprene,1.9,p.map(v=>v.toArray()));seamRun(p.map(p=>p.clone().add(V(-.8,1.6,0))),.7,5.1);
  }
  local(-154,-8,-136,.16,-.51,-.1,()=>{
    tile(neoprene,0,0,0,42,9,27,3,2);
    tile(washed,0,5,1,34,4,19,1.3,.9);
    for(let i=0;i<3;i++)tile(suede,-7+i*7,7.6,0,3,1.3,13,.5,.35,1);
  });
  // Near hand is built around the inside contact silhouette: four rolled
  // knuckles visible from the far side, relief pads and a thumb laid against
  // the seam. The cuff continues into a second, separately folded sleeve.
  bandID=2;
  const near=loft(suede,[[22,-55,-11,16,21,.36],[29,-56,3,28,37,.61],
    [36,-61,18,34,44,.82],[46,-68,40,40,45,.97],[51,-75,59,43,45,.9],
    [59,-80,80,40,43,.84],[72,-90,97,36,41,.69],[88,-95,116,35,36,.51]],
    18,(i,a)=>[1+.032*cos(3*a+i),1+.029*sin(i+3*a),1.7*cos(3*a-i),.92+.09*cos(i+4*a)]);
  pad(near,1,6,-4,3,3.5,hide);
  const seamLine=near.slice(1,7).map(row=>raised(row,2,3.2));
  cord(strap,1.8,seamLine.map(v=>v.toArray()));
  seamRun(near.slice(1,7).map(row=>raised(row,1,4.2)),.73,4.8);
  for(let i=0;i<4;i++){
    const y=-50-i*20,z=4+i*7;
    const leatherFold=loft(i===0?hide:suede,[
      [-8,y-1,z+21,8,9,.41],[-23,y,z+13,12,11,.62],[-28,y,z-1,13.5,11,.89],
      [-24,y-1,z-12,14,11.8,.97],[-12,y-1,z-18,13,11,.88],[12,y-2,z-19,13,11,.83],
      [30,y-4,z-14,13,12,.9],[45,y-6,z+2,14,12,.82],[47,y-8,z+14,11,10,.53]],11);
    pad(leatherFold,1,4,1,5,1.8,palm);
    cord(neoprene,1.15,leatherFold[3].slice(0,6).map((_,j)=>raised(leatherFold[3],j,1.7).toArray()),4);
  }
  const nearThumb=loft(leather,[[-33,12,-48,7,6,.44],[-40,15,-32,11,12,.80],
    [-44,13,-18,14,15,1.08],[-46,11,-4,16,16,1.1],[-44,4,12,16,17,.89],
    [-39,-3,24,17,17,1.1],[-35,-10,41,20,19,1.1],[-22,-27,53,21,22,1.02],
    [-7,-53,59,25,26,.8],[16,-65,70,29,29,.67],[38,-74,78,29,31,.63]],15);
  pad(nearThumb,1,4,2,7,2.6,neoprene);
  pad(nearThumb,4,7,1,8,2.5,hide);
  seamRun(nearThumb.slice(1,7).map(row=>raised(row,5,3.5)),.67,4.6);
  cord(hide,1.4,nearThumb[4].slice(2,9).map((_,k)=>raised(nearThumb[4],2+k,2.8).toArray()),5);
  const cuff=loft(strap,[[68,-90,90,37,41,.58],[74,-89,97,46,47,.74],
    [80,-91,106,49,48,.90],[100,-96,122,52,51,.87],[108,-98,129,56,54,1],
    [118,-103,138,60,59,.79],[123,-105,144,52,52,.78]],18);
  for(const i of [1,4])cord(seam,1.8,cuff[i].slice(1,11).map(p=>p.toArray()),5);
  const binding=loft(neoprene,[[89,-93,114,52,53,.72],[92,-94,116,55,56,1],
    [105,-98,126,57,56,.88],[113,-100,131,60,57,.94],[117,-102,134,59,55,.72]],18);
  seamRun(binding[2].slice(2,15).map(pt=>pt.clone().add(V(0,2,1))),.74,4.3);
  const nearSleeve=[];
  for(let i=0;i<=13;i++){
    const u=i/13, r=(i<2?48+i*14:61+u*33);
    nearSleeve.push([112+191*u,-100-85*u,131+179*u,r,r*1.07,.63+.33*min(1,i/3)]);
  }
  const coat=loft(cloth,nearSleeve,18,(i,a)=>{
    const pinch=.048*sin(1.64*i+2.2*cos(3*a+.31*i))+.035*sin(i*3.73+4*a);
    return [1+pinch,1+pinch,2*sin(i+a*3),.79+3*pinch];
  });
  pad(coat,1,11,5,8,2.5,seam);
  seamRun(coat.slice(1,11).map(row=>raised(row,6,3)),.72,5);
  bandID=0;
  const geo=new T.BufferGeometry();
  geo.setAttribute('bandID',new T.Uint8BufferAttribute(bands,1));
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('tint',new T.Float32BufferAttribute(colors,4));
  geo.setAttribute('finish',new T.Float32BufferAttribute(surface,4));
  geo.setIndex(triangles);geo.computeVertexNormals();geo.computeBoundingSphere();
  // These staging arrays are held by the same closure as the live
  // presentation callbacks. Packed attributes now own all the data.
  xyz.length=colors.length=surface.length=bands.length=triangles.length=0;
  // Mipped grain includes independent fine roughness, scuffed paint and twill
  // channels. No screen-space hash or high-frequency shimmer as the prop moves.
  const N=256,data=new Uint8Array(N*N*4);let seed=9176120;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)>>>24);
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    const k=4*(y*N+x);
    data[k]=random();data[k+1]=random();data[k+2]=0;
    data[k+3]=min(255,max(0,121+60*sin((x+y)*tau/4)+38*sin((x-2*y)*tau/8)+.29*(random()-120)));
  }
  for(let j=0;j<190;j++){
    const x=random(),y=random(),l=3+random()%57,angle=.013*random(),a=.23+random()/334;
    for(let i=0;i<l;i++){
      const k=4*((Math.floor(y+i*sin(angle))&255)*N+(Math.floor(x+i*cos(angle))&255));
      data[k+2]=Math.floor(251*a*sin(PI*i/l));
    }
  }
  const grain=new T.DataTexture(data,N,N,T.RGBAFormat);
  grain.wrapS=grain.wrapT=T.RepeatWrapping;
  grain.minFilter=T.LinearMipmapLinearFilter;grain.magFilter=T.LinearFilter;
  grain.generateMipmaps=true;grain.needsUpdate=true;
  const flash=new T.PointLight(0xff9450,0,.95);
  const material=new T.ShaderMaterial({
    uniforms:{grain:{value:grain},surge:{value:0},charge:{value:1},focusShape:{value:0},
      liftPose:{value:0},swap:{value:new T.Vector4()},drift:{value:new T.Vector3()}},
    vertexShader:`
      attribute vec4 tint;
      uniform float surge,charge,focusShape;
      attribute vec4 finish;
      attribute float bandID;
      uniform vec4 swap;
      uniform float liftPose;
      uniform vec3 drift;
      varying vec3 P,N,V;
      varying vec4 C;
      varying vec4 F;
      void main(){
        vec3 p=position;
        // Render-only art compression: center glass is untouched and the
        // nearest end of the sculpt drops out of the framing progressively.
        float rear=smoothstep(-75.,228.,p.z)*focusShape;
        p.x*=1.-.29*rear;
        p.y-=89.*rear;
        // A single indexed draw, no CPU skinning. The cloth attachment
        // fades from rigid fingers to a planted elbow; only the near cuff
        // flexes. Sample grain in the unposed coordinates to avoid swimming.
        vec3 n=normal;
        if(swap.w>0.){
          if(bandID==1.){
            float carry=1.-smoothstep(-128.,235.,position.z);
            float w=carry*swap.w;
            float a=w*.33;
            mat2 bend=mat2(cos(a),sin(a),-sin(a),cos(a));
            vec2 pivot=vec2(-37.,-29.);
            p.xy=pivot+bend*(p.xy-pivot);
            n.xy=bend*n.xy;
            p+=w*vec3(7.,-66.,104.)+carry*(swap.xyz+drift);
          } else if(bandID==3.) p+=swap.xyz;
          else if(bandID==2.) p.xy+=smoothstep(65.,235.,position.z)*swap.w*vec2(-18.,-22.);
        }
        vec4 view=modelViewMatrix*vec4(p,1.);
        // Keep both cloth ends below frame while the wrists swing in.
        if(bandID==1.){
          view.xy+=liftPose*smoothstep(-168.,147.,position.z)*vec2(-.23,-.51);
          view.xy+=swap.w*smoothstep(-262.,-102.,position.z)*vec2(-.045,-.07);
        }
        if(bandID==2.)view.xy+=liftPose*smoothstep(116.,278.,position.z)*vec2(.11,-.11);
        P=position;N=normalMatrix*n;V=-view.xyz;C=tint;F=finish;
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`
      varying vec3 P,N,V;
      varying vec4 C;
      varying vec4 F;
      uniform sampler2D grain;
      uniform float surge;
      void main(){
        vec2 st=vec2(P.x+.69*P.y,P.z-.53*P.y)*mix(.012,.0068,F.z);
        vec4 g=texture2D(grain,st);
        vec4 weather=texture2D(grain,st*.218);
        float cloth=F.z;
        float fray=(g.a-.5)*cloth*1.1;
        float chip=smoothstep(.44,.79,weather.g*.58+g.g*.31+weather.r*.14);
        float wear=clamp((C.a*chip*.65+g.b*.23+weather.b*.022)*smoothstep(.12,.46,F.y),0.,1.);
        vec3 n=normalize(N),v=normalize(V);
        vec3 perturb=vec3(g.rg-.5,g.a-.5);
        n=normalize(n+perturb*(.065+.14*cloth)+.047*vec3(weather.rg-.5,0.));
        float nv=clamp(dot(n,v),.001,1.);
        float soft=clamp(F.x+.18*(g.g-.5)-.25*wear,.17,1.);
        // Long marks follow the cast finish; a separate fine grain handles
        // pores. Mipmapping keeps both stable while the camera moves.
        float rub=smoothstep(.46,.76,g.b)*smoothstep(.31,.72,weather.g);
        vec3 base=C.rgb*(1.+fray+.37*(g.r-.5)+.29*(weather.g-.5));
        base+=vec3(.064,.067,.059)*rub*smoothstep(.15,.48,F.y)*(1.-cloth);
        base=mix(base,vec3(.42,.415,.40),wear*.155);
        vec3 r=reflect(-v,n);
        vec3 l=normalize(vec3(-.48,.70,-.56));
        float sun=max(dot(n,l),0.);
        vec3 sky=mix(vec3(.074,.064,.058),vec3(.69,.79,.96),clamp(n.y*.63+.47,0.,1.));
        vec3 diff=sky+.32*sun*vec3(.88,.89,.94)+.16*max(0.,dot(n,vec3(.85,.18,.35)))*vec3(.91,.76,.58);
        float f=pow(1.-nv,5.);
        vec3 f0=mix(vec3(.038),base,F.y);
        vec3 fresnel=f0+(1.-f0)*f;
        float horizon=smoothstep(-.08-.55*soft,.26+.65*soft,r.y);
        vec3 env=mix(vec3(.023,.025,.03),vec3(.48,.57,.69),horizon);
        env+=vec3(.77,.89,1.)*pow(max(0.,dot(r,l)),mix(95.,5.,soft))*1.2;
        env+=vec3(.69,.39,.2)*pow(max(0.,dot(r,normalize(vec3(.88,.29,.24)))),26.);
        vec3 rgb=base*diff*(1.-F.y*.36);
        // Contact darkening under the cuff, meter hood and tucked thumb.
        float contact=1.-.37*(1.-smoothstep(0.,33.,abs(P.x+50.)))*(1.-smoothstep(32.,108.,abs(P.z+235.)))*(1.-smoothstep(34.,67.,P.y));
        contact*=1.-.42*(1.-smoothstep(49.,102.,abs(P.x)))*(1.-smoothstep(60.,121.,abs(P.z+76.)))*(1.-smoothstep(66.,84.,P.y));
        rgb*=contact;
        rgb+=env*fresnel*(1.-soft*.78)*(1.-.62*cloth);
        rgb+=base*cloth*pow(1.-nv,3.)*.32;
        rgb+=C.rgb*min(1.15,F.w);
        // A soft band's reflection in the thin cover, not over the rubber bezel.
        float glazing=1.-smoothstep(.001,.004,abs(F.x-.23));
        float reflection=dot(P-vec3(0.,104.,-10.),vec3(.37,.75836,-.65183));
        float strip=smoothstep(3.,7.,reflection)*(1.-smoothstep(7.,35.,reflection));
        rgb+=glazing*vec3(.011,.017,.024)*(.29+strip);
        // Fine wind-blown frost held by the upward, worn surfaces.
        float frost=smoothstep(.72,.88,g.r*.5+weather.r*.24+g.g*.27);
        rgb+=vec3(.084,.095,.11)*frost*smoothstep(.12,.9,n.y)*(1.-glazing);
        rgb+=surge*vec3(1.,.415,.115)*smoothstep(100.,510.,-P.z)*(.38+.62*sun)*(.35+base);
        gl_FragColor=vec4(rgb,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const tool=new T.Mesh(geo,material);
  tool.name='White Silt • worn stock and winter gloves';tool.scale.setScalar(.00098);
  tool.rotation.set(.138,.22,-.092);tool.position.set(-.057,.012,0);
  tool.onBeforeRender=()=>{material.uniforms.surge.value=flash.intensity;};
  // One transparent screen-space pane. No cloned world, render target,
  // alternate camera, magnification, or input/gameplay changes.
  const lensGeometry=new T.PlaneGeometry(49,38.5);
  const pa=lensGeometry.getAttribute('position');
  for(let i=0;i<pa.count;i++){
    const p=taper(V(pa.getX(i),pa.getY(i)+84.8,-90.6));
    pa.setXYZ(i,p.x,p.y,p.z);
  }
  lensGeometry.computeBoundingSphere();
  const lensMaterial=new T.ShaderMaterial({
    transparent:true,depthTest:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`
      varying vec2 pane; varying vec3 eye;
      void main(){pane=uv;vec4 v=modelViewMatrix*vec4(position,1.);
        eye=normalize(-v.xyz);gl_Position=projectionMatrix*v;}`,
    fragmentShader:`
      varying vec2 pane; varying vec3 eye;
      void main(){
        vec2 b=abs(pane-.5)-vec2(.453,.414);
        float d=length(max(b,0.))+min(max(b.x,b.y),0.)-.051;
        float w=max(.002,fwidth(d));float cover=1.-smoothstep(-w,w,d);
        if(cover<.006)discard;
        float grazing=pow(1.-clamp(abs(eye.z),0.,1.),4.);
        float u=pane.x+.21*pane.y;
        float sheen=smoothstep(.03,.16,u)*(1.-smoothstep(.2,.52,u));
        float lip=smoothstep(-.06,-.012,d)*.048;
        vec3 cool=vec3(.14,.23,.24)+vec3(.1,.19,.19)*sheen;
        gl_FragColor=vec4(cool,cover*(.058+lip+.095*grazing+.043*sheen));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const lens=new T.Mesh(lensGeometry,lensMaterial);
  lens.name='White Silt • clear cosmetic window';lens.scale.copy(tool.scale);
  lens.position.copy(tool.position);lens.rotation.copy(tool.rotation);lens.renderOrder=2;
  root.add(tool,flash,lens);
  flash.position.copy(V(0,10,-486).multiplyScalar(tool.scale.x).applyEuler(tool.rotation).add(tool.position));
  // A soft pulse replaces the old opaque-looking geometric orb. Its opacity
  // is driven by the game and is zero when reduced motion is selected.
  const disc=new Uint8Array(96*96*4);
  for(let i=0;i<96*96;i++) {
    const x=(i%96-47.5)/47.5,y=(Math.floor(i/96)-47.5)/47.5;
    const rad=Math.hypot(x,y),a=Math.atan2(y,x);
    const intensity=Math.exp(-rad*4.65)*(1-rad*rad);
    const ray=Math.pow(max(0,cos(a*8+.7*sin(a*3))),14)*.21;
    disc.set([255,174+81*Math.exp(-rad*8),92+163*Math.exp(-rad*7),min(255,max(0,570*intensity+255*ray*(1-rad)))],i*4);
  }
  const halo=new T.DataTexture(disc,96,96,T.RGBAFormat);
  halo.magFilter=halo.minFilter=T.LinearFilter;halo.needsUpdate=true;
  const alpha=new T.SpriteMaterial({map:halo,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false});
  const tip=new T.Sprite(alpha);tip.scale.set(.29,.29,1);tip.position.copy(flash.position);root.add(tip);
  viewScene.add(root);
  function setCharge(unit) {
    if(Number.isFinite(unit))material.uniforms.charge.value=max(0,min(1,unit));
  }
  // Anchor to the actual glass mesh, not a device-specific screen offset.
  // Coordinates stay in the separate, origin-centred foreground camera.
  const glassLocal=taper(V(0,84.8,-90.6)).multiplyScalar(lens.scale.x)
    .applyQuaternion(lens.quaternion).add(lens.position);
  const glassEdge=taper(V(23,84.8,-90.6)).multiplyScalar(lens.scale.x)
    .applyQuaternion(lens.quaternion).add(lens.position);
  const aperture=2*glassEdge.distanceTo(glassLocal);
  const straight=new T.Quaternion().setFromAxisAngle(V(1,0,0),.082)
    .multiply(lens.quaternion.clone().invert());
  const hip=V(),placed=V(),offset=V();
  function frameFocus(amount,camera,shellTravel=0){
    const focus=Number.isFinite(amount)?max(0,min(1,amount)):0;
    material.uniforms.focusShape.value=focus;
    if(!focus)return;
    const narrow=camera.aspect<.85;
    const halfTangent=Math.tan(camera.fov*PI/360);
    const screenWidth=narrow?Math.min(.145*camera.aspect,.077):.126;
    const depth=max(.20,min(.52,aperture*root.scale.x/(2*halfTangent*screenWidth)))+shellTravel*.26;
    hip.copy(glassLocal).multiplyScalar(root.scale.x).applyQuaternion(root.quaternion).add(root.position);
    const startDepth=max(.10,-hip.z), currentDepth=startDepth+(depth-startDepth)*focus;
    // Interpolate the window centre in screen space, then reconstruct its
    // camera-space point. Depth and rotation can change without bending the path.
    placed.set(hip.x/startDepth*currentDepth*(1-focus),hip.y/startDepth*currentDepth*(1-focus),-currentDepth);
    root.quaternion.slerp(straight,focus);
    offset.copy(glassLocal).multiplyScalar(root.scale.x).applyQuaternion(root.quaternion);
    root.position.copy(placed).sub(offset);
  }
  // Pose only: sample the existing game clock so a pause, orientation
  // change, dropped frame or retry can never leave the hands mid-cycle.
  const tilt=new T.Quaternion(),dolly=V(),angle=new T.Euler();
  const ease=(a,b,t)=>{
    const u=max(0,min(1,(t-a)/(b-a)));
    return u*u*(3-2*u);
  };
  function animateCycle(remaining,quiet,focus,camera) {
    const {swap,drift,focusShape,liftPose}=material.uniforms;
    liftPose.value=0;
    swap.value.set(0,0,0,0);
    drift.value.set(0,0,0);
    if(quiet||!Number.isFinite(remaining)||remaining<=0||remaining>=.80)return;
    const t=1-remaining/.80;
    const hold=ease(0,.27,t)*(1-ease(.735,1,t));
    const reach=ease(.09,.346,t)*(1-ease(.716,.942,t));
    const arc=sin(PI*reach);
    const lift=ease(.35,.528,t)*(1-ease(.536,.705,t));
    const slip=sin(PI*lift);
    const slipback=ease(.675,.716,t)*(1-ease(.716,.785,t));
    const nod=sin(PI*hold);
    const narrow=camera.aspect<.85;
    const delta=.041*slip-.031*slipback;
    liftPose.value=hold;
    focusShape.value=focus*(1-hold);
    // Rotate the entire prop and clear pane together. When exiting, blend
    // back to that frame's actual Focus pose, not a cached orientation.
    tilt.setFromEuler(angle.set(-.105+delta,.61+.08*lift,-.69-.12*lift+delta));
    dolly.set(narrow?.094:.145,-.167+.014*lift,narrow?-.632:-.613);
    root.position.lerp(dolly,hold);
    root.position.y-=.032*nod;
    root.quaternion.slerp(tilt,hold);
    swap.value.set(-21*lift,-119*lift+8*slipback,15*slip+32*lift,reach);
    drift.value.set(-63*arc,-42*arc,14*arc);
  }
  function projectWindow(camera,out){
    root.updateMatrixWorld(true);
    return out.copy(glassLocal).applyMatrix4(root.matrixWorld).project(camera);
  }
  return {root,flash,alpha,setCharge,frameFocus,projectWindow,animateCycle};
}
