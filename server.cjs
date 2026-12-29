'use strict'
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {DatabaseSync}=require('node:sqlite'),{randomBytes}=require('node:crypto')
const {apply,today,add}=require('./rules.js')
const env=process.env, online=!!env.RENDER_EXTERNAL_HOSTNAME||env.NODE_ENV==='production'||!!env.RENDER
const host=online?env.RENDER_EXTERNAL_HOSTNAME:'127.0.0.1:8767'
const origin=(online?'https://':'http://')+host
const rootDomain='tandtapartments.com'
const hosts=new Set(online?[host,rootDomain,'www.'+rootDomain]:[host])
if(online&&(!host||!env.DESK_SECRET||env.DESK_SECRET.trim().length<32)) throw Error('Set the HTTPS host and a private DESK_SECRET of at least 32 characters.')
const home=online?(env.TT_DISK||'/var/data'):path.join(os.homedir(),'.tt-v11-local')
if(online&&(!fs.existsSync(home)||fs.statSync(home).dev===fs.statSync('/').dev))throw Error('Attach persistent storage at /var/data before starting.')
const attempts=[]
const cookieName=online?'__Host-ttsession':'ttsession'
fs.mkdirSync(home,{recursive:true,mode:0o700})
const db=new DatabaseSync(path.join(home,'reservations.sqlite'))
db.exec('CREATE TABLE IF NOT EXISTS bookings(id INTEGER PRIMARY KEY, data TEXT NOT NULL)')
const rows=()=>db.prepare('SELECT data FROM bookings ORDER BY id').all().map(x=>JSON.parse(x.data))
const secret=()=>randomBytes(24).toString('hex')
const code=online?env.DESK_SECRET:randomBytes(8).toString('hex')
const sessions=new Map()
const assets={'/':['index.html','text/html'],'/style.css':['style.css','text/css'],'/rules.js':['rules.js','text/javascript'],'/app.js':['app.js','text/javascript'],'/logo.webp':['logo.webp','image/webp']}
db.exec('CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY, visible INTEGER NOT NULL)')
db.prepare('INSERT OR IGNORE INTO settings VALUES(1,?)').run(online?0:1)
const visible=()=>!!db.prepare('SELECT visible FROM settings WHERE id=1').get().visible
setInterval(()=>{for(const [key,session] of sessions)if(Date.now()-session.time>=1800000)sessions.delete(key)},60000).unref()
const files={}
for(const [url,entry] of Object.entries(assets))files['/desk'+url]=entry
files['/']=['site/index.html','text/html']
for(const name of ['app.js','config.js','style.css',...fs.readdirSync(path.join(__dirname,'site/assets')).filter(n=>/^[a-z]+\.(webp|jpg)$/.test(n)).map(n=>'assets/'+n)]){
 const type={css:'text/css',js:'text/javascript',jpg:'image/jpeg',webp:'image/webp'}[name.split('.').pop()]
 files['/'+name]=['site/'+name,type]
}
// Only expose one two-bit availability mask per night.
function inventory(){
 const start=today(), masks=Array(730).fill(3)
 for(const r of rows()){
   if(!['Pending','Confirmed','Checked in','Checked out'].includes(r.status))continue
   const from=Math.max(0,(Date.parse(r.start)-Date.parse(start))/86400000)
   const to=Math.min(masks.length,(Date.parse(r.end)-Date.parse(start))/86400000)
   const occupied={A:1,B:2,AB:3}[r.unit]
   for(let i=from;i<to;i++)masks[i]&=~occupied
 }
 return {start,masks}
}
const server=http.createServer(async(req,res)=>{
  const send=(status,v)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(v))}
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'")
  res.setHeader('X-Content-Type-Options','nosniff')
  if(req.url==='/health'&&req.method==='GET')return send(200,'OK')
  const target=(req.headers.host||'').toLowerCase()
  if(!hosts.has(target))return send(403,'Invalid host')
  if(target==='www.'+rootDomain&&req.method==='GET'&&req.url.startsWith('/')){
    res.writeHead(308,{Location:'https://'+rootDomain+req.url});return res.end()
  }
  const expectedOrigin=online?'https://'+target:origin
  if(target!==rootDomain||req.url.startsWith('/desk'))res.setHeader('X-Robots-Tag','noindex')
  if(req.url==='/desk'&&req.method==='GET'){res.writeHead(302,{Location:'/desk/'});return res.end()}
  if(req.method==='GET'&&req.url==='/availability'){
    try{return visible()?send(200,inventory()):send(503,'Contact us for dates')}catch{return send(503,'Calendar unavailable')}
  }
  if(req.method==='GET'&&Object.hasOwn(files,req.url)){
    const [file,type]=files[req.url];res.writeHead(200,{'Content-Type':type});return res.end(fs.readFileSync(path.join(__dirname,file)))
  }
  if(req.method!=='POST'||req.headers.origin!==expectedOrigin||req.headers['content-type']!=='application/json')return send(403,'Invalid request')
  try{
    let raw='';req.setEncoding('utf8')
    for await(const part of req){raw+=part;if(raw.length>12000)return send(413,'Request too large')}
    const q=JSON.parse(raw)
    const sid=(req.headers.cookie||'').split(/; */).find(v=>v.startsWith(cookieName+'='))?.split('=')[1]
    if(req.url==='/login'){
      while(attempts.length&&attempts[0]<Date.now()-60000)attempts.shift()
      if(attempts.length>=12)return send(429,'Please wait a minute before trying again.')
      if(typeof q.code!=='string'||Buffer.byteLength(q.code)!==Buffer.byteLength(code)||!require('node:crypto').timingSafeEqual(Buffer.from(q.code),Buffer.from(code))){
        attempts.push(Date.now());return send(401,'Check your access code.')
      }
      sessions.delete(sid)
      const key=secret();sessions.set(key,{target,time:Date.now()})
      res.setHeader('Set-Cookie',cookieName+'='+key+'; HttpOnly; SameSite=Strict; Path=/'+(online?'; Secure':''))
      return send(200,rows())
    }
    if(sessions.get(sid)?.target!==target||Date.now()-sessions.get(sid).time>1800000)return send(401,'Enter your private access code.')
    sessions.get(sid).time=Date.now()
    if(req.url==='/logout'){sessions.delete(sid);return send(200,[])}
    if(req.url==='/visibility'){
      if(typeof q.visible==='boolean')db.prepare('UPDATE settings SET visible=? WHERE id=1').run(+q.visible)
      return send(200,visible())
    }
    if(req.url==='/download'){
      const file=path.join(home,'export-'+secret()+'.sqlite')
      try{
        db.prepare('VACUUM INTO ?').run(file)
        const bytes=fs.readFileSync(file)
        res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="TT-'+Date.now()+'.sqlite"'})
        return res.end(bytes)
      }finally{fs.rmSync(file,{force:true})}
    }
    if(req.url==='/backup'&&!online){
      const name='backup-'+Date.now()+'.sqlite'
      db.prepare('VACUUM INTO ?').run(path.join(home,name));return send(200,name)
    }
    if(req.url==='/change'){
      db.exec('BEGIN IMMEDIATE')
      try{
        const r=apply(rows(),q)
        db.prepare('INSERT OR REPLACE INTO bookings VALUES(?,?)').run(r.id,JSON.stringify(r))
        db.exec('COMMIT')
      }catch(e){db.exec('ROLLBACK');throw e}
    }else if(req.url!=='/list')return send(404,'Unknown request')
    send(200,rows())
  }catch(e){send(400,e.code||e instanceof TypeError?'Could not complete request.':e.message)}
})
server.on('error',e=>{console.error(e.message);process.exitCode=1})
server.listen(online?Number(env.PORT||10000):8767,online?'0.0.0.0':'127.0.0.1',()=>{
 if(online)return console.log('T&T site started')
 console.log('T&T Apartments  |  Local preview\nGuest site: '+origin+'/\nDashboard: '+origin+'/desk/\nAccess code: '+code+'\nData folder: '+home+'\nKeep this window open. Press Ctrl+C to stop.')
})
