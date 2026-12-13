const deviceOnly=typeof localChat!=="undefined"
const icon=name=>'<i aria-hidden="true" class="tg icon-'+name+'"></i>'
for(const n of ['hamburger','search','user','message','settings','gift','video','phone','smile','more','arrow-down','close','attach','microphone','edit'])icons[n]=icon(n)
icons.mic=icon('microphone');icons['send-horizontal']=icon('send');icons.x=icon('close')
const $=id=>document.getElementById(id)
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
document.querySelectorAll('[data-icon]').forEach(e=>e.innerHTML=icons[e.dataset.icon])
document.querySelectorAll('[data-close]').forEach(e=>e.onclick=()=>e.closest('dialog').close())
let users={},online=[],me,peer=0,socket,ice,noticeTimer,catalog=[],draft,rec,call,version=0
const unread={},previews={},players=new Map()
function notice(text){
 const n=$('notice')
 ;(document.querySelector('dialog[open]')||document.body).append(n)
 n.textContent=text;n.hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>n.hidden=true,4000)
}
async function api(url,data){
 if(deviceOnly)return localChat.api(url,data)
 const opts=!data?{}:data instanceof FormData?{method:'POST',body:data}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}
 const r=await fetch('/api/'+url,opts)
 if(!r.ok)throw Error(r.status===429?'Слишком много запросов. Попробуйте позже':await r.text())
 return r.json()
}
window.onunhandledrejection=e=>notice(e.reason.message)
const bots={'-1':{name:'Giftgram',summary:'Выбрать подарок',image:'Plush Pepe'},'-2':{name:'Стикеры',summary:'Анимированные стикеры',image:'Toy Bear'}}
const recent={}
let folder=0
const nameOf=id=>id<0?bots[id].name:id===0?(deviceOnly?'Заметки':'Общий чат'):users[id]?.name||'Пользователь'
const chatTitle=id=>id===me.id?'Избранное':nameOf(id)
function avatar(id,personal=false){
 const u=users[id],bot=bots[id],saved=id===me.id&&!personal
 const color=saved?204:!id?155:bot?(id===-1?258:340):((id*71+204)%360)
 const content=bot?'<img src="./webp/'+catalog.find(i=>i.name===bot.image)?.id+'.webp">':saved?icon('saved-messages'):!id?icon('group'):u?.photo?'<img src="'+u.photo+'">':esc(Array.from(nameOf(id))[0].toUpperCase())
 return '<i class="avatar '+(online.includes(id)&&!saved?'online ':'')+(bot?'botPic':'')+'" style="background:linear-gradient(155deg,hsl('+color+' 87% 73%),hsl('+color+' 76% 49%))">'+content+'</i>'
}
function label(id,head=false){
 const u=users[id]
 let sub=id<0?(head?'бот':bots[id].summary):!id?(deviceOnly?'Только на этом устройстве':(head?online.length+' в сети':'Группа для всех участников')):id===me.id?'Сохранённые сообщения':online.includes(id)?'в сети':'@'+u?.login
 if(!head&&previews[id])sub=previews[id]
 return avatar(id)+'<span>'+esc(chatTitle(id))+'<small>'+esc(sub)+'</small></span>'
}
function paint(){
 const q=$('filter').value.toLowerCase(),ids=[me.id,0,-1,-2,...Object.values(users).map(u=>u.id).filter(i=>i!==me.id)]
 const list=ids.filter(i=>(!folder||[true,i>0,i===0,i<0][folder])&&(chatTitle(i)+' '+(users[i]?.login||'')+' '+(previews[i]||'')).toLowerCase().includes(q)).sort((a,b)=>(recent[b]||0)-(recent[a]||0))
 $('chats').innerHTML=list.map(i=>'<button data-peer="'+i+'" class="'+(i===peer?'selected':'')+'">'+label(i)+'<div class="meta">'+(recent[i]?new Date(recent[i]).toLocaleTimeString('ru',{hour:'2-digit',minute:'2-digit'}):'')+(unread[i]?'<strong>'+unread[i]+'</strong>':i===me.id?icon('pin-filled'):'')+'</div></button>').join('')||'<div class="noResults">Ничего не найдено</div>'
 $('contact').innerHTML=label(peer,true)
 $('phone').hidden=$('video').hidden=peer<=0||peer===me.id
}
function changeFolder(i){
 folder=i;Array.from($('folders').children).forEach((el,j)=>el.classList.toggle('active',i===j))
 $('chats').scrollTop=0;paint()
}
Array.from($('folders').children).forEach((el,i)=>el.onclick=()=>changeFolder(i))
$('all').onclick=()=>{$('filter').value='';changeFolder(0)}
$('contact').onclick=()=>{
 if(peer===me.id)return edit()
 const sub=peer<0?'Локальный бот Giftgram':peer===0?(deviceOnly?'Записи сохраняются только в этом браузере':'Сообщения видны всем участникам'):('@'+users[peer].login+' · '+(users[peer].bio||'Нет описания'))
 $('about').innerHTML=avatar(peer)+'<h2>'+esc(chatTitle(peer))+'</h2><p>'+esc(sub)+'</p>'
 $('details').showModal()
}
$('filter').oninput=paint
$('chats').onclick=e=>{const b=e.target.closest('button');if(b)openChat(+b.dataset.peer)}
$('back').onclick=()=>$('app').classList.remove('opened')
let photo
function edit(){
 $('name').value=me.name;$('bio').value=me.bio;photo=me.photo
 $('photo').hidden=!photo;if(photo)$('photo').src=photo
 $('profile').showModal()
}
$('edit').onclick=edit
$('photoInput').onchange=async e=>{
 const f=e.target.files[0];if(!f)return
 if(f.size>10000000)return notice('Выберите фото до 10 МБ')
 const img=await createImageBitmap(f),size=Math.min(img.width,img.height),c=document.createElement('canvas')
 c.width=c.height=256;c.getContext('2d').drawImage(img,(img.width-size)/2,(img.height-size)/2,size,size,0,0,256,256);img.close()
 photo=c.toDataURL('image/jpeg',.84);$('photo').src=photo;$('photo').hidden=false
}
$('settings').onsubmit=async e=>{
 e.preventDefault();me=await api('profile',{name:$('name').value,bio:$('bio').value,photo});users[me.id]=me;paint();$('profile').close()
}
const animations=new IntersectionObserver(entries=>entries.forEach(async e=>{
 const el=e.target
 if(!e.isIntersecting||!el.isConnected){players.get(el)?.destroy();players.delete(el);return}
 if(players.has(el))return
 const id=el.dataset.id
 try{
  const r=await fetch((el.dataset.asset?'./telegram/tgs/':'./tgs/')+id+'.tgs'),animationData=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json()
  if(!el.isConnected||players.has(el))return
  const p=lottie.loadAnimation({container:el,renderer:'canvas',loop:!!el.dataset.asset,autoplay:true,animationData})
  players.set(el,p);el.onclick=()=>p.goToAndPlay(0,true)
 }catch{el.innerHTML='<img src="./webp/'+id+'.webp">'}
}))
function bubble(m){
 const el=document.createElement('article')
 el.dataset.mid=m.id;el.className='bubble'+(m.sender===me.id?' mine':'')
 if(!m.dest&&m.sender!==me.id){let b=document.createElement('b');b.textContent=nameOf(m.sender);el.append(b)}
 if(m.gift){
  const g=document.createElement('div');g.className='sticker';el.append(g);if(m.gift.startsWith('asset:'))animate(g,m.gift.slice(6));else{g.dataset.id=m.gift;animations.observe(g)}
  if(!m.gift.startsWith('asset:'))el.append(catalog.find(i=>i.id===m.gift)?.name||'Подарок')
 }
 if(m.file){
  const url=deviceOnly?URL.createObjectURL(m.file):'/api/file/'+m.id,kind=m.mime.split('/')[0]
  if(['audio','video','image'].includes(kind)){
   const a=document.createElement(kind==='image'?'img':kind);a.controls=true;a.preload='metadata';a.src=deviceOnly?url:url+'?play=1';a.onerror=()=>a.remove();el.append(a)
  }
  const link=document.createElement('a');link.textContent='↓ '+m.filename;link.href=url;link.download=m.filename;el.append(link)
 }
 el.append(m.body)
 const time=document.createElement('small');time.textContent=new Date(m.created).toLocaleString('ru',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});el.append(time)
 return el
}
const log=$('messages')
async function load(before){
 const v=version,list=await api('chat/'+peer+(before?'?before='+before:''))
 if(v!==version)return
 const h=log.scrollHeight
 $('older')?.remove()
 log.prepend(...list.filter(m=>!log.querySelector('[data-mid="'+m.id+'"]')).map(bubble))
 if(list.length===50){
  const b=document.createElement('button');b.id='older';b.textContent='Показать предыдущие';b.onclick=()=>{b.disabled=true;load(list[0].id)};log.prepend(b)
 }
 if(!log.childElementCount)emptyChat()
 log.scrollTop=before?log.scrollHeight-h:log.scrollHeight
}
function openChat(id,show=true){
 if(rec)return notice('Сначала завершите запись')
 $('findbar').hidden=$('emojis').hidden=true;peer=id;version++;unread[id]=0;paint()
 if(show)$('app').classList.add('opened')
 if(deviceOnly)log.querySelectorAll('a[href^="blob:"]').forEach(a=>URL.revokeObjectURL(a.href))
 animations.disconnect();players.forEach(p=>p.destroy());players.clear();log.replaceChildren()
 attach(null);$('body').value='';inputChange();$('attach').hidden=id<0;$('bottom').classList.toggle('bot',id<0);if(id<0)botChat();else load()
}
function incoming(m){
 const id=m.dest===0?0:m.sender===me.id?m.dest:m.sender
 recent[id]=m.created;previews[id]=m.body||m.filename||'Подарок'
 if(id===peer){
  log.querySelector('.emptyChat')?.remove()
  if(!log.querySelector('[data-mid="'+m.id+'"]'))log.append(bubble(m))
  log.scrollTop=log.scrollHeight
 }else unread[id]=(unread[id]||0)+1
 paint()
}
function attach(file){
 if(file?.size>25*1024*1024)return notice('Максимальный размер файла — 25 МБ')
 draft=file;inputChange();$('attachment').hidden=!file;$('fileName').textContent=file?.name||'';$('upload').value=''
}
$('attach').onclick=()=>$('upload').click()
$('upload').onchange=e=>attach(e.target.files[0])
$('remove').onclick=()=>{if(rec){rec.cancel=true;rec.stop()}else attach(null)}
async function send(gift){
 if(peer<0)return botSend(gift)
 if(rec)return notice('Завершите запись')
 if(!gift&&!draft&&!$('body').value.trim())return
 const form=new FormData(),id=peer,file=draft,text=$('body').value
 form.set('dest',id)
 if(gift)form.set('gift',gift)
 else{form.set('body',text);if(file)form.set('file',file)}
 $('send').disabled=true
 try{
  const msg=await api('send',form)
  if(peer===id&&!gift){if(file===draft)attach(null);if(text===$('body').value)$('body').value=''}
  if(peer===id&&!log.querySelector('[data-mid="'+msg.id+'"]'))incoming(msg)
 }finally{$('send').disabled=false;inputChange()}
}
$('composer').onsubmit=e=>{e.preventDefault();send()}
$('body').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();if(!$('send').disabled)send()}}
$('mic').onclick=async()=>{
 if(rec){rec.stop();return}
 if(call||draft)return notice('Завершите звонок или уберите вложение')
 let stream
 try{
  stream=await navigator.mediaDevices.getUserMedia({audio:true})
  const r=rec=new MediaRecorder(stream),parts=[],start=Date.now()
  r.ondataavailable=e=>parts.push(e.data)
  const timer=setInterval(()=>{const t=Math.floor((Date.now()-start)/1000);$('fileName').textContent='Идёт запись · '+t+' с';if(t>=300&&r.state==='recording')r.stop()},500)
  r.onstop=()=>{
   clearInterval(timer);stream.getTracks().forEach(t=>t.stop());rec=null
   $('mic').innerHTML=icons.mic;$('mic').classList.remove('record')
   const type=r.mimeType.split(';')[0]
   attach(r.cancel?null:new File(parts,'Голосовое.'+(type.split('/')[1]||'webm'),{type}))
  }
  r.start();$('attachment').hidden=false;$('fileName').textContent='Идёт запись';$('mic').innerHTML=icons.square;$('mic').classList.add('record')
 }catch{stream?.getTracks().forEach(t=>t.stop());rec=null;notice('Нужны HTTPS и доступ к микрофону')}
}
function gifts(){
 const q=$('searchGift').value.toLowerCase()
 $('options').innerHTML=catalog.filter(i=>i.name.toLowerCase().includes(q)).map(i=>'<button data-gift="'+i.id+'"><img loading="lazy" src="./webp/'+i.id+'.webp">'+esc(i.name)+'</button>').join('')
}
$('gift').onclick=()=>{gifts();$('picker').showModal()}
$('searchGift').oninput=gifts
$('options').onclick=e=>{const b=e.target.closest('button');if(b){$('picker').close();send(b.dataset.gift)}}
function finish(notify=true){
 if(!call)return
 const c=call;call=null
 if(notify&&c.key)socket.emit('hangup',c.key)
 clearTimeout(c.timer);clearInterval(c.frames);c.node?.disconnect();c.ctx?.close();c.view?.remove();$('remote').hidden=false;c.pc?.close();c.stream?.getTracks().forEach(t=>t.stop())
 $('remote').srcObject=$('local').srcObject=null;$('call').close()
}
function showCall(c){
 call=c;$('caller').textContent=nameOf(c.from)
 $('status').textContent=c.key?(c.video?'Входящий видеозвонок':'Входящий аудиозвонок'):'Вызов…'
 $('screen').style.height=c.video?'auto':'0';$('screen').style.overflow='hidden'
 $('accept').hidden=!c.key;$('cam').hidden=true;$('mute').hidden=true
 $('mute').innerHTML=icons.mic;$('cam').innerHTML=icons.video
 $('call').showModal()
}
async function prepare(c){
 try{
  const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:c.video})
  if(call!==c){stream.getTracks().forEach(t=>t.stop());return false}
  c.stream=stream;c.queue=[]
  const pc=c.pc=new RTCPeerConnection({iceServers:ice})
  stream.getTracks().forEach(t=>pc.addTrack(t,stream))
  if(c.video)$('local').srcObject=stream
  $('cam').hidden=!c.video;$('mute').hidden=false
  pc.ontrack=e=>{$('remote').srcObject=e.streams[0];$('remote').play().catch(()=>notice('Нажмите на видео для воспроизведения'))}
  pc.onicecandidate=e=>{if(e.candidate)socket.emit('signal',{key:c.key,candidate:e.candidate})}
  pc.onconnectionstatechange=()=>{
   if(c!==call||c.relay)return
   if(pc.connectionState==='connected')$('status').textContent='На связи'
   if(pc.connectionState==='failed'){socket.emit('signal',{key:c.key,relay:true});relay(c)}
  }
  return true
 }catch{if(call===c){finish();notice('Нужны HTTPS и доступ к микрофону или камере')}}
}
async function dial(video){
 if(rec||call)return notice('Завершите запись или звонок')
 const c={video,from:peer};showCall(c)
 if(await prepare(c))socket.timeout(8000).emit('dial',{to:c.from,video},(err,key)=>{
  if(call!==c){if(key)socket.emit('hangup',key);return}
  if(err||!key){finish(false);notice('Собеседник занят или не в сети')}else c.key=key
 })
}
$('phone').onclick=()=>dial(false);$('video').onclick=()=>dial(true)
$('hangup').onclick=$('call').oncancel=()=>finish()
$('accept').onclick=async()=>{
 const c=call;$('accept').hidden=true;$('status').textContent='Подключение…'
 if(await prepare(c))socket.emit('accept',c.key)
}
$('remote').onclick=()=>$('remote').play()
for(const [id,kind,icon] of [['mute','audio','mic'],['cam','video','video']]){
 $(id).onclick=()=>{const t=call.stream.getTracks().find(t=>t.kind===kind);t.enabled=!t.enabled;$(id).innerHTML=icons[icon+(t.enabled?'':'-off')]}
}
async function description(c){
 await c.pc.setLocalDescription();watchConnection(c)
 socket.emit('signal',{key:c.key,desc:c.pc.localDescription})
}
async function start(){
 await api('guest',{});const state=await api('me')
 me=state.me;ice=state.ice;users=Object.fromEntries(state.users.map(u=>[u.id,u]))
 $('auth').hidden=true;$('app').hidden=false
 catalog=await (await fetch('./catalog.json')).json()
 if(!deviceOnly){
 socket=io()
 socket.on('person',u=>{users[u.id]=u;if(u.id===me.id)me=u;paint()})
 socket.on('online',list=>{online=list;paint()})
 socket.on('message',incoming)
 socket.on('disconnect',()=>{finish(false);online=[];paint();notice('Связь с сервером потеряна')})
 socket.on('connect',()=>{if(socket.recovered===false&&version>1&&!rec&&peer>=0)load()})
 socket.on('ring',p=>{if(rec||call)socket.emit('hangup',p.key);else showCall(p)})
 socket.on('ended',key=>{if(call?.key===key)finish(false)})
 socket.on('accepted',key=>{if(call?.key===key){$('status').textContent='Подключение…';description(call)}})
 socket.on('signal',async p=>{
  const c=call;if(!c?.pc||p.key!==c.key)return
  try{
   if(p.relay)return relay(c)
   if(c.relay)return relayData(c,p)
   if(p.desc){
    await c.pc.setRemoteDescription(p.desc)
    for(const candidate of c.queue.splice(0))await c.pc.addIceCandidate(candidate)
    if(p.desc.type==='offer')await description(c)
   }else if(c.pc.remoteDescription)await c.pc.addIceCandidate(p.candidate)
   else c.queue.push(p.candidate)
  }catch{if(call===c){finish();notice('Ошибка соединения')}}
 })
 }
 const rows=await api('recent')
 for(const m of rows){recent[m.peer]=m.created;previews[m.peer]=m.body||m.filename||'Подарок'}
 openChat(rows[0]?.peer??-1,false)
}
start().catch(e=>{
 $('auth').hidden=false;$('app').hidden=true
 $('auth').innerHTML='<div style="text-align:center">Не удалось загрузить чаты.<a href="./gifts.html">Открыть подарки</a><button style="margin:auto" onclick="location.reload()">Повторить</button></div>'
 notice(e.message)
})

// A server relay keeps calls usable on networks without a working ICE route.
function watchConnection(c){
 if(c.timer||c.relay)return
 c.timer=setTimeout(()=>{
  if(call===c&&c.pc.connectionState!=='connected'){
   socket.emit('signal',{key:c.key,relay:true})
   relay(c)
  }
 },4000)
}
async function relay(c){
 if(c.relay||c!==call)return
 c.relay=true
 clearTimeout(c.timer)
 c.pc.close()
 $('remote').srcObject=null
 $('status').textContent='Подключение через сервер…'
 try{
  const ctx=c.ctx=new AudioContext({sampleRate:24000})
  await ctx.resume()
  await ctx.audioWorklet.addModule('/audio.js')
  if(c!==call)return
  const node=c.node=new AudioWorkletNode(ctx,'capture')
  ctx.createMediaStreamSource(c.stream).connect(node)
  node.connect(ctx.destination)
  node.port.onmessage=e=>{
   if(c===call&&socket.connected)socket.volatile.emit('signal',{key:c.key,sound:e.data})
  }
  if(c.video){
   const canvas=document.createElement('canvas'),draw=canvas.getContext('2d')
   const view=c.view=document.createElement('canvas')
   view.style.width='100%';$('screen').prepend(view);$('remote').hidden=true
   c.frames=setInterval(()=>{
    const v=$('local')
    if(!v.videoWidth||c.busy)return
    c.busy=true
    canvas.width=320;canvas.height=Math.round(320*v.videoHeight/v.videoWidth)
    draw.drawImage(v,0,0,canvas.width,canvas.height)
    canvas.toBlob(blob=>{
     c.busy=false
     if(c===call&&blob)socket.volatile.emit('signal',{key:c.key,frame:blob})
    },'image/jpeg',.65)
   },125)
  }
 }catch{if(call===c){finish();notice('Браузер не поддерживает резервный режим')}}
}
async function relayData(c,p){
 if(!c.relay||!c.ctx)return
 if(p.sound instanceof ArrayBuffer&&p.sound.byteLength===2048){
  const ctx=c.ctx,buf=ctx.createBuffer(1,1024,24000)
  buf.copyToChannel(Float32Array.from(new Int16Array(p.sound),v=>v/32768),0)
  const src=ctx.createBufferSource();src.buffer=buf;src.connect(ctx.destination)
  if(!c.next||c.next<ctx.currentTime||c.next>ctx.currentTime+.4)c.next=ctx.currentTime+.075
  src.start(c.next);c.next+=buf.duration
  $('status').textContent='На связи · через сервер'
 }else if(c.view&&p.frame instanceof ArrayBuffer&&p.frame.byteLength<150000){
  const bitmap=await createImageBitmap(new Blob([p.frame],{type:'image/jpeg'}))
  c.view.width=bitmap.width;c.view.height=bitmap.height;c.view.getContext('2d').drawImage(bitmap,0,0);bitmap.close()
 }
}
function inputChange(){
 const b=$('body'),active=!!(draft||b.value.trim())
 $('send').hidden=!active&&peer>=0;$('mic').hidden=active||peer<0
 b.style.height='auto';b.style.height=Math.min(110,b.scrollHeight)+'px'
 b.placeholder=peer===-1?'Найти подарок':peer===-2?'Сообщение боту':'Сообщение'
}
$('body').oninput=inputChange
function animate(el,name){
 el.classList.add('sticker');el.dataset.id=name;el.dataset.asset='1';animations.observe(el)
}
function emptyChat(){
 log.innerHTML='<div class="emptyChat"><div></div><b>'+(peer===me.id?'Избранное':'Пока нет сообщений')+'</b><p>'+(peer===me.id?'Сохраняйте здесь заметки, файлы и подарки':'Напишите первое сообщение')+'</p></div>'
 animate(log.firstChild.firstChild,peer===me.id?'settings/FoldersAll':'settings/DiscussionGroupsDucks')
}
const botMessages={'-1':[],'-2':[]}
function botPost(html,mine=false){
 const el=document.createElement('article')
 el.className='bubble botPost'+(mine?' mine':'')
 el.innerHTML=html;log.append(el);log.scrollTop=log.scrollHeight
 return el
}
function botChat(){
 log.innerHTML='<div class="date">Сегодня</div>'
 if(peer===-1){
  const card=botPost('<div class="feature"><div class="sticker" data-id="5936013938331222567"></div></div><div class="caption"><b>Подарки Giftgram</b>Выберите анимированный подарок для чата или сохраните его в Избранном.</div>')
  animations.observe(card.querySelector('.sticker'))
  const buttons=document.createElement('div')
  buttons.className='keys'
  buttons.innerHTML='<button data-act="choose">Выбрать подарок</button><button data-act="random">Случайный подарок</button><a href="gifts.html">Моя коллекция</a>'
  log.append(buttons)
 }else{
  const c=botPost('<div></div><div class="caption"><b>Стикеры</b>Нажмите на стикер, чтобы отправить его в чат.</div>')
  animate(c.firstChild,'settings/DuckCake')
  const grid=document.createElement('div');grid.className='stickers'
  for(const name of ['DuckNothingFound','settings/DiscussionGroupsDucks','SearchingDuck','general/PartyPopper','settings/Congratulations','settings/UtyanDisappear']){
   const b=document.createElement('button'),v=document.createElement('div');b.append(v);animate(v,name)
   b.onclick=()=>recipient('asset:'+name);grid.append(b)
  }
  log.append(grid)
 }
 for(const item of botMessages[peer])drawItem(item)
 log.scrollTop=log.scrollHeight
}
function drawItem(item){
 if(item.text)botPost(esc(item.text),true)
 if(!item.id){botPost(peer===-1?'Ничего не найдено. Попробуйте другое название.':'Выберите стикер выше, чтобы отправить его.');return}
 const el=botPost('<div class="sticker" data-id="'+item.id+'"></div><b>'+esc(catalog.find(i=>i.id===item.id)?.name)+'</b><button data-to="'+item.id+'">Отправить в чат</button>')
 animations.observe(el.firstChild)
}
function botSend(gift){
 const text=$('body').value.trim();if(!gift&&!text)return
 const id=gift||catalog.find(i=>i.name.toLowerCase().includes(text.toLowerCase()))?.id
 $('body').value='';inputChange()
 const item={text,id};botMessages[peer].push(item);drawItem(item)
}
log.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return
 if(b.dataset.act==='choose')$('gift').click()
 if(b.dataset.act==='random')botSend(catalog[Math.floor(Math.random()*catalog.length)].id)
 if(b.dataset.to)recipient(b.dataset.to)
})
let pending
function recipient(id){
 pending=id;$('recipient').value='';$('recipient').oninput();$('newChat').showModal()
}
$('contacts').onclick=$('compose').onclick=()=>recipient(null)
$('recipient').oninput=()=>{
 const q=$('recipient').value.toLowerCase()
 $('people').innerHTML=[0,me.id,...Object.values(users).map(u=>u.id).filter(i=>i!==me.id)].filter(i=>(chatTitle(i)+' '+users[i]?.login).toLowerCase().includes(q)).map(i=>'<button data-peer="'+i+'">'+label(i)+'</button>').join('')||'<p>Ничего не найдено</p>'
}
$('people').onclick=e=>{
 const b=e.target.closest('button');if(!b||rec)return
 $('newChat').close();$('all').click();openChat(+b.dataset.peer)
 if(pending){send(pending);pending=null}
}
function toggleMenu(target,items){
 const box=$('popup')
 if(!box.hidden){box.hidden=true;return}
 box.replaceChildren()
 for(const [glyph,title,fn] of items){
  const b=document.createElement('button');b.innerHTML=icon(glyph)+esc(title)
  b.onclick=()=>{box.hidden=true;fn()};box.append(b)
 }
 const r=target.getBoundingClientRect()
 box.style.top=r.bottom+'px';box.style.left=Math.max(5,Math.min(innerWidth-268,r.left))+'px';box.hidden=false
}
function theme(){document.body.classList.toggle('dark');localStorage.ggTheme=document.body.classList.contains('dark')?'dark':'light'}
document.body.classList.toggle('dark',localStorage.ggTheme==='dark')
$('menu').onclick=()=>toggleMenu($('menu'),[['user',me.name,edit],['saved-messages','Избранное',()=>openChat(me.id)],['group',deviceOnly?'Новая запись':'Контакты',()=>recipient(null)],['gift','Подарки',()=>location.assign('gifts.html')],['settings','Настройки профиля',edit],['darkmode',document.body.classList.contains('dark')?'Светлая тема':'Тёмная тема',theme]])
$('more').onclick=()=>toggleMenu($('more'),[['info','Информация',()=>$('contact').click()],['search','Поиск',()=>$('find').click()],['gift','Подарки',()=>$('gift').click()],['brush','Сменить фон',()=>{document.body.classList.toggle('blue');localStorage.ggBlue=document.body.classList.contains('blue')?'1':'0'}]])
document.body.classList.toggle('blue',localStorage.ggBlue==='1')
document.addEventListener('click',e=>{
 if(!e.target.closest('#popup,#menu,#more'))$('popup').hidden=true
 if(!e.target.closest('#emojis,#emoji'))$('emojis').hidden=true
})
$('find').onclick=()=>{$('findbar').hidden=false;$('searchText').value='';$('searchText').focus()}
$('hideFind').onclick=()=>{$('findbar').hidden=true;log.querySelectorAll('.matched').forEach(e=>e.classList.remove('matched'))}
let index=0
function findNext(){
 const q=$('searchText').value.trim().toLowerCase()
 const arr=[...log.querySelectorAll('article')].filter(el=>el.textContent.toLowerCase().includes(q))
 log.querySelectorAll('.matched').forEach(e=>e.classList.remove('matched'))
 if(!q)return
 if(!arr.length)return notice('Ничего не найдено')
 const el=arr[index++%arr.length];el.classList.add('matched');el.scrollIntoView({block:'center'})
}
$('next').onclick=findNext
$('searchText').onkeydown=e=>{if(e.key==='Enter')findNext()}
$('emoji').onclick=()=>$('emojis').hidden=!$('emojis').hidden
for(const x of '😀 😍 😂 🥰 😊 😎 🤩 😁 👍 👏 🤝 🙌 🙏 ❤️ 🔥 🎁 🎉 ✨ 💎 🥳 🧸 🐸 🌹 🍰'.split(' ')){
 const b=document.createElement('button');b.textContent=x;b.onclick=()=>{const t=$('body');t.setRangeText(x,t.selectionStart,t.selectionEnd,'end');inputChange();t.focus()};$('emojis').append(b)
}
