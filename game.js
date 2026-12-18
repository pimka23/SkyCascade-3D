'use strict';
const canvas=document.getElementById('view');
let gpu=null;try{gpu=canvas.getContext('webgl',{antialias:true,alpha:true,premultipliedAlpha:false})}catch{}
const soft=!gpu;
const cx=soft?canvas.getContext('2d'):null;
if(soft&&!cx){document.getElementById('error').classList.add('show');throw Error('3D unavailable')}
const gl=gpu||new Proxy({}, {get:(t,k)=>k==='getShaderParameter'||k==='getProgramParameter'?()=>true:k==='getAttribLocation'?()=>0:()=>({})});
let softFaces=[],softView=null;
const vs='attribute vec3 aPos,aNorm,aColor;uniform mat4 uModel,uVP;uniform vec3 uEye;varying vec3 vColor;varying float vFog;void main(){vec4 w=uModel*vec4(aPos,1.);vec3 n=normalize(mat3(uModel)*aNorm);float light=.58+.42*max(dot(n,normalize(vec3(-.6,.9,-.35))),0.);vColor=aColor*light;vFog=clamp((distance(w.xyz,uEye)-55.)/245.,0.,.9);gl_Position=uVP*w;}';
const fs='precision mediump float;varying vec3 vColor;varying float vFog;uniform float uGlow;void main(){vec3 c=mix(vColor,vec3(.69,.80,.83),vFog);gl_FragColor=vec4(c+uGlow*.12,1.);}';
function shader(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
const prog=gl.createProgram();gl.attachShader(prog,shader(gl.VERTEX_SHADER,vs));gl.attachShader(prog,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));gl.useProgram(prog);
const loc={};for(const k of ['aPos','aNorm','aColor']){loc[k]=gl.getAttribLocation(prog,k);gl.enableVertexAttribArray(loc[k]);}for(const k of ['uModel','uVP','uEye','uGlow'])loc[k]=gl.getUniformLocation(prog,k);
gl.enable(gl.DEPTH_TEST);gl.clearColor(0,0,0,0);
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b)), mix=(a,b,t)=>a+(b-a)*t, vec=(x=0,y=0,z=0)=>[x,y,z], add=(a,b)=>a.map((v,i)=>v+b[i]), sub=(a,b)=>a.map((v,i)=>v-b[i]), mul=(a,s)=>a.map(v=>v*s), dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0), len=a=>Math.hypot(...a), unit=a=>mul(a,1/(len(a)||1)), cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const rnd=n=>{let v=Math.sin(n*127.1+37.7)*43758.5453;return v-Math.floor(v)};
const col=h=>[parseInt(h.slice(0,2),16)/255,parseInt(h.slice(2,4),16)/255,parseInt(h.slice(4,6),16)/255];
const I=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
function transform(p=[0,0,0],angle=0,s=[1,1,1]){const c=Math.cos(angle),t=Math.sin(angle);return new Float32Array([c*s[0],0,-t*s[0],0,0,s[1],0,0,t*s[2],0,c*s[2],0,p[0],p[1],p[2],1])}
function matmul(a,b){const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o}
function persp(fov,aspect,n,f){const t=1/Math.tan(fov/2);return new Float32Array([t/aspect,0,0,0,0,t,0,0,0,0,(f+n)/(n-f),-1,0,0,2*f*n/(n-f),0])}
function look(eye,at){const z=unit(sub(eye,at)),x=unit(cross([0,1,0],z)),y=cross(z,x);return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1])}
class Mesh{
constructor(){this.v=[];this.faces=[]}
face(points,h){const n=unit(cross(sub(points[1],points[0]),sub(points[2],points[0]))),color=typeof h==='string'?col(h):h;this.faces.push({points,n,color})}
tri(a,b,c,h,skip=false){if(soft&&!skip)this.face([a,b,c],h);const n=unit(cross(sub(b,a),sub(c,a))),color=typeof h==='string'?col(h):h;for(const p of [a,b,c])this.v.push(...p,...n,...color)}
quad(a,b,c,d,h){if(soft)this.face([a,b,c,d],h);this.tri(a,b,c,h,true);this.tri(a,c,d,h,true)}
box(x,y,z,w,h,d,c){const X=x-w/2,Y=y-h/2,Z=z-d/2,U=x+w/2,V=y+h/2,T=z+d/2;const a=[X,Y,Z],b=[U,Y,Z],q=[U,V,Z],e=[X,V,Z],f=[X,Y,T],g=[U,Y,T],j=[U,V,T],k=[X,V,T];this.quad(a,e,q,b,c);this.quad(f,g,j,k,c);this.quad(a,f,k,e,c);this.quad(b,q,j,g,c);this.quad(e,k,j,q,c);this.quad(a,b,g,f,c)}
cyl(x,y,z,r,h,c,n=12,r2=r){if(soft)n=Math.min(n,8);for(let i=0;i<n;i++){let a=2*Math.PI*i/n,b=2*Math.PI*(i+1)/n,lo=[x+r*Math.cos(a),y-h/2,z+r*Math.sin(a)],ln=[x+r*Math.cos(b),y-h/2,z+r*Math.sin(b)],hi=[x+r2*Math.cos(a),y+h/2,z+r2*Math.sin(a)],hn=[x+r2*Math.cos(b),y+h/2,z+r2*Math.sin(b)];this.quad(lo,hi,hn,ln,c);this.tri([x,y+h/2,z],hn,hi,c);this.tri([x,y-h/2,z],lo,ln,c)}}
ring(x,y,z,r,t,c,n=28){for(let i=0;i<n;i++){const a=i*2*Math.PI/n,b=(i+1)*2*Math.PI/n;this.quad([x+(r-t)*Math.cos(a),y+(r-t)*Math.sin(a),z],[x+r*Math.cos(a),y+r*Math.sin(a),z],[x+r*Math.cos(b),y+r*Math.sin(b),z],[x+(r-t)*Math.cos(b),y+(r-t)*Math.sin(b),z],c);}}
beam(a,b,r,c){const d=unit(sub(b,a)),u=mul(unit(cross(d,Math.abs(d[1])>.9?[1,0,0]:[0,1,0])),r),v=mul(unit(cross(d,u)),r);let p=[add(a,u),add(a,v),sub(a,u),sub(a,v)],q=[add(b,u),add(b,v),sub(b,u),sub(b,v)];for(let i=0;i<4;i++)this.quad(p[i],q[i],q[(i+1)%4],p[(i+1)%4],c)}
finish(){const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(this.v),gl.STATIC_DRAW);return {buf:b,n:this.v.length/9,faces:this.faces}}
}
function draw(m,model=I,glow=0){if(soft){softDraw(m,model,glow);return}gl.bindBuffer(gl.ARRAY_BUFFER,m.buf);gl.vertexAttribPointer(loc.aPos,3,gl.FLOAT,false,36,0);gl.vertexAttribPointer(loc.aNorm,3,gl.FLOAT,false,36,12);gl.vertexAttribPointer(loc.aColor,3,gl.FLOAT,false,36,24);gl.uniformMatrix4fv(loc.uModel,false,model);gl.uniform1f(loc.uGlow,glow);gl.drawArrays(gl.TRIANGLES,0,m.n)}
const P=[{x:0,z:0,w:23,d:32,y:0,name:'Порт Рассвета'},{x:-3,z:47,w:22,d:29,y:1,name:'Сад Ветров'},{x:4,z:93,w:24,d:28,y:-1,name:'Башни Авроры'},{x:0,z:139,w:21,d:29,y:2,name:'Транзитная площадь'},{x:-5,z:187,w:24,d:30,y:0,name:'Купол Горизонта'},{x:0,z:238,w:26,d:38,y:1,name:'Верхний терминал'}];
const A=P.slice(0,-1).map((f,i)=>{const n=P[i+1];return {x:(f.x+n.x)/2,y:Math.max(f.y,n.y)+15,z:(f.z+f.d/2+n.z-n.d/2)/2,stage:i}});
const C=[];A.forEach((a,i)=>{for(let j=0;j<3;j++)C.push({x:a.x,y:a.y-10.5+Math.sin(j*Math.PI/2)*1.8,z:a.z+(j-1)*4,got:false})});
const world=new Mesh();
function tower(x,z,r,h,seed){const y=-71+h/2;let color=['9eaeb7','8495a5','b7b7ab','6d8d9f','92aaa9','acb7bd'][Math.floor(rnd(seed)*6)];
if(rnd(seed+5)>.45){world.cyl(x,y,z,r,h,color,10,r*.72);world.cyl(x,-71+h-2,z,r*.85,3,'d0bc95',10);world.cyl(x,-71+h+3,z,r*.5,7,'7394a6',10,r*.37);world.cyl(x,-71+h+8,z,r*.18,5,'cfb58b',8,.07);for(let k=-71+7;k<-71+h-4;k+=soft?17:6){let f=(k+71)/h,rr=r*(1-.28*f);world.cyl(x,k,z,rr+.09,.48,'d2e7d8',10)}}
else{world.box(x,y,z,r*1.6,h,r*1.6,color);world.box(x,-71+h-1,z,r*1.8,2,r*1.8,'c9b797');world.box(x,-71+h+3,z,r*.9,6,r*.9,'68899e');world.cyl(x,-71+h+8,z,.18,7,'d1bd95',8);for(let yy=-71+6;yy<-71+h-5;yy+=soft?16:5.5){world.box(x,yy,z,r*1.62,.45,r*1.62,'ccdad5');for(let j=soft?0:-1;j<=(soft?0:1);j++){world.box(x+j*r*.37,yy+2,z+r*.805,r*.21,2.1,.035,rnd(seed+yy+j)>.5?'e6ca8c':'486d85');world.box(x+r*.806,yy+2,z+j*r*.37,.035,2.1,r*.21,'567b8d');}}}
}
for(let z=-68,row=0;z<355;z+=soft?32:24,row++){for(let side of [-1,1])for(let j=0;j<(soft?2:4);j++){let seed=row*37+j*11+side*7;let x=side*(31+j*26+rnd(seed)*8);tower(x,z+rnd(seed+2)*17,5+rnd(seed+4)*7,62+rnd(seed+7)*66,seed);}}
for(let i=0;i<P.length;i++){const f=P[i],{x,y,z,w,d}=f;world.box(x,y-1.6,z,w,3,d,'637b8b');world.box(x,y-.22,z,w+.45,.45,d+.45,'d8c6aa');world.box(x,y-.03,z,w-1.4,.08,d-1.4,'879da5');world.box(x,y-4,z,w*.74,3,d*.79,'456078');world.box(x,y-10,z,w*.45,10,d*.45,'38566a');world.cyl(x,y-36,z,w*.23,50,'587487',12,w*.18);
for(let s of [-1,1]){world.box(x+s*(w/2-.28),y+.08,z,.4,.18,d-.6,'64d9d3');for(let k=-d/2+2;k<d/2;k+=5){world.box(x+s*(w/2-.4),y+1.05,z+k,.13,2.1,.13,'416279');world.box(x+s*(w/2-.4),y+2.06,z+k,.37,.15,.37,'fff0a8');}world.box(x+s*(w/2-.4),y+.62,z,.10,.10,d-3,'839caa');}
for(let k=-d/2+2;k<d/2;k+=4){world.box(x,y+.027,z+k,.13,.06,1.7,'f9d5a0');world.box(x-w*.23,y+.028,z+k,1.5,.06,.10,'c5dcdb');world.box(x+w*.23,y+.028,z+k,1.5,.06,.10,'c5dcdb');}
if(i<5){for(let j=0;j<3;j++){const az=z+d/2-3-j*2.9;world.beam([x-1.6,y+.06,az-1],[x,y+.06,az+.6],.10,'d9f8d9');world.beam([x+1.6,y+.06,az-1],[x,y+.06,az+.6],.10,'d9f8d9');}}
if(i%2===1){for(let side of [-1,1]){let bx=x+side*(w*.33),bz=z-1;world.cyl(bx,y+.25,bz,1.8,.5,'bfc3ad',12);world.cyl(bx,y+1,bz,.23,1.5,'7e6c52',8);world.cyl(bx,y+2.5,bz,1.5,2.0,'639b91',9,.5);}}
const archZ=z-d*.34;for(let s of [-1,1]){world.box(x+s*(w*.37),y+2.8,archZ,.65,5.6,.85,'a0b7bc');world.box(x+s*(w*.37),y+2.8,archZ-.45,.22,4.7,.1,'7be6df');}for(let s of [-1,1]){world.box(x+s*w*.37,y+5.65,archZ,2.1,.42,1.3,'bdc4b8');world.box(x+s*w*.37,y+5.35,archZ,1.7,.12,.8,'ebc78e');}
if(i===5){world.box(x,y+3,z+d*.33,17,6,6,'658396');world.box(x,y+6.6,z+d*.33,18,.8,7,'d1c5a5');world.box(x,y+2,z+d*.33-3.1,8,4,.13,'46a9ad');world.box(x,y+4.4,z+d*.33-3.2,12,.23,.15,'b2fff0');}
}
for(const a of A){world.beam([a.x-8,a.y+6,a.z],[a.x,a.y+2,a.z],.3,'7995a6');world.beam([a.x+8,a.y+6,a.z],[a.x,a.y+2,a.z],.3,'7995a6');world.box(a.x,a.y+2,a.z,3.8,.35,1,'4c7489');world.ring(a.x,a.y,a.z,1.45,.35,'2e7285');world.ring(a.x,a.y,a.z-.03,1.21,.19,'9dffed');world.ring(a.x,a.y,a.z+.03,1.21,.19,'9dffed');world.box(a.x,a.y+1.7,a.z,.28,.8,.28,'7795a2');}
const staticMesh=world.finish();
const robot=new Mesh();robot.box(0,1.03,0,.78,.85,.58,'d4a15b');robot.box(0,1.03,-.33,.60,.59,.16,'405a68');robot.box(0,1.67,0,.91,.65,.72,'e8c18c');robot.box(0,1.70,.38,.72,.30,.10,'273f56');robot.box(.18,1.73,.45,.18,.13,.03,'9bfff2');robot.box(-.18,1.73,.45,.18,.13,.03,'9bfff2');robot.box(0,2.12,0,.09,.28,.09,'647c8a');robot.cyl(0,2.30,0,.11,.11,'ffdf81',8);robot.box(-.55,1.06,0,.23,.70,.25,'bba68d');robot.box(.55,1.06,0,.23,.70,.25,'bba68d');robot.box(.55,.74,.12,.30,.22,.33,'40cecc');const rm=robot.finish();const leg=new Mesh();leg.box(0,-.27,0,.25,.55,.30,'324c62');leg.box(0,-.56,.11,.35,.20,.45,'d6b17e');const lm=leg.finish();
const car=new Mesh();car.box(0,0,0,1.45,.47,3.4,'c69b6b');car.box(0,.40,-.12,1.05,.5,1.65,'345e76');car.box(0,.41,.76,.9,.22,.12,'b8f3eb');car.box(0,-.08,-1.72,1.08,.14,.10,'ffcb70');car.box(0,-.09,1.72,1.04,.12,.10,'d6fff7');const carMesh=car.finish();
const gem=new Mesh();gem.cyl(0,.23,0,.40,.48,'ffd17c',4,0);gem.cyl(0,-.23,0,0,.48,'efa950',4,.40);const gm=gem.finish();
const glow=new Mesh();glow.ring(0,0,0,1.65,.10,'e1fff2');const glowMesh=glow.finish();
const ropeMesh=new Mesh();ropeMesh.box(0,.5,0,.085,1,.085,'b2fff0');const ropeBuffer=ropeMesh.finish();
function beamModel(a,b){const d=sub(b,a),v=unit(d),u=unit(cross(Math.abs(v[1])>.95?[1,0,0]:[0,1,0],v)),w=cross(u,v);return new Float32Array([...u,0,...d,0,...w,0,...a,1])}
let keys={},p,cp=0,yaw=0,pitch=.19,camera=null,won=false,falls=0,gems=0,t=0,last=0,acc=0,prevJump=false,prevReset=false,pad=null,prevRope=false;
const hint=document.getElementById('hint'),padState=document.getElementById('pad'),marks=document.getElementById('checkpoint'),zone=document.getElementById('zone'),gemState=document.getElementById('gems'),progress=document.getElementById('progress'),dialog=document.getElementById('dialog');
function spawn(i){const f=P[i];p={pos:[f.x,f.y+.02,f.z-f.d*.24],vel:[0,0,0],ground:true,face:0,rope:null,length:0,block:false};yaw=0;pitch=.19;camera=null;}
function reset(){cp=0;falls=0;gems=0;won=false;C.forEach(c=>c.got=false);dialog.classList.remove('show');spawn(0)}
spawn(0);
const codeMap={KeyW:'w',ArrowUp:'w',KeyS:'s',ArrowDown:'s',KeyA:'a',ArrowLeft:'a',KeyD:'d',ArrowRight:'d',Space:'jump',ShiftLeft:'rope',ShiftRight:'rope',KeyQ:'q',KeyE:'e'};
addEventListener('keydown',e=>{if(codeMap[e.code]){e.preventDefault();keys[codeMap[e.code]]=true}if(e.code==='KeyR')reset()});addEventListener('keyup',e=>{if(codeMap[e.code])keys[codeMap[e.code]]=false});addEventListener('blur',()=>keys={});
for(const b of document.querySelectorAll('[data-k]')){const k=b.dataset.k;b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);keys[k]=true;b.classList.add('pressed')});for(const ev of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,()=>{keys[k]=false;b.classList.remove('pressed')})}
let dragging=false,lx=0,ly=0;canvas.addEventListener('pointerdown',e=>{dragging=true;lx=e.clientX;ly=e.clientY;canvas.setPointerCapture(e.pointerId);canvas.focus()});canvas.addEventListener('pointermove',e=>{if(dragging){yaw-=(e.clientX-lx)*.005;pitch=clamp(pitch+(e.clientY-ly)*.004,.05,.80);lx=e.clientX;ly=e.clientY}});for(const ev of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(ev,()=>dragging=false);
document.getElementById('reset').onclick=reset;document.getElementById('again').onclick=reset;
function controller(){let pads=[];try{pads=Array.from(navigator.getGamepads?.()||[]).filter(Boolean)}catch{}pad=pads[0]||null;const dead=v=>Math.abs(v||0)<.17?0:Math.sign(v)*(Math.abs(v)-.17)/.83;let mx=(keys.d?1:0)-(keys.a?1:0),mz=(keys.w?1:0)-(keys.s?1:0),rx=(keys.e?1:0)-(keys.q?1:0),ry=0,jump=!!keys.jump,rope=!!keys.rope,restart=false;
if(pad){mx+=dead(pad.axes[0]);mz-=dead(pad.axes[1]);rx+=dead(pad.axes[2]);ry+=dead(pad.axes[3]);const b=i=>!!pad.buttons[i]&&(pad.buttons[i].pressed||pad.buttons[i].value>.35);jump=jump||b(0);rope=rope||b(7)||b(5);restart=b(9);mx+=(b(15)?1:0)-(b(14)?1:0);mz+=(b(12)?1:0)-(b(13)?1:0)}
return {mx:clamp(mx,-1,1),mz:clamp(mz,-1,1),rx:clamp(rx,-1,1),ry,jump,rope,restart}}
function target(){const a=A[cp];if(a&&p.pos[2]<a.z+5&&len(sub([a.x,a.y,a.z],p.pos))<24)return a;return null}
function physics(dt,input){t+=dt;if(input.restart&&!prevReset)reset();prevReset=input.restart;if(won)return;const {mx,mz,rx,ry,jump,rope}=input;
yaw-=rx*1.8*dt;pitch=clamp(pitch+ry*1.1*dt,.05,.8);
let forward=[Math.sin(yaw),0,Math.cos(yaw)],right=[-Math.cos(yaw),0,Math.sin(yaw)],move=add(mul(forward,mz),mul(right,mx)),m=Math.min(1,len(move));move=unit(move);
if(m>.01)p.face=Math.atan2(move[0],move[2]);let a=target();
if(jump&&!prevJump&&p.ground){p.vel[1]=11;p.ground=false;}
if(rope&&!p.block&&!p.rope&&a){const center=[a.x,a.y,a.z];if(p.ground){p.vel[1]=10;p.ground=false;}p.rope=a;p.length=clamp(len(sub(p.pos,center)),11,16);if(Math.abs(p.vel[2])<7)p.vel[2]=7;hasRoped=true;}
if(!rope){if(p.rope){const f=P[cp+1];let d=unit([f.x-p.pos[0],0,f.z-p.pos[2]]);p.vel[0]=d[0]*Math.max(14,Math.hypot(p.vel[0],p.vel[2]));p.vel[2]=d[2]*Math.max(14,Math.hypot(p.vel[0],p.vel[2]));p.vel[1]=Math.max(6,p.vel[1]);p.rope=null;}p.block=false;}
const old=p.pos.slice();
if(p.rope){let a=p.rope,center=[a.x,a.y,a.z];p.vel=add(p.vel,mul(move,18*m*dt));p.vel[2]+=7*dt;p.vel[1]-=23*dt;p.pos=add(p.pos,mul(p.vel,dt));const dv=sub(p.pos,center),d=len(dv);if(d>p.length){const n=mul(dv,1/d);p.pos=add(center,mul(n,p.length));const r=dot(p.vel,n);if(r>0)p.vel=sub(p.vel,mul(n,r));}p.ground=false;}
else{const max=13,accel=p.ground?40:19;for(let k of [0,2]){if(m>.01)p.vel[k]=mix(p.vel[k],move[k]*max*m,clamp(dt*accel/max,0,1));else p.vel[k]*=Math.pow(p.ground?.015:.72,dt)}p.vel[1]-=23*dt;p.pos=add(p.pos,mul(p.vel,dt));}
p.ground=false;for(let i=0;i<P.length;i++){const f=P[i];if(Math.abs(p.pos[0]-f.x)<f.w/2+.24&&Math.abs(p.pos[2]-f.z)<f.d/2+.24&&old[1]>=f.y-.12&&p.pos[1]<=f.y+.05&&p.vel[1]<=0){p.pos[1]=f.y;p.vel[1]=0;p.ground=true;if(p.rope){p.rope=null;p.block=true}if(i>cp){cp=i}break;}}
if(p.pos[1]<-28){falls++;spawn(cp);p.block=rope;}
for(const c of C)if(!c.got&&len(sub([c.x,c.y,c.z],add(p.pos,[0,1,0])))<2.1){c.got=true;gems++;}
if(cp===5&&p.pos[2]>P[5].z+6&&p.ground){won=true;document.getElementById('result').textContent='Кристаллы: '+gems+' из 15. Падения: '+falls+'.';dialog.classList.add('show')}
prevJump=jump;prevRope=rope;
}
let hasRoped=false;
function softDraw(mesh,M,glow){
const V=softView,eye=camera,w=canvas.width,h=canvas.height,F=h*.866;
function tr(p){if(M===I)return p;return [M[0]*p[0]+M[4]*p[1]+M[8]*p[2]+M[12],M[1]*p[0]+M[5]*p[1]+M[9]*p[2]+M[13],M[2]*p[0]+M[6]*p[1]+M[10]*p[2]+M[14]]}
function view(p){return [V[0]*p[0]+V[4]*p[1]+V[8]*p[2]+V[12],V[1]*p[0]+V[5]*p[1]+V[9]*p[2]+V[13],-(V[2]*p[0]+V[6]*p[1]+V[10]*p[2]+V[14])]}
for(const f of mesh.faces){const p=f.points,first=tr(p[0]);if(Math.abs(first[2]-eye[2])>200||Math.abs(first[0]-eye[0])>170)continue;
const n=M===I?f.n:unit([M[0]*f.n[0]+M[4]*f.n[1]+M[8]*f.n[2],M[1]*f.n[0]+M[5]*f.n[1]+M[9]*f.n[2],M[2]*f.n[0]+M[6]*f.n[1]+M[10]*f.n[2]]);
if(!glow&&f.color[1]<.78&&dot(n,sub(eye,first))<-.05)continue;
const q=p.map(v=>view(tr(v)));if(q.every(v=>v[2]<.25))continue;let clipped=[];
for(let i=0;i<q.length;i++){const a=q[i],b=q[(i+1)%q.length],av=a[2]>=.25,bv=b[2]>=.25;if(av)clipped.push(a);if(av!==bv){const t=(.25-a[2])/(b[2]-a[2]);clipped.push([mix(a[0],b[0],t),mix(a[1],b[1],t),.25]);}}
const v=clipped.map(p=>[w/2+p[0]*F/p[2],h/2-p[1]*F/p[2]]);if(v.every(a=>a[0]<0)||v.every(a=>a[0]>w)||v.every(a=>a[1]<0)||v.every(a=>a[1]>h))continue;
const depth=clipped.reduce((s,p)=>s+p[2],0)/clipped.length,fog=clamp((depth-55)/245,0,.9),light=.58+.42*Math.max(0,dot(n,[-.5,.75,-.3]));const c=f.color.map((v,i)=>Math.round(clamp(mix(v*light,[.69,.80,.83][i],fog)+glow*.12,0,1)*255));
softFaces.push({v,depth,c:'rgb('+c.join(',')+')'});
}}
function softFinish(){softFaces.sort((a,b)=>b.depth-a.depth);cx.clearRect(0,0,canvas.width,canvas.height);for(const f of softFaces){cx.fillStyle=f.c;cx.beginPath();cx.moveTo(...f.v[0]);for(let i=1;i<f.v.length;i++)cx.lineTo(...f.v[i]);cx.closePath();cx.fill();}}
function size(){const d=Math.min(devicePixelRatio||1,soft?.75:1.65),w=Math.round(canvas.clientWidth*d),h=Math.round(canvas.clientHeight*d);if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}gl.viewport(0,0,w,h)}
function render(dt){size();gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);const f=[Math.sin(yaw),0,Math.cos(yaw)];const wanted=add(p.pos,[-f[0]*9.7*Math.cos(pitch),2.8+Math.sin(pitch)*9.7,-f[2]*9.7*Math.cos(pitch)]);camera=camera?camera.map((v,i)=>mix(v,wanted[i],clamp(dt*8,0,1))):wanted;const at=add(p.pos,[f[0]*5,2.65,f[2]*5]);softFaces=[];softView=look(camera,at);const vp=matmul(persp(Math.PI/3,canvas.width/canvas.height,.12,450),look(camera,at));gl.uniformMatrix4fv(loc.uVP,false,vp);gl.uniform3fv(loc.uEye,camera);draw(staticMesh);
for(let i=0;i<28;i++){const side=i%2?1:-1,z=((i*19+t*(side*8+2))%340+340)%340-45,x=side*(21+9*(i%3)),y=5+(i%5)*6+Math.sin(i)*2;draw(carMesh,transform([x,y,z],side===1?0:Math.PI));}
for(const c of C)if(!c.got)draw(gm,transform([c.x,c.y+Math.sin(t*3+c.z)*.18,c.z],t*2),1);
const a=target();if(a){let scale=1.04+Math.sin(t*5)*.11;draw(glowMesh,transform([a.x,a.y,a.z-.10],0,[scale,scale,scale]),1)}
const bodyM=transform(p.pos,p.face);draw(rm,bodyM);for(let side of [-1,1]){const angle=p.ground?Math.sin(t*13)*Math.min(1,Math.hypot(p.vel[0],p.vel[2])/11)*.65*side:.24*side;let c=Math.cos(angle),s=Math.sin(angle);const legM=new Float32Array([1,0,0,0,0,c,s,0,0,-s,c,0,side*.22,.68,0,1]);draw(lm,matmul(bodyM,legM));}if(p.rope)draw(ropeBuffer,beamModel(add(p.pos,[.45,1.15,0]),[p.rope.x,p.rope.y,p.rope.z]),1);
if(soft)softFinish();const f0=P[cp];zone.textContent=f0.name;marks.textContent='Терраса '+(cp+1)+' / 6';progress.style.width=clamp((p.pos[2]+10)/260*100,0,100)+'%';gemState.textContent='◆ '+gems+' / 15';padState.textContent=pad?'Геймпад подключён':'Геймпад: нажми любую кнопку';
hint.textContent=won?'Маршрут завершён':p.rope?'Раскачивайся вперёд и отпусти RT / R2 на взлёте.':a?'Кольцо в зоне досягаемости. Удерживай RT / R2 или Shift.':cp===5?'Дойди до терминала!':hasRoped?'Следующее кольцо ждёт за краем террасы.':'Иди вперёд к краю террасы. Светящиеся кольца — точки захвата.';
}
function loop(ms){let dt=last?Math.min(.18,(ms-last)/1000):1/60;last=ms;const input=controller();acc+=dt;while(acc>=1/120){physics(1/120,input);acc-=1/120;}render(dt);requestAnimationFrame(loop)}
requestAnimationFrame(loop);
