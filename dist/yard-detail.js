// White Silt | Winter House. Shade the existing sky only where a world ray
// meets the sawtooth roof. No transparent geometry or second scene pass.
// Roof pitch, centres and ties match workshops.span in campaign-world.
export const glassRoof=`
  if(d.y>.055){
    // Start on the eave plane. In the direction of travel across the roof
    // we can hit the descending pane, the rising pane, or its far side.
    const float pitch=.6915;
    vec2 eave=cameraPosition.xz-roofOrigin+d.xz*((6.244-cameraPosition.y)/d.y);
    float q=mod(eave.x*(d.x<0.?-1.:1.),6.8)-3.4;
    float slope=pitch*abs(d.x);
    float travel=(q<=0.?-q:6.8-q)*pitch/(d.y+slope);
    if(q>0.&&(3.4-q)*d.y>=3.4*slope)
      travel=q*pitch/max(.0001,d.y-slope);
    vec2 hit=eave+d.xz*travel;
    vec2 sheet=hit/vec2(1.7,1.7);
    vec2 id=floor(sheet),f=fract(sheet);
    float seed=fract(dot(id,vec2(.3657,.2193))+fract(id.y*.603)*id.x*.12);
    // Condensation towards the seam seals, diagonal specular streaks,
    // and slight colour variation from sheet to sheet. Approximate the
    // fragment footprint from distance to tame subpixel bars in the mist.
    vec2 lip=min(f,1.-f);
    float seam=min(lip.x,lip.y);
    float edgeFade=clamp(.007/d.y,.006,.063);
    float rail=1.-smoothstep(0.,.012+edgeFade,seam);
    float fogging=1.-smoothstep(.0,.15,seam+.09*l);
    float frost=smoothstep(.56,.94,seed)*.32+.16*fogging;
    vec3 glass=col*mix(vec3(.44,.67,.70),vec3(.94,1.,.96),seed);
    glass=mix(glass,vec3(.75,.87,.81),frost);
    float gleam=1.-smoothstep(.0,.064,abs(f.x-f.y*.47-.19));
    glass+=vec3(.68,.85,.79)*gleam*(.02+.20*seed*seed);
    glass=mix(glass,vec3(.031,.081,.079),rail*(.84-edgeFade*8.));
    float roof=smoothstep(.07,.27,d.y)*(1.-smoothstep(30.,38.,max(abs(hit.x),abs(hit.y))));
    col=mix(col,glass,roof);
  }
`;

// The 0..1 region remains ordinary bracken. Signed coordinates select
// coldhouse leaves without allocating another texture or vegetation draw.
export const foliageFinish=`
  #include <map_fragment>
  if(vMapUv.x<-.5){
    float t=vMapUv.y;
    float x=2.*vMapUv.x+3.+.17*(t-.4);
    float vein=abs(x-.075*(1.-t));
    float blade=4.*t*(1.-t)*(.52+.35*t);
    float rib=1.-smoothstep(.01,.064,vein);
    float flank=1.-smoothstep(0.,.115,abs(fract((t-vein*.18)*7.)-.5));
    diffuseColor.a=1.-smoothstep(blade-.025,blade+.015,abs(x));
    diffuseColor.rgb=mix(vec3(.013,.029,.022),vec3(.137,.184,.121),
      clamp(.24+t*.58-x*.26+rib*.4+flank*.13,0.,1.));
  }else{
    float warmth=diffuseColor.r+diffuseColor.g;
    diffuseColor.rgb=vec3(.073,.104,.074)*(.42+1.02*warmth);
  }
`;

// Dish factory uses the old relay drum batch. The shallow rolled bowl,
// three front struts, and receiver have baked ceramic/metal vertex tints.
// Each head is three equal cast sectors. Keeping the 30 original
// instance slots retains small-screen frustum compaction for this batch.
export function relaySector(T){
  const pos=[],colors=[],indices=[],normals=[],n=6;
  const point=(x,y,z,color,normal=null)=>{
    normals.push(normal);
    pos.push(x,y,z);colors.push(color.r,color.g,color.b);return pos.length/3-1;
  };
  const ring=(r,y,ink,radial,vertical)=>{
    const first=pos.length/3;
    for(let i=0;i<=n;i++){
      const a=i*Math.PI*2/(3*n);
      const tint=new T.Color(ink).multiplyScalar(.91+.085*Math.cos(3*a)+.05*(i%2));
      point(Math.cos(a)*r,y,Math.sin(a)*r,tint,[radial*Math.cos(a),vertical,radial*Math.sin(a)]);
    }
    return first;
  };
  const band=(a,b)=>{
    for(let i=0;i<n;i++){
      const j=i+1;
      indices.push(a+i,a+j,b+i,b+i,a+j,b+j);
    }
  };
  const lid=(r,y,ink,reverse=false)=>{
    const hub=point(0,y,0,new T.Color(ink),[0,reverse?-1:1,0]);
    for(let i=0;i<n;i++){
      const a=r+i,b=r+i+1;
      indices.push(hub,reverse?a:b,reverse?b:a);
    }
  };
  const well=ring(.27,.021,0xd0d4ca,-.31,.95),lip=ring(.498,.123,0xe9e9dc,-.58,.82);
  lid(well,-.023,0x7c8e99);band(well,lip);
  const back=ring(.497,.092,0x576976,1,0);
  band(ring(.498,.123,0x51606e,1,0),back);
  lid(ring(.497,.092,0x96a6af,.54,-.85),-.078,0x465665,true);
  // Only three sides per support, extruded as little triangular prisms.
  {
    const first=pos.length/3;
    for(const [r,y] of [[.479,.117],[.039,.367]]){
      for(const [off,delta] of [[-.011,0],[0,-.020],[.011,0]])
        point(-off,y+delta,r,new T.Color(0x354754));
    }
    for(let q=0;q<3;q++){
      const a=first+q,b=first+(q+1)%3;
      indices.push(a,b,b+3,b+3,a+3,a);
    }
  }
  const head=ring(.067,.40,0xe98d51,.81,.5);
  band(head,ring(.077,.298,0x283946,1,0));lid(head,.404,0xb94829);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(indices);g.computeVertexNormals();
  // Analytic ring normals agree across the two boundaries, including
  // the centre of each end cap. Keep the prism normals from Three.
  const v=new T.Vector3();
  normals.forEach((xyz,i)=>{
    if(!xyz)return;
    v.fromArray(xyz).normalize();g.attributes.normal.setXYZ(i,v.x,v.y,v.z);
  });
  return g;
}
