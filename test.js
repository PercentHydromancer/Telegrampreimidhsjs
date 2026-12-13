import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {spawn} from 'node:child_process'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'

test('gift assets',()=>{
 const list=JSON.parse(readFileSync('public/catalog.json'))
 assert.equal(new Set(list.map(x=>x.id)).size,151)
 for(const g of list){
  assert.ok(JSON.parse(gunzipSync(readFileSync('public/tgs/'+g.id+'.tgs'))).layers.length)
  assert.equal(readFileSync('public/webp/'+g.id+'.webp').toString('ascii',8,12),'WEBP')
 }
})
test('accounts, history and attachments',async t=>{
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
