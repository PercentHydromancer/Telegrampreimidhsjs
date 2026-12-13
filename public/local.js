// Device-only persistence for the GitHub Pages version.
const localChat = (() => {
  const profileKey='giftgram.pages.v1'
  let person={id:1,name:'Мой профиль',login:'local',photo:'',bio:''}
  try {person=JSON.parse(localStorage.getItem(profileKey)) || person} catch {}
  const db=new Promise((resolve,reject)=>{
    const open=indexedDB.open(profileKey,1)
    open.onupgradeneeded=()=>{
      const messages=open.result.createObjectStore('messages',{keyPath:'id',autoIncrement:true})
      messages.createIndex('byChat',['dest','id'])
    }
    open.onsuccess=()=>resolve(open.result)
    open.onerror=()=>reject(open.error)
  }).catch(()=>null)
  const memory=[]
  async function history(dest,before=Number.MAX_SAFE_INTEGER,count=50){
    const storage=await db
    if(!storage)return memory.filter(m=>m.dest===dest&&m.id<before).slice(-count)
    return new Promise((resolve,reject)=>{
      const index=storage.transaction('messages').objectStore('messages').index('byChat')
      const cursor=index.openCursor(IDBKeyRange.bound([dest,0],[dest,before],false,true),'prev')
      const rows=[]
      cursor.onerror=()=>reject(cursor.error)
      cursor.onsuccess=()=>{
        const c=cursor.result
        if(!c||rows.length===count){resolve(rows.reverse());return}
        rows.push(c.value);c.continue()
      }
    })
  }
  async function save(form){
    const file=form.get('file')
    const row={quote:form.get('quote')||'',sender:1,dest:Number(form.get('dest')),created:Date.now(),body:form.get('body')||'',gift:form.get('gift')||'',file,filename:file?.name||'',mime:file?.type||''}
    const storage=await db
    if(!storage){row.id=memory.length+1;memory.push(row);return row}
    return new Promise((resolve,reject)=>{
      const t=storage.transaction('messages','readwrite')
      const r=t.objectStore('messages').add(row)
      t.oncomplete=()=>resolve({...row,id:r.result})
      t.onabort=()=>reject(Error('Не удалось сохранить сообщение. Проверьте свободное место.'))
    })
  }
  async function api(url,data){
    if(url==='guest')return person
    if(url==='me')return {me:person,users:[person]}
    if(url==='profile'){
      person={...person,...data}
      try{localStorage.setItem(profileKey,JSON.stringify(person))}catch{notice('Профиль сохранён только до закрытия страницы')}
      return person
    }
    if(url==='recent'){
      if(!await db)notice('Хранилище недоступно. Сообщения останутся до закрытия страницы.')
      const rows=await Promise.all([history(0,undefined,1),history(1,undefined,1)])
      return rows.flat().map(m=>({...m,peer:m.dest})).sort((a,b)=>b.created-a.created)
    }
    if(url.startsWith('chat/')){
      const [id,before]=url.slice(5).split('?before=')
      return history(Number(id),before?Number(before):undefined)
    }
    if(url==='send')return save(data)
    throw Error('Эта функция доступна в серверной версии Giftgram')
  }
  return {api}
})()
