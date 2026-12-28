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
  if(!event.target.reportValidity())return;
  const count=el('guests').valueAsNumber;
  const nights=(end.valueAsNumber-start.valueAsNumber)/day;
  el('nights').textContent=nights+' night'+(nights===1?'':'s')+' · '+count+' guest'+(count===1?'':'s');
  el('message').value='Hello T&T Apartments! Could you please confirm availability and the total price for '+count+' guest'+(count===1?'':'s')+' in Livingstone?\n\nCheck-in: '+display(start.valueAsDate)+'\nCheck-out: '+display(end.valueAsDate)+'\n\nThank you!';
  el('message').dispatchEvent(new Event('input'));
  el('copied').textContent='';
  modal.showModal();
});
document.querySelector('.close').onclick=()=>modal.close();
el('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText(el('message').value);el('copied').textContent='Copied';}
  catch{el('message').select();el('copied').textContent='Select Copy on your device';}
};
