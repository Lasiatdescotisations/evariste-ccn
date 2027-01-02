/* Logo en 3D (WebGL, sans bibliothèque) : carnet et ε en relief, une matière par thème (table TH, même clé que ccnx_da).
   Un tour à l'arrivée, au survol, au toucher et au changement de thème. Animations réduites : fixe. Sans WebGL, ou avec « Logo en 2D » dans les Paramètres (variable logo de la page) : le logo SVG reste. */
const Logo3D=(()=>{
const TH={ // couverture, lettre, tranche, élastique, rayon des coins, matière, brillance, contour
 a:{bg:"#7d1d2c",fg:"#fff8ec",pg:"#efe3c8",el:"#d8b46a",r:7,m:1,g:.35},
 c:{bg:"#c0281c",fg:"#ffffff",pg:"#f7f5ea",el:"#8c1a11",r:3,m:2,g:.15},
 b:{bg:"#f6f9fd",fg:"#123f73",pg:"#c9dcf2",el:"#2f66ad",r:5,m:3,g:.5},
 o:{bg:"#161616",fg:"#b8f5d0",pg:"#eafaf1",el:"#b8f5d0",r:12,m:0,g:.55},
 ec:{bg:"#f7f2e0",fg:"#1f4d3a",pg:"#dcecd8",el:"#a8322a",r:2,m:4,g:.12},
 gx:{bg:"#e4572e",fg:"#fff8ea",pg:"#3a3c44",el:"#17181c",r:5,m:5,g:.8},
 gy:{bg:"#eef0f4",fg:"#0a246a",pg:"#b9b6aa",el:"#8f9db5",r:3,m:6,g:1},
 gz:{bg:"#3a2a78",fg:"#d4ff3a",pg:"#ffffff",el:"#ff7ac6",r:13,m:7,g:0,o:"#ffffff"},
 ga:{bg:"#4fa42f",fg:"#ffffff",pg:"#8a5a35",el:"#ffd84a",r:0,m:8,g:0}};
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
/* ---- géométrie, dans le repère 64 × 64 du logo actuel ---- */
function mesh(th){
 const V=[],nrm=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l)};
 const pt=(p,n,m)=>V.push((p[0]-32)/32,(32-p[1])/32,p[2]/32,n[0],-n[1],n[2],m);
 const quad=(a,b,c,d,na,nb,nc,nd,m)=>{pt(a,na,m);pt(b,nb,m);pt(c,nc,m);pt(a,na,m);pt(c,nc,m);pt(d,nd,m)};
 const box=(x0,x1,y0,y1,z0,z1,m)=>{const f=(a,b,c,d,n)=>quad(a,b,c,d,n,n,n,n,m);
  f([x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1],[0,0,1]);f([x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0],[0,0,-1]);
  f([x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0],[-1,0,0]);f([x1,y0,z0],[x1,y0,z1],[x1,y1,z1],[x1,y1,z0],[1,0,0]);
  f([x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1],[0,-1,0]);f([x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1],[0,1,0])};
 const rr=(x0,x1,y0,y1,R,i)=>{const o=[],C=[[x1,y0,R[1],-90],[x1,y1,R[2],0],[x0,y1,R[3],90],[x0,y0,R[0],180]];
  for(const[x,y,r,a]of C){const q=Math.max(r-i,.03),sx=x===x1?-1:1,sy=y===y0?1:-1,cx=x+sx*(i+q),cy=y+sy*(i+q);
   for(let k=0;k<=8;k++){const t=(a+k*90/8)*Math.PI/180;o.push([cx+q*Math.cos(t),cy+q*Math.sin(t),Math.cos(t),Math.sin(t)])}}return o};
 const slab=(x0,x1,y0,y1,R,z0,z1,b,m)=>{const A=rr(x0,x1,y0,y1,R,0),B=rr(x0,x1,y0,y1,R,b),n=A.length,K=[];
  for(let k=0;k<=3;k++){const t=k/3*Math.PI/2;K.push([1-Math.sin(t),z0+b*(1-Math.sin(t)),-Math.cos(t)])}
  const Z=[];for(let k=0;k<=3;k++){const t=k/3*Math.PI/2;Z.push([1-Math.sin(t),z0+b-b*Math.cos(t),-Math.cos(t),Math.sin(t)])}
  for(let k=3;k>=0;k--){const t=k/3*Math.PI/2;Z.push([1-Math.sin(t),z1-b+b*Math.cos(t),Math.cos(t),Math.sin(t)])}
  const P=(j,[i,z])=>[A[j][0]+(B[j][0]-A[j][0])*i,A[j][1]+(B[j][1]-A[j][1])*i,z],N=(j,q)=>[A[j][2]*q[3],A[j][3]*q[3],q[2]];
  for(let s=0;s<Z.length-1;s++)for(let j=0;j<n;j++){const k=(j+1)%n,p=Z[s],q=Z[s+1];quad(P(j,p),P(k,p),P(k,q),P(j,q),N(j,p),N(k,p),N(k,q),N(j,q),m)}
  const c=[(x0+x1)/2,(y0+y1)/2];for(let j=0;j<n;j++){const k=(j+1)%n;pt([...c,z1],[0,0,1],m);pt([B[j][0],B[j][1],z1],[0,0,1],m);pt([B[k][0],B[k][1],z1],[0,0,1],m);
   pt([...c,z0],[0,0,-1],m);pt([B[j][0],B[j][1],z0],[0,0,-1],m);pt([B[k][0],B[k][1],z0],[0,0,-1],m)}};
 // ε en relief ; side = 1 devant, -1 derrière (retourné pour rester lisible)
 const eps=(side,z)=>{const fx=x=>side>0?x:64-x-4.5,P=(x,y,h)=>[fx(x),y,side*(z+h)],N=n=>[side*n[0],n[1],side*n[2]];
  if(th.m===8){["_####","#____","#____","_###_","#____","#____","_####"].forEach((l,j)=>[...l].forEach((c,i)=>{if(c==="#"){const s=4.7,x=18.5+i*s,y=15.5+j*s,a=[fx(x),fx(x+s)].sort((p,q)=>p-q);box(a[0],a[1],y,y+s,side>0?z:-z-3.6,side>0?z+3.6:-z,2)}}));return}
  const bz=(p,n=18)=>Array.from({length:n+1},(_,i)=>{const t=i/n,u=1-t;return[0,1].map(k=>u*u*u*p[0][k]+3*u*u*t*p[1][k]+3*u*t*t*p[2][k]+t*t*t*p[3][k])});
  const S=[[...bz([[38.5,21.5],[34.5,17.5],[21.5,17.5],[21.5,25]]),...bz([[21.5,25],[21.5,30],[26.5,31.5],[30.5,31.5]]).slice(1)],
   [...bz([[30.5,31.5],[25.5,31.5],[19.5,33],[19.5,39]]),...bz([[19.5,39],[19.5,46.5],[33.5,47],[39.5,42]]).slice(1)]];
  const W=2.95,H=3.3,Q=12,pf=Array.from({length:Q+1},(_,i)=>{const a=i/Q*Math.PI,c=Math.cos(a),s=Math.max(Math.sin(a),0),e=.62;
   return{u:Math.sign(c)*Math.abs(c)**e*W,h:s**e*H,n:nrm([Math.sign(c)*Math.abs(c)**(2-e)/W,s**(2-e)/H])}});
  for(const L of S){const T=L.map((p,i)=>{const a=L[Math.max(i-1,0)],b=L[Math.min(i+1,L.length-1)];return nrm([b[0]-a[0],b[1]-a[1]])});
   const R=(i,f)=>{const[tx,ty]=T[i];return[P(L[i][0]-ty*f.u,L[i][1]+tx*f.u,f.h),N([-ty*f.n[0],tx*f.n[0],f.n[1]])]};
   for(let i=0;i<L.length-1;i++)for(let k=0;k<Q;k++){const a=R(i,pf[k]),b=R(i+1,pf[k]),c=R(i+1,pf[k+1]),d=R(i,pf[k+1]);quad(a[0],b[0],c[0],d[0],a[1],b[1],c[1],d[1],2)}
   for(const[i,s]of[[0,-1],[L.length-1,1]]){const b=Math.atan2(T[i][1],T[i][0])+(s<0?Math.PI:0),C=(j,f)=>{const g=b-Math.PI/2+j/10*Math.PI,x=Math.cos(g),y=Math.sin(g);return[P(L[i][0]+x*f.u,L[i][1]+y*f.u,f.h),N([x*f.n[0],y*f.n[0],f.n[1]])]};
    for(let j=0;j<10;j++)for(let k=0;k<Q/2;k++){const p=C(j,pf[k]),q=C(j+1,pf[k]),r=C(j+1,pf[k+1]),t=C(j,pf[k+1]);quad(p[0],q[0],r[0],t[0],p[1],q[1],r[1],t[1],2)}}}};
 const t=5.6,T=7.6; // demi-épaisseur du bloc de pages, puis avec les couvertures
 if(th.m===8){for(const[a,b]of[[t,T],[-T,-t]]){box(8,52,6,58,a,b,0);box(52,56,10,54,a,b,0)}box(8,12,6,58,-t,t,0);box(12,50,9,55,-t,t,1);box(50,53,12,52,-t,t,1)}
 else{const R=[1.5,th.r,th.r,1.5],r=Math.max(th.r-2,1);slab(8,56,6,58,R,t,T,.8,0);slab(8,56,6,58,R,-T,-t,.8,0);slab(8,11,6,58,[1,1,1,1],-T+.8,T-.8,.6,0);slab(10,55,7.2,56.8,[.5,r,r,.5],-t-.1,t+.1,.3,1)}
 box(45,48,5.4,58.6,-T-.55,T+.55,3);eps(1,T-.1);eps(-1,T-.1);
 return new Float32Array(V)}
/* ---- rendu ---- */
const VS=`attribute vec3 p,n;attribute float m;uniform vec4 r;uniform float o;varying vec3 vn,vp,ve;varying float vm;
vec3 R(vec3 v){v=vec3(v.x*r.y+v.z*r.x,v.y,-v.x*r.x+v.z*r.y);return vec3(v.x,v.y*r.w-v.z*r.z,v.y*r.z+v.z*r.w);}
void main(){vec3 q=R(p);vn=R(n);vp=p;vm=m;ve=vec3(0.,0.,5.2)-q;float w=5.2-q.z;vec2 e=vn.xy*o;gl_Position=vec4((q.xy+e)*4.55,(w-5.2)*.5*w/2.,w);}`;
const FS=`precision highp float;varying vec3 vn,vp,ve;varying float vm;uniform vec3 bg,fg,pg,el,oc;uniform float st,gl,o;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float S(float a){return step(abs(st-a),.5);}
float ln(float x,float c,float w){return 1.-smoothstep(w*.5,w*.5+.25,abs(x-c));}
void main(){if(o>0.){gl_FragColor=vec4(oc,1.);return;}
vec3 N=normalize(vn),E=normalize(ve);if(dot(N,E)<0.)N=-N;
vec2 q=vec2(vp.x*32.+32.,32.-vp.y*32.);float z=vp.z*32.;vec3 c;float g=gl,face=step(7.,abs(z));
if(vm<.5){c=bg;float sp=1.-smoothstep(13.6,14.,q.x);
 if(S(1.)>.5){N=normalize(N+.10*vec3(ns(q*2.2)-.5,ns(q*2.2+9.)-.5,0.));c*=.9+.2*ns(q*1.6);float d=min(min(q.x-15.5,54.-q.x),min(q.y-8.5,55.5-q.y));c=mix(c,vec3(.85,.69,.4),face*max(ln(d,.3,.5),ln(d,1.6,.15)));}
 if(S(2.)>.5)c*=.88+.14*step(.5,fract(q.x*1.1))*1.+.10*step(.5,fract(q.y*1.1));
 if(S(3.)>.5)c=mix(c,vec3(.07,.25,.45),sp);
 if(S(4.)>.5){c=mix(c,vec3(.66,.20,.17),sp);float d=face*step(15.,q.x);c=mix(c,vec3(.70,.15,.12),d*max(ln(q.y,51.5,.7),ln(q.y,53.8,.7)));c=mix(c,vec3(.80,.89,.78),d*(1.-step(49.,q.y))*step(.5,fract(q.y/9.))*.55);}
 if(S(5.)>.5){float d=step(14.,q.x);c=mix(c,vec3(.95,.65,.25),d*step(48.5,q.y));c=mix(c,vec3(.96,.83,.37),d*step(52.5,q.y));}
 if(S(6.)>.5){float d=step(q.y,14.5);c=mix(c,mix(vec3(.04,.14,.42),vec3(.22,.46,.75),clamp((q.x-8.)/48.,0.,1.)),d);}
 if(S(8.)>.5){vec2 k=floor(vec2(q.x+z*.0,q.y)/2.6);if(face<.5)k=floor(vec2(q.x+q.y,z)/2.4);c*=.82+.34*h(k);}
 if(S(3.)+S(4.)+S(6.)<.5)c*=1.-.25*sp;c*=1.-.3*face*ln(q.x,14.,.5);}
else if(vm<1.5){c=pg;g=0.;float l=.5+.5*sin(z*7.);if(S(7.)<.5&&S(8.)<.5)c*=.86+.16*l;if(S(2.)>.5)c=mix(c,vec3(.55,.66,.8),.35*step(.6,l));if(S(8.)>.5)c*=.78+.4*h(floor(vec2(q.x+q.y,z)/2.4));c*=.8+.2*smoothstep(5.1,3.4,abs(z));}
else if(vm<2.5){c=fg;g=max(gl,.25);if(S(8.)>.5)g=0.;}
else{c=el;g*=.4;}
vec3 L=normalize(vec3(-.12,.68,.85)),L2=normalize(vec3(.95,.15,.3));float d=max(dot(N,L),0.);vec3 k;
if(S(7.)>.5){float t=d>.62?1.:(d>.28?.82:.6);k=c*t;vec3 H=normalize(L+E);if(vm<2.5&&vm>1.5||vm<.5)k=mix(k,vec3(1.),step(.985,dot(N,H))*.85);}
else if(S(8.)>.5){k=c*(.5+.58*d+.3*max(N.x,0.)+.12*max(N.y,0.));}
else{k=c*(.47+.70*d+.5*pow(max(dot(N,L2),0.),2.)+.08*N.y);vec3 R=reflect(-E,N);
 float s=pow(max(dot(R,L),0.),mix(14.,60.,g)),b=smoothstep(.18,.3,R.y-R.x*.35)*smoothstep(.62,.46,R.y-R.x*.35),f=pow(1.-max(dot(N,E),0.),4.);
 k+=g*(s*.75+b*.2+f*.35);}
gl_FragColor=vec4(pow(clamp(k,0.,1.),vec3(.96)),1.);}`;
const cv=document.createElement("canvas");cv.width=cv.height=640;let gl=null,U={},M={};
try{gl=cv.getContext("webgl",{antialias:true,alpha:true,preserveDrawingBuffer:true})}catch(e){}
if(gl){const pr=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,VS],[gl.FRAGMENT_SHADER,FS]]){const x=gl.createShader(t);gl.shaderSource(x,s);gl.compileShader(x);if(!gl.getShaderParameter(x,gl.COMPILE_STATUS))console.error(gl.getShaderInfoLog(x));gl.attachShader(pr,x)}
 gl.bindAttribLocation(pr,0,"p");gl.bindAttribLocation(pr,1,"n");gl.bindAttribLocation(pr,2,"m");gl.linkProgram(pr);gl.useProgram(pr);
 for(const u of["r","o","bg","fg","pg","el","oc","st","gl"])U[u]=gl.getUniformLocation(pr,u);
 [0,1,2].forEach(i=>gl.enableVertexAttribArray(i));gl.enable(gl.DEPTH_TEST)}
function draw(canvas,da,yaw,pitch=.2){ // angles en radians
 const th=TH[da]||TH.c,ctx=canvas.getContext("2d"),n=canvas.width;if(!gl||!n||gl.isContextLost())return false;
 const N=Math.min(n*3,640)|0;let m=M[da];
 if(!m){const d=mesh(th);m=M[da]={b:gl.createBuffer(),n:d.length/7};gl.bindBuffer(gl.ARRAY_BUFFER,m.b);gl.bufferData(gl.ARRAY_BUFFER,d,gl.STATIC_DRAW)}
 gl.bindBuffer(gl.ARRAY_BUFFER,m.b);[[0,3,0],[1,3,12],[2,1,24]].forEach(([i,s,o])=>gl.vertexAttribPointer(i,s,gl.FLOAT,false,28,o));
 gl.viewport(0,0,N,N);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 gl.uniform4f(U.r,Math.sin(yaw),Math.cos(yaw),Math.sin(pitch),Math.cos(pitch));gl.uniform1f(U.st,th.m);gl.uniform1f(U.gl,th.g);
 for(const k of["bg","fg","pg","el"])gl.uniform3fv(U[k],hex(th[k]));
 if(th.o){gl.uniform3fv(U.oc,hex(th.o));gl.uniform1f(U.o,.075);gl.disable(gl.DEPTH_TEST);gl.drawArrays(gl.TRIANGLES,0,m.n);gl.enable(gl.DEPTH_TEST)}
 gl.uniform1f(U.o,0);gl.drawArrays(gl.TRIANGLES,0,m.n);
 ctx.clearRect(0,0,n,n);ctx.imageSmoothingQuality="high";ctx.drawImage(cv,0,640-N,N,N,0,0,n,n);return true}
return{draw,ok:!!gl,TH}})();
let logoMaj;
{const L=document.getElementById("lg3"),c=L.querySelector("canvas"),RM=matchMedia("(prefers-reduced-motion: reduce)"),R0=-Math.PI/6,D=1700;let t0=0,on=false;
const da=()=>document.documentElement.dataset.da||"c";
const pose=y=>{if(logo==="2d"){L.classList.remove("ok");return false}const n=Math.round(c.clientWidth*Math.min(devicePixelRatio||1,2));if(c.width!==n)c.width=c.height=n;const k=Logo3D.draw(c,da(),y);L.classList.toggle("ok",k);return k};
const pas=t=>{const u=Math.min(Math.max((t-t0)/D,0),1),e=u<.5?4*u*u*u:1-(2-2*u)**3/2;on=pose(R0+2*Math.PI*e)&&u<1;if(on)requestAnimationFrame(pas)};
const tour=()=>{if(on||logo==="2d")return;if(RM.matches){pose(R0);return}on=true;t0=performance.now();requestAnimationFrame(pas)};
logoMaj=()=>{if(!on)pose(R0);tour()}; // appelée par les Paramètres
if(Logo3D.ok){L.addEventListener("pointerenter",e=>{if(e.pointerType==="mouse")tour()});L.addEventListener("click",tour);
 new ResizeObserver(()=>{if(!on)pose(R0)}).observe(c);
 new MutationObserver(logoMaj).observe(document.documentElement,{attributes:true,attributeFilter:["data-da"]});logoMaj()}}
