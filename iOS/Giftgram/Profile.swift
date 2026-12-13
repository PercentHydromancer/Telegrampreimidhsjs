import SwiftUI
import PhotosUI

struct Profile: View {
    @EnvironmentObject var store:Store
    @State private var segment=0
    @State private var selected:CopyItem?
    @State private var editing=false
    var items:[CopyItem] {
        store.state.inventory.filter { segment==0 || (segment==1 ? !$0.chain : $0.chain) }
    }
    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing:12) {
                    Avatar(name:store.state.name,photo:store.state.photo,size:102)
                    Text(store.state.name).font(.title2.bold())
                    Text(store.state.bio.isEmpty ? "Администратор коллекции":store.state.bio).foregroundStyle(.secondary)
                    HStack {
                        Button {store.open(-1)} label:{Label("Избранное",systemImage:"bookmark.fill")}
                        Button {store.tab=2} label:{Label("Маркет",systemImage:"gift.fill")}
                    }.buttonStyle(.bordered)
                    Picker("Подарки",selection:$segment) {
                        Text("Все · \(store.state.inventory.count)").tag(0)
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
struct History:View {
    @EnvironmentObject var store:Store
    var body:some View {
        List {
            if store.state.history.isEmpty {Text("Операций пока нет").foregroundStyle(.secondary)}
            ForEach(store.state.history.indices,id:\.self){i in Text(store.state.history[i])}
        }.navigationTitle("История")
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
                Section("Коллекция · Демо") {
                    LabeledContent("Баланс",value:"⭐ \(store.state.stars)")
                    Button("Добавить 1 000 демозвёзд"){store.state.stars+=1000;store.log("Пополнение · ⭐ 1000")}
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
                    Text("Giftgram — независимое приложение. Маркет, звёзды и блокчейн работают в деморежиме.").font(.footnote).foregroundStyle(.secondary)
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
