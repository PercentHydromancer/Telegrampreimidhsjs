import Foundation
import SwiftUI

struct Gift: Codable, Identifiable, Hashable {
    let id: String
    let name: String
    let stars: Int?
    let regular: Bool?
    let unupgraded: Bool?
    var isBasic: Bool { regular == true || unupgraded == true }
    var price: Int { stars ?? ((Int(id.suffix(3)) ?? 1) % 35 * 10 + 50) }
}
struct CopyItem: Codable, Identifiable {
    let id: String
    let holder: Int
    let version: Int
    let gift: Gift
    let number: Int
    var chain = false
    var listing: Int?
}
struct Member: Codable, Identifiable, Hashable {
    let id: Int
    var name: String
    var login: String
    var bio: String
    var photo: String
}
struct Room:Decodable,Identifiable {
    let id:Int
    let name:String
    let channel:Int
    let owner:Int
}
struct Message: Codable, Identifiable,Equatable {
    var id = UUID()
    var remoteID: Int?
    var chat: Int
    var mine = true
    var author = ""
    var text = ""
    var gift = ""
    var file = ""
    var filename = ""
    var mime = ""
    var date = Date()
    var reactions:String?
    var reply:Int?
    var quote:String?
    var edited:Bool?
}
struct Entry: Decodable,Identifiable {
    let id:Int
    let note:String
    let created:Double
    let delta:Int
}
struct Wallet: Decodable {
    var owner=false
    var stars=0
    var inventory=[CopyItem]()
    var market=[CopyItem]()
    var history=[Entry]()
}
struct WalletOperation: Encodable {
    let action:String
    var nonce=UUID()
    var to:Int?
    var amount:Int?
    var code:String?
    var gift:String?
    var id:String?
    var version:Int?
}
struct Failure: Decodable,LocalizedError {
    let error:String
    var errorDescription:String? { error }
}
struct LocalState: Codable {
    var name = "Пользователь"
    var bio = ""
    var photo = ""
    var favorites = Set<String>()
    var messages = [Message]()
    var server = ""
    var identity: Int?
    var pins:Set<Int>?
    var archived:Set<Int>?
}
struct RemoteMessage: Decodable {
    let id, sender, dest: Int
    let body, gift, file, filename, mime: String
    let created: Double
    let reactions:String?
    let quote:String?
    let edited:Int?
    let deleted:Int?
}
struct Directory: Decodable {
    let me: Member
    let users: [Member]
}
enum AppError: LocalizedError {
    case offline, badAddress, tooLarge
    var errorDescription: String? {
        switch self {
        case .offline: return "Сервер недоступен. Проверьте адрес Giftgram в настройках."
        case .badAddress: return "Введите HTTPS-адрес сервера Giftgram."
        case .tooLarge: return "Размер файла превышает 25 МБ."
        }
    }
}
@MainActor final class Store: ObservableObject {
    static let documents = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
    private let saveURL = Store.documents.appendingPathComponent("profile.json")
    @Published var state = LocalState() { didSet { save() } }
    @Published var members = [Member]()
    @Published var connected = false
    @Published var problem: String?
    @Published var tab = 1
    @Published var chatPath = [Int]()
    let gifts: [Gift]
    private var epoch = UUID()
    init() {
        let url = Bundle.main.url(forResource: "catalog", withExtension: "json")
        let data = url.flatMap { try? Data(contentsOf: $0) } ?? Data()
        let all = (try? JSONDecoder().decode([Gift].self, from: data)) ?? []
        let priority = ["Мишка","Сердце","Роза","Подарочная коробка"]
        gifts = all.sorted { a,b in
            if a.price != b.price { return a.price < b.price }
            return (priority.firstIndex(of:a.name) ?? 4) < (priority.firstIndex(of:b.name) ?? 4)
        }
        let file = Store.documents.appendingPathComponent("profile.json")
        if let bytes = try? Data(contentsOf: file), let old = try? JSONDecoder().decode(LocalState.self, from: bytes) {
            state = old
            if state.name == "Администратор" { state.name="Пользователь" }
        }
    }
    private func save() {
        do { try JSONEncoder().encode(state).write(to:saveURL, options:.atomic) }
        catch { problem = "Не удалось сохранить данные на устройстве." }
    }
    @Published var wallet=Wallet()
    @Published var working=false
    private var revision=0
    func refreshWallet() async {
        guard connected && !working else {return}
        let current=revision
        do {
            let bytes=try await request("wallet")
            let value=try JSONDecoder().decode(Wallet.self,from:bytes)
            if revision==current && !working {wallet=value}
        } catch { if !Task.isCancelled && revision==current {wallet.owner=false} }
    }
    func perform(_ operation:WalletOperation) async throws {
        guard connected else {throw AppError.offline}
        guard !working else {throw Failure(error:"Предыдущая операция ещё выполняется")}
        working=true;revision+=1
        defer {working=false}
        let data=try JSONEncoder().encode(operation)
        let bytes=try await request("wallet",data:data)
        wallet=try JSONDecoder().decode(Wallet.self,from:bytes)
    }
    var peers: [Member] { members.filter { $0.id != state.identity } }
    func title(_ id: Int) -> String {
        if id == -1 { return "Избранное" }
        if id == 0 { return "Общий чат" }
        if id < -1 {return rooms.first{$0.id==id}?.name ?? "Группа"}
        return members.first { $0.id == id }?.name ?? "Пользователь"
    }
    func open(_ id: Int) { tab = 1; chatPath = [id] }
    private func request(_ path: String, data: Data? = nil, type: String = "application/json") async throws -> Data {
        guard let base = URL(string:state.server),base.scheme=="https",base.host != nil,base.user==nil,base.password==nil else { throw AppError.badAddress }
        let current = epoch
        var req = URLRequest(url:base.appendingPathComponent("api/"+path))
        req.timeoutInterval = 15
        req.setValue("ios",forHTTPHeaderField:"X-Giftgram-Client")
        req.cachePolicy = .reloadIgnoringLocalCacheData
        if let data { req.httpMethod="POST";req.httpBody=data;req.setValue(type,forHTTPHeaderField:"Content-Type") }
        let (bytes,response) = try await URLSession.shared.data(for:req)
        guard current == epoch,let http = response as? HTTPURLResponse else {throw AppError.offline}
        if http.statusCode != 200 {
            if let error=try? JSONDecoder().decode(Failure.self,from:bytes){throw error}
            throw AppError.offline
        }
        return bytes
    }
    func connect(_ address: String) async {
        epoch = UUID(); connected=false; members=[];rooms=[];wallet=Wallet();revision+=1;chatPath=[]
        let old = state.server
        state.server = address.trimmingCharacters(in:.whitespacesAndNewlines)
        if old != state.server { state.identity = nil; state.messages.removeAll { $0.chat != -1 };state.pins=nil;state.archived=nil }
        if state.server.isEmpty { return }
        do {
            _ = try await request("guest",data:Data("{}".utf8))
            let bytes = try await request("me")
            let directory = try JSONDecoder().decode(Directory.self, from:bytes)
            if let previous = state.identity, previous != directory.me.id { state.messages.removeAll { $0.chat != -1 };state.pins=nil;state.archived=nil }
            state.identity = directory.me.id; members=directory.users; connected=true
            if directory.me.name.hasPrefix("Гость ") { try await updateProfile() }
            else { state.name=directory.me.name;state.photo=directory.me.photo;state.bio=directory.me.bio }
            await refreshRooms()
            await refreshWallet()
            await refresh(0)
        } catch { problem=error.localizedDescription }
    }
    func updateProfile() async throws {
        if !connected { return }
        let data = try JSONEncoder().encode(["name":state.name,"bio":state.bio,"photo":state.photo])
        _ = try await request("profile",data:data)
    }
    func refreshPeople() async {
        guard connected, let data = try? await request("me"), let directory = try? JSONDecoder().decode(Directory.self,from:data) else {return}
        members=directory.users
    }
    @Published var rooms=[Room]()
    func refreshRooms() async {
        guard connected,let data=try? await request("rooms"),let list=try? JSONDecoder().decode([Room].self,from:data) else{return}
        rooms=list
    }
    func createRoom(_ title:String,channel:Bool,people:Set<Int>) async throws {
        let data=try JSONSerialization.data(withJSONObject:["name":title,"channel":channel,"people":Array(people)])
        rooms=try JSONDecoder().decode([Room].self,from:try await request("rooms",data:data))
        if let room=rooms.first {open(room.id)}
    }
    func canPost(_ chat:Int)->Bool {
        guard let room=rooms.first(where:{$0.id==chat}) else {return true}
        return room.channel==0 || room.owner==state.identity
    }
    func change(_ m:Message,_ action:String,_ value:String="") async {
        if m.chat == -1 {
            guard let index=state.messages.firstIndex(where:{$0.id==m.id}) else{return}
            if action=="delete" {state.messages.remove(at:index)}
            else if action=="edit" {state.messages[index].text=value}
            else if action=="react" {state.messages[index].reactions=m.reactions==value ? nil:value}
            return
        }
        guard let id=m.remoteID else {return}
        do {
            let bytes=try JSONEncoder().encode(["action":action,"value":value])
            _ = try await request("message/"+String(id),data:bytes)
            await refresh(m.chat)
        } catch {problem=error.localizedDescription}
    }
    func refresh(_ chat: Int) async {
        guard connected,chat != -1 else {return}
        do {
            let bytes = try await request("chat/"+String(chat))
            let items = try JSONDecoder().decode([RemoteMessage].self,from:bytes)
            var all=state.messages
            for m in items {
                let index=all.firstIndex(where:{$0.remoteID==m.id})
                if m.deleted==1 {if let index {all.remove(at:index)};continue}
                var item = Message(remoteID:m.id,chat:chat,mine:m.sender==state.identity,author:title(m.sender),text:m.body,gift:m.gift,filename:m.filename,mime:m.mime,date:Date(timeIntervalSince1970:m.created/1000))
                item.reactions=m.reactions;item.quote=m.quote;item.edited=m.edited==1
                if let index {item.id=all[index].id;all[index]=item} else {all.append(item)}
            }
            if all != state.messages {state.messages=all.sorted{$0.date<$1.date}}
        } catch {if !Task.isCancelled {problem=error.localizedDescription}}
    }
    func syncList() async {
        guard connected else{return}
        await refreshPeople()
        await refreshRooms()
        if let bytes=try? await request("recent"),let rows=try? JSONDecoder().decode([RemoteMessage].self,from:bytes) {
            for row in rows where !state.messages.contains(where:{$0.remoteID==row.id}) {
                await refresh(row.dest==0 ? 0 : (row.sender==state.identity ? row.dest:row.sender))
            }
        }
        for room in rooms {await refresh(room.id)}
    }
    func send(_ message: Message) async throws {
        if message.chat == -1 { state.messages.append(message);return }
        guard connected else { throw AppError.offline }
        let boundary = "Giftgram-"+UUID().uuidString
        var data=Data()
        func add(_ s:String){data.append(Data(s.utf8))}
        for (k,v) in ["dest":String(message.chat),"body":message.text,"gift":message.gift,"reply":String(message.reply ?? 0)] {
            add("--"+boundary+"\r\nContent-Disposition: form-data; name=\""+k+"\"\r\n\r\n"+v+"\r\n")
        }
        if !message.file.isEmpty {
            let bytes = try Data(contentsOf:Store.documents.appendingPathComponent(message.file))
            guard bytes.count <= 25*1024*1024 else {throw AppError.tooLarge}
            let safe = message.filename.components(separatedBy:CharacterSet(charactersIn:"\"\r\n")).joined()
            add("--"+boundary+"\r\nContent-Disposition: form-data; name=\"file\"; filename=\""+safe+"\"\r\nContent-Type: "+message.mime+"\r\n\r\n")
            data.append(bytes);add("\r\n")
        }
        add("--"+boundary+"--\r\n")
        _ = try await request("send",data:data,type:"multipart/form-data; boundary="+boundary)
        await refresh(message.chat)
    }
    func download(_ m: Message) async throws -> URL {
        if !m.file.isEmpty {return Store.documents.appendingPathComponent(m.file)}
        guard let id=m.remoteID else {throw AppError.offline}
        let url=Store.documents.appendingPathComponent("attachment-"+String(id)+"-"+URL(fileURLWithPath:m.filename).lastPathComponent)
        let bytes=try await request("file/"+String(id))
        try bytes.write(to:url,options:.atomic)
        return url
    }
}
