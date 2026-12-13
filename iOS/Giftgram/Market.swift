import SwiftUI

struct Market: View {
    @EnvironmentObject var store:Store
    @State private var segment=0
    @State private var search=""
    @State private var sorting=0
    @State private var selected:Gift?
    @State private var owned:CopyItem?
    @State private var walletOpen=false
    var results:[Gift] {
        let filtered=store.gifts.filter { gift in
            (segment != 1 || store.state.favorites.contains(gift.id)) &&
            (search.isEmpty || gift.name.localizedCaseInsensitiveContains(search))
        }
        if sorting==1 {return filtered.sorted{$0.price < $1.price}}
        if sorting==2 {return filtered.sorted{$0.price > $1.price}}
        return filtered.sorted{$0.price < $1.price}
    }
    var lots:[CopyItem] {
        let rows=store.wallet.market.filter { item in
            (segment==2 || item.holder==store.state.identity) &&
            (search.isEmpty || item.gift.name.localizedCaseInsensitiveContains(search) || String(item.number).contains(search))
        }
        if sorting==0 {return rows}
        return rows.sorted { a,b in sorting==1 ? (a.listing ?? 0)<(b.listing ?? 0) : (a.listing ?? 0)>(b.listing ?? 0) }
    }
    var body:some View {
        NavigationStack {
            ScrollView {
                VStack(spacing:16) {
                    Picker("Фильтр",selection:$segment) {
                        Text("Все").tag(0);Image(systemName:"heart.fill").tag(1)
                        Text("Перепродажа").tag(2);Text("Мои").tag(3)
                    }.pickerStyle(.segmented)
                    HStack {
                        Text(segment<2 ? "Подарки · \(results.count)" : "Лоты · \(lots.count)").font(.headline)
                        Spacer()
                        Menu {
                            Picker("Цена",selection:$sorting) {
                                Text("По умолчанию").tag(0);Text("Сначала дешевле").tag(1);Text("Сначала дороже").tag(2)
                            }
                        } label:{Label("Цена",systemImage:"arrow.up.arrow.down").font(.subheadline)}
                    }
                    if segment >= 2 && lots.isEmpty {
                        Motion("tg-GiftUnpack").frame(width:130,height:130)
                        Text(store.connected ? "Нет подходящих лотов":"Подключите сервер в настройках").foregroundStyle(.secondary)
                    }
                    if segment < 2 && results.isEmpty {ContentUnavailableView("Подарков нет",systemImage:"gift")}
                    LazyVGrid(columns:[GridItem(.adaptive(minimum:102),spacing:9)],spacing:16) {
                        if segment<2 {
                            ForEach(results) { gift in
                                Button {selected=gift} label:{ListingCard(gift:gift,price:gift.price)}.buttonStyle(.plain)
                            }
                        } else {
                            ForEach(lots){item in
                                Button {owned=item} label:{ListingCard(gift:item.gift,price:item.listing ?? 0,number:item.number)}.buttonStyle(.plain)
                            }
                        }
                    }
                }.padding(.horizontal)
            }
            .navigationTitle("Маркет")
            .toolbar {Button {walletOpen=true} label:{StarPill(value:store.wallet.stars)}}
            .searchable(text:$search,prompt:"Подарок или номер")
            .refreshable {await store.refreshWallet()}
            .task {await store.refreshPeople();await store.refreshWallet()}
            .sheet(isPresented:$walletOpen){NavigationStack{StarsView().toolbar{Button("Готово"){walletOpen=false}}}}
            .sheet(item:$selected){GiftSheet(gift:$0)}
            .sheet(item:$owned){OwnedSheet(id:$0.id)}
        }
    }
}
struct StarPill:View {
    let value:Int
    var body:some View {
        HStack(spacing:4){Image(systemName:"star.fill").foregroundStyle(.orange);Text(value,format:.number).monospacedDigit().foregroundStyle(.primary)}
            .font(.subheadline.bold()).padding(.horizontal,10).padding(.vertical,5).background(.orange.opacity(0.13),in:Capsule())
    }
}
struct ListingCard:View {
    let gift:Gift
    let price:Int
    var number:Int?
    var body:some View {
        VStack(spacing:6){
            GiftTile(gift:gift).overlay(alignment:.topTrailing){
                if let number {Text("#\(number)").font(.caption2.bold()).padding(4).background(.thinMaterial,in:Capsule()).padding(4)}
            }
            Text(gift.name).font(.caption.weight(.medium)).lineLimit(1)
            StarPill(value:price)
        }
    }
}
struct GiftSheet:View {
    @EnvironmentObject var store:Store
    @Environment(\.dismiss) var dismiss
    let gift:Gift
    @State private var recipient=0
    @State private var errorText=""
    @State private var confirm=false
    @State private var pending:WalletOperation?
    var body:some View {
        NavigationStack {
            ScrollView {
                VStack(spacing:16) {
                    Motion(gift.id).frame(width:205,height:205)
                    Text(gift.name).font(.title.bold())
                    Text(gift.isBasic ? "Обычный подарок Giftgram" : "Коллекционный подарок Giftgram").foregroundStyle(.secondary)
                    if store.connected,let me=store.state.identity {
                        Picker("Получатель",selection:$recipient) {
                            Text("Себе").tag(0)
                            ForEach(store.peers){p in Text(p.name+" · @"+p.login).tag(p.id)}
                        }.pickerStyle(.menu)
                        Button(recipient==0 ? "Купить за ⭐ \(gift.price)" : "Подарить за ⭐ \(gift.price)") {
                            pending=WalletOperation(action:"buy",to:recipient==0 ? me : recipient,gift:gift.id)
                            confirm=true
                        }.buttonStyle(.borderedProminent).controlSize(.large).disabled(store.working || store.wallet.stars<gift.price)
                        if store.wallet.stars<gift.price {Text("Не хватает \(gift.price-store.wallet.stars) ⭐").foregroundStyle(.secondary)}
                    } else {Button("Подключить сервер"){dismiss();store.tab=4}}
                    Button("Сохранить анимацию в Избранном"){
                        Task {
                            do {try await store.send(Message(chat:-1,gift:gift.id));dismiss();store.open(-1)}
                            catch {errorText=error.localizedDescription}
                        }
                    }
                    if !errorText.isEmpty {Text(errorText).foregroundStyle(.red)}
                    Text("Звёзды Giftgram действуют только на вашем сервере.").font(.footnote).foregroundStyle(.secondary)
                }.padding()
            }
            .toolbar {
                ToolbarItem(placement:.cancellationAction){Button("Закрыть"){dismiss()}}
                ToolbarItem(placement:.primaryAction){
                    Button {
                        if !store.state.favorites.insert(gift.id).inserted {store.state.favorites.remove(gift.id)}
                    } label:{Image(systemName:store.state.favorites.contains(gift.id) ? "heart.fill":"heart")}
                }
            }
            .confirmationDialog("Списать \(gift.price) ⭐ за \(gift.name)?",isPresented:$confirm,titleVisibility:.visible){
                Button("Подтвердить"){
                    guard let pending else {return}
                    Task {do {try await store.perform(pending);dismiss()}catch{errorText=error.localizedDescription;await store.refreshWallet()}}
                }
            }
        }
    }
}
struct OwnedSheet:View {
    @EnvironmentObject var store:Store
    @Environment(\.dismiss) var dismiss
    let id:String
    @State private var price="250"
    @State private var pending:WalletOperation?
    @State private var prompt=""
    @State private var errorText=""
    var body:some View {
        NavigationStack {
            if let item=(store.wallet.inventory+store.wallet.market).first(where:{$0.id==id}) {
                Form {
                    Section {
                        Motion(item.gift.id).frame(height:180).frame(maxWidth:.infinity)
                        LabeledContent("Номер",value:"#\(item.number)")
                        LabeledContent("Владелец",value:store.title(item.holder))
                        LabeledContent("Статус",value:item.chain ? "Демо-блокчейн":(item.listing==nil ? "В профиле":"На маркете"))
                    }
                    if item.holder != store.state.identity,let value=item.listing {
                        Button("Купить за ⭐ \(value)"){ask(item,"purchase","Купить за \(value) ⭐?",value)}
                    } else if let amount=item.listing {
                        Button("Снять с маркета · ⭐ \(amount)"){ask(item,"cancel","Снять с продажи?")}
                    } else {
                        Button(item.chain ? "Вернуть в профиль":"Отправить в демо-блокчейн"){
                            ask(item,"chain",item.chain ? "Вернуть в профиль?":"Перевести в демо-блокчейн?")
                        }
                        if !item.chain {
                            if !store.peers.isEmpty {
                                Menu("Передать подарок"){
                                    ForEach(store.peers){person in
                                        Button(person.name+" · @"+person.login){ask(item,"transfer","Передать @"+person.login+"?",nil,person.id)}
                                    }
                                }
                            }
                            Section("Маркет"){
                                TextField("Цена в звёздах",text:$price).keyboardType(.numberPad)
                                Button("Выставить на маркет"){ask(item,"list","Продать за "+price+" ⭐?",Int(price))}
                                    .disabled(!(1...1000000).contains(Int(price) ?? 0))
                            }
                        }
                    }
                    if !errorText.isEmpty {Text(errorText).foregroundStyle(.red)}
                }.navigationTitle(item.gift.name).navigationBarTitleDisplayMode(.inline)
                .toolbar {Button("Готово"){dismiss()}}
                .disabled(store.working)
                .alert(prompt,isPresented:Binding(get:{pending != nil},set:{if !$0 {pending=nil}}),presenting:pending){op in
                    Button("Отмена",role:.cancel){}
                    Button("Подтвердить"){
                        Task {do {try await store.perform(op);dismiss()}catch{errorText=error.localizedDescription;await store.refreshWallet()}}
                    }
                }
            } else {ContentUnavailableView("Лот недоступен",systemImage:"tag")}
        }
    }
    func ask(_ item:CopyItem,_ action:String,_ title:String,_ amount:Int?=nil,_ to:Int?=nil) {
        prompt=title;pending=WalletOperation(action:action,to:to,amount:amount,id:item.id,version:item.version)
    }
}
