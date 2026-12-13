class Recorder extends AudioWorkletProcessor{
 constructor(){super();this.chunk=new Int16Array(1024);this.offset=0}
 process(inputs){
  const samples=inputs[0][0]
  if(samples)for(const v of samples){
   this.chunk[this.offset++]=Math.max(-1,Math.min(1,v))*32767
   if(this.offset===1024){this.port.postMessage(this.chunk.buffer);this.offset=0}
  }
  return true
 }
}
registerProcessor('capture',Recorder)
