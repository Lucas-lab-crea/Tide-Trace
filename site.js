(() => {
'use strict';
const $=(q,root=document)=>root.querySelector(q), $$=(q,root=document)=>[...root.querySelectorAll(q)];
const clamp=(v,min=0,max=1)=>Math.max(min,Math.min(max,v));
const mix=(a,b,t)=>a+(b-a)*t;
const blend=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
const ease=v=>(v=clamp(v),v*v*(3-2*v));
const quiet=matchMedia('(prefers-reduced-motion: reduce)');
const mast=$('.mast'),menu=$('.menu'),tech=$('.tech'),hero=$('.hero-model'),stage=$('.stage');
function menuState(open){
 menu.setAttribute('aria-expanded',String(open));mast.classList.toggle('open',open);
}
menu.onclick=()=>menuState(!mast.classList.contains('open'));
document.addEventListener('click',e=>{if(!menu.contains(e.target))menuState(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&mast.classList.contains('open')){menuState(false);menu.focus()}});
const reveal=new IntersectionObserver(entries=>entries.forEach(item=>{
 if(item.isIntersecting){item.target.classList.add('entered');reveal.unobserve(item.target)}
}),{threshold:.09});
$$('[data-in]').forEach(e=>reveal.observe(e));

// Each view selects actual assembly items by STEP group or mesh index.
// The offsets show how items fit. They are not calibrated motion paths.
const chapters=[
 ['Inside Tide Trace','Scroll to separate the assembly, or drag the slider to see how the parts fit. Drag the robot to turn it.','455 × 318 × 161 mm','Revised model dimensions',2.37,.49,0,'all'],
 ['Exploded view','The deck lifts away from the hull. Between them sit the sampling gear and the servos that turn the feet. Select a part along the edge to look closer.','52 assembly items','SolidWorks assembly',2.64,.39,1,'all'],
 ['Camera & guides','The bow camera looks between two guides. Their wide opening funnels small floating litter toward the middle. The survey log should distinguish a sighting from a confirmed pickup.','2 angled guides','Bow assembly',2.15,.32,.76,'bow'],
 ['Twin thrusters','A motor sits on each side of the stern. Varying their relative thrust turns the robot without a rudder.','2 drive units','Differential steering',4.04,-.31,.82,'drive'],
 ['Curved feet','Three feet on each side rotate on servo shafts. As the water gets shallow, the curved tips are designed to find purchase on a gentle bank.','6 curved feet','Three per side',3.48,.15,.65,'feet'],
 ['Water sampler','A servo turns the pinion. Its teeth pull a straight rack and retract the syringe plunger. The drawing shows one mechanism. Four independent samples are the survey goal.','Rack and pinion','Rotary to linear motion',5.96,.48,.91,'water'],
 ['Soil scoop','Once the robot is stationary on the bank, a separate servo swings the scoop into the surface soil. The next test is how much material stays inside as it rises.','1 scoop','Separate soil sample',6.93,-.34,.86,'soil'],
 ['Onboard control','The Raspberry Pi sits inside the electronics bay, under the lid. The control plan links the camera, drive commands and sampling events to a common timeline.','Raspberry Pi 5','Onboard computer',8.48,.68,.74,'brain'],
 ['Back together','The next field test brings the systems together. Can the robot leave the water, stop on a slope and return a soil sample with the correct location?','Water to shore','Planned field trial',8.94,.55,0,'all']
];
const posters=['whole','exploded','bow','drive','feet','water','soil','brain','whole'];
const range=$('#explode'),prev=$('#back'),next=$('#next'),rail=$('.rail');
const controls=chapters.map(([title],i)=>{
 const el=document.createElement('button');el.setAttribute('aria-label',title);
 const span=document.createElement('span');span.textContent=title;el.append(span);
 el.onclick=()=>go(i);rail.append(el);return el;
});
let current=-1,progress=0,manual=null,viewer,host,raf,active=false,dirty=true,idle=0,fast=false;
let heroPose=[0,0,1],partPose=[0,0,1],drag=null;
const canvas=document.createElement('canvas');
canvas.tabIndex=0;canvas.setAttribute('aria-label','3D robot. Drag or use arrow keys to rotate. Home resets the view.');

// One clock drives all camera moves, including jumps between nonadjacent items.
// It goes idle after the last full-detail frame.
const tour=$('#tour'),field=$('.field-pair');
let playing=false,tourTimer=0,stopY=0,tourStart=0;
let previousFrame=null,flight=null,coast=null,lastTick=0,goal=0,settleTimer=0,heroScroll=0;
const curve=t=>t*t*t*(10+t*(6*t-15));
const angle=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;
function stopTour(){
 if(!playing)return;
 clearTimeout(tourTimer);playing=false;tech.classList.remove('playing');
 tour.setAttribute('aria-pressed','false');
 $('use',tour).setAttribute('href','#play');$('span',tour).textContent='Play tour';
 if(!quiet.matches)fly(420);
}
function cue(){
 tourStart=performance.now();stopY=scrollY;clearTimeout(tourTimer);
 tourTimer=setTimeout(()=>{
  if(!playing)return;
  if(current===8){stopTour();return}
  go(current+1,true);
 },5200);
 paintSoon(true);
}
function fly(duration,from=previousFrame){
 coast=null;
 flight=from&&!quiet.matches&&viewer?{from,start:performance.now(),duration}:null;
 paintSoon(!!flight);
}
function go(i,auto=false){
 if(!auto)stopTour();
 const last=host===stage?previousFrame:null;
 i=clamp(i,0,8);
 const h=tech.offsetHeight-$('.pinned').offsetHeight;
 window.scrollTo({top:tech.offsetTop+h*i/8,behavior:'instant'});
 if(auto)stopY=scrollY;
 manual=null;partPose=[0,0,1];dirty=true;sync();
 clearTimeout(settleTimer);displayStep=goal=i;
 updateRange(i);setTitle(i);
 if(viewer){
  const ratio=$('.viewport',stage).clientWidth/$('.viewport',stage).clientHeight;
  const from=last||assemblyFrame(0,[0,0,1],null,ratio);
  fly(auto?1480:1050,from);
 }
 if(auto)cue();
}
tour.onclick=()=>{
 if(playing){stopTour();return}
 playing=true;tech.classList.add('playing');
 tour.setAttribute('aria-pressed','true');$('use',tour).setAttribute('href','#pause');
 $('span',tour).textContent='Pause tour';
 go(current===8?0:current,true);
};
document.addEventListener('visibilitychange',()=>{if(document.hidden){stopTour();coast=null}});
prev.onclick=()=>go(current-1);next.onclick=()=>go(current+1);
$$('[data-jump]').forEach(btn=>btn.onclick=()=>go(+btn.dataset.jump));
function setTitle(index){
 if(index===current)return;
 const changed=current>=0;current=index;
 const c=chapters[index];
 ['#partTitle','#partBody','#detail','#detailNote'].forEach((s,i)=>$(s).textContent=c[i]);
 $('#count').textContent=(current+1)+' / '+chapters.length;
 prev.disabled=index===0;next.disabled=index===8;
 controls.forEach((a,i)=>i===index?a.setAttribute('aria-current','step'):a.removeAttribute('aria-current'));
 if(changed&&!quiet.matches&&active){
  $$('.description > *').forEach((node,k)=>{
    node.getAnimations().forEach(a=>a.cancel());
    node.animate([{opacity:.38,transform:'translateY(12px)'},{opacity:1,transform:'translateY(0)'}],
      {duration:410,delay:k*42,fill:'backwards',easing:'cubic-bezier(.2,.7,.25,1)'});
  });
 }
 if(!viewer){
  const img=$('.still',stage);img.src='assets/'+posters[index]+'.webp';img.alt=c[0];
 }
}
const navLinks=$$('#nav a'),anchors=navLinks.map(a=>$(a.hash));
let cache,shown,displayStep=0;
function updateRange(value){
 const lo=Math.floor(value),t=ease((value-lo-.14)/.72);
 if(!viewer&&manual===null)range.value=Math.round(100*mix(chapters[lo][6],chapters[Math.min(8,lo+1)][6],t));
}
function measure(){
 const pinned=$('.pinned');
 cache={top:tech.offsetTop,travel:tech.offsetHeight-pinned.offsetHeight,heroH:$('#top').offsetHeight,
        nav:anchors.map(el=>el.offsetTop),end:$('#pilot').offsetTop};
 dirty=true;sync();
}
function paintSoon(moving=false){
 if(!viewer||!shown||document.hidden)return;
 if(moving&&!quiet.matches){
  fast=true;clearTimeout(idle);
  idle=setTimeout(()=>{fast=false;paintSoon()},135);
 }
 if(!raf)raf=requestAnimationFrame(now=>{
   raf=0;paint(now);
 });
}
function sync(){
 const top=window.scrollY,h=window.innerHeight;
 const lab=top+h>cache.top&&top<cache.top+cache.travel+h;
 const prior=shown;shown=top<cache.heroH?hero:lab?stage:null;
 active=lab;
 const night=top+29>=cache.nav[0]&&top+29<cache.nav[2]||top+29>=cache.end;
 mast.classList.toggle('solid',top>38);
 mast.classList.toggle('night',night);
 navLinks.forEach((a,i)=>{const on=top+96>=cache.nav[i]&&top+96<(cache.nav[i+1]||cache.end);
   on?a.setAttribute('aria-current','location'):a.removeAttribute('aria-current')});
 if(playing&&Math.abs(top-stopY)>2)stopTour();
 if(!quiet.matches&&top+h>cache.heroH&&top<cache.top){
   const distance=(top+h-cache.heroH)/(cache.top-cache.heroH+h);
   field.style.setProperty('--drift',((.5-distance)*8)+'%');
 }
 if(prior!==shown){flight=null;coast=null;previousFrame=null;lastTick=0}
 const p=clamp((top-cache.top)/cache.travel)*8;
 const change=Math.abs(p-progress)>.0001;
 if(change){
   clearTimeout(settleTimer);manual=null;partPose=[0,0,1];flight=null;coast=null;
   progress=p;goal=quiet.matches?Math.round(p):p;
   if(!viewer||prior!==shown||quiet.matches||!lab)displayStep=goal;
   if(!quiet.matches&&lab)settleTimer=setTimeout(()=>{
     if(manual===null&&!drag&&!flight){goal=Math.round(progress);paintSoon(true)}
   },155);
 }
 if(!viewer||!lab||quiet.matches){setTitle(Math.round(progress));updateRange(displayStep)}
 if(prior!==shown||dirty||change&&lab||shown===hero&&!quiet.matches)paintSoon(change&&lab||shown===hero&&top>0);
 dirty=false;
}
function assemblyFrame(index,pose,manual,ratio){
 const c=chapters[index],yaw=c[4]+pose[0],pitch=clamp(c[5]+pose[1],-1.52,1.52);
 const amount=manual??c[6],group=manual===null?c[7]:'all';
 const states=viewer.items.map(([id,key],i)=>{
  const value=amount;
  const move=viewer.items[i][4].map(m=>m*value);
  const match=key===group||group==='all';
  return {move,alpha:match?1:.076,glow:match&&group!=='all'?1:0};
 });
 const lo=[Infinity,Infinity,Infinity],hi=lo.map(v=>-v);
 const included=[];
 for(let i=0;i<states.length;i++){
   let [id,key,,,,pos,dim]=viewer.items[i];
   if(states[i].alpha<1)continue;
   // Favour the mechanism over the distant brackets when fitting.
   const moved=pos.map((p,n)=>p+states[i].move[n]);
   included.push([moved,dim]);
   for(let j=0;j<3;j++){
     lo[j]=Math.min(lo[j],moved[j]-dim[j]*.5);hi[j]=Math.max(hi[j],moved[j]+dim[j]*.5);
   }
 }
 const center=blend(lo,hi,.5),cy=Math.cos(yaw),sy=Math.sin(yaw),ce=Math.cos(pitch),se=Math.sin(pitch);
 let width=0,height=0;
 for(const [point,size] of included)for(let i=0;i<8;i++){
   const [x,y,z]=point.map((v,k)=>v-center[k]+size[k]*(i>>k&1?.5:-.5));
   width=Math.max(width,Math.abs(cy*x-sy*z)*2);height=Math.max(height,Math.abs(ce*y-se*(sy*x+cy*z))*2);
 }
 const span=Math.max(width,height*ratio)*1.095/pose[2];
 return {yaw,pitch,center,span,states};
}
function assembled(progress,pose,manual,ratio){
 if(quiet.matches)progress=Math.round(progress);
 const i=Math.floor(progress),t=ease((progress-i-.14)/.72);
 const a=assemblyFrame(i,pose,manual,ratio);
 if(!t||i===8)return a;
 const b=assemblyFrame(i+1,pose,manual,ratio);
 return interpolate(a,b,t,i===0||i===7);
}
function interpolate(a,b,t,stagger=false){
 if(t<=0)return a;
 if(t>=1)return b;
 const travel=Math.hypot(...a.center.map((v,k)=>v-b.center[k]));
 const arc=16*t*t*(1-t)*(1-t);
 const wide=clamp(travel/230);
 const states=a.states.map(({move,alpha,glow},k)=>{
   const other=b.states[k],group=viewer.items[k][1];
   const order={brain:0,bow:.16,drive:.3,feet:.45,water:.61,soil:.75,base:.89}[group];
   const release=b.states[0].move[0]<a.states[0].move[0]?order:1-order;
   const shift=stagger?ease((t-release*.28)/.72):t;
   const faded=mix(alpha,other.alpha,t);
   return {move:blend(move,other.move,shift),alpha:faded+(1-faded)*.32*arc*wide,glow:mix(glow,other.glow,t)};
 });
 const orbit=angle(a.yaw,b.yaw,t);
 return {states,center:blend(a.center,b.center,t),span:mix(a.span,b.span,t)+(.86*travel+Math.min(46,travel*.45))*arc,
         yaw:orbit,pitch:mix(a.pitch,b.pitch,t)+.18*arc*wide,water:b.water};
}
const markers=$$('.markers button');
let revealTime=null;
function oceanView(ratio,offset=0){
 const yaw=2.385+heroPose[0]+heroScroll+offset*.37,pitch=clamp(.465+heroPose[1]-offset*.115,.18,1.15);
 const center=[0,0,0],span=Math.max(678,ratio*(innerWidth<=700?418:456))*(1+.085*offset);
 return {yaw,pitch,span,center,states:viewer.items.map(()=>({move:center,alpha:1,glow:0})),water:true};
}
function mark({yaw,pitch,span},ratio){
 const sy=Math.sin(yaw),cy=Math.cos(yaw),sp=Math.sin(pitch),cp=Math.cos(pitch);
 const positions=[[113,57,3],[-56,68,0],[-77,-53,-150]];
 positions.forEach(([x,y,z],i)=>{
   const left=(cy*x-sy*z)/span+.5,top=.5-(cp*y-sp*(sy*x+cy*z))/span*ratio;
   markers[i].style.left=(left*100)+'%';markers[i].style.top=(top*100)+'%';
 });
 $('.markers').hidden=Math.abs(Math.atan2(Math.sin(yaw-2.385),Math.cos(yaw-2.385)))>.68||Math.abs(pitch-.465)>.34;
}
function paint(now=performance.now()){
 if(!shown||!viewer)return;
 if(host!==shown){
   host?.classList.remove('live','grabbing');host=shown;$('.viewport',host).append(canvas);
 }
 const dt=clamp(now-lastTick,1,64);lastTick=now;
 const ratio=canvas.clientWidth/canvas.clientHeight;
 if(!Number.isFinite(ratio)||!ratio)return;
 let moving=false;
 if(coast&&!drag&&!quiet.matches){
   const pose=host===hero?heroPose:partPose;
   const decay=Math.exp(-dt/178);
   pose[0]+=coast.x*(1-decay)*178;
   pose[1]=clamp(pose[1]+coast.y*(1-decay)*178,host===hero?-.28:-1.7,host===hero?.68:1.65);
   coast.x*=decay;coast.y*=decay;
   if(Math.hypot(coast.x,coast.y)<.00003)coast=null;
   else moving=true;
 }
 let frame;
 if(host===hero){
   const target=quiet.matches?0:ease(scrollY/cache.heroH)*.63;
   const diff=target-heroScroll;
   if(Math.abs(diff)>.001){heroScroll+=diff*(1-Math.exp(-dt/56));moving=true}else heroScroll=target;
   const t=revealTime===null?1:clamp((now-revealTime)/1550);
   if(t<1)moving=true;else revealTime=null;
   frame=oceanView(ratio,(1-t)**3);
 }else{
   const delta=goal-displayStep;
   if(Math.abs(delta)>.001&&!quiet.matches){
     displayStep+=delta*(1-Math.exp(-dt/90));moving=true;
   }else displayStep=goal;
   setTitle(Math.round(displayStep));updateRange(displayStep);
   let pose=partPose;
   if(playing&&!quiet.matches){
     const t=clamp((now-tourStart)/5200);
     pose=[partPose[0]+.145*ease(t),partPose[1]+.035*Math.sin(Math.PI*t),partPose[2]];
     moving=true;
   }
   frame=assembled(displayStep,pose,manual,ratio);
 }
 if(flight){
   const t=clamp((now-flight.start)/flight.duration);
   if(t<1&&!quiet.matches){
    frame=interpolate(flight.from,frame,curve(t),flight.duration>=850);
    moving=true;
   }else flight=null;
 }
 if(host===hero)mark(frame,ratio);
 else if(manual===null){
   // Show the real separation of the parts during staggered travel.
   let value=0;
   for(let i=0;i<frame.states.length;i++){
     const v=viewer.items[i][4];
     value+=Math.hypot(...frame.states[i].move)/Math.hypot(...v);
   }
   range.value=Math.round(100*value/frame.states.length);
 }
 if(moving)paintSoon(true);
 viewer.draw({...frame,fast});previousFrame=frame;
 host.classList.add('live');
}
function reset(){
 stopTour();revealTime=null;clearTimeout(settleTimer);
 if(host===hero)heroPose=[0,0,1];
 else {manual=null;displayStep=goal=current;partPose=[0,0,1];updateRange(current)}
 fly(640);
}
$$('[data-reset]').forEach(b=>b.onclick=reset);
function zoom(factor){stopTour();partPose[2]=clamp(partPose[2]*factor,.52,3);fly(295)}
$('#zin').onclick=()=>zoom(1.23);$('#zout').onclick=()=>zoom(1/1.23);
range.oninput=()=>{
 const first=manual===null;
 stopTour();clearTimeout(settleTimer);displayStep=goal=current;
 manual=Number(range.value)/100;
 if(first)fly(480);else paintSoon(true);
};
$$('.range label').forEach((b,i)=>b.onclick=()=>{
 range.value=i*100;range.oninput();fly(1070)
});
canvas.addEventListener('pointerdown',e=>{
 if(!e.isPrimary||e.button!==0)return;
 stopTour();coast=null;revealTime=null;flight=null;
 drag={lastX:e.clientX,lastY:e.clientY,time:e.timeStamp,dx:0,dy:0,x:e.clientX,y:e.clientY,pose:(host===hero?heroPose:partPose).slice(),id:e.pointerId};
 canvas.setPointerCapture(e.pointerId);host.classList.add('grabbing');
});
canvas.addEventListener('pointermove',e=>{
 if(!drag||e.pointerId!==drag.id)return;
 const pose=host===hero?heroPose:partPose;
 const elapsed=Math.max(8,e.timeStamp-drag.time);
 drag.dx=mix(drag.dx,(drag.lastX-e.clientX)*5/canvas.clientWidth/elapsed,.5);
 drag.dy=mix(drag.dy,(e.clientY-drag.lastY)*3.1/canvas.clientHeight/elapsed,.5);
 drag.time=e.timeStamp;drag.lastX=e.clientX;drag.lastY=e.clientY;
 pose[0]=drag.pose[0]-(e.clientX-drag.x)*5/canvas.clientWidth;
 pose[1]=clamp(drag.pose[1]+(e.clientY-drag.y)*3.1/canvas.clientHeight,host===hero?-.28:-1.7,host===hero?.68:1.65);
 paintSoon(true);
});
canvas.addEventListener('lostpointercapture',e=>{
 if(drag&&!quiet.matches&&e.timeStamp-drag.time<90)coast={x:clamp(drag.dx,-.003,.003),y:clamp(drag.dy,-.0018,.0018)};
 drag=null;host?.classList.remove('grabbing');paintSoon();
});
canvas.addEventListener('keydown',e=>{
 stopTour();coast=null;revealTime=null;
 const pose=host===hero?heroPose:partPose;
 if(e.key==='Home')reset();
 else if(e.key==='ArrowRight'||e.key==='ArrowLeft')pose[0]+=(e.key==='ArrowLeft'?1:-1)*.17;
 else if(e.key==='ArrowUp'||e.key==='ArrowDown')pose[1]+=(e.key==='ArrowUp'?1:-1)*.12;
 else if(host===stage&&['+','=','-'].includes(e.key))zoom(e.key==='-'?1/1.23:1.23);
 else return;
 e.preventDefault();paintSoon();
});
function fallback(){
 chapters[0][1]='Browse the CAD views with the arrows. Live rotation requires WebGL 2 in a recent browser.';
 tech.classList.remove('is-live');tech.classList.add('is-rest');viewer=null;host?.classList.remove('live');canvas.remove();document.body.classList.add('fallback');
 current=-1;setTitle(Math.round(progress));$('.drag').hidden=true;$('.view-tools').hidden=true;$('.range').hidden=true;
}
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fallback()});
async function init(){
 try{viewer=await window.tideRenderer(canvas);
 if(shown===hero&&!quiet.matches&&scrollY<1)revealTime=performance.now();
 paint();tech.classList.add('is-live');document.body.classList.add('ready')}
 catch(err){console.warn('Using CAD stills',err);fallback()}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden){measure();paintSoon()}});
window.addEventListener('resize',measure);
window.visualViewport?.addEventListener('resize',()=>paintSoon(true),{passive:true});
window.addEventListener('scroll',sync,{passive:true});
window.addEventListener('pageshow',measure);
measure();
document.addEventListener('DOMContentLoaded',init,{once:true});

// The adjacent prototype view uses the supplied photograph and a CAD still.
const wipe=$('#wipe'),frame=$('.frame');
function compare(value){
 const mode=value===0?'cad':value===100?'build':'both';
 wipe.value=value;
 frame.style.setProperty('--cut',value+'%');
 frame.classList.toggle('split',mode==='both');
 wipe.setAttribute('aria-valuetext',value+'% prototype, '+(100-value)+'% CAD');
 $$('[data-view]').forEach(b=>{
  b.classList.toggle('active',b.dataset.view===mode);
  b.setAttribute('aria-pressed',String(b.dataset.view===mode));
 });
}
wipe.oninput=()=>{frame.classList.remove('sweep');compare(+wipe.value)};
$$('[data-view]').forEach(btn=>btn.onclick=()=>{
 frame.classList.add('sweep');compare({build:100,both:50,cad:0}[btn.dataset.view]);
});
compare(50);
const cinema=$('#cinema'),video=$('video',cinema);
$$('[data-film]').forEach(b=>b.onclick=()=>{
 const model=b.dataset.film==='robot';video.src=model?'assets/robot.mp4':'assets/sampler.mp4';
 $('p',cinema).textContent=model?'Tide Trace prototype · Bench demonstration':'Water sampler · Rack and pinion in motion';
 cinema.showModal();video.play().catch(()=>{});
});
$('.close',cinema).onclick=()=>cinema.close();
cinema.addEventListener('click',e=>{if(e.target===cinema)cinema.close()});
cinema.addEventListener('close',()=>{video.pause();video.removeAttribute('src');video.load()});
const samples=[
 ['A · First water sample','Photograph the starting point. Save the time and location against sample A before moving on.'],
 ['B · Second water sample','Record local water conditions and check that the container label matches the second waypoint.'],
 ['C · Third water sample','Link sample C to its site photo. Log any floating litter as a sighting until a pickup is confirmed.'],
 ['D · Final water sample','Check the four container IDs against the route log before approaching the bank.'],
 ['Soil · Bank sample','Stop on a gentle slope. Record a separate soil ID and photograph the sampling spot so the team can find it again.']
];
const stops=$$('.points button');
stops.forEach((btn,i)=>btn.onclick=()=>{
 stops.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
 $('#sampleName').textContent=samples[i][0];$('#sampleText').textContent=samples[i][1];
});
const strip=$('.strip'),[lastPic,nextPic]=$$('.gallery-controls button');
function galleryState(){lastPic.disabled=strip.scrollLeft<2;nextPic.disabled=strip.scrollLeft+strip.clientWidth>=strip.scrollWidth-2}
[lastPic,nextPic].forEach((btn,i)=>btn.onclick=()=>strip.scrollBy({left:(i?1:-1)*(strip.children[1].offsetLeft-strip.children[0].offsetLeft),behavior:quiet.matches?'instant':'smooth'}));
strip.addEventListener('scroll',galleryState,{passive:true});window.addEventListener('resize',galleryState);galleryState();
})();
