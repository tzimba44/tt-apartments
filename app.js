'use strict';
const el = id => document.getElementById(id);
const start = el('arrival'), end = el('departure'), modal = document.querySelector('dialog');
const day = 86400000;
function limits(){
  start.min = new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Lusaka'}).format(new Date());
  end.min = new Date(Date.parse(start.value || start.min)+day).toISOString().slice(0,10);
  if(end.value && end.value < end.min) end.value='';
}
limits();
start.addEventListener('change',limits);
window.addEventListener('focus',limits);
const display = date => date.toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'});
el('dates').addEventListener('submit',event=>{
  event.preventDefault();
  limits();
  summary();
  if(!event.target.reportValidity())return;
  if(conflict()){panel.scrollIntoView({block:'center'});return;}
  const count=el('guests').valueAsNumber;
  const nights=(end.valueAsNumber-start.valueAsNumber)/day;
  el('nights').textContent=nights+' night'+(nights===1?'':'s')+' · '+count+' guest'+(count===1?'':'s');
  const quote=estimate(nights);
  el('total').textContent=quote;
  el('message').value='Hello T&T Apartments! Could you please confirm availability and the total price for '+count+' guest'+(count===1?'':'s')+' in Livingstone?\n\nCheck-in: '+display(start.valueAsDate)+'\nCheck-out: '+display(end.valueAsDate)+'\n'+quote+'\n\nThank you!';
  el('message').dispatchEvent(new Event('input'));
  el('copied').textContent='';
  modal.showModal();
});
document.querySelector('.close').onclick=()=>modal.close();
el('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText(el('message').value);el('copied').textContent='Copied';}
  catch{el('message').select();el('copied').textContent='Select Copy on your device';}
};
const guests=el('guests');
const units=el('units');
const panel=el('availability');
const iso=d=>d.toISOString().slice(0,10);
const firstMonth=s=>new Date(s.slice(0,7)+'-01T00:00:00Z');
let month=firstMonth(start.min);
// Sample nights relative to the demo date. Checkout does not occupy a night.
const zero=Date.parse(start.min);
const blocks=[[1,3,6],[2,5,8],[2,12,14],[1,14,16],[1,21,24],[2,21,23]];
function free(a,b){
  return blocks.reduce((mask,[unit,from,to])=>a<zero+to*day && b>zero+from*day?mask & ~unit:mask,3);
}
function conflict(){
  if(!panel.open || !start.value || !end.value || end.value<=start.value)return false;
  const mask=free(start.valueAsNumber,end.valueAsNumber);
  return !mask || (units.value==='2' && mask!==3);
}
function paint(){
  if(!panel.open)return;
  el('backMonth').disabled=month<=firstMonth(start.min);
  el('monthLabel').textContent=month.toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'});
  const days=el('days');
  days.innerHTML=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>'<span>'+d+'</span>').join('');
  for(let i=0;i<(month.getUTCDay()+6)%7;i++)days.append(document.createElement('i'));
  for(let t=month.getTime();new Date(t).getUTCMonth()===month.getUTCMonth();t+=day){
    const d=new Date(t),s=iso(d),mask=free(t,t+day),button=document.createElement('button');
    button.disabled=s<start.min;
    button.className=['none','one','one','both'][mask];
    if(s===start.value||s===end.value)button.classList.add('edge');
    else if(s>start.value&&start.value&&s<end.value)button.classList.add('range');
    button.innerHTML=d.getUTCDate()+'<small>'+(button.disabled?'': ['–','A','B','A B'][mask])+'</small>';
    button.setAttribute('aria-label',display(d)+' · '+['Both occupied','A free','B free','Both free'][mask]);
    button.onclick=()=>{
      if(!start.value||end.value||s<=start.value){start.value=s;end.value='';limits()}
      else end.value=s;
      summary();
      days.children[(month.getUTCDay()+6)%7+6+d.getUTCDate()].focus({preventScroll:true});
    };
    days.append(button);
  }
  el('feedback').textContent=!start.value?'Select check-in.':!end.value?'Check-in '+display(start.valueAsDate)+' · Select check-out.':
    display(start.valueAsDate)+' – '+display(end.valueAsDate)+' · '+(conflict()?'Sample conflict. Choose different dates.':(['','Apartment A','Apartment B','Both apartments'][free(start.valueAsNumber,end.valueAsNumber)]+' available in this demo.'));
}
panel.ontoggle=()=>{month=firstMonth(start.value||start.min);summary()};
el('clearDates').onclick=()=>{start.value=end.value='';limits();summary()};
for(const [id,offset] of [['backMonth',-1],['forwardMonth',1]]){
  el(id).onclick=()=>{month.setUTCMonth(month.getUTCMonth()+offset);paint()};
}
start.addEventListener('change',()=>{month=firstMonth(start.value||start.min)});

function estimate(nights){
  const number=Number(units.value);
  const money=quantity=>'K'+(3000*quantity).toLocaleString('en-US')+' or US$'+(132*quantity).toLocaleString('en-US');
  const total=number*nights;
  return number+' apartment'+(number===1?'':'s')+' × '+nights+' night'+(nights===1?'':'s')+' · Estimated total '+money(total)+'\n50% deposit before check-in · '+money(total/2);
}
let preference='1';
units.addEventListener('change',()=>{preference=units.value;summary()});
function summary(){
  const count=guests.valueAsNumber;
  el('less').disabled=!(count>1);
  el('more').disabled=count>=12;
  units.options[0].disabled=count>6;
  if(count>6)units.value='2';
  else if(document.activeElement!==units)units.value=preference;
  const n=(end.valueAsNumber-start.valueAsNumber)/day;
  paint();
  el('status').dataset.conflict=String(conflict());
  el('status').textContent=conflict()?'Sample calendar conflict. Change dates or close the calendar to estimate any stay.': !guests.validity.valid ? 'Enter 1 to 12 guests.' :
    n>0 && start.validity.valid && end.validity.valid ? estimate(n) :
    count>6 ? 'Both apartments are needed for your group. Choose your dates for a total.' :
    'K3,000 or US$132 per apartment per night · Up to 6 guests each';
}
el('more').onclick=()=>{guests.stepUp();summary()};
el('less').onclick=()=>{guests.stepDown();summary()};
el('dates').addEventListener('input',summary);
el('dates').addEventListener('change',summary);
window.addEventListener('focus',summary);
summary();
const toggle=el('toggle');
function menu(open){
  el('menu').classList.toggle('open',open);
  toggle.setAttribute('aria-expanded',String(open));
  toggle.setAttribute('aria-label',open?'Close navigation':'Open navigation');
}
toggle.onclick=()=>menu(toggle.getAttribute('aria-expanded')!=='true');
document.addEventListener('click',e=>{if(!toggle.contains(e.target))menu(false)});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&toggle.getAttribute('aria-expanded')==='true'){menu(false);toggle.focus()}
});
el('edit').onclick=()=>{modal.close();start.focus()};
el('message').oninput=()=>el('copied').textContent='';

const photos=Array.from(document.querySelectorAll('.mosaic a'));
const viewer=el('viewer'), large=el('large');
let current=0, touchStart=null;
function showPhoto(index){
  current=(index+photos.length)%photos.length;
  const photo=photos[current];
  large.src=photo.href;
  large.alt=photo.querySelector('img').alt;
  el('caption').textContent=photo.querySelector('span').textContent;
  el('position').textContent=(current+1)+' / '+photos.length;
  if(!viewer.open)viewer.showModal();
}
photos.forEach((photo,i)=>photo.addEventListener('click',event=>{
  if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  event.preventDefault();
  showPhoto(i);
}));
el('view').onclick=el('allPhotos').onclick=()=>showPhoto(0);
viewer.querySelector('.close').onclick=()=>viewer.close();
el('previous').onclick=()=>showPhoto(current-1);
el('next').onclick=()=>showPhoto(current+1);
viewer.addEventListener('keydown',event=>{
  if(event.key==='ArrowLeft')showPhoto(current-1);
  if(event.key==='ArrowRight')showPhoto(current+1);
});
large.addEventListener('touchstart',e=>{touchStart=e.touches.length===1?e.touches[0]:null},{passive:true});
large.addEventListener('touchcancel',()=>{touchStart=null});
large.addEventListener('touchend',e=>{
  if(!touchStart)return;
  const dx=e.changedTouches[0].clientX-touchStart.clientX;
  const dy=e.changedTouches[0].clientY-touchStart.clientY;
  touchStart=null;
  if(Math.abs(dx)>50 && Math.abs(dx)>Math.abs(dy)*1.4)showPhoto(current+(dx<0?1:-1));
},{passive:true});
