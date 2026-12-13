import {createHash,randomUUID} from 'node:crypto'
import {rateLimit} from 'express-rate-limit'

export const hash = value => createHash('sha256').update(value).digest('hex')

export function schema(db){
  db.exec(`
    PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS authority(
      singleton INTEGER PRIMARY KEY CHECK(singleton=1),owner INTEGER,code TEXT,expires INTEGER);
    INSERT OR IGNORE INTO authority(singleton) VALUES(1);
    CREATE TABLE IF NOT EXISTS ledger(
      id INTEGER PRIMARY KEY,uid INTEGER NOT NULL,delta INTEGER NOT NULL,
      note TEXT NOT NULL,created INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS ledger_by_user ON ledger(uid,id);
    CREATE TABLE IF NOT EXISTS collection(
      number INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE NOT NULL, gift TEXT NOT NULL,
      holder INTEGER NOT NULL, chain INTEGER NOT NULL DEFAULT 0, listing INTEGER, version INTEGER NOT NULL DEFAULT 0);
    CREATE INDEX IF NOT EXISTS owned ON collection(holder);
    CREATE TABLE IF NOT EXISTS operations(uid INTEGER,nonce TEXT,PRIMARY KEY(uid,nonce));
  `)
}
export function walletRoutes(app,db,catalog,io){
  schema(db)
  const gifts=new Map(catalog.map(g=>[g.id,g]))
  const q=sql=>db.prepare(sql)
  const authority=()=>q('SELECT * FROM authority').get()
  const balance=uid=>q('SELECT coalesce(sum(delta),0) AS stars FROM ledger WHERE uid=?').get(uid).stars
  const user=id=>Number.isSafeInteger(id)&&q('SELECT id,login FROM users WHERE id=?').get(id)
  const record=(uid,delta,note)=>q('INSERT INTO ledger(uid,delta,note,created) VALUES(?,?,?,?)').run(uid,delta,note,Date.now())
  const decode=r=>({...r,chain:!!r.chain,gift:gifts.get(r.gift)})
  const view=uid=>({
    owner:authority().owner===uid,stars:balance(uid),
    inventory:q('SELECT * FROM collection WHERE holder=? ORDER BY number DESC').all(uid).map(decode),
    market:q('SELECT * FROM collection WHERE listing IS NOT NULL ORDER BY number DESC').all().map(decode),
    history:q('SELECT * FROM ledger WHERE uid=? ORDER BY id DESC LIMIT 200').all(uid)
  })
  const check=(ok,message,status=400)=>{if(!ok)throw Object.assign(new Error(message),{status})}
  const quantity=n=>Number.isSafeInteger(n)&&n>=1&&n<=1000000
  const spend=(uid,amount,note)=>{
    check(balance(uid)>=amount,'Недостаточно звёзд',409)
    record(uid,-amount,note)
  }
  app.get('/api/wallet',(req,res)=>res.json(view(req.uid)))
  app.post('/api/wallet',rateLimit({windowMs:60000,limit:90}), (req,res)=>{
    const uid=req.uid
    const {action,nonce,amount,code,to,gift,id,version}=req.body||{}
    const events=[]
    db.exec('BEGIN IMMEDIATE')
    try{
      check(typeof nonce==='string'&&/^[a-f0-9-]{36}$/i.test(nonce),'Нет номера операции')
      if(q('INSERT OR IGNORE INTO operations VALUES(?,?)').run(uid,nonce).changes){
        const role=authority()
        const receiver=user(to)
        if(action==='pair'){
          check(typeof code==='string'&&role.expires>Date.now()&&role.code===hash(code.trim()),'Недействительный или просроченный код',403)
          q('UPDATE authority SET owner=?,code=NULL,expires=NULL').run(uid)
          record(uid,0,'Подтверждён владелец сервера')
        }else if(action==='grant'){
          check(role.owner===uid,'Только владелец может выдавать звёзды',403)
          check(receiver&&quantity(amount),'Проверьте получателя и сумму')
          record(to,amount,'Выдача владельцем')
          if(uid!==to)record(uid,0,'Выдано '+amount+' ⭐ · @'+receiver.login)
        }else if(action==='buy'){
          check(gifts.has(gift)&&receiver,'Неизвестный подарок или получатель')
          const price=Number(gift.slice(-3))%35*10+50
          const number=q('INSERT INTO collection(id,gift,holder) VALUES(?,?,?)').run(randomUUID(),gift,to).lastInsertRowid
          const label=gifts.get(gift).name+' #'+number
          spend(uid,price,'Покупка · '+label+(uid===to?'':' → @'+receiver.login))
          if(uid!==to){
            record(to,0,'Подарок от @'+user(uid).login+' · '+label)
            const m=q("INSERT INTO messages(sender,dest,body,created,file,filename,mime,gift) VALUES(?,?,?,?, '', '', '', ?) RETURNING *").get(uid,to,'🎁 '+label,Date.now(),gift)
            events.push(m)
          }
        }else{
          check(typeof id==='string','Не указан экземпляр')
          const row=q('SELECT * FROM collection WHERE id=?').get(id)
          check(row&&row.version===version,'Подарок изменился. Обновите коллекцию.',409)
          const label=gifts.get(row.gift).name+' #'+row.number
          if(action==='purchase'){
            check(row.holder!==uid&&row.listing!==null&&row.listing===amount&&!row.chain,'Лот недоступен или цена изменилась',409)
            spend(uid,row.listing,'Покупка на маркете · '+label)
            record(row.holder,row.listing,'Продажа · '+label)
            q('UPDATE collection SET holder=?,listing=NULL,version=version+1 WHERE id=?').run(uid,id)
          }else{
            check(row.holder===uid,'Чужой подарок',403)
            if(action==='list'||action==='cancel'){
              check(!row.chain&&(action==='cancel'?row.listing!==null:quantity(amount)&&row.listing===null),'Проверьте статус и цену')
              q('UPDATE collection SET listing=?,version=version+1 WHERE id=?').run(action==='list'?amount:null,id)
              record(uid,0,(action==='list'?'Выставлен за '+amount+' ⭐':'Снят с продажи')+' · '+label)
            }else if(action==='chain'){
              check(row.listing===null,'Сначала снимите лот',409)
              q('UPDATE collection SET chain=1-chain,version=version+1 WHERE id=?').run(id)
              record(uid,0,(row.chain?'Возврат из демо-блокчейна':'Перевод в демо-блокчейн')+' · '+label)
            }else if(action==='transfer'){
              check(receiver&&to!==uid&&!row.chain&&row.listing===null,'Передача недоступна')
              q('UPDATE collection SET holder=?,version=version+1 WHERE id=?').run(to,id)
              record(uid,0,'Передача @'+receiver.login+' · '+label)
              record(to,0,'Получено от @'+user(uid).login+' · '+label)
            }else check(false,'Неизвестная операция')
          }
        }
      }
      db.exec('COMMIT')
    }catch(error){
      db.exec('ROLLBACK')
      return res.status(error.status||500).json({error:error.status?error.message:'Операция отменена'})
    }
    for(const m of events)io.to('u'+m.dest).to('u'+m.sender).emit('message',m)
    res.json(view(uid))
  })
}
