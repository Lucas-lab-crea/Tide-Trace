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
const returnView=new IntersectionObserver(entries=>{
 for(const event of entries){
  if(event.isIntersecting)event.target.classList.add('seen');
  else event.target.classList.remove('seen');
 }
},{threshold:.18});
for(const node of $$('.sight,.pinned'))returnView.observe(node);


// Each view selects actual assembly items by STEP group or mesh index.
// The offsets show how items fit. They are not calibrated motion paths.
const chapters=[
 ['Water to shore','At night, carrying instruments across a bank can slow a survey. We’re designing one robot to log water, soil and air data by time and GPS.','455 × 318 × 161 mm','Revised model dimensions',2.37,.49,0,'all'],
 ['Exploded view','We plan to combine water, soil and air sensors with a light meter. Select a part to see how the robot moves and collects samples.','52 assembly items','SolidWorks assembly',2.64,.39,1,'all'],
 ['Camera & guides','The camera would flag floating litter for the guides to collect. If an animal appears or the image is unclear, the robot must stop approaching and collecting.','2 angled guides','Bow assembly',2.15,.32,.76,'bow'],
 ['Twin thrusters','Two motors drive the robot from the stern. Varying the thrust on each side lets it turn without a rudder.','2 drive units','Illustrative propellers and wake',3.97,-.26,.82,'drive'],
 ['Curved feet','Three feet on each side rotate on servo shafts. The curved tips are designed to grip a gentle bank as the water gets shallow.','6 curved feet','Three per side',3.39,.398,.65,'feet'],
 ['Water sampler','A pinion pulls the rack to draw water into a syringe. The model shows one sampler. We plan four independent samples, alongside pH, turbidity and conductivity readings.','Rack and pinion','Rotary to linear motion',5.94,-.25,.91,'water'],
 ['Soil scoop','On the bank, a separate servo lowers the scoop into the topsoil and lifts it back up. Our next test will measure how much soil stays in the scoop.','1 scoop','Separate soil sample',6.88,-.28,.86,'soil'],
 ['Onboard control','The Raspberry Pi sits under the lid. We plan to sync time-stamped images, readings and sample IDs to the cloud to track microclimate changes over time.','Raspberry Pi 5','Onboard computer',8.48,.68,.74,'brain'],
 ['Back together','Can the robot climb a gentle bank with its samples intact? Our next test will check. Open Habitat Agent to see how a survey team could use the readings.','Water to shore','Planned field trial',8.94,.55,0,'all']
];
const posters=['whole','exploded','bow','drive','feet','water','soil','brain','whole'];
const range=$('#explode'),prev=$('#back'),next=$('#next'),rail=$('.rail');
const controls=chapters.map(([title],i)=>{
 const el=document.createElement('button');el.style.setProperty('--stop',i);el.setAttribute('aria-label',title);
 const span=document.createElement('span');span.textContent=title;el.append(span);
 el.onclick=()=>go(i);rail.append(el);return el;
});
let current=-1,progress=0,manual=null,viewer,host,raf,active=false,dirty=true,idle=0,fast=false;
let heroPose=[0,0,1],partPose=[0,0,1],drag=null;
const canvas=document.createElement('canvas');
canvas.tabIndex=0;canvas.setAttribute('aria-label','3D robot. Drag or use arrow keys to rotate. Home resets the view.');

// One clock drives all camera moves, including jumps between nonadjacent items.
// It goes idle after the last full-detail frame.
const tour=$('#tour'),field=$('.habitat');
const motion=$('#motion');
let running=!quiet.matches,mechanisms;
function toggleMotion(enabled){
 running=enabled;
 $('use',motion).setAttribute('href',enabled?'#pause':'#play');
 motion.title=$('span',motion).textContent=enabled?'Pause motion':'Run motion';
 motion.setAttribute('aria-label',motion.title);
}
toggleMotion(running);
motion.onclick=()=>{stopTour();toggleMotion(!running);paintSoon(running)};
quiet.addEventListener('change',()=>{toggleMotion(!quiet.matches);paintSoon()});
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
$$('[data-jump]').forEach(btn=>btn.onclick=()=>travelTo(tech,+btn.dataset.jump));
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
// The same cross-section of a water surface appears on the instrument stage
// and in the short transition between distant anchors. Rasterize it once.
const passage=$('.passage'),curtain=$('.tide-cut'),traces=$('.depth canvas');
function profile(){
 const {width:w,height:h}=traces,ctx=traces.getContext('2d');
 const step=w/250;
 for(let row=0;row<78;row++){
  const t=row/77,ratio=1.4*t-.3;
  ctx.beginPath();
  for(let i=0;i<=250;i++){
   const x=i/250;
   const y=.38+.42*t+.148*Math.sin(x*7+ratio*3)+.062*Math.cos(x*13.7+ratio*5.3)+.023*Math.sin(x*17+1.4*ratio);
   ctx.lineTo(i*step,h*y);
  }
  const weight=Math.sin(t*Math.PI)**1.4;
  ctx.strokeStyle='rgba('+Math.floor(40+94*weight)+','+Math.floor(159+76*weight)+',220,'+weight*(row%5?.53:.89)+')';
  ctx.lineWidth=row%5?.96:1.45;
  ctx.stroke();
 }
 const echo=document.createElement('canvas');
 echo.width=w;echo.height=h;
 echo.getContext('2d').drawImage(traces,0,0);
 $('.tide-fill').append(echo);
}
let painted=false;
function needProfile(){if(!painted){profile();painted=true}}
const prepareStage=new IntersectionObserver(events=>{
 if(events.some(e=>e.isIntersecting)){needProfile();prepareStage.disconnect()}
},{rootMargin:'400px'});
prepareStage.observe(tech);

// Keep the selected item in view while moving between designs of the mast.
const cursor=document.createElement('span');
cursor.className='nav-current';cursor.setAttribute('aria-hidden','true');
$('#nav').append(cursor);
let navIndex=-2;
function trackChapter(index,reset=false){
 if(index===navIndex&&!reset)return;
 const before=navIndex;
 navIndex=index;
 if(before>=0)navLinks[before].removeAttribute('aria-current');
 const target=navLinks[index];
 cursor.hidden=!target;
 if(!target)return;
 target.setAttribute('aria-current','location');
 cursor.style.transform='translateX('+target.offsetLeft+'px) scaleX('+target.offsetWidth+')';
}

// Neighbours use a direct, cancellable scroll. Crossing the long, pinned
// breakdown takes a single cut, so skipped parts never spin past the viewer.
let navigation=null;
function cancelTravel(){
 if(!navigation)return;
 cancelAnimationFrame(navigation.raf);
 navigation.effect?.cancel();
 passage.hidden=true;
 navigation=null;
}
function setDestination(id){
 if(location.hash!=='#'+id)history.pushState(null,'','#'+id);
}
function travelTo(target,component=null){
 cancelTravel();
 stopTour();
 const start=scrollY,limit=document.documentElement.scrollHeight-innerHeight;
 const end=clamp(target.offsetTop,0,limit),delta=end-start;
 const done=()=>{
  setDestination(target.id);
  if(component!==null)go(component);
  else{
   window.scrollTo({top:end,behavior:'instant'});
   sync();
  }
  const focusTo=component!==null?controls[component]:target;
  if(component===null&&!target.hasAttribute('tabindex'))target.tabIndex=-1;
  focusTo.focus({preventScroll:true});
 };
 if(quiet.matches||!curtain.animate||Math.abs(delta)<4&&component===null){done();return}
 const trip=navigation={};
 if(Math.abs(delta)<innerHeight*1.36&&component===null){
  const time=performance.now(),duration=clamp(Math.abs(delta)*.8,380,790);
  function frame(now){
   const u=clamp((now-time)/duration);
   if(u===1){navigation=null;done();return}
   const f=1-(1-u)**3*(1+2.8*u);
   window.scrollTo({top:start+f*delta,behavior:'instant'});
   trip.raf=requestAnimationFrame(frame);
  }
  trip.raf=requestAnimationFrame(frame);
  return;
 }
 needProfile();
 passage.hidden=false;
 const from=delta>0?104:-140,to=delta>0?-140:104;
 const position=n=>({transform:'translate3d(0,'+n+'%,0)'});
 // The two parts share the fully covered frame even when loading WebGL takes a beat.
 trip.effect=curtain.animate([position(from),position(-18)],{duration:350,easing:'cubic-bezier(.48,0,.25,1)',fill:'both'});
 trip.effect.onfinish=()=>{
  if(navigation!==trip)return;
  trip.effect.cancel();
  try{done()}catch(error){cancelTravel();throw error}
  trip.effect=curtain.animate([position(-18),position(to)],{duration:460,easing:'cubic-bezier(.52,0,.16,1)',fill:'both'});
  trip.effect.onfinish=()=>{if(navigation===trip)cancelTravel()};
 };
}
document.addEventListener('click',e=>{
 if(e.defaultPrevented||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button)return;
 const a=e.target.closest('a[href^="#"]');
 if(!a||a.hasAttribute('download')||a.target)return;
 const target=document.getElementById(a.hash.slice(1));
 if(!target||target.tagName!=='SECTION')return;
 e.preventDefault();
 travelTo(target);
});
for(const event of ['wheel','touchstart','pointerdown','popstate','pagehide']){
 window.addEventListener(event,cancelTravel,{passive:true});
}
document.addEventListener('keydown',e=>{
 if(['Escape','ArrowDown','ArrowUp','PageUp','PageDown','Home','End',' '].includes(e.key))cancelTravel();
});
quiet.addEventListener('change',cancelTravel);
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelTravel()});
window.addEventListener('resize',cancelTravel);

// Move at the margins of each screen, leaving content steady for reading.
// No frame loop runs between scroll events.
const lead=$('.hero .intro'),mission=$('#mission'),bottom=$('.depth');
const arrivalSections=[$('#agent'),$('#fieldwork'),$('#prototype'),$('#team'),$('#workshop'),$('#pilot')];
const arrivalNodes=arrivalSections.map(s=>$('.workspace,.comparison,.expedition,.leaders,.gallery,.soundings',s));
let arriving=[];
function setArrivals(){
 arriving=arrivalSections.map(s=>s.offsetTop);
 trackChapter(navIndex,true);
}
function parallax(top,h,lab){
 if(quiet.matches||innerWidth<881)return;
 if(top<=cache.heroH+32){
  const t=ease(top/cache.heroH);
  lead.style.translate='0 '+(t*7.6).toFixed(2)+'vh';
  lead.style.opacity=String(1-ease((t-.17)/.66));
 }
 if(top+h>=cache.heroH-32&&top<cache.missionEnd+32){
  const t=clamp((top+h-cache.heroH)/(cache.missionEnd-cache.heroH+h));
  field.style.setProperty('--drift',((.5-t)*8)+'%');
  field.style.opacity=String(1-ease((top-cache.heroH)/(cache.missionEnd-cache.heroH))*.72);
 }
 if(lab){
  const t=clamp((top-cache.top)/cache.travel);
  bottom.style.transform='translate3d('+(-8*t)+'%,0,0) scaleY('+(1-.22*Math.sin(Math.PI*t))+')';
 }
 for(let i=0;i<arriving.length;i++){
  const dist=arriving[i]-top;
  const amount=ease((dist/h-.05)/.92);
  const node=arrivalNodes[i];
  if(node._depth===amount)continue;
  node._depth=amount;
  node.style.setProperty('--approach',amount.toFixed(4));
 }
}
function clearParallax(){
 lead.style.removeProperty('translate');lead.style.removeProperty('opacity');
 field.style.removeProperty('opacity');field.style.removeProperty('--drift');bottom.style.removeProperty('transform');
 sync();
}
quiet.addEventListener('change',clearParallax);
matchMedia('(min-width:881px)').addEventListener('change',clearParallax);

function updateRange(value){
 const lo=Math.floor(value),t=ease((value-lo-.14)/.72);
 if(!viewer&&manual===null)range.value=Math.round(100*mix(chapters[lo][6],chapters[Math.min(8,lo+1)][6],t));
}
function measure(){
 const pinned=$('.pinned');
 cache={top:tech.offsetTop,travel:tech.offsetHeight-pinned.offsetHeight,heroH:$('#top').offsetHeight,
        missionEnd:$('#agent').offsetTop,prototype:$('#prototype').offsetTop,
        business:$('#business-model').offsetTop,economics:$('#economics').offsetTop,
        routes:$('#fieldwork').offsetTop,nav:anchors.map(el=>el.offsetTop),end:$('#pilot').offsetTop,workshop:$('#workshop').offsetTop};
 setArrivals();dirty=true;sync();
}
function paintSoon(moving=false){
 if(!viewer||!shown||document.hidden)return;
 if(moving&&(!quiet.matches||running)){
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
 const headerY=top+29;
 const night=(headerY>=cache.nav[0]&&headerY<cache.routes)
   ||(headerY>=cache.top&&headerY<cache.prototype)
   ||(headerY>=cache.business&&headerY<cache.economics)||headerY>=cache.workshop;
 mast.classList.toggle('solid',top>38);
 mast.classList.toggle('night',night);
 const switched=mast.classList.contains('inside')!==(top+96>=cache.heroH);
 mast.classList.toggle('inside',top+96>=cache.heroH);
 trackChapter(top+96>=cache.end?-1:cache.nav.findLastIndex(t=>t<=top+96),switched);
 if(playing&&Math.abs(top-stopY)>2)stopTour();
 parallax(top,h,lab);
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
   // Frame the entire sweep and keep the bearings seated in working views.
   if(key===group)[pos,dim]=window.tideMechanisms.fit(id,key,states[i].move,pos,dim);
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
 const detail=host===stage&&manual===null&&current>=3&&current<=6;
 if(motion.hidden===detail)motion.hidden=!detail;
 const action=host===stage?mechanisms(frame.states,detail&&running&&!document.hidden?dt/1000:0):null;
 if(moving||action?.active)paintSoon(true);
 viewer.draw({...frame,fast,action});previousFrame=frame;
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
 mechanisms=window.tideMechanisms.clock(viewer.items);
 if(shown===hero&&!quiet.matches&&scrollY<1)revealTime=performance.now();
 paint();tech.classList.add('is-live');document.body.classList.add('ready')}
 catch(err){console.warn('Using CAD stills',err);fallback()}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden){measure();paintSoon()}});
window.addEventListener('resize',measure);
new ResizeObserver(measure).observe($('#agent'));
window.visualViewport?.addEventListener('resize',()=>paintSoon(true),{passive:true});
window.addEventListener('scroll',sync,{passive:true});
window.addEventListener('pageshow',measure);
measure();
document.addEventListener('DOMContentLoaded',init,{once:true});

// A lightweight relief illustration of tidal channels. Draw the stationary
// contour field once at display resolution and reveal the route above it.
const shore=$('.soundings canvas');
let chartWidth=0;
function drawShore(){
 const width=Math.min(2560,Math.round(shore.clientWidth*Math.min(devicePixelRatio,2.5)));
 if(!width||width===chartWidth)return;
 chartWidth=width;
 shore.width=width;shore.height=Math.round(width*.72);
 const ctx=shore.getContext('2d');
 ctx.scale(width/1000,width/1000);
 const {sin,cos,exp}=Math;
 const mound=(x,y,w,h)=>exp(-((x/w)**2+(y/h)**2));
 const rise=(x,y)=>{
   const channel=y+58*sin(x*.0064+1.2)-18*sin(x*.019);
   const shelf=152*mound(x-510,channel-240,174,90)+93*mound(x-888,channel-123,187,132);
   const bank=124*mound(x-868,channel-548,264,98)+80*mound(x-372,channel-692,182,83);
   return (shelf+bank)*(1+.078*sin(x*.034+y*.021)+.052*cos(x*.017-y*.037))
     +5*sin(x*.024+y*.05)+3*sin(x*.074-y*.01)+2*sin(x*.124+y*.09);
 };
 ctx.lineCap='round';
 for(let y=16;y<800;y+=5){
   const points=[],line=ctx.createLinearGradient(90,0,1000,0);
   for(let x=90;x<=1000;x+=5){
     const h=rise(x,y);
     points.push([x,y-h]);
     if((x-90)%35===0){
       const intensity=clamp((h+6)/130);
       const brightness=clamp(.08+intensity*.83+(.12+.18*intensity)*sin(y*.08+x*.012)+.09*cos(y*.036-x*.012));
       const alpha=(.24+.6*brightness)*ease((x-108)/292)*ease((y-h-22)/150)*ease((720-y+h)/124);
       line.addColorStop((x-90)/910,'rgba('+Math.round(18+brightness*112)+','+Math.round(116+brightness*139)+','+Math.round(161+brightness*82)+','+alpha+')');
     }
   }
   ctx.beginPath();
   points.forEach(([x,z])=>ctx.lineTo(x,z));
   ctx.lineWidth=y%25===1?1.35:.92;
   ctx.strokeStyle=line;ctx.stroke();
   ctx.lineTo(1000,830);ctx.lineTo(90,830);
   ctx.fillStyle='#06192d';ctx.fill();
   for(let j=0;j<points.length;j+=3){
     const [x,z]=points[j],v=ease((x-154)/222)*ease((z-20)/182)*ease((712-z)/140);
     ctx.fillStyle='rgba(151,235,229,'+(.2+.17*sin(y+j*.05))*v+')';
     ctx.fillRect(x,z,1.1,1.1);
   }
 }
}
const shoreObserver=new IntersectionObserver(entries=>{
 if(entries[0].isIntersecting){
   drawShore();
   new ResizeObserver(drawShore).observe(shore);
   shoreObserver.disconnect();
 }
},{rootMargin:'300px'});
shoreObserver.observe(shore);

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
// Demonstrate the draggable seam once. The real slider always takes precedence.
let preview=[];
const previewObserver=new IntersectionObserver(entries=>{
 if(!entries.some(entry=>entry.intersectionRatio>=.32))return;
 previewObserver.disconnect();
 if(quiet.matches||!frame.animate||wipe.value!=='50')return;
 const stops=[50,32,58,50];
 const timing={duration:1470,delay:440,easing:'ease-in-out'};
 const keys=style=>stops.map(x=>({...style(x),easing:'cubic-bezier(.35,0,.32,1)'}));
 preview=[
  $('#drawing').animate(keys(x=>({clipPath:'inset(0 0 0 '+x+'%)'})),timing),
  $('.seam',frame).animate(keys(x=>({left:x+'%'})),timing)
 ];
},{threshold:.32});
function stopPreview(){
 previewObserver.disconnect();
 for(const animation of preview)animation.cancel();
 preview=[];
}
previewObserver.observe(frame);
for(const event of ['pointerdown','focusin','keydown','input']){
 $('.comparison').addEventListener(event,stopPreview,{once:true});
}
quiet.addEventListener('change',stopPreview,{once:true});
// A self-contained briefing. Manual stepping never changes the interactive case.
const story=$('#story'),scenes=$$('.story-scenes article',story);
const [backSlide,nextSlide,playSlides]=$$('.story-controls button',story);
let slide=0,slideTimer;
function showSlide(index,play=false){
 clearTimeout(slideTimer);
 slideTimer=null;
 slide=clamp(index,0,scenes.length-1);
 scenes.forEach((node,i)=>node.hidden=i!==slide);
 $('.story-controls span',story).textContent=(slide+1)+' / '+scenes.length;
 backSlide.disabled=!slide;
 nextSlide.disabled=slide===scenes.length-1;
 playSlides.textContent=nextSlide.disabled?'Replay':play?'Pause':'Play';
 if(play&&!nextSlide.disabled)slideTimer=setTimeout(()=>showSlide(slide+1,true),7200);
}
$('#openStory').onclick=()=>{story.showModal();showSlide(0,!quiet.matches)};
backSlide.onclick=()=>showSlide(slide-1);
nextSlide.onclick=()=>showSlide(slide+1);
playSlides.onclick=()=>showSlide(nextSlide.disabled?0:slide,!slideTimer);
$('.story-head button',story).onclick=$('a',story).onclick=()=>story.close();
story.onclose=()=>{clearTimeout(slideTimer);slideTimer=null};
story.onkeydown=e=>{
 if(['ArrowLeft','ArrowRight'].includes(e.key)){
  e.preventDefault();showSlide(slide+(e.key==='ArrowRight'?1:-1));
 }
};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&story.open)showSlide(slide)});
quiet.addEventListener('change',()=>{if(story.open)showSlide(slide)});
const layoutObserver=new ResizeObserver(measure);
for(const el of $$('.market-page,#prototype,#fieldwork,#mission'))layoutObserver.observe(el);
const cinema=$('#cinema'),video=$('video',cinema);
$$('[data-film]').forEach(b=>b.onclick=()=>{
 const model=b.dataset.film==='robot';video.src=model?'assets/robot.mp4':'assets/sampler.mp4';
 $('p',cinema).textContent=model?'Tide Trace prototype · Bench demonstration':'Water sampler · Rack and pinion in motion';
 cinema.showModal();video.play().catch(()=>{});
});
$('.close',cinema).onclick=()=>cinema.close();
cinema.addEventListener('click',e=>{if(e.target===cinema)cinema.close()});
cinema.addEventListener('close',()=>{video.pause();video.removeAttribute('src');video.load()});
// A fixed, credited satellite view anchors the proposed path. Station readings
// and species pairings are fictional. S1 is the earlier visit in Habitat Agent.
const samples=[
 {time:'17:30',readings:['7.3','5.8','312'],species:'Eastern golden frog',latin:'Pelophylax plancyi',file:'Rana_plancyi04.jpeg',by:'Pierre Fidenci',license:'by-sa/3.0'},
 {time:'17:40',readings:['7.2','7.1','326'],species:'Paddy frog',latin:'Fejervarya multistriata',file:'Fejervarya_multistriata.jpg',by:'Marco Chan',license:'by/4.0'},
 {time:'17:50',readings:['7.4','4.6','304'],species:'Asiatic toad',latin:'Bufo gargarizans',file:'Bufo_gargarizans_profile.jpg',by:'Visviva',position:'50% 4%'},
 {time:'18:00',readings:['7.1','8.2','341'],species:'Ornate chorus frog',latin:'Microhyla fissipes',file:'Ornate_Pygmy_Frog_(Microhyla_fissipes).jpg',by:'Thomas Brown',license:'by/2.0'},
 {time:'18:10',readings:['82','420','S1-T'],species:'Black-spotted frog',latin:'Pelophylax nigromaculatus',file:'Pelophylax_nigromaculatus_s1.JPG',by:'Alpsdake',license:'by-sa/3.0'}
];
const waterFields=[['pH',''],['Turbidity','NTU'],['Conductivity','µS/cm']];
const bankFields=[['Air humidity','% RH'],['Light','lux'],['Topsoil ID','']];
const stops=$$('.points button'),arrows=$$('.step-station button'),wildlife=$('#wildlife'),photoZoom=$('#photoZoom');
// Compare two illustrative routes, keeping station IDs and observations fixed.
// The original is for comparison only. It never becomes an approved field plan.
const mapPanel=$('.expedition'),track=$('#waterTrack'),pathButtons=$$('[data-path]');
const toC='M336 528 C288 498 259 422 275 357 S510 292 527 272 ';
const fromD=' C564 70 621 128 695 169';
const detour=toC+'C612 227 598 149 514 98'+fromD;
const direct=toC+'C557 237 464 140 514 98'+fromD;
function drawPath(mode){
 const avoid=mode==='detour';
 mapPanel.dataset.route=mode;
 pathButtons.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.path===mode)));
 track.setAttribute('d',avoid?detour:direct);
 const distance=track.getTotalLength();
 $$('.course-arrows path').forEach((arrow,i)=>{
  const pos=distance*[.106,.368,.65,.872][i];
  const a=track.getPointAtLength(pos),b=track.getPointAtLength(pos+1);
  const angle=Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI;
  arrow.setAttribute('transform','translate('+a.x+' '+a.y+') rotate('+angle+')');
 });
 $('#pathReason').textContent=avoid
  ?'The detour skirts the breeding area. Slow down and reduce noise near its edge.'
  :'The direct path crosses the breeding area. Reject this route to avoid disturbing frogs or damaging eggs.';
}
pathButtons.forEach(button=>button.onclick=()=>{
 if(button.getAttribute('aria-pressed')==='true')return;
 drawPath(button.dataset.path);
 if(!quiet.matches){
  $('.motion-path').animate([{strokeDashoffset:'0',opacity:0},{opacity:1,offset:.1},{opacity:1,offset:.87},{strokeDashoffset:'-.954',opacity:0}],{duration:1850,easing:'ease-in-out'});
 }
});
drawPath('detour');
let stopIndex=0;
function selectStop(i){
 stopIndex=(i+stops.length)%stops.length;
 const item=samples[stopIndex],btn=stops[stopIndex],bank=stopIndex===stops.length-1;
 stops.forEach((b,j)=>b.setAttribute('aria-pressed',String(stopIndex===j)));
 $('#sampleText').textContent=(bank?'First visit · S1-T':'Water sample '+btn.textContent)+' · '+item.time;
 $('#sampleName').textContent=item.species;
 $('#scientific').textContent=item.latin;
 wildlife.src=$('img',btn).src;
 wildlife.alt=item.species+' reference photograph by '+item.by;
 wildlife.style.objectPosition=item.position||'50% 50%';
 const author=$('#author'),license=$('#licence');
 author.href='https://commons.wikimedia.org/wiki/File:'+item.file;
 author.textContent='Photo by '+item.by;
 license.href=item.license?'https://creativecommons.org/licenses/'+item.license+'/':'https://commons.wikimedia.org/wiki/File:'+item.file+'#Licensing';
 license.textContent=item.license?'CC '+item.license.replace('/',' ').toUpperCase():'Public domain';
 const cells=(bank?bankFields:waterFields).map(([name,unit],j)=>{
  const cell=document.createElement('div'),key=document.createElement('dt'),value=document.createElement('dd'),suffix=document.createElement('small');
  key.textContent=name;value.textContent=item.readings[j];suffix.textContent=unit;
  value.append(suffix);cell.append(key,value);return cell;
 });
 $('#measurements').replaceChildren(...cells);
 if(!quiet.matches)wildlife.animate([{opacity:.4,transform:'scale(1.045)'},{opacity:1,transform:'scale(1)'}],{duration:390,easing:'ease-out'});
}
stops.forEach((btn,i)=>{
 btn.style.left=100*Number(btn.dataset.x)/860+'%';
 btn.style.top=100*Number(btn.dataset.y)/650+'%';
 btn.onclick=()=>selectStop(i);
 btn.onkeydown=e=>{
  if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;
  e.preventDefault();selectStop(i+(e.key==='ArrowRight'?1:-1));stops[stopIndex].focus();
 };
});
arrows.forEach((btn,i)=>btn.onclick=()=>selectStop(stopIndex+(i?1:-1)));
selectStop(0);
// The case links directly to S1. The comparison view never overrides the proposed detour.
$('#routeLink').addEventListener('click',e=>{
 if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
 drawPath('detour');
 selectStop(stops.length-1);
});
$('.species-photo').onclick=()=>{
 const img=$('img',photoZoom);
 img.src=wildlife.src;img.alt=wildlife.alt;
 $('#photoTitle').textContent=wildlife.alt+' · '+$('#licence').textContent;
 photoZoom.showModal();
};
$('button',photoZoom).onclick=()=>photoZoom.close();
photoZoom.onclick=e=>{if(e.target===photoZoom)photoZoom.close()};
const strip=$('.strip'),[lastPic,nextPic]=$$('.gallery-controls button');
const picks=$('.gallery-picks'),photos=$$('figure',strip);
$('#workshop .chapter-title').append(picks);
function scrollGallery(index){
 const delta=photos[1].offsetLeft-photos[0].offsetLeft;
 strip.scrollTo({left:delta*clamp(index,0,photos.length-1),behavior:quiet.matches?'instant':'smooth'});
}
const previews=photos.map((figure,i)=>{
 const btn=document.createElement('button'),img=$('img',figure).cloneNode();
 btn.type='button';btn.setAttribute('aria-label',$('figcaption',figure).textContent);
 img.alt='';btn.append(img);picks.append(btn);
 btn.onclick=()=>scrollGallery(i);
 return btn;
});
let galleryIndex=-1;
function galleryState(){
 const delta=photos[1].offsetLeft-photos[0].offsetLeft;
 if(!delta)return;
 const i=clamp(Math.round(strip.scrollLeft/delta),0,photos.length-1);
 if(galleryIndex===i)return;
 galleryIndex=i;
 previews.forEach((btn,j)=>btn.setAttribute('aria-pressed',String(i===j)));
 $('.gallery-count').textContent=(i+1)+' / '+photos.length;
 lastPic.disabled=!i;nextPic.disabled=i===photos.length-1;
}
[lastPic,nextPic].forEach((btn,i)=>btn.onclick=()=>scrollGallery(galleryIndex+(i?1:-1)));
strip.addEventListener('keydown',e=>{
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();scrollGallery(galleryIndex+(e.key==='ArrowRight'?1:-1))}
});
strip.addEventListener('scroll',galleryState,{passive:true});
new ResizeObserver(galleryState).observe(strip);
galleryState();
})();
