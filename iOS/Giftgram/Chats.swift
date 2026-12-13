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
    @State private var creating=false
    @State private var channel=false
    @State private var archived=false
    var ids:[Int] {
        let all=[-1,0]+store.rooms.map(\.id)+store.peers.map(\.id)
        let times=store.state.messages.reduce(into:[Int:Date]()){result,m in result[m.chat]=m.date}
        let channels=Set(store.rooms.filter{$0.channel==1}.map(\.id))
        return all.filter { id in
            if (store.state.archived?.contains(id) ?? false) != archived {return false}
            if filter==1 && !(id>0 || id == -1) {return false}
            if filter==2 && !(id<=0 && id != -1 && !channels.contains(id)) {return false}
            if filter==3 && !channels.contains(id) {return false}
            return search.isEmpty || store.title(id).localizedCaseInsensitiveContains(search)
        }.sorted { a,b in
            let x=store.state.pins?.contains(a) ?? false,y=store.state.pins?.contains(b) ?? false
            if x != y {return x}
            return (times[a] ?? .distantPast) > (times[b] ?? .distantPast)
        }
    }
    var body:some View {
        NavigationStack(path:$store.chatPath) {
            VStack(spacing:0){
                Picker("Папки",selection:$filter) {
                    Text("Все").tag(0);Text("Личные").tag(1);Text("Группы").tag(2);Text("Каналы").tag(3)
                }.pickerStyle(.segmented).padding(.horizontal).padding(.bottom,8)
                List {
                    ForEach(ids,id:\.self) {id in
                        NavigationLink(value:id){ChatRow(id:id)}
                            .swipeActions(edge:.leading){
                                Button {var set=store.state.pins ?? [];toggle(id,&set);store.state.pins=set} label:{
                                    Label(store.state.pins?.contains(id)==true ? "Открепить":"Закрепить",systemImage:"pin.fill")
                                }.tint(.orange)
                            }
                            .swipeActions {
                                Button {var set=store.state.archived ?? [];toggle(id,&set);store.state.archived=set} label:{
                                    Label(archived ? "Вернуть":"В архив",systemImage:"archivebox.fill")
                                }.tint(.blue)
                            }
                    }
                    if ids.isEmpty {
                        VStack {
                            Motion("tg-ChatListFilterEmpty").frame(height:140)
                            Text(archived ? "Архив пуст":"Здесь пока нет чатов").foregroundStyle(.secondary)
                        }.frame(maxWidth:.infinity).listRowSeparator(.hidden)
                    }
                }.listStyle(.plain).refreshable {await store.syncList()}
            }
            .navigationTitle(archived ? "Архив":"Чаты")
            .searchable(text:$search,prompt:"Поиск")
            .toolbar {
                ToolbarItem(placement:.topBarLeading){Button(archived ? "Назад":"Архив"){archived.toggle();filter=0}}
                ToolbarItem(placement:.topBarTrailing){
                    Menu {
                        Button("Новое сообщение",systemImage:"person"){store.tab=0}
                        Button("Создать группу",systemImage:"person.2"){channel=false;creating=true}
                        Button("Создать канал",systemImage:"megaphone"){channel=true;creating=true}
                    } label:{Image(systemName:"square.and.pencil")}
                }
            }
            .sheet(isPresented:$creating){NewRoom(channel:channel)}
            .navigationDestination(for:Int.self){Chat(id:$0)}
            .task(id:store.connected){
                guard store.connected else{return}
                while !Task.isCancelled {
                    await store.syncList()
                    try? await Task.sleep(for:.seconds(10))
                }
            }
        }
    }
    func toggle(_ id:Int,_ set:inout Set<Int>){if !set.insert(id).inserted {set.remove(id)}}
}
struct NewRoom:View {
    @EnvironmentObject var store:Store
    @Environment(\.dismiss) var dismiss
    let channel:Bool
    @State private var name=""
    @State private var people=Set<Int>()
    @State private var errorText=""
    var body:some View {
        NavigationStack {
            Form {
                if store.connected {
                    Section {
                        TextField("Название",text:$name)
                        if !errorText.isEmpty {Text(errorText).foregroundStyle(.red)}
                    }
                    Section(channel ? "Подписчики":"Участники"){
                        ForEach(store.peers){p in
                            Button {
                                if !people.insert(p.id).inserted {people.remove(p.id)}
                            } label:{
                                HStack {Avatar(name:p.name,photo:p.photo,size:36);Text(p.name);Spacer()
                                    Image(systemName:people.contains(p.id) ? "checkmark.circle.fill":"circle")
                                }
                            }
                        }
                    }
                } else {Button("Подключить сервер"){dismiss();store.tab=4}}
            }
            .navigationTitle(channel ? "Новый канал":"Новая группа")
            .toolbar {
                ToolbarItem(placement:.cancellationAction){Button("Отмена"){dismiss()}}
                ToolbarItem(placement:.confirmationAction){
                    Button("Создать"){
                        Task {
                            do {try await store.createRoom(name,channel:channel,people:people);dismiss()}
                            catch {errorText=error.localizedDescription}
                        }
                    }.disabled(!store.connected || name.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty || name.count>60)
                }
            }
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
                Image(systemName:id == -1 ? "bookmark.fill":(store.rooms.first{$0.id==id}?.channel==1 ? "megaphone.fill":"person.2.fill")).font(.title2).foregroundStyle(.white)
                    .frame(width:54,height:54).background((id == -1 ? Color.blue:Color.green).gradient,in:Circle())
            } else {
                Avatar(name:store.title(id),photo:store.members.first(where:{$0.id==id})?.photo ?? "")
            }
            VStack(alignment:.leading,spacing:4){
                HStack {Text(store.title(id)).font(.headline);Spacer();if let message=last {Text(message.date,style:.time).font(.caption).foregroundStyle(.secondary)}}
                HStack{Text(subtitle).font(.subheadline).foregroundStyle(.secondary).lineLimit(1);Spacer();if store.state.pins?.contains(id)==true {Image(systemName:"pin.fill").font(.caption).foregroundStyle(.secondary)}}
            }
        }.padding(.vertical,4)
    }
}
struct Chat:View {
    @EnvironmentObject var calls:Calls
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
    @State private var reply:Message?
    @State private var editing:Message?
    @State private var removing:Message?
    @State private var search=""
    @State private var searching=false
    var messages:[Message]{store.state.messages.filter{$0.chat==id && (search.isEmpty || $0.text.localizedCaseInsensitiveContains(search) || $0.filename.localizedCaseInsensitiveContains(search))}}
    var colors:[Color] {
        if scheme == .dark {return [Color(red:0.08,green:0.14,blue:0.19),Color(red:0.16,green:0.1,blue:0.22)]}
        if wallpaper == 1 {return [Color.indigo.opacity(0.35),Color.pink.opacity(0.3)]}
        return [Color(red:0.77,green:0.88,blue:0.64),Color(red:0.6,green:0.82,blue:0.69),Color(red:0.94,green:0.89,blue:0.66)]
    }
    var body:some View {
        VStack(spacing:0) {
            if searching {
                HStack {TextField("Поиск по сообщениям",text:$search).textFieldStyle(.roundedBorder)
                    Button("Отмена"){searching=false;search=""}
                }.padding(8).background(.bar)
            }
            ScrollViewReader { proxy in
                ScrollView {
                    LazyVStack(spacing:5) {
                        if messages.isEmpty {
                            Motion("tg-ChatListEmpty").frame(width:150,height:150).padding(.top,90)
                            Text(id == -1 ? "Сохраните первое сообщение":"Пока нет сообщений").font(.headline)
                        }
                        ForEach(messages){message in
                            Bubble(message:message).id(message.id)
                                .contextMenu {actions(message)}
                                .onTapGesture(count:2){Task{await store.change(message,"react","❤️")}}
                        }
                    }.padding(10)
                }
                .onChange(of:messages.last?.id,initial:true){_,value in
                    if let value {proxy.scrollTo(value,anchor:.bottom)}
                }
            }
            if id != -1 && !store.connected {
                Button("Настроить подключение"){store.tab=4}.padding().frame(maxWidth:.infinity).background(.bar)
            } else if !store.canPost(id) {
                Text("Публиковать может только автор канала").font(.footnote).padding().frame(maxWidth:.infinity).background(.bar)
            } else {
                if let source=editing ?? reply {
                    HStack {
                        Image(systemName:editing==nil ? "arrowshape.turn.up.left.fill":"pencil").foregroundStyle(.blue)
                        Text(summary(source)).lineLimit(1)
                        Spacer()
                        Button {if editing != nil{text=""};editing=nil;reply=nil} label:{Image(systemName:"xmark.circle.fill")}
                    }.padding(8).background(.bar)
                }
                composer
            }
        }
        .background {
            if wallpaper != 2 {
                LinearGradient(colors:colors,startPoint:.topLeading,endPoint:.bottomTrailing).overlay{
                    Image("pattern").resizable(resizingMode:.tile).opacity(0.09)
                }.ignoresSafeArea()
            } else {Color(uiColor:.secondarySystemBackground).ignoresSafeArea()}
        }
        .navigationTitle(store.title(id)).navigationBarTitleDisplayMode(.inline).toolbar(.hidden,for:.tabBar)
        .toolbar {
            if id>0 && store.connected {
                Button {calls.dial(id,video:false)} label:{Image(systemName:"phone")}
                Button {calls.dial(id,video:true)} label:{Image(systemName:"video")}
            }
            Button {searching.toggle();search=""} label:{Image(systemName:"magnifyingglass")}
        }
        .alert("Удалить сообщение?",isPresented:Binding(get:{removing != nil},set:{if !$0 {removing=nil}}),presenting:removing){m in
            Button("Удалить",role:.destructive){Task{await store.change(m,"delete")}}
            Button("Отмена",role:.cancel){}
        }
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
            guard store.connected && id != -1 else {return}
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
                if editing==nil {Button {importing=true} label:{Image(systemName:"paperclip")}}
                TextField("Сообщение",text:$text,axis:.vertical).lineLimit(1...4).textFieldStyle(.roundedBorder)
                if editing==nil {Button {picking=true} label:{Image(systemName:"gift")}}
                if text.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty && editing==nil {
                    Button {Task {do {try await recorder.start()}catch{store.problem=error.localizedDescription}}} label:{Image(systemName:"mic")}
                } else {
                    Button {submit(Message(chat:id,text:String(text.prefix(4000))))} label:{Image(systemName:"arrow.up.circle.fill").font(.title)}
                }
            }
        }.padding(10).background(.bar).disabled(busy)
    }
    func summary(_ message:Message)->String {
        if !message.text.isEmpty {return String(message.text.prefix(120))}
        return message.filename.isEmpty ? "🎁 Подарок":message.filename
    }
    @ViewBuilder func actions(_ m:Message)->some View {
        Menu("Реакция") {
            ForEach(["❤️","👍","🔥","👏","😂","😢"],id:\.self){emoji in
                Button(emoji){Task{await store.change(m,"react",emoji)}}
            }
        }
        if store.canPost(id) {Button("Ответить",systemImage:"arrowshape.turn.up.left"){editing=nil;reply=m}}
        if !m.text.isEmpty {Button("Копировать",systemImage:"doc.on.doc"){UIPasteboard.general.string=m.text}}
        if id != -1 && m.filename.isEmpty {
            Button("В Избранное",systemImage:"bookmark"){store.state.messages.append(Message(chat:-1,text:m.text,gift:m.gift))}
        }
        if m.mine {
            if !m.text.isEmpty {Button("Изменить",systemImage:"pencil"){reply=nil;editing=m;text=m.text}}
            Button("Удалить",systemImage:"trash",role:.destructive){removing=m}
        }
    }
    func submit(_ original:Message) {
        var message=original
        if let reply {message.reply=reply.remoteID;message.quote=summary(reply)}
        if let editing {
            Task {await store.change(editing,"edit",text);self.editing=nil;text=""}
            return
        }
        busy=true
        Task {
            defer {busy=false}
            do {try await store.send(message);reply=nil;if !message.text.isEmpty {text=""};draft=nil}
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
                if let quote=message.quote {Text(quote).lineLimit(2).font(.caption).padding(6).background(.blue.opacity(0.12),in:RoundedRectangle(cornerRadius:6))}
                if !message.mine {Text(message.author).font(.caption.bold()).foregroundStyle(.blue)}
                if !message.gift.isEmpty {
                    if message.gift.hasPrefix("asset:") {Motion("web-"+String(message.gift.split(separator:"/").last ?? "").replacingOccurrences(of:"asset:",with:"")).frame(width:154,height:154)}
                    else {Motion(message.gift).frame(width:154,height:154)}
                }
                if !message.filename.isEmpty {Attachment(message:message)}
                if !message.text.isEmpty {Text(message.text).font(.system(size:CGFloat(fontSize))).textSelection(.enabled)}
                if let reactions=message.reactions,!reactions.isEmpty {Text(reactions).font(.caption).padding(4).background(.blue.opacity(0.12),in:Capsule())}
                HStack(spacing:4){if message.edited==true {Text("изм.")};Text(message.date,style:.time)}.font(.caption2).foregroundStyle(.secondary)
            }
            .padding(.horizontal,12).padding(.vertical,7)
            .background(message.mine ? (scheme == .dark ? Color.indigo : Color(red:0.86,green:0.98,blue:0.8)) : Color(uiColor:.systemBackground),in:RoundedRectangle(cornerRadius:17))
            if !message.mine {Spacer(minLength:40)}
        }
    }
}
