// Local, illustrative field review. No account, API request or GPS access.
(() => {
'use strict';
const $=selector=>document.querySelector(selector);
const survey=$('#survey'),record=$('#record');
const pages=[...survey.querySelectorAll('.case-page')];
const steps=[...survey.querySelectorAll('[data-case]')];
const choices=[...survey.querySelectorAll('[data-result]')];
// Synthetic ranges for a fictional spring adult profile. No field thresholds.
const profile={
 window:'dusk',
 humidity:{range:[75,85],max:100,unit:'% RH',delta:' pp'},
 light:{range:[300,500],max:1000,unit:' lux',delta:' lux'}
};
const initial={schedule:'One dusk revisit at S1 and S2 to fill the gap. Confirm the route before leaving.',window:'noon',time:'12:10',visits:1,s1:{humidity:[61,61],light:null}};
const examples=[
 {
  window:'dusk',time:'18:10',visits:1,
  s1:{humidity:[81,81],light:[430,430]},s2:{humidity:[82,82],light:[420,420]},
  decision:'Resume routine observations.',
  action:'The humidity gap has narrowed to one percentage point. Keep both visits in the record. The frog’s identity still needs a human check.',
  status:'Gap narrowed',
  brief:'S1 and S2 were similar at dusk. Keep both banks on the usual schedule and use the detour to avoid the simulated breeding area.',
  schedule:'Resume the usual survey interval at both banks. No extra trip is proposed.'
 },
 {
  window:'dusk',time:'18:10',visits:3,
  s1:{humidity:[60,63],light:[730,770]},s2:{humidity:[80,82],light:[410,440]},
  decision:'Request expert review.',
  action:'The difference persists at the same hour. Ask a specialist to check for changes in shade. Limit disturbance until the team can explain the pattern.',
  status:'Expert review requested',
  brief:'S1 stayed drier and brighter across three visits. Prioritize a shade review there and pause extra trips near the simulated breeding area.',
  schedule:'Prioritize a review of shade at S1. Pause extra trips until a specialist checks the site.'
 }
];
const span=([low,high])=>low===high?String(low):low+'–'+high;
const reading=(site,name)=>site?.[name]?span(site[name])+profile[name].unit:'Missing';
const describe=site=>reading(site,'humidity')+' and '+reading(site,'light');
function evidence(item){
 const when=item.visits===1?'At '+item.time:'Across '+item.visits+' revisits at '+item.time;
 return when+', S1 recorded '+describe(item.s1)+'. Nearby S2 recorded '+describe(item.s2)+'.';
}
// Report a distance to the nearest reference boundary, never a risk percentage.
function compare(reading,metric,matched){
 if(!reading)return {state:'pending',label:'Missing reading'};
 if(!matched)return {state:'pending',label:'Different hour'};
 const [lo,hi]=reading,[min,max]=metric.range;
 if(hi<min)return {state:'outside',label:span([min-hi,min-lo])+metric.delta+' below'};
 if(lo>max)return {state:'outside',label:span([lo-max,hi-max])+metric.delta+' above'};
 if(lo<min||hi>max)return {state:'partial',label:'Partial overlap'};
 return {state:'inside',label:'Within range'};
}
function plot(name,visit){
 const figure=$('#'+name),metric=profile[name],values=visit.s1[name];
 const result=compare(values,metric,visit.window===profile.window);
 const position=(selector,range)=>{
  const el=figure.querySelector(selector);
  el.hidden=!range;
  if(!range)return;
  el.style.left=100*range[0]/metric.max+'%';
  el.style.width=100*(range[1]-range[0])/metric.max+'%';
 };
 position('.band',metric.range);
 position('.marker',values);
 figure.dataset.state=result.state;
 figure.querySelector('.reading').textContent=reading(visit.s1,name);
 figure.querySelector('.reference').textContent=span(metric.range)+metric.unit;
 figure.querySelector('.difference').textContent=result.label;
 return result.state;
}
function showComparison(visit){
 const states=['humidity','light'].map(name=>plot(name,visit));
 const matched=states.every(state=>state==='inside');
 const incomplete=states.includes('pending');
 const persistent=visit.visits>1&&states.includes('outside');
 const count=visit.visits===1?'1 visit':visit.visits+' visits';
 $('#visitLabel').textContent='Bank S1 · '+count+' at '+visit.time;
 $('#s2Humidity').textContent=visit.s2?reading(visit.s2,'humidity'):'Pending';
 $('#s2Light').textContent=visit.s2?reading(visit.s2,'light'):'Pending';
 $('#gapNote').hidden=!states.includes('outside');
 $('.screening').dataset.matched=String(matched);
 if(incomplete){
  $('#riskTitle').textContent='More evidence needed';
  $('#riskReason').textContent='The noon reading cannot be judged against a dusk range. The light reading is also missing.';
  $('#riskTask').textContent='Measure both indicators at S1 and nearby S2 at 18:10.';
 }else if(matched){
  $('#riskTitle').textContent='Both readings within range';
  $('#riskReason').textContent='S1 and S2 have similar readings at dusk. Two readings on one visit cannot establish overall habitat suitability.';
  $('#riskTask').textContent='Continue routine monitoring at both sites and verify the original image.';
 }else{
  $('#riskTitle').textContent=persistent?'Possible mismatch · Priority review':'Possible mismatch · Recheck';
  $('#riskReason').textContent=persistent?'S1 is drier and brighter than the example profile on all three dusk visits. Nearby S2 stays within range.':'Repeat the measurements under comparable conditions to see whether the difference persists.';
  $('#riskTask').textContent=persistent?'Ask a specialist to check for changes in shade at S1. Limit disturbance during review.':'Revisit both banks at the same hour.';
 }
 $('#planFromReport').hidden=approved;
}
let approved=false,choice=0;
const routeBrief=$('#routeBrief'),originalBrief=routeBrief.textContent;
function updateSchedule(){
 const visit=approved?examples[choice]:initial;
 $('#fieldTask').textContent=visit.schedule;
 routeBrief.textContent=visit.brief||originalBrief;
 $('#recordSchedule').textContent=visit.schedule;
}
updateSchedule();
function showOutcome(index){
 choice=index;
 updateSchedule();
 const item=examples[index];
 for(const key of ['s1','s2']){
  const pin=survey.querySelector('.'+key+' .pin-reading');
  pin.textContent=reading(item[key],'humidity')+'\n'+reading(item[key],'light');
 }
 choices.forEach((button,i)=>button.setAttribute('aria-pressed',String(index===i)));
 $('#evidence').textContent=evidence(item);
 $('#decision').textContent=item.decision;
 $('#decision').classList.toggle('caution',index===1);
 $('#nextAction').textContent=item.action;
 survey.dataset.outcome=String(index);
 $('#mapStatus').textContent=item.status;
}
function changePhase(phase){
 if(phase===2&&!approved)return;
 survey.dataset.phase=String(phase);
 steps.forEach((button,i)=>button.setAttribute('aria-pressed',String(phase===i)));
 steps[2].disabled=!approved;
 pages.forEach((page,i)=>page.hidden=phase!==i);
 if(phase===2)showOutcome(choice);
 else $('#mapStatus').textContent=phase?'Proposed comparison':'Identity pending review';
 $('#approve').firstChild.textContent=approved?'Review simulated findings ':'Approve simulated revisit ';
 const title=pages[phase].querySelector('h3');
 title.focus({preventScroll:true});
 // Keep both the map and the decision in sight on smaller screens.
 const box=$('.case-file').getBoundingClientRect();
 const map=$('.desk').getBoundingClientRect();
 const topBar=$('.mast').offsetHeight+8;
 if(box.top<topBar||box.bottom>innerHeight-6||map.top<topBar){
   const goal=Math.min(box.top-topBar,Math.max(map.top-topBar,box.bottom-innerHeight+10));
   window.scrollBy({top:goal,behavior:'instant'});
 }
}
steps.forEach((btn,i)=>btn.onclick=()=>changePhase(i));
choices.forEach((btn,i)=>btn.onclick=()=>showOutcome(i));
$('#assess').onclick=()=>changePhase(1);
$('#approve').onclick=()=>{approved=true;changePhase(2)};
$('#restart').onclick=()=>{approved=false;choice=0;updateSchedule();changePhase(0)};
function openRecord(){
 const result=examples[choice];
 showComparison(approved?result:initial);
 $('#recordUpdate').textContent=approved?evidence(result):'Awaiting surveyor approval. No follow-up observations yet.';
 $('#recordAction').textContent=approved?result.decision+' '+result.action:'Review the original image and decide whether to approve the proposed visit.';
 record.showModal();
 record.scrollTop=0;
}
document.querySelectorAll('[data-report]').forEach(btn=>btn.onclick=openRecord);
$('#planFromReport').onclick=()=>{record.close();changePhase(1)};
$('#jumpLog').onclick=()=>{
 $('#logTitle').focus({preventScroll:true});
 record.scrollTop=$('.record-log').offsetTop-$('.record-top').offsetHeight;
};
$('#jumpComparison').onclick=()=>{record.scrollTop=0;$('#closeRecord').focus({preventScroll:true})};
$('#closeRecord').onclick=$('#returnAgent').onclick=()=>record.close();
$('#printRecord').onclick=()=>window.print();
record.addEventListener('click',e=>{
 if(e.target!==record)return;
 const box=record.getBoundingClientRect();
 if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)record.close();
});
})();
