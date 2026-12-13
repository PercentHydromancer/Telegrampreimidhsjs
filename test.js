import {WebSocket} from 'ws'
import {once} from 'node:events'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {randomUUID} from 'node:crypto'
import {spawn,execFileSync} from 'node:child_process'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'

test('gift assets',()=>{
 const list=JSON.parse(readFileSync('public/catalog.json'))
 assert.equal(new Set(list.map(x=>x.id)).size,152)
 assert.equal(list.filter(g=>g.regular).length,12)
 assert.equal(list.filter(g=>g.unupgraded).length,16)
 for(const g of list){
  assert.ok(Number.isSafeInteger(g.stars) && g.stars>0 && (!g.regular || g.stars<=100))
  assert.ok(JSON.parse(gunzipSync(readFileSync('public/tgs/'+g.id+'.tgs'))).layers.length)
  assert.equal(readFileSync('public/webp/'+g.id+'.webp').toString('ascii',8,12),'WEBP')
 }
})
test('profiles, files, rooms, reactions, wallet, owner transfer and private calls',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'giftgram-'))
 const port=35000+Math.floor(Math.random()*20000)
 const child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:port,DATA_DIR:dir},stdio:'inherit'})
 t.after(async()=>{child.kill();await rm(dir,{recursive:true,force:true})})
 function api(path,cookie='',data){
  const form=data instanceof FormData
  return fetch('http://127.0.0.1:'+port+'/api/'+path,{method:data?'POST':'GET',headers:{cookie,...(form?{}:{'content-type':'application/json'})},body:form?data:JSON.stringify(data)})
 }
 for(let i=0;i<50;i++){try{await api('me');break}catch{await wait(100)}}
 assert.equal((await api('me')).status,401)
 const cookies=[]
 for(const login of ['alice','bob','charlie']){
  const r=await api('guest','',{})
  assert.equal(r.status,200);cookies.push(r.headers.get('set-cookie').split(';')[0])
 }
 const [a,b,c]=cookies
 await api('profile',a,{name:'Alice',bio:'Привет',photo:''})
 assert.equal((await (await api('me',a)).json()).me.bio,'Привет')
 const data=new FormData();data.set('file',new Blob(['test']),'hello.txt');data.set('dest','2');data.set('body','hello')
 const sent=await (await api('send',a,data)).json()
 assert.equal((await (await api('chat/1',b)).json())[0].body,'hello')
 assert.equal((await (await api('chat/1',c)).json()).length,0)
 assert.equal(await (await api('file/'+sent.id,b)).text(),'test')
 assert.equal((await api('file/'+sent.id,c)).status,404)
 const [room]=await (await api('rooms',a,{name:'Группа',channel:false,people:[2]})).json()
 assert.ok(room.id< -1)
 assert.equal((await api('chat/'+room.id,c)).status,403)
 assert.equal((await api('send',c,{dest:room.id,body:'test'})).status,400)
 const postInRoom=await (await api('send',b,{dest:room.id,body:'Привет'})).json()
 assert.equal((await api('message/'+postInRoom.id,c,{action:'react',value:'🔥'})).status,404)
 assert.equal((await api('message/'+postInRoom.id,a,{action:'delete'})).status,403)
 await api('message/'+postInRoom.id,a,{action:'react',value:'🔥'})
 await api('message/'+postInRoom.id,b,{action:'edit',value:'Привет!'})
 await api('send',a,{dest:room.id,body:'Ответ',reply:postInRoom.id})
 const messages=await (await api('chat/'+room.id,a)).json()
 assert.equal(messages[0].reactions,'🔥 1')
 assert.equal(messages[1].quote,'Привет!')
 assert.equal((await api('send',a,{dest:0,body:'Ответ',reply:postInRoom.id})).status,400)
 await api('message/'+postInRoom.id,b,{action:'delete'})
 assert.equal((await (await api('chat/'+room.id,a)).json()).length,1)
 const [channel]=await (await api('rooms',a,{name:'Канал',channel:true,people:[2]})).json()
 assert.equal((await api('send',b,{dest:channel.id,body:'spam'})).status,400)
 assert.equal((await api('send',a,{dest:channel.id,body:'Новости'})).status,200)
 assert.equal((await (await api('chat/'+channel.id,b)).json())[0].body,'Новости')
 const post=(cookie,action,fields={})=>api('wallet',cookie,{action,nonce:randomUUID(),...fields})
 const get=async cookie=>(await api('wallet',cookie)).json()
 assert.equal((await get(a)).stars,0)
 assert.equal((await post(a,'grant',{amount:200,to:1})).status,403)
 const issueCode=()=>execFileSync(process.execPath,['owner.js'],{env:{...process.env,DATA_DIR:dir},encoding:'utf8'}).trim().split('\n').at(-1)
 const code=issueCode()
 assert.equal((await post(a,'pair',{code})).status,200)
 assert.equal((await post(b,'pair',{code})).status,403)
 assert.equal((await post(b,'grant',{amount:1,to:2})).status,403)
 for(const amount of [0,-5,1.3,1e15,'1'])assert.equal((await post(a,'grant',{amount,to:2})).status,400)
 const grant={nonce:randomUUID(),amount:500,to:2}
 await Promise.all([post(a,'grant',grant),post(a,'grant',grant)])
 assert.equal((await get(b)).stars,500)
 const {id:gift,stars:price}=JSON.parse(readFileSync('public/catalog.json')).find(g=>g.name==='Мишка')
 assert.equal(price,15)
 assert.equal((await post(c,'buy',{gift,to:3,price:0})).status,409)
 assert.equal((await get(c)).inventory.length,0)
 await post(b,'buy',{gift,to:2,price:1})
 const item=(await get(b)).inventory[0]
 assert.equal((await get(b)).stars,500-price)
 assert.equal((await post(c,'chain',item)).status,403)
 assert.equal((await post(b,'list',{...item,amount:90})).status,200)
 const lot=(await get(c)).market[0]
 assert.equal((await post(c,'purchase',{...lot,amount:90})).status,409)
 await post(a,'grant',{amount:100,to:3})
 assert.equal((await post(c,'purchase',{...lot,amount:1})).status,409)
 const buys=await Promise.all([post(c,'purchase',{...lot,amount:90}),post(c,'purchase',{...lot,amount:90})])
 assert.deepEqual(buys.map(x=>x.status).sort(),[200,409])
 assert.equal((await get(c)).stars,10)
 assert.equal((await get(b)).inventory.length,0)
 assert.equal((await get(b)).stars,590-price)
 const bought=(await get(c)).inventory[0]
 await post(c,'chain',bought)
 const locked=(await get(c)).inventory[0]
 assert.equal(locked.chain,true)
 assert.equal((await post(c,'transfer',{...locked,to:1})).status,400)
 await post(c,'chain',locked)
 await post(c,'transfer',{...(await get(c)).inventory[0],to:1})
 assert.equal((await get(a)).inventory[0].id,item.id)
 // Moving the owner role does not move balances or collectibles.
 const replacement=execFileSync(process.execPath,['owner.js','--replace'],{env:{...process.env,DATA_DIR:dir},encoding:'utf8'}).trim().split('\n').at(-1)
 assert.equal((await post(c,'pair',{code:replacement})).status,200)
 assert.equal((await post(a,'grant',{amount:300,to:2})).status,403)
 assert.equal((await get(a)).owner,false)
 assert.equal((await get(c)).owner,true)
 assert.equal((await get(c)).stars,10)
 assert.equal((await get(a)).inventory[0].id,item.id)
 assert.equal((await post(c,'grant',{amount:300,to:3})).status,200)
 const buyForFriend=await post(c,'buy',{gift,to:1})
 assert.equal(buyForFriend.status,200)
 assert.equal((await get(a)).inventory.length,2)
 const delivery=await (await api('chat/3',a)).json()
 assert.equal(delivery.at(-1).gift,gift)
 assert.equal((await post(a,'buy',{gift,to:1})).status,409)
 const sockets=await Promise.all([a,b,c].map(cookie=>new Promise((resolve,reject)=>{
  const ws=new WebSocket('ws://127.0.0.1:'+port+'/native/call',{headers:{cookie}})
  ws.once('error',reject);ws.once('message',data=>{assert.equal(JSON.parse(data).type,'ready');resolve(ws)})
 })))
 const [caller,callee,third]=sockets
 t.after(()=>sockets.forEach(s=>s.terminate()))
 const next=ws=>once(ws,'message',{signal:AbortSignal.timeout(3000)}).then(([data])=>JSON.parse(data))
 const ring=next(callee)
 caller.send(JSON.stringify({type:'dial',to:2,video:true}))
 assert.deepEqual(await ring,{type:'ring',from:1,video:true})
 const busy=next(third)
 third.send(JSON.stringify({type:'dial',to:2}))
 assert.equal((await busy).type,'unavailable')
 const answers=[next(caller),next(callee)]
 caller.send(Buffer.from([1,1,1]))
 callee.send('{"type":"answer"}')
 assert.ok((await Promise.all(answers)).every(v=>v.type==='active'))
 for(const packet of [Buffer.from([1,1,2]),Buffer.from([2,4,5,6])]){
   const media=once(callee,'message',{signal:AbortSignal.timeout(3000)})
   caller.send(packet)
   assert.deepEqual((await media)[0],packet)
 }
 const ended=next(caller)
 callee.send('{"type":"end"}')
 assert.equal((await ended).type,'end')
 sockets.forEach(s=>s.close())
 await api('logout',a,{})
 assert.equal((await api('me',a)).status,401)
})

test('guest interface and Telegram assets',()=>{
 const html=readFileSync('public/index.html','utf8')
 assert.ok(html.includes('id="folders"'))
 assert.ok(!html.includes('type="password"'))
 for(const path of ['pattern.svg','icons.woff2','icons.css','tgs/settings/DiscussionGroupsDucks.tgs']){
  const src=path.startsWith('icons.')?'styles':'assets'
  assert.deepEqual(readFileSync('public/telegram/'+path),readFileSync('vendor/telegram-web-a/src/'+src+'/'+path))
 }
})
