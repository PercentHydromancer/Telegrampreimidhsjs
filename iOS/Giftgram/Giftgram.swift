import SwiftUI
import Lottie

@main
struct GiftgramApp: App {
    @StateObject private var calls=Calls()
    @StateObject private var store = Store()
    @AppStorage("appearance") private var theme = 0
    var body: some Scene {
        WindowGroup {
            TabView(selection:$store.tab) {
                Contacts().tabItem { Label("Контакты",systemImage:"person.2.fill") }.tag(0)
                Chats().tabItem { Label("Чаты",systemImage:"bubble.left.and.bubble.right.fill") }.tag(1)
                Market().tabItem { Label("Маркет",systemImage:"bag.fill") }.tag(2)
                Profile().tabItem { Label("Профиль",systemImage:"person.crop.circle.fill") }.tag(3)
                SettingsPage().tabItem { Label("Настройки",systemImage:"gearshape.fill") }.tag(4)
            }
            .environmentObject(store)
            .environmentObject(calls)
            .task(id:store.connected ? store.state.server : ""){
                if store.connected {await calls.listen(store.state.server)}
            }
            .onChange(of:calls.lastError){_,message in
                if let message {store.problem=message;calls.lastError=nil}
            }
            .fullScreenCover(isPresented:Binding(get:{calls.peer != nil},set:{if !$0 {calls.finish()}})){
                CallView().environmentObject(store).environmentObject(calls)
            }
            .preferredColorScheme(theme == 0 ? nil : (theme == 1 ? .light : .dark))
            .alert("Giftgram",isPresented:Binding(get:{store.problem != nil},set:{if !$0 {store.problem=nil}})) {
                Button("OK"){store.problem=nil}
            } message: {Text(store.problem ?? "")}
            .task { if !store.state.server.isEmpty { await store.connect(store.state.server) } }
        }
    }
}

struct Motion: UIViewRepresentable {
    let name: String
    @AppStorage("motion") var active = true
    @Environment(\.accessibilityReduceMotion) var reduced
    init(_ name: String) { self.name=name }
    func makeUIView(context:Context) -> LottieAnimationView {
        let v=LottieAnimationView()
        v.contentMode = .scaleAspectFit
        v.loopMode = .loop
        v.backgroundBehavior = .pauseAndRestore
        v.setContentCompressionResistancePriority(.defaultLow,for:.horizontal)
        v.setContentCompressionResistancePriority(.defaultLow,for:.vertical)
        return v
    }
    func updateUIView(_ v:LottieAnimationView,context:Context) {
        if v.accessibilityIdentifier != name {
            v.accessibilityIdentifier=name
            v.animation=LottieAnimation.named(name)
        }
        if active && !reduced {
            if !v.isAnimationPlaying { v.play() }
        } else { v.pause();v.currentProgress=0.3 }
    }
}
struct Avatar: View {
    var name:String
    var photo:String = ""
    var size:CGFloat = 52
    var body: some View {
        ZStack {
            Circle().fill(LinearGradient(colors:[.cyan,.blue],startPoint:.top,endPoint:.bottom))
            if let bytes=Data(base64Encoded:String(photo.split(separator:",").last ?? "")),let image=UIImage(data:bytes) {
                Image(uiImage:image).resizable().scaledToFill()
            } else {
                Text(String(name.prefix(1)).uppercased()).font(.system(size:size*0.42,weight:.medium)).foregroundStyle(.white)
            }
        }.frame(width:size,height:size).clipShape(Circle())
    }
}
struct GiftTile: View {
    let gift:Gift
    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius:18).fill(gift.isBasic ? Color.clear : Color(hue:Double(Int(gift.id.suffix(3)) ?? 1)/999,saturation:0.45,brightness:0.96).opacity(0.33))
            if let url=Bundle.main.url(forResource:gift.id,withExtension:"webp"),let image=UIImage(contentsOfFile:url.path) {
                Image(uiImage:image).resizable().scaledToFit().padding(10)
            } else {Motion(gift.id).padding(10)}
        }.aspectRatio(1,contentMode:.fit)
    }
}
