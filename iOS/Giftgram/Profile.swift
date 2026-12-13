import SwiftUI
import PhotosUI

struct Profile: View {
    @EnvironmentObject var store:Store
    @State private var segment=0
    @State private var selected:CopyItem?
    @State private var editing=false
    var items:[CopyItem] {
        store.wallet.inventory.filter { segment==0 || (segment==1 ? !$0.chain : $0.chain) }
    }
    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing:12) {
                    Avatar(name:store.state.name,photo:store.state.photo,size:102)
                    Text(store.state.name).font(.title2.bold())
                    if !store.state.bio.isEmpty {Text(store.state.bio).foregroundStyle(.secondary)}
                    if store.wallet.owner {Label("Владелец",systemImage:"checkmark.seal.fill").foregroundStyle(.blue)}
                    NavigationLink { StarsView() } label:{ StarPill(value:store.wallet.stars) }
                    HStack {
                        Button {store.open(-1)} label:{Label("Избранное",systemImage:"bookmark.fill")}
                        Button {store.tab=2} label:{Label("Маркет",systemImage:"gift.fill")}
                    }.buttonStyle(.bordered)
                    Picker("Подарки",selection:$segment) {
                        Text("Все · \(store.wallet.inventory.count)").tag(0)
                        Text("Обычные").tag(1)
                        Text("Блокчейн").tag(2)
                    }.pickerStyle(.segmented)
                    if items.isEmpty {ContentUnavailableView("Здесь пока пусто",systemImage:"gift")}
                    LazyVGrid(columns:[GridItem(.adaptive(minimum:102),spacing:8)],spacing:12) {
                        ForEach(items){item in
                            Button {selected=item} label:{
                                VStack(spacing:3) {
                                    GiftTile(gift:item.gift).overlay(alignment:.topTrailing){
                                        if item.chain {Image(systemName:"diamond.fill").foregroundStyle(.blue).padding(5)}
                                        else if item.listing != nil {Image(systemName:"tag.fill").foregroundStyle(.orange).padding(5)}
                                    }
                                    Text(item.gift.name).font(.caption.bold()).lineLimit(1)
                                    Text("#\(item.number)").font(.caption2).foregroundStyle(.secondary)
                                }
                            }.buttonStyle(.plain)
                        }
                    }
                }.padding()
            }
            .refreshable {await store.refreshWallet()}.task {await store.refreshWallet()}
            .navigationTitle("Мой профиль").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement:.topBarLeading){NavigationLink("История"){History()}}
                ToolbarItem(placement:.topBarTrailing){Button("Изменить"){editing=true}}
            }
            .sheet(isPresented:$editing){Editor()}
            .sheet(item:$selected){OwnedSheet(id:$0.id)}
        }
    }
}
struct Editor:View {
    @EnvironmentObject var store:Store
    @Environment(\.dismiss) var dismiss
    @State private var name=""
    @State private var bio=""
    @State private var photo=""
    @State private var pick:PhotosPickerItem?
    var body:some View {
        NavigationStack {
            Form {
                Section {
                    PhotosPicker(selection:$pick,matching:.images){
                        VStack {Avatar(name:name,photo:photo,size:84);Text("Выбрать фото")}.frame(maxWidth:.infinity)
                    }
                    if !photo.isEmpty {Button("Удалить фото",role:.destructive){photo=""}}
                }
                Section("Имя"){TextField("Ваше имя",text:$name)}
                Section("О себе"){TextField("Описание",text:$bio,axis:.vertical).lineLimit(3...5)}
            }
            .navigationTitle("Профиль").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement:.cancellationAction){Button("Отмена"){dismiss()}}
                ToolbarItem(placement:.confirmationAction){
                    Button("Готово"){
                        store.state.name=String(name.trimmingCharacters(in:.whitespacesAndNewlines).prefix(40))
                        store.state.bio=String(bio.prefix(180));store.state.photo=photo
                        dismiss()
                        Task {do {try await store.updateProfile()} catch {store.problem=error.localizedDescription}}
                    }.disabled(name.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty)
                }
            }
            .onAppear {name=store.state.name;bio=store.state.bio;photo=store.state.photo}
            .onChange(of:pick){_,selection in
                Task {
                    if let data=try? await selection?.loadTransferable(type:Data.self),let image=UIImage(data:data) {
                        let format=UIGraphicsImageRendererFormat();format.scale=1
                        let square=UIGraphicsImageRenderer(size:CGSize(width:300,height:300),format:format).image { _ in
                            let scale=300/min(image.size.width,image.size.height)
                            let w=image.size.width*scale,h=image.size.height*scale
                            image.draw(in:CGRect(x:(300-w)/2,y:(300-h)/2,width:w,height:h))
                        }
                        if let bytes=square.jpegData(compressionQuality:0.8){photo="data:image/jpeg;base64,"+bytes.base64EncodedString()}
                    }
                }
            }
        }
    }
}
struct EntryRow:View {
    let entry:Entry
    var body:some View {
        HStack {
            VStack(alignment:.leading,spacing:4){
                Text(entry.note).font(.subheadline.weight(.medium))
                Text(Date(timeIntervalSince1970:entry.created/1000).formatted(date:.abbreviated,time:.shortened)).font(.caption).foregroundStyle(.secondary)
            }
            Spacer()
            if entry.delta != 0 {
                Text((entry.delta>0 ? "+":"")+String(entry.delta)+" ⭐").foregroundStyle(entry.delta>0 ? Color.green : Color.red).monospacedDigit()
            }
        }
    }
}
struct History:View {
    @EnvironmentObject var store:Store
    var body:some View {
        List {
            if store.wallet.history.isEmpty {Text("Операций пока нет").foregroundStyle(.secondary)}
            ForEach(store.wallet.history){EntryRow(entry:$0)}
        }.navigationTitle("История").refreshable {await store.refreshWallet()}
    }
}
struct StarsView:View {
    @EnvironmentObject var store:Store
    @State private var code=""
    @State private var recipient=0
    @State private var amount=""
    @State private var notice=""
    @State private var confirm=false
    @State private var pending:WalletOperation?
    var body:some View {
        List {
            Section {
                VStack(spacing:6){
                    Image(systemName:"star.fill").font(.system(size:72)).foregroundStyle(.orange.gradient).shadow(color:.orange.opacity(0.3),radius:12,y:6)
                    Text(store.wallet.stars,format:.number).font(.largeTitle.bold()).contentTransition(.numericText())
                    Text("Баланс Giftgram").foregroundStyle(.secondary)
                }.frame(maxWidth:.infinity).padding(.vertical,10)
            }.listRowBackground(Color.clear)
            if !store.connected {
                Text("Подключите свой сервер в настройках. Баланс хранится на сервере.")
            } else if store.wallet.owner {
                Section("Владелец · ручная выдача"){
                    Picker("Кому",selection:$recipient){
                        ForEach(store.members){person in Text(person.name+" · @"+person.login).tag(person.id)}
                    }
                    TextField("Количество от 1 до 1 000 000",text:$amount).keyboardType(.numberPad)
                    Button("Выдать звёзды"){
                        pending=WalletOperation(action:"grant",to:recipient,amount:Int(amount))
                        confirm=true
                    }.disabled(store.working || recipient==0 || !(1...1000000).contains(Int(amount) ?? 0))
                }
            } else {
                Section {
                    Text("Звёзды выдаёт только владелец сервера.")
                    DisclosureGroup("Подтвердить права владельца"){
                        SecureField("Одноразовый код",text:$code).textInputAutocapitalization(.never).autocorrectionDisabled()
                        Button("Подтвердить"){run(WalletOperation(action:"pair",code:code));code=""}.disabled(store.working || code.isEmpty)
                        Text("Код создаётся командой npm run owner на вашем сервере и действует 10 минут.").font(.caption).foregroundStyle(.secondary)
                    }
                }
            }
            if !notice.isEmpty {Text(notice).font(.subheadline)}
            Section("Последние операции"){
                ForEach(store.wallet.history.prefix(10)){EntryRow(entry:$0)}
                NavigationLink("Вся история"){History()}
            }
        }
        .navigationTitle("Мои звёзды").navigationBarTitleDisplayMode(.inline)
        .task {
            await store.refreshPeople();await store.refreshWallet()
            recipient=store.state.identity ?? 0
        }
        .refreshable {await store.refreshPeople();await store.refreshWallet()}
        .alert("Выдать "+amount+" ⭐ пользователю @"+(store.members.first{$0.id==recipient}?.login ?? "")+"?",isPresented:$confirm){
            Button("Отмена",role:.cancel){}
            Button("Выдать"){if let pending {run(pending)}}
        }
    }
    func run(_ op:WalletOperation){
        Task {
            do {
                try await store.perform(op)
                amount=""
                notice=op.action=="pair" ? "Права подтверждены":"Звёзды выданы"
            }catch{notice=error.localizedDescription}
        }
    }
}
struct SettingsPage:View {
    @EnvironmentObject var store:Store
    @AppStorage("appearance") var theme=0
    @AppStorage("motion") var motion=true
    @AppStorage("wallpaper") var wallpaper=0
    @AppStorage("fontSize") var fontSize=17.0
    @State private var address=""
    @State private var editing=false
    @State private var busy=false
    var body:some View {
        NavigationStack {
            Form {
                Button {editing=true} label:{
                    HStack {Avatar(name:store.state.name,photo:store.state.photo)
                        VStack(alignment:.leading){Text(store.state.name).bold();Text("Изменить профиль").font(.subheadline)}
                    }
                }
                Section("Оформление") {
                    Picker("Тема",selection:$theme) {Text("Системная").tag(0);Text("Светлая").tag(1);Text("Тёмная").tag(2)}
                    Picker("Фон чатов",selection:$wallpaper) {Text("Луговой").tag(0);Text("Сиреневый").tag(1);Text("Однотонный").tag(2)}
                    Toggle("Анимации",isOn:$motion)
                    HStack {Text("А").font(.caption);Slider(value:$fontSize,in:14...25,step:1);Text("А").font(.title2)}
                    NavigationLink("Галерея анимаций"){Gallery()}
                }
                Section("Коллекция") {
                    NavigationLink {StarsView()} label:{HStack{Label("Мои звёзды",systemImage:"star.fill");Spacer();StarPill(value:store.wallet.stars)}}
                    NavigationLink("История подарков"){History()}
                }
                Section {
                    TextField("https://…",text:$address).keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                    Button(busy ? "Подключение…" : "Подключить") {
                        busy=true;Task {await store.connect(address);busy=false}
                    }.disabled(busy || address.isEmpty)
                    if !store.state.server.isEmpty {
                        Button("Отключиться",role:.destructive){address="";Task {await store.connect("")}}
                    }
                } header:{Text(store.connected ? "Giftgram · в сети":"Giftgram · автономный режим")} footer:{Text("Для общения укажите адрес своего сервера Giftgram. При смене адреса очищается локальная копия сетевых чатов. Избранное остаётся на устройстве.")}
                Section {
                    Link("Исходный код Giftgram",destination:URL(string:"https://github.com/PercentHydromancer/Telegrampreimidhsjs")!)
                    Link("Telegram для iOS · исходный код",destination:URL(string:"https://github.com/TelegramMessenger/Telegram-iOS")!)
                    Text("Giftgram — независимое приложение. Звёзды действуют внутри Giftgram. Блокчейн имитируется.").font(.footnote).foregroundStyle(.secondary)
                }
            }.navigationTitle("Настройки").onAppear{address=store.state.server}.sheet(isPresented:$editing){Editor()}
        }
    }
}
struct Gallery:View {
    @State private var search=""
    let names:[String] = {
        guard let u=Bundle.main.url(forResource:"animations",withExtension:"json"),let bytes=try? Data(contentsOf:u) else{return []}
        return (try? JSONDecoder().decode([String].self,from:bytes)) ?? []
    }()
    var body:some View {
        ScrollView {
            LazyVGrid(columns:[GridItem(.adaptive(minimum:100))]){
                ForEach(names.filter{search.isEmpty || $0.localizedCaseInsensitiveContains(search)},id:\.self){name in
                    VStack {Motion("tg-"+name).frame(height:94);Text(name).lineLimit(1).font(.caption2)}
                }
            }.padding()
        }.navigationTitle("Анимации").searchable(text:$search)
    }
}
