'use strict'
const $=id=>document.getElementById(id)
let rows=[],month=today().slice(0,7)+'-01',timer
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;').replaceAll('>','&gt;')
const fmt=s=>new Date(s).toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'})
const money=(r,n)=>r.currency+' '+(n/100).toLocaleString('en-GB',{minimumFractionDigits:2})
const unit=r=>r.unit==='AB'?'A + B':r.unit
const shift=n=>{let d=new Date(month);d.setUTCMonth(d.getUTCMonth()+n);return iso(d)}
function lock(){
  $('visibility').hidden=true
  clearTimeout(timer);rows=[];$('pop').close();$('content').innerHTML='';$('list').innerHTML='';$('calendar').innerHTML='';$('metrics').innerHTML='';$('search').value='';$('tools').hidden=$('board').hidden=true;$('login').hidden=false;$('notice').textContent=''
}
async function api(route,q={}){
 const response=await fetch('/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(q)})
 const data=await response.json()
 if(!response.ok){if(response.status===401)lock();throw Error(data)}
 clearTimeout(timer);timer=setTimeout(lock,1795000)
 return data
}
function report(e){$( $('pop').open?'error':'notice').textContent=e.message}
async function load(route='list',q={}){
 try{rows=await api(route,q);$('login').hidden=true;$('board').hidden=$('tools').hidden=false;$('notice').textContent='';render();visibility(await api('visibility'))}catch(e){report(e)}
}
$('login').onsubmit=e=>{e.preventDefault();const q=Object.fromEntries(new FormData(e.target));e.target.reset();load('login',q)}
$('lock').onclick=()=>{lock();api('logout').catch(report)}
function visibility(on){
 const b=$('visibility')
 b.hidden=$('board').hidden;b.dataset.on=String(on)
 b.textContent=on?'Calendar visible · Pause':'Calendar paused · Show dates'
}
$('visibility').onclick=async()=>{
 const on=$('visibility').dataset.on!=='true'
 if(!confirm(on?'Show availability to guests? Check that all existing bookings are recorded first.':'Pause the guest calendar? Guests can still contact you.'))return
 try{visibility(await api('visibility',{visible:on}))}catch(e){report(e)}
}
$('backup').onclick=async()=>{
 try{
 const response=await fetch('/download',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
 if(response.status===401)lock()
 if(!response.ok)throw Error('Could not download backup. Check your login.')
 const a=document.createElement('a')
 a.href=URL.createObjectURL(await response.blob());a.download='TT-'+Date.now()+'.sqlite';a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 $('notice').textContent='Backup requested. Check Downloads and move the file to protected storage.'
 }catch(e){report(e)}
}
$('refresh').onclick=()=>load()
$('prev').onclick=()=>{month=shift(-1);render()}
$('next').onclick=()=>{month=shift(1);render()}
$('today').onclick=()=>{month=today().slice(0,7)+'-01';render()}
$('dismiss').onclick=()=>$('pop').close()
$('new').onclick=()=>edit()
$('search').oninput=register;$('filter').onchange=register
function render(){
 const end=shift(1),count=nights(month,end),cal=$('calendar')
 $('month').textContent=new Date(month).toLocaleDateString('en-GB',{timeZone:'UTC',month:'long',year:'numeric'})
 let used=0,held=0,a=0
 cal.innerHTML=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(x=>'<span>'+x+'</span>').join('')+'<span></span>'.repeat((new Date(month).getUTCDay()+6)%7)
 for(let i=0;i<count;i++){
  const date=add(month,i),box=document.createElement('div')
  if(date===today())box.className='current'
  box.textContent=i+1
  for(const u of ['A','B']){
   const r=rows.find(x=>live(x)&&x.unit.includes(u)&&x.start<=date&&x.end>date)
   const b=document.createElement('button')
   if(r){if(r.status==='Pending'){held++;b.className='hold'}else{used++;if(u==='A')a++;b.className='busy'}}
   b.title=fmt(date)+' · '+u+' · '+(r?r.name+' · '+r.status:'Free')
   b.setAttribute('aria-label',b.title)
   b.innerHTML=u+(r?' <span>'+esc(r.name)+'</span>':' +')
   b.onclick=()=>r?details(r):edit(null,date,u)
   box.append(b)
  }
  cal.append(box)
 }
 const stat=(label,v,note)=>`<div class="stat">${label}<strong>${v}</strong><p>${note}</p></div>`
 $('metrics').innerHTML=stat('Booked occupancy',Math.round(100*used/(2*count))+'%',used+' of '+count*2+' unit nights')+stat('Apartment A',a+' nights','Confirmed or stayed')+stat('Apartment B',used-a+' nights','Confirmed or stayed')+stat('Free nights',count*2-used-held,held+' pending unit nights')
 register()
}
function register(){
 const filter=$('filter').value,search=$('search').value.toLowerCase()
 const list=rows.filter(r=>('#'+r.id+' '+r.name+' '+r.contact).toLowerCase().includes(search)&&(
 filter==='All dates'||filter===r.status||filter==='This month'&&r.start<shift(1)&&r.end>month||filter==='Balance due'&&balance(r)>0||filter==='Credit'&&balance(r)<0)).sort((a,b)=>a.start.localeCompare(b.start))
 $('list').innerHTML=list.length?'':'<p>No matching reservations.</p>'
 for(const r of list){
 const b=document.createElement('button');b.className='record'
 b.innerHTML=`<div><b>${esc(r.name)}</b><span>#${r.id} · Apt ${unit(r)}</span></div><div>${fmt(r.start)}<span>to ${fmt(r.end)}</span></div><div>${r.status}<span>${r.guests} guest(s)</span></div><div>${money(r,Math.abs(balance(r)))}<span>${balance(r)<0?'Credit':balance(r)>0?'Due':'Settled'}</span></div>`
 b.onclick=()=>details(r);$('list').append(b)
 }
}
function show(html){
 $('content').innerHTML=html;$('error').textContent=''
 if(!$('pop').open)$('pop').showModal()
 $('pop').scrollTop=0
}
const select=(label,name,values,value)=>`<label>${label}<select name="${name}">${values.map(v=>'<option '+(v===value?'selected':'')+'>'+v+'</option>').join('')}</select></label>`
const input=(label,name,value='',type='text',opts='required')=>`<label>${label}<input type="${type}" name="${name}" value="${esc(value)}" ${opts}></label>`
const line=(label,value)=>`<div class="line"><span>${label}</span><b>${value}</b></div>`
const fields=form=>Object.fromEntries(new FormData(form))
function bind(form,action,r){
 form.onsubmit=async e=>{
  e.preventDefault()
  const q={...fields(form),action,id:r?.id,version:r?.version}
  if(action==='close'&&!confirm('Release these dates and record the fee shown?'))return
  const b=form.querySelector('button');b.disabled=true
  try{rows=await api('change',q);render();details(rows.find(x=>x.id===(r?.id||Math.max(...rows.map(x=>x.id)))))}catch(e){report(e)}finally{b.disabled=false}
 }
}
function edit(r=null,date=today(),u='A'){
 const x=r||{start:date,end:add(date,1),unit:u,currency:'ZMW',status:'Pending',guests:2,name:'',contact:'',notes:''}
 show(`<h2>${r?'Edit #'+r.id:'New booking'}</h2><form id="booking">${input('Guest name','name',x.name)}${input('Phone or email','contact',x.contact,'text','maxlength="150"')}<div class="fields">${input('Arrival','start',x.start,'date')}${input('Departure','end',x.end,'date')}${select('Apartment','unit',['A','B','AB'],x.unit)}${input('Guests','guests',x.guests,'number','min="1" max="12" required')}${select('Currency','currency',['ZMW','USD'],x.currency)}${select('Status','status',['Pending','Confirmed'],x.status)}</div><div id="estimate" class="quote"></div><label>Notes<textarea name="notes" maxlength="700">${esc(x.notes)}</textarea></label><p>AB reserves both apartments. Pending bookings hold dates until released.</p><button class="primary">Save reservation</button></form>`)
 const f=$('booking')
 f.oninput=()=>{
  const v=fields(f)
  $('estimate').textContent=valid(v.start)&&valid(v.end)&&v.end>v.start?nights(v.start,v.end)+' nights · '+money(v,total(v))+' · Deposit '+money(v,total(v)/2):'Choose valid dates'
 }
 f.oninput();bind(f,'save',r)
}
function details(r){
 const can=['Confirmed','Pending'].includes(r.status)
 show(`<small>BOOKING #${r.id} · ${r.status}</small><h2>${esc(r.name)}</h2>
 ${esc(r.contact)}<p>Apt ${unit(r)} · ${r.guests} guest(s)<br>${fmt(r.start)} – ${fmt(r.end)}<br>${esc(r.notes)}</p>
 <div class="quote">${line('Accommodation',money(r,total(r)))}${live(r)?line('Deposit outstanding',money(r,deposit(r))):line('Fee charged',money(r,r.fee))}
 ${line('Net received',money(r,paid(r)))}${line(balance(r)<0?'Credit to review':'Balance due',money(r,Math.abs(balance(r))))}</div>
 ${!live(r)?'<p>'+fmt(r.closed)+' · '+esc(r.reason)+'</p>':''}
 ${can?'<button id="modify">Edit booking</button> ':''}
 ${['Confirmed','Checked in'].includes(r.status)?'<button id="advance" class="primary">'+(r.status==='Confirmed'?'Check in':'Check out')+'</button>':''}
 <h3>Payments</h3>${r.payments.map(p=>line(fmt(p.date)+' · '+p.method+' '+esc(p.reference),money(r,p.amount))).join('')||'<p>No payments recorded.</p>'}
 <details><summary>Record payment or refund</summary><form id="cash"><div class="fields">${select('Entry','kind',['Payment','Refund'],'Payment')}${input('Amount in '+r.currency,'amount','','number','min="0.01" step="0.01" required')}${input('Date','date',today(),'date')}${select('Method','method',['Cash','Transfer','Mobile money','Card','Other'])}</div>${input('Reference (optional)','reference','','text','maxlength="100"')}<button>Save entry</button></form></details>
 ${can?'<details><summary>Cancellation or no-show</summary><form id="closeStay">'+select('Reason','status',['Cancelled','No-show'])+input('Event date','date',today(),'date')+'<div id="feeBox" class="quote"></div>'+input('Management fee in '+r.currency,'manual','','number','min="0" step="0.01"')+input('Decision or note','reason','','text','maxlength="240"')+'<button>Release reservation</button></form></details>':''}
 <details><summary>Booking history</summary>${r.history.map(h=>'<p>'+new Date(h.at).toLocaleString('en-GB',{timeZone:'Africa/Lusaka'})+' · '+h.action+' · '+h.status+' · '+h.unit+' · '+h.start+' to '+h.end+'</p>').join('')}</details>`)
 bind($('cash'),'payment',r)
 if($('advance'))$('advance').onclick=async()=>{try{rows=await api('change',{id:r.id,version:r.version,action:'advance'});render();details(rows.find(x=>x.id===r.id))}catch(e){report(e)}}
 if(can){
  $('modify').onclick=()=>edit(r)
  const f=$('closeStay')
  f.oninput=()=>{
    const q=fields(f),v=fee(r,q.date,q.status)
    f.elements.manual.parentElement.hidden=v!==null
    f.elements.manual.disabled=v!==null
    $('feeBox').textContent=!valid(q.date)||q.date>today()||(q.status==='Cancelled'?q.date>r.start:q.date<r.start)?'Check event date':v===null?'Manager decision required. Enter fee and reason.':'Fee · '+money(r,v)
  }
  f.oninput();bind(f,'close',r)
 }
}
load()
