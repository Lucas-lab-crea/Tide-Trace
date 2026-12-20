// Detail demonstrations in the centred STEP coordinate system, in mm.
// The source has plain cylindrical drive units. Blades, wake and plunger
// link are illustrative overlays, never added to the assembled CAD geometry.
(() => {
'use strict';
const tau=2*Math.PI;
const ease=t=>(t=Math.min(1,Math.max(0,t)),t*t*(3-2*t));
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
// Bore centre X and angle of the outermost point of each curved foot.
const feet=new Map([[3,[-189.98,-1.01]],[4,[44.62,-1.29]],[5,[-189.98,-.37]],
                   [6,[45.02,-1.77]],[725,[-82.77,-1.23]],[737,[-82.48,-.88]]]);
const axes={feet:3,drive:0,soil:710,water:749};
function fit(id,group,move,position,size){
 const foot=feet.get(id);
 if(foot){
   move[2]=Math.sign(move[2])*67*.65;
   return [[foot[0],-28.71,position[2]],[130,130,27]];
 }
 if(id===710){
   move[2]=-25*.86;
   return [[48,-53,position[2]],[117,78,26]];
 }
 if(id===0||id===1)return [[-230,-65.71,position[2]],[162,58,45]];
 if(id===749){
   // Pull the rack clear of the housing to make the teeth visible.
   move[1]+=2.5;
   return [[position[0]-7,position[1],position[2]],[165,12,11]];
 }
 if(id===738||id===752)move[1]-=6;
 return [position,size];
}
function clock(items){
 const keys=Object.keys(axes),indices=keys.map(k=>items.findIndex(i=>i[0]===axes[k]));
 const time={drive:0,feet:0,water:0,soil:0};
 return (states,dt)=>{
   let active=false;
   for(let i=0;i<keys.length;i++){
     const key=keys[i],weight=states[indices[i]].glow;
     if(weight<.001)time[key]=0;
     else if(weight>.85&&dt>0){
       active=true;
       time[key]+=dt*ease((weight-.85)/.15);
     }
   }
   const phase=time.water%3.8;
   const stroke=14*(ease((phase-.22)/1.41)-ease((phase-2.12)/1.32));
   const scoop=time.soil%4.05;
   const dip=-.95+1.2*ease(scoop/1.18)+.74*ease((scoop-1.43)/1.04)-1.94*ease((scoop-2.95)/1.1);
   // Keep the unmodified states for camera interpolation. Anchor all actions
   // to the part, including while the viewer is orbiting or zooming.
   const joints={},extras=[];
   for(let i=0;i<items.length;i++){
     const [id,key,,,,p]=items[i],{move,glow}=states[i];
     if(!glow||!Object.hasOwn(axes,key))continue;
     const k=ease(glow);
     if(feet.has(id)){
       const [x,start]=feet.get(id);
       joints[id]=[x,-28.71,wrap(-Math.PI/2-start-time.feet*tau/3.25)*k,0];
     }else if(id===710)joints[id]=[41.805,-28.71,dip*k,0];
     else if(id===752)joints[id]=[-71.09,-42.71,(stroke+1.1)/14*k,0];
     else if(id===749){
       joints[id]=[0,0,0,stroke*k];
       extras.push({type:'link',at:[-51.06+move[0]-stroke*k,-30.91+move[1],21.53+move[2]],k,spin:0});
     }else if(id===751)joints[id]=[0,0,0,stroke*k];
     else if(id===0||id===1){
       const at=[p[0]-39+move[0],p[1]+move[1],p[2]+move[2]];
       const t=time.drive;
       extras.push({type:'rotor',at,k,spin:1.2*id+t*7.9-.72*Math.sin(t*2.35),time:t,seed:id});
     }
   }
   return {active,joints,extras};
 };
}

// Parametric surfaces with smooth normals. Reuse one small VAO per shape.
function surface(gl,build){
 const data=[],triangles=[];
 const normalize=v=>{const m=Math.hypot(...v)||1;return v.map(s=>s/m)};
 const diff=(a,b)=>a.map((v,i)=>v-b[i]);
 function patch(rows,cols,material,point){
   const index=data.length/7;
   for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
     const u=i/cols,v=j/rows,h=.0001;
     const du=diff(point(Math.min(1,u+h),v),point(Math.max(0,u-h),v));
     const dv=diff(point(u,Math.min(1,v+h)),point(u,Math.max(0,v-h)));
     const [a,b,c]=du,[x,y,z]=dv;
     const normal=normalize([b*z-c*y,c*x-a*z,a*y-b*x]);
     data.push(...point(u,v).map(x=>x*128),...normal,material);
     if(i&&j){
       const end=index+j*(cols+1)+i;
       triangles.push(end-cols-2,end-cols-1,end,end-cols-2,end,end-1);
     }
   }
 }
 function cylinder(start,end,r0,r1,material){
   patch(1,40,material,(u,v)=>{
     const r=r0+(r1-r0)*v;
     return [start+(end-start)*v,r*Math.cos(tau*u),r*Math.sin(tau*u)];
   });
 }
 build(patch,cylinder);
 const vao=gl.createVertexArray();gl.bindVertexArray(vao);
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
 for(let i=0;i<3;i++){
   gl.vertexAttribPointer(i,i===2?1:3,gl.FLOAT,false,28,i*12);gl.enableVertexAttribArray(i);
 }
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
 gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(triangles),gl.STATIC_DRAW);
 gl.bindVertexArray(null);
 return ()=>{gl.bindVertexArray(vao);gl.drawElements(gl.TRIANGLES,triangles.length,gl.UNSIGNED_SHORT,0)};
}
function rotor(patch,cylinder){
 cylinder(-3.5,0,5.8,6.6,16);
 cylinder(-9,-3.5,4.25,4.9,15);
 cylinder(-10,-9,3.5,4.25,16);
 cylinder(-11.7,-10,.01,3.5,16);
 for(let blade=0;blade<3;blade++){
   patch(19,22,15,(u,v)=>{
     const t=tau*u,r=3.8+v*15.7;
     const a=blade*tau/3+.84*v-.31*v*v;
     const chord=(2.8+5*v)*Math.sqrt(1-v*v+.0001)*Math.cos(t);
     const tilt=.86-.58*v,thick=(.88-.56*v)*Math.sin(t)*Math.sqrt(1-v*v+.0001);
     const side=chord*Math.cos(tilt)-thick*Math.sin(tilt);
     return [-6.1+chord*Math.sin(tilt)+thick*Math.cos(tilt),
             r*Math.cos(a)-side*Math.sin(a),r*Math.sin(a)+side*Math.cos(a)];
   });
 }
}
function link(patch,cylinder){
 cylinder(0,49.35,2,2,16);
 cylinder(0,3,3.25,3.25,15);
 cylinder(46.3,49.35,3.25,3.25,15);
}

// Each droplet has a repeatable launch time and velocity. The first few
// millimetres stay tight to the blade tips before the wake spreads aft.
const sprayVertex=`#version 300 es
precision highp float;
uniform mat3 camera;
uniform vec3 origin;
uniform vec2 ortho;
uniform float time,seed,scale,strength;
out float opacity,foam;
out vec2 direction;
float hash(float v){return fract(sin(v*17.839+seed*3.15)*9411.437);}
void main(){
 float i=float(gl_VertexID);
 float u=hash(i+73.),v=hash(i+4321.),w=hash(i+1700.),q=hash(i+354.);
 float age=fract(time*(.9+.57*w)+u);
 float launch=time-age/(.9+.57*w);
 float spin=launch*7.9-.72*sin(launch*2.35);
 float side=spin+seed*1.2+mod(i,3.)*2.094395+.45;
 bool tip=i<560.;
 float az=side+age*3.7+(q-.5)*(tip?.38:5.)+v*age*1.4;
 float r=(tip?16.+v*3.:3.+15.*v)+(2.+15.*q)*age;
 float dx=(54.+39.*w)*age;
 vec3 offset=vec3(-6.7-dx,cos(az)*r+age*(13.*v-4.)-10.*age*age,sin(az)*r);
 vec3 p=camera*(origin+offset);
 gl_Position=vec4(p.xy*ortho,-p.z/1100.,1.);
 float radius=.19+.51*q*q+.42*age;
 foam=step(.91,v)*step(560.,i);
 gl_PointSize=clamp((1.+foam*.38)*radius*scale*2.2,1.15,28.);
 direction=normalize((camera*vec3(-1.,-.4*sin(az),.4*cos(az))).xy+vec2(.001));
 opacity=strength*mix(.32,.95,w)*smoothstep(.0,.09,age)*(1.-smoothstep(.38,1.,age));
}`;
const sprayFragment=`#version 300 es
precision highp float;
uniform highp sampler2D depths;
uniform vec2 resolution,tileOrigin,tileSize;
in float opacity,foam;
in vec2 direction;
out vec4 color;
void main(){
 vec2 xy=gl_FragCoord.xy;
 if(gl_FragCoord.z>texture(depths,(xy-tileOrigin)/tileSize).r+.0001)discard;
 vec2 uv=gl_PointCoord*2.-1.;uv.y=-uv.y;
 vec2 p=vec2(dot(uv,direction),dot(uv,vec2(-direction.y,direction.x)));
 float r=length(p*vec2(1.,mix(1.8,1.,foam)));
 float edge=1.-smoothstep(.58,1.,r);
 float glint=1.-smoothstep(.05,.45,length(uv-vec2(-.32,.32)));
 float body=mix(1.-.48*r,.28+.7*smoothstep(.3,.77,r),foam);
 vec2 d=min(xy,resolution-xy)/resolution;
 float alpha=edge*opacity*clamp(body+.9*glint,0.,1.)*smoothstep(.0,.065,min(d.x,d.y));
 vec3 light=mix(vec3(.20,.74,.88),vec3(.95,1.,1.),min(1.,opacity+glint));
 color=vec4(light*alpha,alpha);
}`;
function overlays(gl,program){
 const shapes={};
 let spray;
 function draw(model,extras,center){
   for(const {at,k,type,spin} of extras){
     if(k<.001)continue;
     if(!shapes[type])shapes[type]=surface(gl,type==='rotor'?rotor:link);
     model.set('3f','offset',...at.map((v,i)=>v-center[i]));
     model.set('1f','extraSize',k);
     model.set('1f','spin',spin);
     model.set('1f','opacity',k);
     model.set('1f','lightUp',1);
     shapes[type]();
   }
   model.set('1f','extraSize',0);
 }
 function wake(extras,center,mat,span,height,W,H,x,y,tw,th,gx,gy,bw,bh){
   if(!extras.length||!extras[0].time)return;
   if(!spray)spray=program(sprayVertex,sprayFragment);
   spray.use();
   spray.set('Matrix3fv','camera',false,mat);
   spray.set('2f','ortho',2/span,2/height);
   spray.set('1f','scale',W/span);
   spray.set('1i','depths',1);
   spray.set('2f','resolution',W,H);
   spray.set('2f','tileOrigin',x-gx,y-gy);
   spray.set('2f','tileSize',bw,bh);
   gl.viewport(0,0,W,H);gl.enable(gl.SCISSOR_TEST);gl.scissor(x,y,tw,th);
   gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
   for(const {at,time,seed,k} of extras){
     spray.set('1f','time',time);
     spray.set('1f','seed',seed);
     spray.set('1f','strength',k*ease(time/.6));
     spray.set('3f','origin',...at.map((v,i)=>v-center[i]));
     gl.drawArrays(gl.POINTS,0,1850);
   }
   gl.disable(gl.SCISSOR_TEST);gl.disable(gl.BLEND);
 }
 return {draw,wake};
}
window.tideMechanisms={fit,clock,overlays};
})();
