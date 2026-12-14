// Run with Node 22+ after changing the bind geometry of the four coats.
// Compact cosine-weighted cavity transfer for the cloth. The depth buffer
// tracks only neighbouring layers, not ground contact or direct scene light.
// Nothing here is evaluated by the game or sent over the network.
import {readFile,writeFile} from 'node:fs/promises';
import {createCast} from '../../dist/cast.js';
import * as T from '../../dist/vendor/three.module.min.js';
const target=new URL('../../dist/cast.js',import.meta.url);
const roles=['runner','heavy','guard','storm'];
const cast=createCast(T,new T.Scene());
const width=1024,inv=465;
function bake(g){
 const p=g.attributes.position.array,n=g.attributes.normal.array,idx=g.index.array;
 const count=p.length/3;
 const A=()=>new Float32Array(count),x=A(),y=A(),z=A(),all=A(),shadow=A();
 const depth=new Float32Array(width*width);
 for(let sample=0;sample<128;sample++){
  const angle=sample*2.399963229728653;
  const c=Math.cos(angle),s=Math.sin(angle),h=(sample+.5)/64-1,t=Math.sqrt(1-h*h);
  for(let i=0;i<count;i++){
   const a=i*3,u=p[a]*inv,v=(p[a+1]-.93)*inv,w=p[a+2]*inv;
   x[i]=width/2+u*c-w*s;
   y[i]=width/2+v*t-h*(u*s+w*c);
   z[i]=v*h+t*(u*s+w*c);
  }
  depth.fill(-Infinity);
  for(let i=0;i<idx.length;i+=3){
   const a=idx[i],b=idx[i+1],d=idx[i+2];
   const ax=x[a],ay=y[a],az=z[a],bx=x[b]-ax,by=y[b]-ay,bz=z[b]-az;
   const dx=x[d]-ax,dy=y[d]-ay,dz=z[d]-az;
   const det=bx*dy-by*dx;
   if(Math.abs(det)<.01)continue;
   const x0=Math.ceil(Math.min(ax,x[b],x[d])),x1=Math.max(ax,x[b],x[d]);
   const y0=Math.ceil(Math.min(ay,y[b],y[d])),y1=Math.max(ay,y[b],y[d]);
   for(let Y=y0;Y<=y1;Y++){
    const f=Y-ay;
    let u=((x0-ax)*dy-f*dx)/det,v=(bx*f-by*(x0-ax))/det;
    for(let X=x0;X<=x1;X++,u+=dy/det,v-=by/det){
     if(u<0||v<0||u+v>1)continue;
     const k=Y*width+X;
     depth[k]=Math.max(depth[k],az+u*bz+v*dz);
    }
   }
  }
  for(let i=0;i<count;i++){
   const a=3*i,cos=(n[a]*s+n[a+2]*c)*t+n[a+1]*h;
   if(cos<=.05)continue;
   const weight=cos*(1+.52*h);
   all[i]+=weight;
   const diff=depth[Math.round(y[i])*width+Math.round(x[i])]-z[i];
   // A normal-dependent bias protects grazing seams against self-shadow.
   if(diff>.72+.65/cos)shadow[i]+=weight/(1+(diff/(inv*.089))**2);
  }
 }
 const packed=Buffer.alloc(Math.ceil(count/2));
 for(let i=0;i<count;i++){
  const k=Math.round(15*shadow[i]/(all[i]||1));
  packed[i>>1]|=k<<(4*(i&1));
 }
 return packed.toString('base64');
}
let table='const cavity={\n';
for(const kind of roles){
 const actor={kind,id:1,x:0,z:0,hp:1};
 cast.update([actor],.016,()=>0,{x:0,z:2});
 const g=cast.hitMeshes[0].geometry;
 // id:1 selects the ochre guard. storm is addressed explicitly.
 console.log(kind,g.attributes.position.count);
 table+='  '+kind+":'"+bake(g)+"',\n";
 cast.reset();
}
cast.dispose();
table+='};';
const old=await readFile(target,'utf8');
if(!old.includes('const cavity={'))throw Error('Missing cavity table');
const output=old.replace(/const cavity=\{[^}]*\};/,table);
await writeFile(target,output);
