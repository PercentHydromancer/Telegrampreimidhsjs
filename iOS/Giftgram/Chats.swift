import SwiftUI
import UniformTypeIdentifiers

struct Contacts: View {
    @EnvironmentObject var store:Store
    @State private var search=""
    var body:some View {
        NavigationStack {
            List {
                ForEach(store.peers.filter {search.isEmpty || $0.name.localizedCaseInsensitiveContains(search)}) { person in
                    Button {store.open(person.id)} label:{
                        HStack {Avatar(name:person.name,photo:person.photo)
                            VStack(alignment:.leading){Text(person.name).foregroundStyle(.primary);Text("@"+person.login).font(.footnote).foregroundStyle(.secondary)}
                        }
                    }
                }
            }.listStyle(.plain)
            .overlay {
                if store.peers.isEmpty {
                    VStack {
                        Motion("tg-HandWaveEmoji").frame(width:145,height:145)
                        Text(store.connected ? "Контактов пока нет":"Подключите сервер Giftgram").font(.headline)
                        Button(store.connected ? "Обновить":"Настройки"){
                            if store.connected {Task{await store.refreshPeople()}} else {store.tab=4}
                        }
                    }
                }
            }
            .navigationTitle("Контакты").searchable(text:$search)
            .refreshable {await store.refreshPeople()}
            .task {await store.refreshPeople()}
        }
    }
}

struct Chats:View {
    @EnvironmentObject var store:Store
    @State private var filter=0
    @State private var search=""
    var ids:[Int] {
        let all=[-1,0]+store.peers.map(\.id)
        return all.filter { id in
            (filter==0 || (filter==1 ? id != 0 : id==0)) && (search.isEmpty || store.title(id).localizedCaseInsensitiveContains(search))
        }
    }
    var body:some View {
        NavigationStack(path:$store.chatPath) {
            VStack(spacing:0){
                Picker("Папки",selection:$filter) {
                    Text("Все чаты").tag(0);Text("Личные").tag(1);Text("Группы").tag(2)
                }.pickerStyle(.segmented).padding(.horizontal).padding(.bottom,8)
                List {
                    ForEach(ids,id:\.self) {id in
                        NavigationLink(value:id){ChatRow(id:id)}
                    }
                    if filter==0 && search.isEmpty {
                        Button {store.tab=2} label:{
                            HStack(spacing:12){Motion("tg-GiftUnpack").frame(width:54,height:54)
                                VStack(alignment:.leading){Text("Маркет подарков").font(.headline);Text("Выбрать подарок").foregroundStyle(.secondary)}
                            }
                        }
                    }
                }.listStyle(.plain).refreshable {await store.refreshPeople();await store.refresh(0)}
            }
            .navigationTitle("Чаты")
            .searchable(text:$search,prompt:"Поиск")
            .toolbar {
                ToolbarItem(placement:.topBarLeading){Button("Профиль"){store.tab=3}}
                ToolbarItem(placement:.topBarTrailing){Button {store.tab=0} label:{Image(systemName:"square.and.pencil")}}
            }
            .navigationDestination(for:Int.self){Chat(id:$0)}
        }
    }
}
struct ChatRow:View {
    @EnvironmentObject var store:Store
    let id:Int
    var last:Message? {store.state.messages.last{$0.chat==id}}
    var subtitle:String {
        if let m=last {
            if !m.gift.isEmpty{return "🎁 Подарок"}
            return m.filename.isEmpty ? m.text : m.filename
        }
        if id == -1 {return "Заметки, файлы и подарки"}
        return store.connected ? "Написать сообщение":"Сервер не подключён"
    }
    var body:some View {
        HStack(spacing:12) {
            if id<=0 {
                Image(systemName:id == -1 ? "bookmark.fill":"person.2.fill").font(.title2).foregroundStyle(.white)
                    .frame(width:54,height:54).background((id == -1 ? Color.blue:Color.green).gradient,in:Circle())
            } else {
                Avatar(name:store.title(id),photo:store.members.first(where:{$0.id==id})?.photo ?? "")
            }
            VStack(alignment:.leading,spacing:4){
                HStack {Text(store.title(id)).font(.headline);Spacer();if let message=last {Text(message.date,style:.time).font(.caption).foregroundStyle(.secondary)}}
                Text(subtitle).font(.subheadline).foregroundStyle(.secondary).lineLimit(1)
            }
        }.padding(.vertical,4)
    }
}
struct Chat:View {
    @EnvironmentObject var store:Store
    @Environment(\.colorScheme) var scheme
    @AppStorage("wallpaper") var wallpaper=0
    let id:Int
    @StateObject private var recorder=Recorder()
    @State private var text=""
    @State private var picking=false
    @State private var importing=false
    @State private var busy=false
    @State private var draft:URL?
    var messages:[Message]{store.state.messages.filter{$0.chat==id}}
    var colors:[Color] {
        if scheme == .dark {return [Color(red:0.08,green:0.14,blue:0.19),Color(red:0.16,green:0.1,blue:0.22)]}
        if wallpaper == 1 {return [Color.indigo.opacity(0.35),Color.pink.opacity(0.3)]}
        return [Color(red:0.77,green:0.88,blue:0.64),Color(red:0.6,green:0.82,blue:0.69),Color(red:0.94,green:0.89,blue:0.66)]
    }
    var body:some View {
        VStack(spacing:0) {
            ScrollViewReader { proxy in
                ScrollView {
                    LazyVStack(spacing:5) {
                        if messages.isEmpty {
                            Motion("tg-ChatListEmpty").frame(width:150,height:150).padding(.top,90)
                            Text(id == -1 ? "Сохраните первое сообщение":"Пока нет сообщений").font(.headline)
                        }
                        ForEach(messages){message in Bubble(message:message).id(message.id)}
                    }.padding(10)
                }
                .onChange(of:messages.last?.id,initial:true){_,value in
                    if let value {proxy.scrollTo(value,anchor:.bottom)}
                }
            }
            if id>=0 && !store.connected {
                Button("Настроить подключение"){store.tab=4}.padding().frame(maxWidth:.infinity).background(.bar)
            } else { composer }
        }
        .background {
            if wallpaper != 2 {
                LinearGradient(colors:colors,startPoint:.topLeading,endPoint:.bottomTrailing).overlay{
                    Image("pattern").resizable(resizingMode:.tile).opacity(0.09)
                }.ignoresSafeArea()
            } else {Color(uiColor:.secondarySystemBackground).ignoresSafeArea()}
        }
        .navigationTitle(store.title(id)).navigationBarTitleDisplayMode(.inline).toolbar(.hidden,for:.tabBar)
        .sheet(isPresented:$picking) {
            NavigationStack {
                ScrollView {
                    LazyVGrid(columns:[GridItem(.adaptive(minimum:94))]) {
                        ForEach(store.gifts){g in
                            Button {picking=false;submit(Message(chat:id,gift:g.id))} label:{
                                VStack{GiftTile(gift:g);Text(g.name).font(.caption).lineLimit(1)}
                            }.buttonStyle(.plain)
                        }
                    }.padding()
                }.navigationTitle("Подарки").toolbar {Button("Закрыть"){picking=false}}
            }
        }
        .fileImporter(isPresented:$importing,allowedContentTypes:[.data]) {result in
            do {
                let url=try result.get()
                let enabled=url.startAccessingSecurityScopedResource()
                defer {if enabled {url.stopAccessingSecurityScopedResource()}}
                let size=try url.resourceValues(forKeys:[.fileSizeKey]).fileSize ?? 0
                guard size<=25*1024*1024 else {throw AppError.tooLarge}
                let copy=Store.documents.appendingPathComponent(UUID().uuidString).appendingPathExtension(url.pathExtension)
                try FileManager.default.copyItem(at:url,to:copy)
                let mime=UTType(filenameExtension:url.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
                submit(Message(chat:id,file:copy.lastPathComponent,filename:url.lastPathComponent,mime:mime))
            } catch {store.problem=error.localizedDescription}
        }
        .task(id:store.connected){
            guard store.connected && id>=0 else {return}
            while !Task.isCancelled {
                await store.refresh(id)
                try? await Task.sleep(for:.seconds(3))
            }
        }
        .onDisappear {if recorder.recording {_ = recorder.stop()}}
    }
    @ViewBuilder var composer:some View {
        HStack(spacing:12) {
            if recorder.recording {
                Image(systemName:"record.circle").foregroundStyle(.red)
                Text("Запись…");Spacer()
                Button("Стоп"){draft=recorder.stop()}
            } else if let url=draft {
                Button("Отмена"){draft=nil};Spacer()
                Button("Отправить голосовое"){
                    submit(Message(chat:id,file:url.lastPathComponent,filename:"Голосовое.m4a",mime:"audio/mp4"))
                }
            } else {
                Button {importing=true} label:{Image(systemName:"paperclip")}
                TextField("Сообщение",text:$text,axis:.vertical).lineLimit(1...4).textFieldStyle(.roundedBorder)
                Button {picking=true} label:{Image(systemName:"gift")}
                if text.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty {
                    Button {Task {do {try await recorder.start()}catch{store.problem=error.localizedDescription}}} label:{Image(systemName:"mic")}
                } else {
                    Button {submit(Message(chat:id,text:String(text.prefix(4000))))} label:{Image(systemName:"arrow.up.circle.fill").font(.title)}
                }
            }
        }.padding(10).background(.bar).disabled(busy)
    }
    func submit(_ message:Message) {
        busy=true
        Task {
            defer {busy=false}
            do {try await store.send(message);if !message.text.isEmpty {text=""};draft=nil}
            catch {store.problem=error.localizedDescription}
        }
    }
}
struct Bubble:View {
    @Environment(\.colorScheme) var scheme
    @AppStorage("fontSize") var fontSize=17.0
    let message:Message
    var body:some View {
        HStack {
            if message.mine {Spacer(minLength:40)}
            VStack(alignment:.leading,spacing:4) {
                if !message.mine {Text(message.author).font(.caption.bold()).foregroundStyle(.blue)}
                if !message.gift.isEmpty {
                    if message.gift.hasPrefix("asset:") {Motion("web-"+String(message.gift.split(separator:"/").last ?? "").replacingOccurrences(of:"asset:",with:"")).frame(width:154,height:154)}
                    else {Motion(message.gift).frame(width:154,height:154)}
                }
                if !message.filename.isEmpty {Attachment(message:message)}
                if !message.text.isEmpty {Text(message.text).font(.system(size:CGFloat(fontSize))).textSelection(.enabled)}
                Text(message.date,style:.time).font(.caption2).foregroundStyle(.secondary)
            }
            .padding(.horizontal,12).padding(.vertical,7)
            .background(message.mine ? (scheme == .dark ? Color.indigo : Color(red:0.86,green:0.98,blue:0.8)) : Color(uiColor:.systemBackground),in:RoundedRectangle(cornerRadius:17))
            if !message.mine {Spacer(minLength:40)}
        }
    }
}
