import {WebSocketServer,WebSocket} from 'ws'

// iPhone clients use a separate authenticated connection. No audio or video is stored.
export function nativeCalls(http,session,trusted) {
  const wss=new WebSocketServer({noServer:true,maxPayload:256*1024,perMessageDeflate:false})
  const online=new Map()
  function send(ws,type,fields={}) {
    if(ws?.readyState===WebSocket.OPEN)ws.send(JSON.stringify({type,...fields}))
  }
  function finish(call) {
    if(!call)return
    clearTimeout(call.timer)
    for(const ws of [call.a,call.b]){ws.call=null;send(ws,'end')}
  }
  http.on('upgrade',(req,socket,head)=>{
    if(req.url!=='/native/call')return
    const auth=session(req)
    if(!auth||!trusted(req)){socket.destroy();return}
    wss.handleUpgrade(req,socket,head,ws=>{
      const id=auth.uid
      online.get(id)?.close(1000)
      online.set(id,ws)
      ws.alive=true
      ws.on('pong',()=>{ws.alive=true})
      const timer=setInterval(()=>{
        if(!ws.alive||session(req)?.uid!==id)return ws.terminate()
        ws.alive=false;ws.ping()
      },25000)
      ws.on('error',()=>ws.terminate())
      ws.on('close',()=>{
        clearInterval(timer)
        if(online.get(id)===ws)online.delete(id)
        finish(ws.call)
      })
      ws.on('message',(data,binary)=>{
        if(online.get(id)!==ws||ws.readyState!==WebSocket.OPEN)return
        const c=ws.call
        if(binary){
          if(!c?.active||!data.length)return
          if(data[0]===1 ? (data.length>16385||data.length%2===0) : (data[0]!==2||!c.video))return
          const other=c.a===ws?c.b:c.a
          if(other.readyState===WebSocket.OPEN&&other.bufferedAmount<300000)other.send(data,{binary:true})
          return
        }
        let p
        try{p=JSON.parse(data.toString())}catch{return}
        if(p?.type==='dial'&&!c){
          const b=online.get(p.to)
          if(!b||b===ws||b.call||b.readyState!==WebSocket.OPEN)return send(ws,'unavailable')
          const call={a:ws,b,video:p.video===true,active:false}
          ws.call=b.call=call
          call.timer=setTimeout(()=>finish(call),40000)
          send(b,'ring',{from:id,video:call.video})
        }else if(p?.type==='answer'&&c&&ws===c.b&&!c.active){
          clearTimeout(c.timer);c.active=true
          send(c.a,'active');send(c.b,'active')
        }else if(p?.type==='end')finish(c)
      })
      send(ws,'ready')
    })
  })
}
