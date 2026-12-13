import {rateLimit} from 'express-rate-limit'
import {unlink} from 'node:fs/promises'

export function roomRoutes(app,db,dir){
  db.exec(`
    CREATE TABLE IF NOT EXISTS rooms(id INTEGER PRIMARY KEY,name TEXT,channel INTEGER,owner INTEGER);
    CREATE TABLE IF NOT EXISTS members(room INTEGER,uid INTEGER,PRIMARY KEY(room,uid));
    CREATE TABLE IF NOT EXISTS reactions(message INTEGER,uid INTEGER,emoji TEXT,PRIMARY KEY(message,uid));
  `)
  const q=sql=>db.prepare(sql)
  const columns=q('PRAGMA table_info(messages)').all()
  for(const name of ['reply','edited','deleted']){
    if(!columns.some(c=>c.name===name))db.exec('ALTER TABLE messages ADD COLUMN '+name+' INTEGER DEFAULT 0')
  }
  const room=(id,uid)=>q('SELECT * FROM rooms JOIN members ON members.room=rooms.id WHERE rooms.id=? AND members.uid=?').get(-id-1,uid)
  const rooms=uid=>q('SELECT -rooms.id-1 AS id,name,channel,owner FROM rooms JOIN members ON members.room=rooms.id WHERE members.uid=? ORDER BY rooms.id DESC').all(uid)
  const canRead=(m,uid)=>m&&(m.dest<0?!!room(m.dest,uid):m.dest===0||m.sender===uid||m.dest===uid)
  const canWrite=(dest,uid)=>{
    if(dest>=0)return dest===0||!!q('SELECT id FROM users WHERE id=?').get(dest)
    const r=room(dest,uid)
    return r&&(!r.channel||r.owner===uid)
  }
  const find=id=>q('SELECT * FROM messages WHERE id=? AND deleted=0').get(id)
  const replyOK=(id,uid,dest)=>{
    const original=find(id)
    return canRead(original,uid)&&(dest<=0?original.dest===dest:original.dest>0&&
      (original.sender===uid?original.dest:original.sender)===dest)
  }
  const decorate=m=>{
    const ref=m.reply&&find(m.reply)
    const quote=ref?(ref.body||ref.filename||'🎁').slice(0,120):null
    const reactions=q('SELECT emoji, COUNT(*) AS n FROM reactions WHERE message=? GROUP BY emoji').all(m.id).map(r=>r.emoji+' '+r.n).join('  ')
    return {...m,quote,reactions}
  }
  app.get('/api/rooms',(req,res)=>res.json(rooms(req.uid)))
  app.post('/api/rooms',rateLimit({windowMs:60000,limit:20}),(req,res)=>{
    const {name,channel,people}=req.body||{}
    if(typeof name!=='string'||!name.trim()||name.length>60||!Array.isArray(people)||people.length>200||
       !people.every(id=>Number.isSafeInteger(id)&&q('SELECT 1 FROM users WHERE id=?').get(id)))return res.sendStatus(400)
    db.exec('BEGIN IMMEDIATE')
    try{
      const {lastInsertRowid:id}=q('INSERT INTO rooms(name,channel,owner) VALUES(?,?,?)').run(name.trim(),channel?1:0,req.uid)
      for(const uid of new Set([req.uid,...people]))q('INSERT INTO members VALUES(?,?)').run(id,uid)
      db.exec('COMMIT')
    }catch(err){db.exec('ROLLBACK');throw err}
    res.json(rooms(req.uid))
  })
  app.post('/api/message/:id',(req,res)=>{
    const m=find(req.params.id)
    if(!canRead(m,req.uid))return res.sendStatus(404)
    const {action,value}=req.body||{}
    if(action==='react'){
      if(!['❤️','👍','🔥','👏','😂','😢'].includes(value))return res.sendStatus(400)
      if(!q('DELETE FROM reactions WHERE message=? AND uid=? AND emoji=?').run(m.id,req.uid,value).changes)
        q('INSERT OR REPLACE INTO reactions VALUES(?,?,?)').run(m.id,req.uid,value)
    }else{
      if(req.uid!==m.sender)return res.sendStatus(403)
      if(action==='edit'&&typeof value==='string'&&value.trim()&&value.length<=4000){
        q('UPDATE messages SET body=?,edited=1 WHERE id=?').run(value.trim(),m.id)
      }else if(action==='delete'){
        q("UPDATE messages SET deleted=1,body='',gift='',mime='',file='',filename='',reply=0 WHERE id=?").run(m.id)
        q('DELETE FROM reactions WHERE message=?').run(m.id)
        if(m.file)unlink(dir+'/files/'+m.file).catch(()=>{})
      }else return res.sendStatus(400)
    }
    res.json({})
  })
  app.get('/api/chat/:id',(req,res)=>{
    const id=Number(req.params.id),before=Number(req.query.before)||Number.MAX_SAFE_INTEGER
    if(!Number.isSafeInteger(id))return res.sendStatus(400)
    if(id<0&&!room(id,req.uid))return res.sendStatus(403)
    const list=id>0?q('SELECT * FROM messages WHERE id<? AND ((sender=? AND dest=?) OR (sender=? AND dest=?)) ORDER BY id DESC LIMIT 50').all(before,id,req.uid,req.uid,id):q('SELECT * FROM messages WHERE dest=? AND id<? ORDER BY id DESC LIMIT 50').all(id,before)
    const rows=list.reverse().filter(m=>!m.deleted||req.get('X-Giftgram-Client')==='ios').map(decorate)
    res.json(rows)
  })
  return {canWrite,canRead,find,replyOK}
}
