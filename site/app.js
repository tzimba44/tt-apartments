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
el('dates').addEventListener('submit',async event=>{
  event.preventDefault();
  limits();
  summary();
  if(!event.target.reportValidity())return;
  await refresh();
  if(!event.target.reportValidity()||modal.open)return;
  if(problem()){panel.open=true;el('status').scrollIntoView({block:'center'});return;}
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
let data=null, pending=null;
function refresh(){
  if(pending)return pending;
  pending=fetch('/availability',{cache:'no-store',signal:AbortSignal.timeout(5000)})
    .then(async response=>{
      if(!response.ok)throw Error();
      const v=await response.json();
      if(!Array.isArray(v.masks)||v.masks.length!==730||!v.masks.every(x=>[0,1,2,3].includes(x))||v.start!==start.min)throw Error();
      data=v;
      el('sync').textContent='Availability · Updated '+new Date().toLocaleTimeString('en-GB',{timeZone:'Africa/Lusaka'})+' CAT';
    }).catch(()=>{data=null;el('sync').textContent='Contact us for availability'})
    .finally(()=>{pending=null;summary()});
  return pending;
}
function free(a,b){
  if(!data)return null;
  const base=Date.parse(data.start);
  const i=(a-base)/day,j=(b-base)/day;
  if(!Number.isInteger(i)||!Number.isInteger(j)||i<0||j>data.masks.length||i>=j)return null;
  return data.masks.slice(i,j).reduce((mask,n)=>mask&n,3);
}
function problem(){
  if(!data)return 'Please contact us by WhatsApp or email to check dates.';
  if(!start.value||!end.value||end.value<=start.value)return '';
  const mask=free(start.valueAsNumber,end.valueAsNumber);
  if(mask===null)return 'Choose nights within the next 730 days.';
  if(!mask)return 'No single apartment is free for the whole stay. Try different dates.';
  if(units.value==='2'&&mask!==3)return 'Only one apartment is free for this stay. Try different dates or a smaller group.';
  return '';
}
function paint(){
  if(!panel.open)return;
  for(const item of panel.querySelectorAll('.months,#days,.keys,.calActions'))item.hidden=!data;
  if(!data){el('feedback').textContent='Please use the contact links below.';return}
  el('backMonth').disabled=month<=firstMonth(start.min);
  el('monthLabel').textContent=month.toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'});
  const days=el('days');
  days.innerHTML=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>'<span>'+d+'</span>').join('');
  for(let i=0;i<(month.getUTCDay()+6)%7;i++)days.append(document.createElement('i'));
  for(let t=month.getTime();new Date(t).getUTCMonth()===month.getUTCMonth();t+=day){
    const d=new Date(t),s=iso(d),mask=free(t,t+day),button=document.createElement('button');
    button.disabled=s<start.min;
    button.className=mask===null?'unknown':['none','one','one','both'][mask];
    if(s===start.value||s===end.value)button.classList.add('edge');
    else if(s>start.value&&start.value&&s<end.value)button.classList.add('range');
    button.innerHTML=d.getUTCDate()+'<small>'+(button.disabled?'':mask===null?'?': ['–','A','B','A B'][mask])+'</small>';
    button.setAttribute('aria-label',display(d)+' · '+(mask===null?'Unknown':['Both occupied','A free','B free','Both free'][mask]));
    button.onclick=()=>{
      if(!start.value||end.value||s<=start.value){start.value=s;end.value='';limits()}
      else end.value=s;
      summary();
      days.children[(month.getUTCDay()+6)%7+6+d.getUTCDate()].focus({preventScroll:true});
    };
    days.append(button);
  }
  el('feedback').textContent=problem()||(!start.value?'Select check-in.':!end.value?'Check-in '+display(start.valueAsDate)+' · Select check-out.':
    display(start.valueAsDate)+' – '+display(end.valueAsDate)+' · '+(['','Apartment A','Apartment B','Both apartments'][free(start.valueAsNumber,end.valueAsNumber)]||'Check dates')+' available.');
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
  el('fallback').hidden=!!data;
  el('status').dataset.conflict=String(!!problem());
  el('status').textContent=problem() || (!guests.validity.valid ? 'Enter 1 to 12 guests.' :
    n>0 && start.validity.valid && end.validity.valid ? estimate(n) :
    count>6 ? 'Both apartments are needed for your group. Choose your dates for a total.' :
    'K3,000 or US$132 per apartment per night · Up to 6 guests each');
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

refresh();
setInterval(()=>{if(!document.hidden){limits();refresh()}},30000);
window.addEventListener('focus',refresh);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){limits();refresh()}});

const {whatsapp='', email=''} = window.apartments || {};
const channels = [];
if (/^[1-9]\d{7,14}$/.test(whatsapp)) channels.push(['WhatsApp','https://wa.me/'+whatsapp,'?text=']);
if (/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(email)) channels.push(['Email','mailto:'+email,'?subject=Holiday%20stay%20enquiry&body=']);
for(const [name,url,query] of channels){
  const link = document.createElement('a');
  link.href=url;
  link.textContent=name==='Email'?email:'WhatsApp +'+whatsapp.replace(/^(260)([0-9]{3})([0-9]{3})([0-9]{3})$/, '$1 $2 $3 $4');
  el('contacts').append(link);
  const action=link.cloneNode();
  action.className='btn';
  action.textContent=name==='Email'?'Open email draft':'Continue to WhatsApp';
  if(name==='WhatsApp') action.target='_blank';
  action.rel='noopener noreferrer';
  const update=()=>action.href=url+query+encodeURIComponent(el('message').value);
  action.addEventListener('click',update);
  el('message').addEventListener('input',update);
  el('channels').append(action);
}

const topics12=[
['Rates',/\b(rate|rates|prices?|pricing|how much|per night|costs?|kwacha|usd|dollars?|charge|nightly)\b/,'Each apartment is K3,000 or US$132 per night. For both apartments, it’s K6,000 or US$264 per night. Select dates on the guest page for an estimate.'],
['Cancellation',/cancel|refund|no[ -]?show/,'Cancellation fees depend on notice before check-in.\n• At least one calendar month — no fee.\n• More than 14 days but less than a calendar month — ask the host.\n• 6–14 days — 25% of the total accommodation cost.\n• 0–5 days — 50% of the total accommodation cost.\nA no-show costs the full rate for the first two booked nights, or one night for a one-night stay.'],
['Deposit',/deposit|payment|pay\b|prepay|advance/,'A 50% deposit is due before check-in. For one night in one apartment, that’s K1,500 or US$66. Ask the host directly for payment instructions.'],
['Check-in & out',/check[ -]?(in|out)|arrival|arrive|departure|leave|early|late\b/,'Check in from 14:00 and check out by 10:00, Livingstone time. Please ask the host about early arrival or late departure.'],
['Location',/location|where|directions?|address|situated|plot|road|map\b/,'Find us at Plot 6976, Simon Mwansa Kapwepwe Road, Livingstone, Zambia. The Location section has a Google Maps search link.'],
['Amenities',/amenit|facilit|wi[ -]?fi|internet|parking|air[ -]?con|\bac\b|kitchen|fridge|refrigerator|water|power|electricity|housekeeping|tv\b|pool|swim|laundry|washing/,'Both apartments have Wi-Fi, air conditioning, a smart TV, a fully equipped kitchen, a refrigerator, hot water, secure parking, backup power and housekeeping. There’s no swimming pool or washing machine.'],
['Guests',/guests?|people|persons?|capacity|bedrooms?|how many|sleep|accommodate|group|family/,'There are two apartments with three bedrooms each. Each sleeps up to six guests. Groups of 7–12 need both apartments.'],
['House rules',/rules?|pets?|dogs?|cats?\b|smok|part(y|ies)|events?/,'Smoking is allowed outdoors only. Pets, parties and events are not permitted.'],
['Booking',/book|availability|available|reserve|reservation|dates?|vacan|tonight|tomorrow|contact|whatsapp|host|human|email|phone/,'Select dates and the number of guests to check the calendar. For confirmation, send the host your dates and guest count on WhatsApp or email apartmentstt1@gmail.com. Please wait for written confirmation.']
]
function answer12(q){
 const matches=topics12.filter(t=>t[1].test(q.toLowerCase()))
 if(matches.length)return matches.map(t=>t[2]).join('\n\n')
 return /^(hi|hello|hey|good morning|good afternoon)[!. ]*$/i.test(q)?'Hello! What would you like to know about T&T Apartments?':'I don’t have a confirmed answer for that. You can ask the host on WhatsApp or choose one of the topics below.'
}
const wa12=text=>'https://wa.me/'+whatsapp+'?text='+encodeURIComponent(text)
const greeting12='Hello T&T Apartments! I would like to enquire about a stay in Livingstone.'
const faq12=el('faq12'),thread12=el('thread12'),query12=el('query12')
el('directWA').href=el('host12').href=wa12(greeting12)
el('askFAQ').onclick=()=>faq12.showModal()
el('endFAQ').onclick=()=>faq12.close()
function ask12(q){
 q=q.trim()
 if(!q)return
 for(const [msg,kind] of [[q,'mine'],[answer12(q),'reply']]){
  const bubble=document.createElement('p')
  bubble.textContent=msg;bubble.className=kind;thread12.append(bubble)
 }
 query12.value=''
 thread12.scrollTop=thread12.scrollHeight
}
for(const [name] of topics12){
 const b=document.createElement('button')
 b.textContent=name
 b.onclick=()=>ask12(name)
 el('topics12').append(b)
}
el('send12').onsubmit=e=>{e.preventDefault();ask12(query12.value)}
