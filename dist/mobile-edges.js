// Touch devices do not request MSAA. Resolve high-contrast edges only
// on small, fast displays. Flat areas and low-contrast texture stay untouched.
// Sample the presented sRGB bytes directly, before drawing the foreground.
export function createMobileEdges(T,renderer){
  if(!renderer.copyFramebufferToTexture || renderer.getContextAttributes?.()?.antialias!==false)return null;
  let scene,camera,source,failed=false;
  const screen={value:null};
  function release(){
    source?.dispose();
    source=screen.value=null;
  }
  function fits(){
    const {width,height}=renderer.domElement;
    return !failed && width>=2 && height>=2 && width*height<=860000;
  }
  function resolve(active){
    if(failed)return false;
    const {width,height}=renderer.domElement;
    // At most one transient RGBA8 source (3.44 MB); release under pressure.
    if(!active || !fits() || renderer.getRenderTarget?.()){
      if(source)release();
      return false;
    }
    if(!scene){
      scene=new T.Scene();
      camera=new T.OrthographicCamera(-1,1,1,-1,0,1);
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
      const material=new T.ShaderMaterial({
        uniforms:{frameTex:screen},toneMapped:false,depthTest:false,depthWrite:false,
        vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader:`
          uniform highp sampler2D frameTex;
          float luma(vec3 c){return dot(c,vec3(.25,.5,.25));}
          void main(){
            ivec2 p=ivec2(gl_FragCoord.xy), limit=textureSize(frameTex,0)-1;
            vec3 c=texelFetch(frameTex,p,0).rgb;
            vec3 n=texelFetch(frameTex,min(p+ivec2(0,1),limit),0).rgb-c;
            vec3 s=texelFetch(frameTex,max(p-ivec2(0,1),ivec2(0)),0).rgb-c;
            vec3 e=texelFetch(frameTex,min(p+ivec2(1,0),limit),0).rgb-c;
            vec3 w=texelFetch(frameTex,max(p-ivec2(1,0),ivec2(0)),0).rgb-c;
            vec4 l=abs(vec4(luma(n),luma(s),luma(e),luma(w)));
            float edge=max(max(l.x,l.y),max(l.z,l.w));
            if(edge<.055)discard;
            // One dominant neighbour: keep the straight profile. Additional
            // crossings reveal a corner, a sub-pixel line or an isolated speck.
            float crossings=dot(l,vec4(1.))/edge;
            float weight=(.085+.035*smoothstep(1.1,2.2,crossings))*smoothstep(.055,.137,edge);
            gl_FragColor=vec4(c+weight*(n+s+e+w),1.);
          }`
      });
      const triangle=new T.Mesh(geometry,material);
      triangle.frustumCulled=false;
      scene.add(triangle);
    }
    const previous=renderer.autoClear;
    try{
      if(!source || source.image.width!==width || source.image.height!==height){
        release();
        source=screen.value=new T.FramebufferTexture(width,height);
      }
      renderer.copyFramebufferToTexture(source);
      renderer.autoClear=false;
      renderer.render(scene,camera);
      return true;
    }catch{
      // An unavailable framebuffer copy must not interrupt the original scene.
      failed=true;release();
      return false;
    }finally{
      renderer.autoClear=previous;
    }
  }
  return {fits,resolve};
}

// No trustworthy GPU timestamps means no extra mobile pass. Sample about
// twice a second without synchronizing, including water, world and foreground.
// Use actual rAF intervals as a separate guard against CPU/driver contention.
export function createEdgeBudget(gl){
  let timer;
  try{timer=gl?.getExtension?.('EXT_disjoint_timer_query_webgl2')}catch{return null}
  if(!timer||typeof gl.createQuery!=='function')return null;
  let budget=0, stable=0, bad=0, quick=0, next=0, cooldown=0;
  let pending=null, issued=0, active=false, measuring=false, disabled=false;
  function clear(){
    if(pending){
      try{gl.deleteQuery(pending)}catch{disabled=true}
      pending=null;
    }
    budget=stable=bad=quick=next=0;active=false;
  }
  // Called from the main draw's finally block; a lost timer must not
  // turn a recoverable graphics interruption into a scene failure.
  function end(){
    if(!measuring)return;
    measuring=false;
    try{gl.endQuery(timer.TIME_ELAPSED_EXT)}
    catch{disabled=true;clear()}
  }
  function reset(){end();clear()}
  function begin(now,elapsed,eligible){
    if(disabled)return false;
    if(!eligible || !Number.isFinite(elapsed) || elapsed<3 || elapsed>100){
      if(active && elapsed>100)cooldown=now+14000;
      reset();return false;
    }
    if(now<cooldown)return false;
    try{
      if(!budget && elapsed<=17.8)budget=elapsed;
      if(budget && elapsed<=Math.min(17.8,budget*1.16)){
        stable+=elapsed;bad=Math.max(0,bad-.4);
        if(!active)budget=budget*.94+elapsed*.06;
      }else{
        stable=Math.max(0,stable-elapsed*5);
        if(++bad>=1.6){
          if(active)cooldown=now+14000;
          reset();return false;
        }
      }
      if(pending && now-issued>1800){
        cooldown=now+14000;
        reset();return false;
      }
      if(pending && gl.getQueryParameter(pending,gl.QUERY_RESULT_AVAILABLE)){
        const disjoint=gl.getParameter(timer.GPU_DISJOINT_EXT);
        const ms=disjoint?0:gl.getQueryParameter(pending,gl.QUERY_RESULT)/1e6;
        gl.deleteQuery(pending);pending=null;
        if(disjoint || !(ms>0) || ms>(active ? .81 : .66)*budget){
          quick=0;
          if(active){
            cooldown=now+14000;
            reset();return false;
          }
        }else quick=Math.min(quick+1,4);
      }
      if(!pending && budget>0 && stable>900 && now>=next){
        pending=gl.createQuery();
        if(!pending){disabled=true;reset();return false}
        gl.beginQuery(timer.TIME_ELAPSED_EXT,pending);
        measuring=true;issued=now;next=now+620;
      }
      if(stable>=3500 && quick>=3)active=true;
      return active;
    }catch{
      disabled=true;reset();return false;
    }
  }
  return {begin,end,reset};
}
