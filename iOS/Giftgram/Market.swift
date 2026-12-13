import SwiftUI

struct Market: View {
    @EnvironmentObject var store:Store
    @State private var segment=0
    @State private var search=""
    @State private var sorting=0
    @State private var selected:Gift?
    @State private var owned:CopyItem?
    var results:[Gift] {
        let filtered=store.gifts.filter { gift in
            (segment != 1 || store.state.favorites.contains(gift.id)) &&
            (search.isEmpty || gift.name.localizedCaseInsensitiveContains(search))
        }
        if sorting==1 {return filtered.sorted{$0.price < $1.price}}
        if sorting==2 {return filtered.sorted{$0.price > $1.price}}
        return filtered
    }
    var body:some View {
        NavigationStack {
            ScrollView {
                VStack(spacing:14) {
                    Picker("Фильтр",selection:$segment) {
                        Text("Все").tag(0);Text("Избранные").tag(1);Text("Мои лоты").tag(2)
                    }.pickerStyle(.segmented)
                    HStack {Label("\(store.state.stars) демозвёзд",systemImage:"star.fill").foregroundStyle(.orange)
                        Spacer()
                        Menu {
                            Picker("Цена",selection:$sorting) {
                                Text("По умолчанию").tag(0);Text("Сначала дешевле").tag(1);Text("Сначала дороже").tag(2)
                            }
                        } label:{Image(systemName:"arrow.up.arrow.down")}
                    }.font(.subheadline)
                    if segment == 2 {
                        let lots=store.state.inventory.filter{$0.listing != nil && (search.isEmpty || $0.gift.name.localizedCaseInsensitiveContains(search))}
                        if lots.isEmpty {ContentUnavailableView("Нет лотов",systemImage:"tag",description:Text("Выставьте подарок из профиля."))}
                        ForEach(lots) { item in
                            Button {owned=item} label:{
                                HStack {GiftTile(gift:item.gift).frame(width:64);Text(item.gift.name);Spacer();Text("⭐ \(item.listing ?? 0)")}
                            }
                        }
                    } else {
                        if results.isEmpty {ContentUnavailableView("Подарков нет",systemImage:"gift")}
                        LazyVGrid(columns:[GridItem(.adaptive(minimum:103),spacing:9)],spacing:16) {
                            ForEach(results) { gift in
                                Button {selected=gift} label:{
                                    VStack(spacing:5) {
                                        GiftTile(gift:gift)
                                        Text(gift.name).font(.caption.weight(.medium)).lineLimit(1)
                                        Label(String(gift.price),systemImage:"star.fill").foregroundStyle(.orange).font(.caption.bold())
                                    }
                                }.buttonStyle(.plain)
                            }
                        }
                    }
                }.padding(.horizontal)
            }
            .navigationTitle("Маркет")
            .searchable(text:$search,prompt:"Поиск подарков")
            .sheet(item:$selected){GiftSheet(gift:$0)}
            .sheet(item:$owned){OwnedSheet(id:$0.id)}
        }
    }
}

struct GiftSheet:View {
    @EnvironmentObject var store:Store
    @Environment(\.dismiss) var dismiss
    let gift:Gift
    @State private var failed=false
    var body:some View {
        NavigationStack {
            ScrollView {
                VStack(spacing:16) {
                    Motion(gift.id).frame(width:210,height:210)
                    Text(gift.name).font(.title.bold())
                    Text("Коллекционный подарок · Демо").foregroundStyle(.secondary)
                    Button("Купить за ⭐ \(gift.price)") {
                        if store.state.stars < gift.price {failed=true}
                        else {store.acquire(gift);dismiss()}
                    }.buttonStyle(.borderedProminent).controlSize(.large)
                    Menu("Отправить анимацию") {
                        Button("Избранное"){deliver(-1)}
                        if store.connected {
                            Button("Общий чат"){deliver(0)}
                            ForEach(store.peers){p in Button(p.name){deliver(p.id)}}
                        }
                    }
                    Button("Выдать себе как администратор"){store.acquire(gift,free:true);dismiss()}
                    Text("Цена условная. Реальные платежи отключены.").font(.footnote).foregroundStyle(.secondary)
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
            .alert("Недостаточно демозвёзд",isPresented:$failed){Button("OK"){}}
        }
    }
    func deliver(_ id:Int){
        Task {
            do {try await store.send(Message(chat:id,gift:gift.id));dismiss();store.open(id)}
            catch {dismiss();store.problem=error.localizedDescription}
        }
    }
}
struct OwnedSheet:View {
    @EnvironmentObject var store:Store
    @Environment(\.dismiss) var dismiss
    let id:UUID
    @State private var price="250"
    var body:some View {
        NavigationStack {
            if let i=store.state.inventory.firstIndex(where:{$0.id==id}) {
                let item=store.state.inventory[i]
                Form {
                    Section {
                        Motion(item.gift.id).frame(height:180).frame(maxWidth:.infinity)
                        LabeledContent("Номер",value:"#\(item.number)")
                        LabeledContent("Владелец",value:store.state.name)
                        LabeledContent("Статус",value:item.chain ? "Демо-блокчейн":"В профиле")
                    }
                    if let amount=item.listing {
                        Button("Снять с маркета · ⭐ \(amount)"){
                            store.state.inventory[i].listing=nil
                            store.log("Лот снят · "+item.gift.name);dismiss()
                        }
                    } else {
                        Button(item.chain ? "Вернуть в профиль":"Отправить в демо-блокчейн"){
                            store.state.inventory[i].chain.toggle()
                            store.log(store.state.name+" · "+item.gift.name+" #"+String(item.number)+(item.chain ? " · Возврат":" · Перевод в блокчейн"))
                            dismiss()
                        }
                        if !item.chain {
                            Section("Локальный демомаркет"){
                                TextField("Цена в звёздах",text:$price).keyboardType(.numberPad)
                                Button("Выставить на маркет"){
                                    if let value=Int(price),value>0 {
                                        store.state.inventory[i].listing=value
                                        store.log("Лот · "+item.gift.name+" · ⭐ "+price);dismiss()
                                    }
                                }.disabled((Int(price) ?? 0) <= 0)
                            }
                        }
                    }
                }.navigationTitle(item.gift.name).navigationBarTitleDisplayMode(.inline)
                .toolbar {Button("Готово"){dismiss()}}
            }
        }
    }
}
