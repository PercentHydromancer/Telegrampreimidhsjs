import AVFoundation
import SwiftUI
import UniformTypeIdentifiers

@MainActor final class Recorder: NSObject,ObservableObject {
    @Published var recording=false
    private var recorder:AVAudioRecorder?
    func start() async throws {
        guard await AVAudioApplication.requestRecordPermission() else {
            throw NSError(domain:"Giftgram",code:1,userInfo:[NSLocalizedDescriptionKey:"Разрешите доступ к микрофону в настройках iPhone."])
        }
        let audio=AVAudioSession.sharedInstance()
        try audio.setCategory(.playAndRecord,mode:.default,options:.defaultToSpeaker)
        try audio.setActive(true)
        let url=Store.documents.appendingPathComponent(UUID().uuidString+".m4a")
        let settings:[String:Any]=[AVFormatIDKey:kAudioFormatMPEG4AAC,AVSampleRateKey:44100,AVNumberOfChannelsKey:1,AVEncoderBitRateKey:64000]
        let r=try AVAudioRecorder(url:url,settings:settings)
        guard r.record(forDuration:300) else {throw CocoaError(.fileWriteUnknown)}
        recorder=r;recording=true
    }
    func stop()->URL? {
        recorder?.stop();recording=false
        let url=recorder?.url;recorder=nil
        try? AVAudioSession.sharedInstance().setActive(false)
        return url
    }
}
struct Attachment:View {
    @EnvironmentObject var store:Store
    let message:Message
    @State private var url:URL?
    @State private var player:AVAudioPlayer?
    var body:some View {
        HStack {
            Button {
                Task {
                    do {
                        if url==nil {url=try await store.download(message)}
                        if let file=url,message.mime.hasPrefix("audio/") {
                            if player?.isPlaying==true {player?.pause()}
                            else {
                                try AVAudioSession.sharedInstance().setCategory(.playback)
                                player=try AVAudioPlayer(contentsOf:file);player?.play()
                            }
                        }
                    } catch {store.problem=error.localizedDescription}
                }
            } label:{Label(message.filename,systemImage:message.mime.hasPrefix("audio/") ? "play.circle.fill":"arrow.down.doc.fill").lineLimit(2)}
            if let file=url {ShareLink(item:file){Image(systemName:"square.and.arrow.up")}}
        }.onDisappear {player?.stop()}
    }
}

import CoreImage

private final class CameraFrames:NSObject, AVCaptureVideoDataOutputSampleBufferDelegate {
    let capture=AVCaptureSession()
    let queue=DispatchQueue(label:"giftgram.camera")
    private let context=CIContext()
    private var last:TimeInterval=0
    var deliver:((Data)->Void)?
    func start() throws {
        guard let device=AVCaptureDevice.default(.builtInWideAngleCamera,for:.video,position:.front) else {throw Failure(error:"Камера недоступна")}
        let input=try AVCaptureDeviceInput(device:device)
        let output=AVCaptureVideoDataOutput()
        capture.sessionPreset = .medium
        output.alwaysDiscardsLateVideoFrames=true
        output.setSampleBufferDelegate(self,queue:queue)
        guard capture.canAddInput(input) else {throw Failure(error:"Камера занята")}
        capture.addInput(input)
        guard capture.canAddOutput(output) else {throw Failure(error:"Видео недоступно")}
        capture.addOutput(output)
        if let c=output.connection(with:.video),c.isVideoRotationAngleSupported(90){c.videoRotationAngle=90}
        queue.async { self.capture.startRunning() }
    }
    func stop(){queue.async {self.capture.stopRunning()}}
    func captureOutput(_ output:AVCaptureOutput,didOutput sampleBuffer:CMSampleBuffer,from connection:AVCaptureConnection) {
        let now=ProcessInfo.processInfo.systemUptime
        guard now-last>=0.1,let pixel=CMSampleBufferGetImageBuffer(sampleBuffer) else{return}
        last=now
        let image=CIImage(cvPixelBuffer:pixel)
        if let cg=context.createCGImage(image,from:image.extent),let bytes=UIImage(cgImage:cg).jpegData(compressionQuality:0.46),bytes.count<250000 {
            deliver?(bytes)
        }
    }
}

@MainActor final class Calls:ObservableObject {
    @Published var online=false
    @Published var peer:Int?
    @Published var status=""
    @Published var incoming=false
    @Published var video=false
    @Published var muted=false
    @Published var cameraEnabled=true
    @Published var remote:UIImage?
    @Published var local:UIImage?
    @Published var lastError:String?
    private var socket:URLSessionWebSocketTask?
    private var engine:AVAudioEngine?
    private var player:AVAudioPlayerNode?
    private var camera:CameraFrames?
    private var active=false
    private var generation=UUID()
    private var sendingFrame=false
    private var audioPending=0
    private let streamFormat=AVAudioFormat(standardFormatWithSampleRate:24000,channels:1)!
    func listen(_ address:String) async {
        while !Task.isCancelled {
            guard var components=URLComponents(string:address),components.scheme=="https",let url=components.url else{return}
            components.scheme="wss";components.path="/native/call";components.query=nil;components.fragment=nil
            guard let endpoint=components.url else{return}
            var req=URLRequest(url:endpoint)
            let cookies=HTTPCookieStorage.shared.cookies(for:url) ?? []
            for (key,value) in HTTPCookie.requestHeaderFields(with:cookies){req.setValue(value,forHTTPHeaderField:key)}
            let ws=URLSession.shared.webSocketTask(with:req)
            socket=ws;ws.resume()
            do {
                try await withTaskCancellationHandler(operation:{
                    while !Task.isCancelled {
                        let message=try await ws.receive()
                        guard self.socket===ws else{return}
                        switch message {
                        case .string(let s):self.control(s)
                        case .data(let data):self.media(data)
                        @unknown default:break
                        }
                    }
                },onCancel:{ws.cancel(with:.goingAway,reason:nil)})
            } catch {}
            guard self.socket===ws else {return}
            online=false;socket=nil;finish(false)
            if !Task.isCancelled {try? await Task.sleep(for:.seconds(4))}
        }
    }
    private func signal(_ type:String,to:Int=0) {
        let bytes=try? JSONSerialization.data(withJSONObject:["type":type,"to":to,"video":video])
        if let bytes {socket?.send(.string(String(decoding:bytes,as:UTF8.self))){_ in}}
    }
    func dial(_ id:Int,video:Bool){
        guard online,peer==nil else {lastError="Нет подключения к службе звонков";return}
        self.video=video;peer=id;status="Вызов…";incoming=false
        signal("dial",to:id)
    }
    func answer(){incoming=false;status="Подключение…";signal("answer")}
    private func control(_ s:String){
        guard let obj=try? JSONSerialization.jsonObject(with:Data(s.utf8)) as? [String:Any],let kind=obj["type"] as? String else{return}
        switch kind {
        case "ready":online=true
        case "ring":
            guard let from=obj["from"] as? Int else {return}
            video=obj["video"] as? Bool ?? false;incoming=true
            status=video ? "Входящий видеозвонок":"Входящий звонок";peer=from
        case "active":
            guard peer != nil else{return}
            active=true;status="Подключение…"
            let current=generation
            Task {
                do {try await startMedia(current)}
                catch {if current==generation {finish();lastError=error.localizedDescription}}
            }
        case "end":finish(false)
        case "unavailable":finish(false);lastError="Пользователь не в сети или занят"
        default:break
        }
    }
    private func startMedia(_ current:UUID) async throws {
        guard await AVAudioApplication.requestRecordPermission() else {throw Failure(error:"Нет доступа к микрофону")}
        if video {
            guard await AVCaptureDevice.requestAccess(for:.video) else {throw Failure(error:"Нет доступа к камере")}
        }
        guard current==generation && active else{return}
        let session=AVAudioSession.sharedInstance()
        try session.setCategory(.playAndRecord,mode:video ? .videoChat:.voiceChat,options:[.defaultToSpeaker,.allowBluetooth])
        try session.setActive(true)
        let e=AVAudioEngine(),p=AVAudioPlayerNode()
        engine=e;player=p
        let input=e.inputNode
        try input.setVoiceProcessingEnabled(true)
        let format=input.outputFormat(forBus:0)
        guard format.sampleRate>0,format.channelCount>0,format.commonFormat == .pcmFormatFloat32 else {throw Failure(error:"Микрофон недоступен")}
        e.attach(p);e.connect(p,to:e.mainMixerNode,format:streamFormat)
        let ratio=format.sampleRate/24000
        input.installTap(onBus:0,bufferSize:1024,format:format){[weak self] buffer,_ in
            guard let samples=buffer.floatChannelData?[0] else {return}
            let count=Int(Double(buffer.frameLength)/ratio)
            guard count>0 && count<=8192 else{return}
            var packet=Data([1])
            for i in 0..<count {
                let v=max(-1,min(1,samples[Int(Double(i)*ratio)]))
                var sample=Int16(v*32767).littleEndian
                withUnsafeBytes(of:&sample){packet.append(contentsOf:$0)}
            }
            let bytes=packet
            Task {@MainActor in
                guard let self,current==self.generation,!self.muted,self.audioPending<6,let ws=self.socket else{return}
                self.audioPending+=1
                try? await ws.send(.data(bytes))
                if current==self.generation {self.audioPending-=1}
            }
        }
        try e.start();p.play()
        if video {
            let camera=CameraFrames()
            camera.deliver={ [weak self] bytes in
                Task {@MainActor in
                    guard let self,current==self.generation,self.cameraEnabled,!self.sendingFrame else{return}
                    self.sendingFrame=true;self.local=UIImage(data:bytes)
                    try? await self.socket?.send(.data(Data([2])+bytes))
                    if current==self.generation {self.sendingFrame=false}
                }
            }
            self.camera=camera
            try camera.start()
        }
        status="На связи · через сервер"
    }
    private func media(_ data:Data) {
        guard active && data.count>1 else{return}
        if data.first==2 && video {remote=UIImage(data:Data(data.dropFirst()));return}
        guard data.first==1,data.count%2==1,let player else{return}
        let n=data.count/2
        guard let buffer=AVAudioPCMBuffer(pcmFormat:streamFormat,frameCapacity:AVAudioFrameCount(n)),let samples=buffer.floatChannelData?[0] else{return}
        buffer.frameLength=AVAudioFrameCount(n)
        for i in 0..<n {
            let bits=UInt16(data[2*i+1]) | (UInt16(data[2*i+2])<<8)
            samples[i]=Float(Int16(bitPattern:bits))/32768
        }
        player.scheduleBuffer(buffer)
    }
    func finish(_ notify:Bool=true){
        if notify && peer != nil {signal("end")}
        generation=UUID();active=false;peer=nil;incoming=false
        camera?.stop();camera=nil
        if let engine {
            player?.stop();engine.stop();engine.inputNode.removeTap(onBus:0)
            try? AVAudioSession.sharedInstance().setActive(false)
        }
        engine=nil;player=nil;local=nil;remote=nil;cameraEnabled=true;muted=false;audioPending=0;sendingFrame=false
    }
    func toggleCamera(){
        cameraEnabled.toggle()
        guard let c=camera else{return}
        if cameraEnabled {c.queue.async{c.capture.startRunning()}}
        else {local=nil;c.stop()}
    }
}
struct CallView:View {
    @EnvironmentObject var calls:Calls
    @EnvironmentObject var store:Store
    var body:some View {
        ZStack {
            LinearGradient(colors:[.indigo,.black],startPoint:.topLeading,endPoint:.bottomTrailing).ignoresSafeArea()
            if let remote=calls.remote {Image(uiImage:remote).resizable().scaledToFit()}
            VStack(spacing:16) {
                Text(store.title(calls.peer ?? 0)).font(.largeTitle.bold())
                Text(calls.status)
                Spacer()
                if let local=calls.local {Image(uiImage:local).resizable().scaledToFit().frame(width:105,height:145).clipShape(RoundedRectangle(cornerRadius:16)).frame(maxWidth:.infinity,alignment:.trailing)}
                Text("Медиа передаются через сервер Giftgram").font(.caption)
                HStack(spacing:20) {
                    if calls.incoming {
                        Button {calls.answer()} label:{Image(systemName:"phone.fill").frame(width:62,height:62).background(.green,in:Circle())}
                    } else {
                        Button {calls.muted.toggle()} label:{Image(systemName:calls.muted ? "mic.slash.fill":"mic.fill").frame(width:62,height:62).background(.ultraThinMaterial,in:Circle())}
                        if calls.video {Button {calls.toggleCamera()} label:{Image(systemName:calls.cameraEnabled ? "video.fill":"video.slash.fill").frame(width:62,height:62).background(.ultraThinMaterial,in:Circle())}}
                    }
                    Button {calls.finish()} label:{Image(systemName:"phone.down.fill").frame(width:62,height:62).background(.red,in:Circle())}
                }.font(.title2)
            }.padding(24).foregroundStyle(.white)
        }.interactiveDismissDisabled()
    }
}
