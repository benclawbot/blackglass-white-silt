// Optional screen-space presentation. The scene is already tone-mapped;
// never apply exposure/ACES again to the copied, display-referred pixels.
export const LENS_PIXEL_LIMIT=2_100_000;
export function allowLens({mobile=false,quiet=false,width,height}){
  return !mobile&&!quiet&&Number.isInteger(width)&&Number.isInteger(height)&&
    width>=2&&height>=2&&width*height<=LENS_PIXEL_LIMIT;
}
export function createPresentationLens(T,renderer) {
  if(typeof renderer.copyFramebufferToTexture!=='function')return null;
  const size=new T.Vector2(),scene=new T.Scene(),camera=new T.Camera();
  let screen=null,disabled=false;
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  const mat=new T.ShaderMaterial({
    uniforms:{source:{value:null},energy:{value:0},ratio:{value:1}},
    depthTest:false,depthWrite:false,toneMapped:false,
    vertexShader:`varying vec2 p;void main(){p=position.xy;gl_Position=vec4(p,0.,1.);}`,
    fragmentShader:`
      varying vec2 p;
      uniform sampler2D source;
      uniform float energy,ratio;
      void main(){
        vec2 radial=vec2(p.x*ratio,p.y);
        float r=min(1.25,dot(radial,radial)*.6);
        vec2 base=.5+.5*p*(.963+.028*r);
        vec2 band=p*(.00055+.0019*energy)*r;
        vec3 center=texture2D(source,clamp(base,.002,.998)).rgb;
        vec3 nearColor=texture2D(source,clamp(base-band,.002,.998)).rgb;
        vec3 farColor=texture2D(source,clamp(base+band,.002,.998)).rgb;
        vec3 chroma=vec3(farColor.r,center.g,nearColor.b);
        vec3 trail=texture2D(source,clamp(mix(base,vec2(.5),.016*energy*r),.002,.998)).rgb;
        vec3 color=mix(chroma,trail,energy*r*.22);
        gl_FragColor=vec4(color*(1.-.11*smoothstep(.3,1.05,r)),1.);
      }`
  });
  const mesh=new T.Mesh(geo,mat);mesh.frustumCulled=false;scene.add(mesh);
  function reset(){
    screen?.dispose();screen=null;mat.uniforms.source.value=null;
  }
  function resolve(energy){
    if(disabled)return false;
    renderer.getDrawingBufferSize(size);
    if(!allowLens({width:size.x,height:size.y})){reset();return false}
    const clear=renderer.autoClear;
    try{
      if(!screen||screen.image.width!==size.x||screen.image.height!==size.y){
        reset();screen=new T.FramebufferTexture(size.x,size.y);
        screen.minFilter=screen.magFilter=T.LinearFilter;
        mat.uniforms.source.value=screen;
      }
      mat.uniforms.energy.value=Number.isFinite(energy)?Math.max(0,Math.min(1,energy)):0;
      mat.uniforms.ratio.value=Math.max(.7,Math.min(1.5,size.x/size.y));
      renderer.copyFramebufferToTexture(screen);
      renderer.autoClear=false;renderer.render(scene,camera);
      return true;
    }catch{disabled=true;reset();return false}
    finally{renderer.autoClear=clear}
  }
  return {resolve,reset};
}
