const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {apply,fee,deposit,balance,total}=require('./rules.js')
const q={action:'save',name:'Test',unit:'A',start:'2028-03-31',end:'2028-04-03',currency:'ZMW',guests:5,contact:'',notes:'',status:'Confirmed'}
const r=apply([],q)
assert.equal(total(r),900000)
assert.equal(deposit(r),450000)
assert.equal(fee(r,'2028-02-29'),0)
assert.equal(fee(r,'2028-03-01'),null)
assert.equal(fee(r,'2028-03-17'),225000)
assert.equal(fee(r,'2028-03-25'),225000)
assert.equal(fee(r,'2028-03-26'),450000)
assert.equal(fee(r,'2028-03-31'),450000)
assert.equal(fee(r,'2028-03-31','No-show'),600000)
assert.equal(fee({...r,end:'2028-04-01'},'2028-03-31','No-show'),300000)
assert.throws(()=>apply([r],q),/overlap/)
assert.throws(()=>apply([r],{...q,unit:'AB'}),/overlap/)
assert.throws(()=>apply([],{...q,guests:7}),/Maximum/)
assert.equal(total(apply([],{...q,currency:'USD',unit:'AB',guests:12})),79200)
apply([r],{...q,unit:'B'})
apply([r],{...q,start:r.end,end:'2028-04-04'})
const cmd={id:1,version:1,action:'advance'}
assert.throws(()=>apply([r],cmd,r.start),/deposit/)
const payment={...cmd,action:'payment',date:r.start,amount:'4500',method:'Cash',reference:'Test'}
const p=apply([r],payment,r.start)
assert.equal(balance(p),450000)
assert.throws(()=>apply([p],payment,r.start),/changed/)
const arrived=apply([p],{...cmd,version:2},r.start)
assert.equal(apply([arrived],{...cmd,version:3},r.end).status,'Checked out')
const close={...cmd,action:'close',status:'Cancelled',date:'2028-03-15',reason:''}
assert.throws(()=>apply([r],close,r.start))
const c=apply([p],{...close,version:2,reason:'agreed',manual:'900'},r.start)
assert.equal(balance(c),-360000)
assert.equal(balance(apply([c],{...payment,version:3,kind:'Refund',amount:'3600'},r.start)),0)
apply([c],q)
console.log('Booking and finance rules passed')
const home=fs.mkdtempSync(path.join(os.tmpdir(),'tt-tests-'))
const child=require('node:child_process').spawn(process.execPath,['server.cjs'],{env:{PATH:process.env.PATH,HOME:home,USERPROFILE:home}})
child.stderr.pipe(process.stderr)
child.stdout.once('data',async chunk=>{
 const origin='http://127.0.0.1:8767'
 let cookie=''
 async function call(route,data,status=200){
  const response=await fetch(origin+'/'+route,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify(data)})
  const obj=await response.json()
  assert.equal(response.status,status,JSON.stringify(obj))
  if(response.headers.get('set-cookie'))cookie=response.headers.get('set-cookie').split(';')[0]
  return obj
 }
 try{
 await call('list',{},401)
 await call('login',{code:chunk.toString().match(/Access code: (\w+)/)[1]})
 const fixture={...q,start:'2020-01-01',end:'2020-01-02'}; const results=await Promise.all([call('change',fixture),call('change',fixture,400)])
 assert.equal((await call('list',{})).length,1)
 const name=await call('backup',{})
 const backup=new (require('node:sqlite').DatabaseSync)(path.join(home,'.tt-v11-local',name),{readOnly:true})
 assert.equal(backup.prepare('SELECT count(*) AS n FROM bookings').get().n,1);backup.close()
 const {today,add}=require('./rules.js')
 const availability=async()=> {
   const res=await fetch(origin+'/availability')
   assert.equal(res.status,200)
   const data=await res.json()
   assert.deepEqual(Object.keys(data),['start','masks'])
   assert.equal(data.start,today())
   assert.ok(data.masks.length===730&&data.masks.every(n=>[0,1,2,3].includes(n)))
   return data.masks
 }
 for(const route of ['/','/desk/','/desk/app.js','/desk/style.css','/desk/logo.webp','/desk/rules.js','/app.js','/style.css','/config.js',...fs.readdirSync('site/assets').map(x=>'/assets/'+x)]){
   const res=await fetch(origin+route)
   assert.equal(res.status,200,route)
   await res.arrayBuffer()
 }
 assert.equal((await fetch(origin+'/reservations.sqlite')).status,403)
 const stay={...q,name:'Private Person',contact:'1234567',notes:'private',start:add(today(),2),end:add(today(),5),status:'Pending'}
 const saved=(await call('change',stay)).at(-1)
 assert.deepEqual((await availability()).slice(1,6),[3,2,2,2,3])
 const second=(await call('change',{...stay,unit:'B',status:'Confirmed',start:add(today(),4),end:add(today(),6)})).at(-1)
 assert.deepEqual((await availability()).slice(1,7),[3,2,2,0,1,3])
 await call('change',{action:'close',id:saved.id,version:saved.version,date:today(),reason:'Practice',status:'Cancelled'})
 assert.deepEqual((await availability()).slice(1,7),[3,3,3,1,1,3])
 await call('change',{...stay,unit:'AB',end:add(today(),4)})
 assert.deepEqual((await availability()).slice(1,7),[3,0,0,1,1,3])
 console.log('Site assets, public response fields, holds, both units, same-day turnover and cancellations passed')
 await call('visibility',{visible:false})
 assert.equal((await fetch(origin+'/availability')).status,503)
 await call('visibility',{visible:true})
 assert.equal((await availability())[2],0)
 const snapshot=await fetch(origin+'/download',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookie},body:'{}'})
 assert.equal(Buffer.from(await snapshot.arrayBuffer()).subarray(0,15).toString(),'SQLite format 3')
 await call('logout',{});await call('download',{},401);await call('visibility',{},401);await call('list',{},401)
 console.log('Access control, duplicate request, database and backup passed')
 }finally{child.kill()}
})
