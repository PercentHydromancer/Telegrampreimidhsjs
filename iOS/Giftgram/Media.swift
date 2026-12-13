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
