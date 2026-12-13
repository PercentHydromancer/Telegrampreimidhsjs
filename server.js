import {walletRoutes} from './wallet.js'
import express from 'express'
import {createServer} from 'node:http'
import {Server} from 'socket.io'
import {DatabaseSync} from 'node:sqlite'
import {mkdirSync,readFileSync,unlinkSync} from 'node:fs'
import {randomBytes, createHash} from 'node:crypto'

import multer from 'multer'
import {rateLimit} from 'express-rate-limit'

const dir=process.env.DATA_DIR||'store'
mkdirSync(dir+'/files',{recursive:true})
const db=new DatabaseSync(dir+'/chat.sqlite')
db.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, login TEXT UNIQUE, salt TEXT, hash BLOB, name TEXT, bio TEXT DEFAULT '', photo TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, uid INTEGER, expires INTEGER);
CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY, sender INTEGER, dest INTEGER, body TEXT, created INTEGER, file TEXT, filename TEXT, mime TEXT, gift TEXT);
CREATE INDEX IF NOT EXISTS conversation ON messages(sender,dest,id);`)
const query=sql=>db.prepare(sql)
const app=express(),http=createServer(app)
const publicOrigin=process.env.PUBLIC_ORIGIN && new URL(process.env.PUBLIC_ORIGIN).origin
function trusted(req){
 const origin=req.headers.origin
 if(!origin)return true
 try{
  const url=new URL(origin)
  return ['https:','http:'].includes(url.protocol) && (url.host===req.headers.host || url.origin===publicOrigin)
 }catch{return false}
}
const io=new Server(http,{allowRequest:(req,done)=>{try{done(null,trusted(req))}catch{done(null,false)}}})
const catalog=JSON.parse(readFileSync('public/catalog.json'))
const stickers=new Set(['DuckNothingFound','settings/DiscussionGroupsDucks','SearchingDuck','general/PartyPopper','settings/Congratulations','settings/UtyanDisappear'].map(n=>'asset:'+n))
const people=new Map(),calls=new Map()
const profile='id,login,name,bio,photo'
const lookup=id=>query('SELECT '+profile+' FROM users WHERE id=?').get(id)
const random=()=>randomBytes(32).toString('hex')
const digest=s=>createHash('sha256').update(s).digest('hex')
function session(req){
 const token=req.headers.cookie?.match(/(?:^|; *)gg=([a-f0-9]{64})/)?.[1]
 if(!token)return
 return query('SELECT * FROM sessions WHERE token=? AND expires>?').get(digest(token),Date.now())
}
const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):''
app.use((req,res,next)=>{
 res.set('X-Content-Type-Options','nosniff')
 if(req.method!=='GET'&&!trusted(req))return res.sendStatus(403)
 next()
})
app.use(express.static('public'),express.json({limit:'600kb'}))
// Each browser gets its own guest identity. Reuse an existing signed-in session.
app.post('/api/guest',rateLimit({windowMs:60000,limit:40}), (req,res)=>{
 const existing=session(req)
 if(existing)return res.json(lookup(existing.uid))
 const suffix=random().slice(0,8)
 const {lastInsertRowid:id}=query("INSERT INTO users(login,name) VALUES(?,?)").run('guest_'+suffix,'Гость '+suffix.slice(0,4))
 const user=lookup(id)
 io.emit('person',user)
 const token=random(),maxAge=30*86400000
 query('DELETE FROM sessions WHERE expires<=?').run(Date.now())
 query('INSERT INTO sessions VALUES(?,?,?)').run(digest(token),user.id,Date.now()+maxAge)
 res.cookie('gg',token,{httpOnly:true,sameSite:'lax',secure:req.secure||req.headers['x-forwarded-proto']==='https',maxAge}).json(lookup(user.id))
})
app.use('/api',(req,res,next)=>{
 res.set('Cache-Control','no-store')
 req.auth=session(req)
 if(!req.auth)return res.status(401).send('Войдите в аккаунт')
 req.uid=req.auth.uid
 next()
})
walletRoutes(app,db,catalog,io)
app.post('/api/logout',(req,res)=>{
 query('DELETE FROM sessions WHERE token=?').run(req.auth.token)
 io.in(req.auth.token).disconnectSockets()
 res.json({})
})
app.get('/api/recent',(req,res)=>{
 const rows=query(`WITH latest AS (
 SELECT CASE WHEN dest=0 THEN 0 WHEN sender=? THEN dest ELSE sender END AS peer, max(id) AS mid
 FROM messages WHERE dest=0 OR sender=? OR dest=? GROUP BY peer)
 SELECT peer, messages.* FROM latest JOIN messages ON messages.id=latest.mid ORDER BY created DESC`).all(req.uid,req.uid,req.uid)
 res.json(rows)
})
app.get('/api/me' ,(req,res)=>res.json({me:lookup(req.uid),users:query('SELECT '+profile+' FROM users').all(),ice:process.env.ICE_SERVERS?JSON.parse(process.env.ICE_SERVERS):[{urls:'stun:stun.l.google.com:19302'}]}))
app.post('/api/profile',(req,res)=>{
 const name=clean(req.body.name,40),bio=clean(req.body.bio,180),photo=req.body.photo
 if(!name||typeof photo!=='string'||(photo&&!/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]{1,250000}$/.test(photo)))return res.status(400).send('Проверьте имя и фотографию')
 query('UPDATE users SET name=?,bio=?,photo=? WHERE id=?').run(name,bio,photo,req.uid)
 const u=lookup(req.uid);io.emit('person',u);res.json(u)
})
app.get('/api/chat/:id',(req,res)=>{
 const id=Number(req.params.id),before=Number(req.query.before)||Number.MAX_SAFE_INTEGER
 if(!Number.isSafeInteger(id)||id<0)return res.sendStatus(400)
 const list=id?query('SELECT * FROM messages WHERE id<? AND ((sender=? AND dest=?) OR (sender=? AND dest=?)) ORDER BY id DESC LIMIT 50').all(before,id,req.uid,req.uid,id):query('SELECT * FROM messages WHERE dest=0 AND id<? ORDER BY id DESC LIMIT 50').all(before)
 res.json(list.reverse())
})
const upload=multer({dest:dir+'/files',limits:{fileSize:25*1024*1024,files:1,fields:4,fieldSize:20000}})
app.post('/api/send',rateLimit({windowMs:60000,limit:100}),upload.single('file'),(req,res)=>{
 const dest=Number(req.body.dest),body=clean(req.body.body,4000),gift=clean(req.body.gift,80),f=req.file
 if(!Number.isSafeInteger(dest)||dest<0||(dest&&!lookup(dest))||(!body&&!f&&!gift)||(gift&&!stickers.has(gift)&&!catalog.some(g=>g.id===gift))){
  if(f)unlinkSync(f.path)
  return res.status(400).send('Проверьте сообщение')
 }
 const filename=f?Buffer.from(f.originalname,'latin1').toString('utf8').replace(/[\x00-\x1f]/g,'').slice(0,200):''
 const {lastInsertRowid}=query('INSERT INTO messages(sender,dest,body,created,file,filename,mime,gift) VALUES(?,?,?,?,?,?,?,?)').run(req.uid,dest,body,Date.now(),f?.filename||'',filename,f?.mimetype||'',gift)
 const msg=query('SELECT * FROM messages WHERE id=?').get(lastInsertRowid)
 if(dest)io.to('u'+dest).to('u'+req.uid).emit('message',msg)
 else io.emit('message',msg)
 res.json(msg)
})
app.get('/api/file/:id',(req,res)=>{
 const m=query('SELECT * FROM messages WHERE id=? AND (dest=0 OR sender=? OR dest=?)').get(req.params.id,req.uid,req.uid)
 if(!m?.file)return res.sendStatus(404)
 res.set('Content-Security-Policy',"default-src 'none'; sandbox")
 if(req.query.play&&/^(audio\/(ogg|webm|mpeg|mp4|wav)|image\/(png|jpeg|webp|gif)|video\/(mp4|webm))$/.test(m.mime))res.type(m.mime)
 else res.attachment(m.filename||'file').type('application/octet-stream')
 res.sendFile(m.file,{root:dir+'/files'})
})
app.use((err,req,res,next)=>res.status(400).send(err.code==='LIMIT_FILE_SIZE'?'Файл больше 25 МБ':'Не удалось выполнить запрос'))

io.use((s,next)=>{s.auth=session(s.request);next(s.auth?undefined:new Error('auth'))})
function end(call){
 if(!call)return
 clearTimeout(call.timer)
 for(const id of call.ids){calls.delete(id);io.to('u'+id).emit('ended',call.key)}
}
io.on('connection',s=>{
 const {uid,token,expires}=s.auth
 s.join('u'+uid);s.join(token)
 people.set(uid,(people.get(uid)||0)+1)
 io.emit('online',[...people.keys()])
 const expiry=setInterval(()=>{if(Date.now()>=expires)s.disconnect()},60000)
 s.on('dial',(payload,ack)=>{
  if(typeof ack!=='function')return
  const to=payload?.to
  if(!people.has(to)||to===uid||calls.has(uid)||calls.has(to))return ack(null)
  const call={ids:[uid,to],key:random(),source:s.id}
  calls.set(uid,call);calls.set(to,call)
  call.timer=setTimeout(()=>end(call),45000)
  ack(call.key)
  io.to('u'+to).emit('ring',{key:call.key,from:uid,video:!!payload.video})
 })
 s.on('accept',key=>{
  const c=calls.get(uid)
  if(!c||c.key!==key||c.ids[1]!==uid||c.target)return
  clearTimeout(c.timer);c.target=s.id
  s.to('u'+uid).emit('ended',key)
  io.to(c.source).emit('accepted',key)
 })
 s.on('signal',p=>{
  const c=calls.get(uid)
  if(c&&c.key===p?.key&&c.target&&[c.source,c.target].includes(s.id))io.to(s.id===c.source?c.target:c.source).emit('signal',p)
 })
 s.on('hangup',key=>{const c=calls.get(uid);if(c&&c.key===key)end(c)})
 s.on('disconnect',()=>{
  clearInterval(expiry)
  if(people.get(uid)===1)people.delete(uid);else people.set(uid,people.get(uid)-1)
  const c=calls.get(uid);if(c&&(!people.has(uid)||[c.source,c.target].includes(s.id)))end(c)
  io.emit('online',[...people.keys()])
 })
})
http.listen(process.env.PORT||3000,'0.0.0.0')
