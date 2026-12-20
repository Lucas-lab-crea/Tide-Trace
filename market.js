(() => {
'use strict';
const $=s=>document.querySelector(s);
const observe=new IntersectionObserver(entries=>{
 for(const {target,isIntersecting} of entries)target.classList.toggle('in-view',isIntersecting);
},{threshold:.16});
document.querySelectorAll('.market-heading,.interviews,.market-levels,.revenue-map,.pilot-metrics,.buyer').forEach(el=>observe.observe(el));

// Timed English translations of the Mandarin interview. Native text tracks also work
// from a local ZIP without fetch, external subtitle requests or a playback library.
const captions={
 sampling:[
  [0,3.4,'You’re collecting water and soil at the same time.'],
  [5.3,9.4,'As for the soil,'],
  [10.4,15.6,'if you can collect data on its physical and chemical properties…'],
  [16,19.3,'Water and soil are two different media.'],
  [19.3,23.2,'We examine different physical and chemical factors in each.'],
  [23.2,27.5,'For example, we might look at toxicity,'],
  [27.5,33.6,'oxygen levels or the carbon content of soil.'],
  [34,39.3,'With on-site monitoring, we can only measure'],
  [39.3,44.5,'what a standard water quality meter can pick up.'],
  [44.5,51.3,'More detailed physical and chemical analysis requires laboratory methods.'],
  [52.3,57.7,'So, if you’re testing water and soil'],
  [57.7,60,'and you can collect both at once,'],
  [60,65.2,'that could reduce the amount of work involved in sampling.']
 ],
 climate:[
  [0,4.8,'I work in animal monitoring and conservation.'],
  [5.8,10.5,'This product focuses more on collecting environmental data.'],
  [10.5,14.5,'In amphibian monitoring, for example,'],
  [14.5,18.1,'we collect our data by hand every time.'],
  [18.1,23.3,'If this device could collect data reliably'],
  [23.3,28.6,'over a long period of time,'],
  [28.6,33.3,'and we could deploy it in the field, retrieve it and use it again,'],
  [35.5,38.2,'I think that would be very useful.'],
  [38.2,43.8,'We still get very little microclimate data from manual surveys.'],
  [43.8,48.4,'If we could leave a device in place for the long term'],
  [48.4,51.1,'to collect microclimate data,'],
  [51.1,56.4,'especially in areas where a particular species occurs,'],
  [56.4,60.2,'we could get the local measurements we need.'],
  [60.2,63.9,'That would be very helpful.'],
  [64,68.7,'In China, much environmental monitoring focuses on water quality.'],
  [70,76.1,'There are weather stations, for example,'],
  [76.1,79.1,'and routine checks on water quality.'],
  [79.1,81.2,'They cover very broad areas.'],
  [81.2,87.2,'For a whole river, they might take one or two readings and use those data…']
 ],
 routes:[
  [0,3.5,'I think you need to plan the route in advance.'],
  [5,9.9,'In our lab, for example, we have some idea'],
  [9.9,12.9,'where a species might lay its eggs,'],
  [12.9,16,'how it behaves and where it occurs.'],
  [16,20.3,'We can use that knowledge to avoid disturbing it.'],
  [20.3,24.8,'First, keep noise to a minimum.'],
  [24.8,29.1,'Second, avoid changing the animal’s behavior.'],
  [29.1,32.7,'If you can observe and collect data from a distance,'],
  [32.7,36.25,'you can do that without disturbing the animal.']
 ]
};
const clips=[...document.querySelectorAll('[data-clip]')];
const cinema=$('#cinema'), video=$('#cinema video'), title=$('#cinema p');
let track,playingClip;
function playClip(index){
 const button=clips[index],clip=button.dataset.clip;
 const question=button.querySelector('strong').textContent;
 if(!cinema.open)playingClip=button;
 video.src='assets/interviews/'+clip+'.mp4';
 video.muted=false;
 if(!track)track=video.addTextTrack('subtitles','English','en');
 track.mode='showing';
 for(const cue of Array.from(track.cues))track.removeCue(cue);
 for(const cue of captions[clip])track.addCue(new VTTCue(...cue));
 const next=document.createElement('button');
 next.textContent=index===clips.length-1?'First clip ↺':'Next clip →';
 next.onclick=()=>playClip((index+1)%clips.length);
 title.replaceChildren(question,next);
 cinema.classList.add('interview-player');
 cinema.setAttribute('aria-label','Interview with Huang Shuang · '+question);
 if(!cinema.open)cinema.showModal();
 video.play().catch(()=>{ /* Native controls remain available if playback needs another gesture. */ });
}
clips.forEach((button,index)=>button.onclick=()=>playClip(index));
cinema.addEventListener('close',()=>{
 if(!playingClip)return;
 if(track)track.mode='disabled';
 video.muted=true;
 cinema.classList.remove('interview-player');
 cinema.setAttribute('aria-label','Prototype video');
 title.replaceChildren();
 playingClip.focus({preventScroll:true});playingClip=null;
});

// Buyer costs use the proposed unit price and one paid account. No service
// package, internal production costs or assumed labor savings are added.
const hardware=9999,fee=120,months=12,total=hardware+months*fee;
const savings=$('#saving'),result=$('#result'),marker=$('.payback-point');
const tabs=[...document.querySelectorAll('.cost-tabs button')];
const compact=new Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:2});
function scenario(){
 const amount=savings.valueAsNumber;
 const valid=savings.validity.valid&&Number.isFinite(amount)&&amount>=0&&amount<=Number.MAX_SAFE_INTEGER/months;
 const annual=valid?amount*months:0;
 const scale=Math.ceil(Math.max(total,annual)/1000)*1000;
 const y=cost=>150*(1-cost/scale);
 $('#yTop').textContent='¥'+compact.format(scale);
 $('.cost-line').setAttribute('d','M0 '+y(hardware)+' L500 '+y(total));
 $('.save-line').setAttribute('d',valid?'M0 150 L500 '+y(annual):'');
 const crossing=amount>fee?hardware/(amount-fee):Infinity;
 marker.hidden=!valid||crossing>months;
 if(!marker.hidden){
   marker.style.left=(100*crossing/months)+'%';
   marker.style.top=(100*y(amount*crossing)/150)+'%';
 }
 const roi=(annual-total)/total*100;
 const payback=crossing<=months?'Payback in month '+Math.ceil(crossing):'No payback in year 1';
 result.textContent=valid?'Year 1 ROI  '+roi.toLocaleString('en',{maximumFractionDigits:2})+'%  ·  '+payback:'Enter a nonnegative monthly amount in yuan, up to two decimal places.';
}
tabs.forEach(tab=>tab.onclick=()=>{
 for(const t of tabs){
  t.setAttribute('aria-pressed',String(t===tab));
  document.getElementById(t.getAttribute('aria-controls')).hidden=t!==tab;
 }
});
savings.oninput=scenario;
$('#resetSaving').onclick=()=>{savings.value=(total/months).toFixed(2);scenario()};
scenario();
})();
