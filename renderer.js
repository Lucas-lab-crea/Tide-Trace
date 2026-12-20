// Orthographic CAD renderer. Positions and distances are in millimetres.
// Only the live view draws. The two passes produce the material and depth,
// then add ambient occlusion, softened edges and the water reflection.
(function(){
const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in float material;
uniform mat3 camera;
uniform vec3 offset;
uniform vec4 joint;
uniform float extraSize,spin;
uniform bool mirror;
uniform vec2 ortho;
out vec3 n;
out vec3 local;
flat out int mat;
void main(){
  local=position/128.;
  vec3 pos=local,dir=normal;
  if(joint.z!=0.){
    float c=cos(joint.z),s=sin(joint.z);
    mat2 turn=mat2(c,s,-s,c);
    pos.xy=turn*(pos.xy-joint.xy)+joint.xy;
    dir.xy=turn*dir.xy;
  }
  if(joint.w>0.&&local.x<0.){
    // The plunger stem spans the end plate and the stationary barrel.
    pos.xz-=joint.w*vec2(1.,.00566);
  }
  if(extraSize>0.){
    float c=cos(spin),s=sin(spin);
    mat2 turn=mat2(c,s,-s,c);
    pos.yz=turn*pos.yz*extraSize;
    dir.yz=turn*dir.yz;
  }
  pos+=offset;
  if(mirror)pos.y=-142.-pos.y;
  vec3 q=camera*pos;
  gl_Position=vec4(q.xy*ortho,-q.z/1100.,1.);
  n=normalize(camera*dir);
  mat=int(material);
}`;
const frag = `#version 300 es
precision highp float;
in vec3 n;
in vec3 local;
flat in int mat;
uniform mat3 camera;
uniform sampler2D decal;
uniform float lightUp;
uniform float opacity;
uniform bool water;
uniform float id;
uniform vec4 joint;
layout(location=0) out vec4 result;
layout(location=1) out vec4 normals;
float stepBand(float v,float radius){return 1.-smoothstep(radius-.24,radius+.24,abs(v));}
float logo(vec2 uv){
 // Keep a clear border at every mip level, including at an oblique angle.
 vec2 padded=(uv*vec2(2000.,440.)+vec2(24.,36.))/vec2(2048.,512.);
 return texture(decal,padded,-.85).a;
}
void main(){
  vec3 N=normalize(n);
  vec3 nor=N*camera;
  vec3 p=local+vec3(-1179.5,531.4,458.8);
  vec3 white=vec3(.959,.972,.99),ink=vec3(.075,.145,.222),aqua=vec3(.17,.74,.77);
  vec3 silver=vec3(.67,.74,.79),coal=vec3(.063,.078,.096);
  vec3 base=white;
  float metal=.05,gloss=.27;
  if(mat==1){
    base=mix(vec3(.22,.42,.54),ink,.72);
    base=mix(base,aqua,stepBand(p.y-508.,1.3));
    base=mix(base,white,stepBand(p.y-513.8,2.));
    
  }else if(mat==2){
    if(p.y<518.)base=silver;
    if(abs(nor.y)>.98 && (p.z<409.||p.z>509.)){
      float a=abs(p.z-458.8);
      if((a>117.||a<58.)&&abs(mod(p.x+1396.,69.)-5.)<2.) base=ink;
    }
  }else if(mat==3){
    base=ink;
    if(abs(nor.z)>.99){
       float dx=(p.x+1237.)*sign(nor.z);
       base=mix(base,white,logo(vec2(dx/103.+.5,(561.-p.y)/22.64+.5)));
       if(abs(dx)>71. && abs(p.y-539.)<1.1)base=aqua;
    }
    if(p.y>578.)base=mix(base,aqua,stepBand(p.y-584.,1.25));
  }else if(mat==4){
    if(p.y<590.)base=ink;
  }else if(mat==5){
    base=coal;gloss=.8;
    if(nor.x>.94){
      vec2 delta=p.yz-vec2(563.1,461.7);
      float r=length(delta);
      if(r<14.)base=vec3(.17,.2,.235);
      if(r<11.)base=vec3(.015,.027,.032);
      if(r<8.)base=vec3(.04,.15,.22)*(.55+.45*sin(r*.74));
      if(r<4.)base=vec3(.008,.019,.032);
      if(length(delta-vec2(3.,-3.))<1.9)base=vec3(.68,.95,.99);
      if(abs(delta.x)>19.&&abs(delta.y)>19.)base=silver;
    }
  }else if(mat==6){
    base=vec3(.115,.274,.365);
    if(abs(nor.z)>.98)base=vec3(.175,.58,.63);
    metal=.38;
  }else if(mat==7){
    base=white;
    if(abs(nor.y)<.07 && p.y<560. && p.y>462.)base=vec3(.78,.861,.90);
    if(p.y<460.)base=ink;
  }else if(mat==8){
    base=ink;metal=.5;
    if(p.x< -1393.)base=silver;
    if(stepBand(p.x+1386.,1.)>.5)base=aqua;
    if(nor.x<-.99)base=coal;
  }else if(mat==9){base=vec3(.04,.44,.36);}
  else if(mat==10){base=silver;metal=.8;}
  else if(mat==11){base=vec3(.9,.675,.29);metal=.75;}
  else if(mat==12){base=coal;metal=.4;}
  else if(mat==13){base=vec3(.16,.65,.67);metal=.28;}
  else if(mat==14){
    base=white;metal=.2;
    if(local.x>13.5){
      float fill=smoothstep(73.5-joint.w*2.75,74.-joint.w*2.75,local.x);
      base=mix(base,vec3(.09,.76,.84),fill);
      if(mod(local.x-13.5,5.)<.46 && nor.y>.08 && nor.y<.78)base=mix(base,ink,.6*lightUp);
    }
  }
  else if(mat==15){base=vec3(.11,.74,.74);metal=.65;gloss=.67;}
  else if(mat==16){base=silver;metal=.78;gloss=.67;}
  if(mat==1||mat==3)base*=.64+.36*smoothstep(0.,21.,(mat==1?516.:590.)-p.y);
  float up=dot(nor,vec3(0,1,0));
  vec3 key=normalize(vec3(-.68,.88,.58));
  vec3 fill=normalize(vec3(.84,.24,.28));
  vec3 R=reflect(vec3(0,0,-1),N);
  float diff=max(0.,dot(N,key));
  float fd=max(0.,dot(N,fill));
  vec3 light=vec3(.50,.56,.63)+vec3(.4,.37,.335)*diff+.15*fd+.16*up;
  vec3 lit=base*light;
  if(mat==2 && opacity>.96){
    vec2 q=abs(p.xz-vec2(-1234.,457.))-vec2(97.,51.);
    lit*=1.-.32*exp(-length(max(vec2(0.),q))*.095);
    vec2 cam=abs(p.xz-vec2(-1060.,461.))-vec2(23.);
    lit*=1.-.24*exp(-length(max(vec2(0.),cam))*.1);
  }

  float edge=pow(1.-abs(N.z),4.);
  float spec=pow(max(dot(R,key),0.),14.)*.31+pow(max(dot(R,fill),0.),38.)*.41;
  lit+=vec3(.8,.91,1.)*(spec*(gloss+metal)+edge*(.12+.2*metal)+metal*(.035+.15*smoothstep(.1,.8,R.y)));
  lit+=.09*pow(max(dot(R,normalize(vec3(-.2,.84,-.52))),0.),12.);
  lit=mix(lit,aqua,.14*lightUp)+.04*lightUp;
  if(opacity<.99){lit=mix(lit,vec3(.37,.7,.78),.58*(1.-opacity));}
  result=vec4(lit,opacity);
  normals=vec4(N*.5+.5,id/255.);
}`;
const screen = `#version 300 es
precision highp float;
out vec2 uv;
void main(){
 uv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
 gl_Position=vec4(uv*2.-1.,0.,1.);
}`;
const shade = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 col;
uniform sampler2D tex;
uniform highp sampler2D depths;
uniform sampler2D norms;
uniform vec2 span;
uniform float scale;
uniform float elevation;
uniform float yaw;
uniform bool water;
uniform bool fast;
uniform vec2 resolution;
uniform vec2 tileOrigin;
uniform vec2 tileSize;
vec2 sampleUV(vec2 p){return (p*resolution-tileOrigin)/tileSize;}
float random(vec2 s){return fract(52.982*fract(dot(s,vec2(.06711056,.00583715))));}
float h(vec2 p){return (0.5-texture(depths,sampleUV(clamp(p,.0,1.))).x)*2200.;}
vec4 ocean(vec2 w){
 float pitch=max(.2,sin(elevation));
 float line=-71.*cos(elevation);
 float wave=sin(w.y*1.12+sin(w.x*.074))+sin(w.x*.038+w.y*2.23)*.64+sin(w.y*.48+sin(w.x*.046)*1.63)*1.36;
 vec2 u=vec2(w.x,(w.y-line+wave*1.8)/pitch);
 mat2 rot=mat2(cos(yaw),sin(yaw),-sin(yaw),cos(yaw));
 vec2 point=rot*u;
 vec2 q=abs(point+vec2(20.,0.))-vec2(162.,102.);
 float d=length(max(q,vec2(0.)))+min(max(q.x,q.y),0.)-26.;
 float shadow=exp(-max(d,0.)*.028);
 float ripple=0.;
 float r=length(u/vec2(1.17,1.))+wave*1.2;
 float band=sin(r*.57+sin(r*.18)+sin(u.x*.07)*.54)*.5+.5;
 ripple=exp(-abs(r-210.)*.017)*pow(band,3.2);
 float blur=clamp(-(w.y-line)/190.,0.,1.);
 vec2 coord=uv+vec2(wave*4.,wave*(2.+blur*4.))/span;
 vec4 refl=texture(tex,sampleUV(clamp(coord,.0,1.)));
 if(refl.a>.94)refl=vec4(0.);
 float alpha=shadow*.76+.46*refl.a*(1.-blur);
 vec3 c=mix(vec3(.035,.15,.23),refl.rgb,.46*refl.a);
 float shine=ripple*.23;
 float fade=smoothstep(.0,.094,min(uv.x,1.-uv.x))*smoothstep(0.,.08,uv.y)*smoothstep(-85.,-24.,line-w.y);
 return vec4(mix(c,vec3(.98,1.,1.),min(1.,shine*2.8)),min(.94,alpha+shine)*fade);
}
vec4 surface(vec2 uv){
 vec4 rgba=texture(tex,sampleUV(uv));
 vec2 w=(uv-.5)*span;
 if(rgba.a<.004||(water&&rgba.a<.92)){return water?ocean(w):vec4(0);}
 float z=h(uv);
 vec3 N=texture(norms,sampleUV(uv)).rgb*2.-1.;
 float occ=0.,weight=0.;
 float start=random(gl_FragCoord.xy)*6.28;
 vec2 dir=vec2(cos(start),sin(start));
 int count=fast?6:20;
 for(int i=0;i<20;i++){
  if(i>=count)break;
  float t=(float(i)+.35)/float(count);
  float radius=max(scale*1.25,23.*t*t);
  dir=mat2(-.7374,-.67549,.67549,-.7374)*dir;
  float dz=h(uv+dir*radius/span)-z;
  vec3 delta=vec3(dir*radius,dz);
  float d=length(delta);
  float cosA=max(0.,dot(N,delta)/max(.01,d)-.055);
  occ+=cosA*(1.-smoothstep(3.,45.,d));
  weight+=1.;
 }
 vec3 rgb=rgba.rgb*(1.-min(.62,occ/weight*1.45));
 if(!water&&rgba.a<.95){vec2 bd=min(uv,1.-uv);rgba.a*=mix(smoothstep(0.,.12,min(bd.x,bd.y)),1.,smoothstep(.12,.94,rgba.a));}
 // Fine occlusion at steps where the deck plates and ribs meet.
 float contour=.0;
 for(int i=0;i<4;i++){
   vec2 v=vec2(i==0?1.:i==1?-1.:0.,i==2?1.:i==3?-1.:0.);
   float dz=h(uv+v*scale*1.16/span)-z;
   contour+=smoothstep(.66,2.8,dz);
 }
 rgb*=1.-.075*contour;
 return vec4(rgb,rgba.a);
}
void main(){
 vec2 center=gl_FragCoord.xy/resolution;
 if(fast){col=surface(center);col.rgb*=col.a;return;}
 // Resolve four true subpixel samples in premultiplied colour.
 vec4 sum=vec4(0.);
 for(int i=0;i<4;i++){
   vec2 offset=vec2((i&1)==0?-.25:.25,i<2?-.25:.25);
   vec4 c=surface(center+offset/resolution);
   sum+=vec4(c.rgb*c.a,c.a);
 }
 col=sum*.25;
}`;
async function load(canvas){
 const gl=canvas.getContext('webgl2',{alpha:true,antialias:false,premultipliedAlpha:true,preserveDrawingBuffer:true,powerPreference:'low-power'});
 if(!gl||!window.DecompressionStream)throw Error('WebGL2 or gzip unavailable');
 const items=window.tideModel[1],moving=window.tideMotion?.[1];
 async function buffers([n,groups,str]){
 const packed=Uint8Array.fromBase64?Uint8Array.fromBase64(str):Uint8Array.from(atob(str),c=>c.charCodeAt(0));
 const raw=await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 const p=new Int16Array(raw,0,n*7),data=new Int16Array(n*7),delta=new Int16Array(raw,n*14);
 const indices=new Uint32Array(delta.length);
 for(let i=0;i<n;i++)for(let j=0;j<7;j++)data[i*7+j]=p[j*n+i];
 for(let i=0,k=0;i<delta.length;i++)indices[i]=k+=delta[i];
 const vao=gl.createVertexArray();gl.bindVertexArray(vao);
 for(const [type,buffer] of [[gl.ARRAY_BUFFER,data],[gl.ELEMENT_ARRAY_BUFFER,indices]]){
  gl.bindBuffer(type,gl.createBuffer());gl.bufferData(type,buffer,gl.STATIC_DRAW);
 }
 for(let i=0;i<3;i++){
   gl.vertexAttribPointer(i,i===2?1:3,gl.SHORT,false,14,i*6);gl.enableVertexAttribArray(i);
 }
 gl.bindVertexArray(null);
 return vao;
 }
 const detail=buffers(window.tideModel),compact=moving?buffers(window.tideMotion):detail;
 function program(vs,fs){
   const program=gl.createProgram();
   for(const [type,text] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
     const shader=gl.createShader(type);gl.shaderSource(shader,text);gl.compileShader(shader);
     if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(shader));
     gl.attachShader(program,shader);gl.deleteShader(shader);
   }
   gl.linkProgram(program);
   if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));
   const slots={};
   return {use(){gl.useProgram(program)},set(type,key,...values){
     if(!(key in slots))slots[key]=gl.getUniformLocation(program,key);
     gl['uniform'+type](slots[key],...values);
   }};
 }
 const model=program(vertex,frag),post=program(screen,shade);
 const overlays=window.tideMechanisms.overlays(gl,program);
 const [full,lod]=await Promise.all([detail,compact]);
 window.tideMotion=null;window.tideModel=null;
 const fbo=gl.createFramebuffer();
 function makeTex(unit){
   gl.activeTexture(gl.TEXTURE0+unit);
   let t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
   for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE);
   for(const p of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,p,unit===0||unit===3?gl.LINEAR:gl.NEAREST);
   return t;
 }
 const textures=[makeTex(0),makeTex(1),makeTex(2),makeTex(3)];
 const label=document.createElement('canvas');label.width=2048;label.height=512;
 label.getContext("2d").translate(24,36);
 label.getContext("2d").scale(2,2);
 label.getContext('2d').fill(new Path2D(window.tideMark),'evenodd');
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,label);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
 const aniso=gl.getExtension('EXT_texture_filter_anisotropic');
 if(aniso)gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(8,gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
 const viewportLimit=Math.min(...gl.getParameter(gl.MAX_VIEWPORT_DIMS));
 let W=0,H=0,fbWidth=0,fbHeight=0;
 function allocate(w,h){
   fbWidth=w;fbHeight=h;
   gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
   for(let i=0;i<3;i++){
     gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,textures[i]);
     gl.texImage2D(gl.TEXTURE_2D,0,i===1?gl.DEPTH_COMPONENT24:gl.RGBA8,w,h,0,i===1?gl.DEPTH_COMPONENT:gl.RGBA,i===1?gl.UNSIGNED_INT:gl.UNSIGNED_BYTE,null);
     gl.framebufferTexture2D(gl.FRAMEBUFFER,i===1?gl.DEPTH_ATTACHMENT:i===0?gl.COLOR_ATTACHMENT0:gl.COLOR_ATTACHMENT1,gl.TEXTURE_2D,textures[i],0);
   }
   gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]);
   if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Framebuffer incomplete');
 }
 function draw({yaw,pitch,center,span,states,water=false,fast=false,action}){
   const w=canvas.clientWidth,h=canvas.clientHeight;
   if(!w||!h)return;
   // Size for the actual screen, including browser pinch zoom. Use tiled
   // supersampling at rest so a large Retina canvas needs no giant depth buffer.
   const density=devicePixelRatio*(window.visualViewport?.scale||1);
   const dpr=Math.min(fast?Math.max(1.16,Math.min(density,2)):Math.max(1.32,Math.min(density,3.5)),
     Math.sqrt((fast?1850000:6200000)/(w*h)),Math.min(4096,viewportLimit/2)/Math.max(w,h));
   const rw=Math.round(w*dpr),rh=Math.round(h*dpr);
   if(W!==rw||H!==rh){W=canvas.width=rw;H=canvas.height=rh}
   const ss=fast?1:2;
   const step=fast?Math.max(W,H):1344;
   const tw=Math.ceil(W/Math.ceil(W/step)),th=Math.ceil(H/Math.ceil(H/step));
   const margin=Math.ceil(46*W/span)+3;
   const gx=tw===W?0:Math.min(margin,290),gy=th===H?0:Math.min(margin,290);
   const bw=tw+2*gx,bh=th+2*gy;
   if(fbWidth!==bw*ss||fbHeight!==bh*ss)allocate(bw*ss,bh*ss);
   const height=span*h/w;
   const c=Math.cos(yaw),s=Math.sin(yaw),a=Math.cos(pitch),b=Math.sin(pitch);
   const mat=[c,-b*s,a*s, 0,a,b, -s,-b*c,a*c];
   for(let y=0;y<H;y+=th)for(let x=0;x<W;x+=tw){
   gl.viewport((gx-x)*ss,(gy-y)*ss,W*ss,H*ss);
   gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.bindVertexArray(fast?lod:full);
   model.use();model.set('1i','decal',3);model.set('Matrix3fv','camera',false,mat);model.set('2f','ortho',2/span,2/height);
   // Draw the focused parts first. Ghosts only occupy previously empty pixels.
   for(let pass=0;pass<2;pass++){
    if(pass===1&&water)break;
    model.set('1i','mirror',0);
    if(pass===1)gl.depthFunc(gl.LEQUAL);
    if(pass===1){gl.depthRange(.86,1);}
    for(let i=0;i<items.length;i++){
      const [id,group,start,len]=items[i],{move,alpha,glow}=states[i];
      if((alpha<.485)!==!!pass||alpha<.006)continue;
      if(water&&[8,598,599,620,641,708,691,738].includes(id))continue;
      const joint=action?.joints[id];
      if(joint){
        model.set('4f','joint',...joint);
        if(fast)gl.bindVertexArray(full);
      }
      model.set('1f','id',i+1);model.set('1f','lightUp',glow);model.set('1f','opacity',alpha);
      model.set('3f','offset',move[0]-center[0],move[1]-center[1],move[2]-center[2]);
      if(fast&&moving&&!joint)gl.drawElements(gl.TRIANGLES,moving[i][1],gl.UNSIGNED_INT,moving[i][0]*4);
      else gl.drawElements(gl.TRIANGLES,len,gl.UNSIGNED_INT,start*4);
      if(joint){
        model.set('4f','joint',0,0,0,0);
        if(fast)gl.bindVertexArray(lod);
      }
    }
    if(!pass&&action?.extras.length){
      overlays.draw(model,action.extras,center);
      gl.bindVertexArray(fast?lod:full);
    }
   }
   if(water){
     gl.depthRange(1,1);gl.depthFunc(gl.EQUAL);
     model.set('3f','offset',0,0,0);model.set('1i','mirror',1);model.set('1f','opacity',.84);
     for(let i=0;i<items.length;i++){
       const [id,group,start,len]=items[i];
       if(len>20000||group==='water'||group==='soil')continue;
       if(fast&&moving)gl.drawElements(gl.TRIANGLES,moving[i][1],gl.UNSIGNED_INT,moving[i][0]*4);
      else gl.drawElements(gl.TRIANGLES,len,gl.UNSIGNED_INT,start*4);
     }
   }
   gl.depthRange(0,1);gl.bindVertexArray(null);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.disable(gl.DEPTH_TEST);
   post.use();
   post.set('1i','tex',0);post.set('1i','depths',1);post.set('1i','norms',2);
   post.set('1i','water',water);post.set('1i','fast',fast);
   post.set('2f','span',span,height);post.set('1f','scale',span/(W*ss));post.set('1f','elevation',pitch);post.set('1f','yaw',yaw);
   post.set('2f','resolution',W,H);post.set('2f','tileOrigin',x-gx,y-gy);post.set('2f','tileSize',bw,bh);
   gl.viewport(x,y,Math.min(tw,W-x),Math.min(th,H-y));
   gl.drawArrays(gl.TRIANGLES,0,3);
   if(action)overlays.wake(action.extras,center,mat,span,height,W,H,x,y,tw,th,gx,gy,bw,bh);
   }
 }
 return {draw,items};
}
window.tideRenderer=load;
})();
