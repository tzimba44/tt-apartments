'use strict'
const day=86400000, iso=d=>new Date(d).toISOString().slice(0,10)
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Lusaka'}).format(new Date())
const add=(s,n)=>iso(Date.parse(s)+n*day)
const nights=(a,b)=>(Date.parse(b)-Date.parse(a))/day
const valid=s=>typeof s==='string'&&/^20\d\d-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&iso(s)===s
const live=r=>!['Cancelled','No-show'].includes(r.status)
const total=r=>nights(r.start,r.end)*r.unit.length*(r.currency==='USD'?13200:300000)
const paid=r=>r.payments.reduce((n,p)=>n+p.amount,0)
const charge=r=>live(r)?total(r):r.fee
const balance=r=>charge(r)-paid(r)
const deposit=r=>live(r)?Math.max(0,total(r)/2-paid(r)):0
const overlap=(a,b)=>a.start<b.end&&a.end>b.start&&[...a.unit].some(x=>b.unit.includes(x))
function check(ok,msg){if(!ok)throw Error(msg)}
function cents(s){check(/^\d{1,9}(\.\d{1,2})?$/.test(String(s)),'Enter a positive amount with at most two decimal places.');return Math.round(Number(s)*100)}
function fee(r,date,type){
  if(type==='No-show')return total(r)*Math.min(2,nights(r.start,r.end))/nights(r.start,r.end)
  const d=new Date(r.start),last=new Date(r.start)
  last.setUTCDate(0)
  last.setUTCDate(Math.min(d.getUTCDate(),last.getUTCDate()))
  if(date<=iso(last))return 0
  const days=nights(date,r.start)
  return days>14?null:total(r)*(days>5?.25:.5)
}
function apply(rows,q,now=today()){
  const found=rows.find(r=>r.id===q.id)
  if(q.id)check(found&&found.version===q.version,'Booking changed. Refresh and try again.')
  const r=found?structuredClone(found):{id:1+Math.max(0,...rows.map(x=>x.id)),payments:[],history:[],version:0}
  const text=(v,n)=>{check(typeof v==='string'&&v.length<=n,'Check text length.');return v.trim()}
  if(q.action==='save'){
    check(!found||['Pending','Confirmed'].includes(r.status),'This stay can no longer be edited.')
    check(valid(q.start)&&valid(q.end)&&q.start<q.end,'Choose valid arrival and departure dates.')
    check(['A','B','AB'].includes(q.unit),'Choose an apartment.')
    check(['Pending','Confirmed'].includes(q.status),'Choose a booking status.')
    check(['USD','ZMW'].includes(q.currency)&&(!r.payments.length||q.currency===r.currency),'Keep the original payment currency.')
    check(Number.isInteger(+q.guests)&&+q.guests>0&&+q.guests<=6*q.unit.length,'Maximum six guests per apartment.')
    Object.assign(r,{name:text(q.name,90),contact:text(q.contact,150),notes:text(q.notes,700),guests:+q.guests,start:q.start,end:q.end,unit:q.unit,currency:q.currency,status:q.status})
    check(r.name,'Enter a guest name.')
    const clash=rows.find(x=>x.id!==r.id&&live(x)&&overlap(x,r))
    check(!clash,'These dates overlap booking #'+clash?.id+'. Choose another apartment or change the dates.')
  }else{
    check(found,'Select an existing booking.')
    if(q.action==='payment'){
      const amount=cents(q.amount)*(q.kind==='Refund'?-1:1)
      check(valid(q.date)&&q.date<=now,'Use a valid payment date up to today.')
      check(['Cash','Transfer','Mobile money','Card','Other'].includes(q.method),'Select a payment method.')
      check(amount!==0&&(amount<0?-amount<=paid(r):amount<=balance(r)),'Check the amount against the balance or amount received.')
      r.payments.push({amount,method:q.method,date:q.date,reference:text(q.reference,100)})
    }else if(q.action==='close'){
      check(['Pending','Confirmed'].includes(r.status)&&['Cancelled','No-show'].includes(q.status),'This booking cannot be cancelled.')
      check(valid(q.date)&&q.date<=now&&(q.status==='Cancelled'?q.date<=r.start:q.date>=r.start),'Check the event date against arrival and today.')
      const calculated=fee(r,q.date,q.status)
      r.fee=calculated===null?cents(q.manual):calculated
      check(r.fee<=total(r),'Fee exceeds the accommodation total.')
      r.reason=text(q.reason,240)
      check(calculated!==null||r.reason,'Record the manager’s decision for this notice period.')
      r.status=q.status;r.closed=q.date
    }else if(q.action==='advance'){
      if(r.status==='Confirmed'){
        check(r.start<=now&&now<r.end,'Check-in must occur during the booked stay.')
        check(deposit(r)===0,'Record the 50% deposit before check-in.')
        r.status='Checked in'
      }else{check(r.status==='Checked in'&&now>=r.end,'Check the departure date.');r.status='Checked out'}
    }else throw Error('Unknown action.')
  }
  r.version++
  r.history.push({at:new Date().toISOString(),action:q.action,status:r.status,start:r.start,end:r.end,unit:r.unit})
  return r
}
if(typeof module!=='undefined')module.exports={apply,fee,total,deposit,balance,paid,charge,today,add}
