import Foundation
import Network

/// Serves a verified, user-imported static module only on the loopback address.
/// The stable origin keeps IndexedDB across app restarts; the path is private
/// to this server lifetime and cannot be guessed by another web page.
final class ChatModuleServer:@unchecked Sendable {
    private let queue=DispatchQueue(label:"qiban.chat.static")
    private var listener:NWListener?
    private var clients:[UUID:NWConnection]=[:]
    private let root:URL
    private let bindPort:UInt16
    private let artRoot:URL?
    private let presentationRoot:URL?
    private let stickerRoot:URL?
    private let memoryIndex:UnifiedMemoryIndex
    let token=UUID().uuidString
    static let port:UInt16=49157
    var pageURL:URL {URL(string:"http://127.0.0.1:\(bindPort)/\(token)/index.html")!}
    init(root:URL,port:UInt16=ChatModuleServer.port,artRoot:URL?=nil,presentationRoot:URL?=nil,stickerRoot:URL?=nil,memoryIndex:UnifiedMemoryIndex = .shared){
        self.root=root.resolvingSymlinksInPath().standardizedFileURL
        self.bindPort=port
        self.artRoot=artRoot?.resolvingSymlinksInPath().standardizedFileURL
        self.presentationRoot=presentationRoot?.resolvingSymlinksInPath().standardizedFileURL
        self.stickerRoot=stickerRoot?.resolvingSymlinksInPath().standardizedFileURL
        self.memoryIndex=memoryIndex
    }
    func start() async throws {
        try await withCheckedThrowingContinuation { (continuation:CheckedContinuation<Void,Error>) in
            queue.async {
                do {
                    let parameters=NWParameters(tls:nil,tcp:NWProtocolTCP.Options())
                    parameters.allowLocalEndpointReuse = true
                    parameters.requiredLocalEndpoint = .hostPort(host:"127.0.0.1",port:NWEndpoint.Port(rawValue:self.bindPort)!)
                    let listener=try NWListener(using:parameters);self.listener=listener
                    var answered=false
                    let timeout=DispatchWorkItem { [weak self] in
                        guard !answered else { return }
                        answered=true
                        self?.listener?.cancel(); self?.listener=nil
                        continuation.resume(throwing: CompanionError.message("本地静态服务启动超时，请重试。"))
                    }
                    self.queue.asyncAfter(deadline: .now() + 5, execute: timeout)
                    listener.stateUpdateHandler={state in
                        if case .ready=state,!answered {answered=true;timeout.cancel();continuation.resume()}
                        else if case .failed(let error)=state,!answered {answered=true;timeout.cancel();continuation.resume(throwing:error)}
                        else if case .waiting(let error)=state,!answered {answered=true;timeout.cancel();listener.cancel();continuation.resume(throwing:error)}
                        else if case .cancelled=state,!answered {answered=true;timeout.cancel();continuation.resume(throwing:CancellationError())}
                    }
                    listener.newConnectionHandler={[weak self] connection in self?.accept(connection)}
                    listener.start(queue:self.queue)
                }catch{continuation.resume(throwing:error)}
            }
        }
    }
    func stop(){queue.async{self.listener?.cancel();self.listener=nil;for client in self.clients.values{client.cancel()};self.clients.removeAll()}}
    private func accept(_ client:NWConnection) {
        guard clients.count < 32 else { client.cancel(); return }
        let id=UUID();clients[id]=client;client.start(queue:queue)
        queue.asyncAfter(deadline:.now()+15){[weak self] in if self?.clients[id] != nil{self?.close(client,id)}}
        read(client,id:id,header:Data())
    }
    private func read(_ client:NWConnection,id:UUID,header:Data) {
        client.receive(minimumIncompleteLength:1,maximumLength:16384){[weak self] data,_,complete,error in
            guard let self=self else{return};var buffer=header;if let data=data{buffer.append(data)}
            guard buffer.count<=81920,error==nil else{self.close(client,id);return}
            if let sep=buffer.range(of:Data("\r\n\r\n".utf8)) {
                guard sep.lowerBound<=16384 else{self.close(client,id);return}
                let headData=buffer.subdata(in:0..<sep.lowerBound)
                let headText=String(decoding:headData,as:UTF8.self)
                let contentLength=headText.components(separatedBy:"\r\n").first(where:{$0.lowercased().hasPrefix("content-length:")})
                    .flatMap{Int($0.dropFirst(15).trimmingCharacters(in:.whitespaces))} ?? 0
                guard contentLength>=0,contentLength<=65536 else{self.close(client,id);return}
                let bodyStart=sep.upperBound
                if buffer.count-bodyStart >= contentLength {
                    let reqBody=contentLength>0 ? buffer.subdata(in:bodyStart..<(bodyStart+contentLength)) : Data()
                    self.respond(client,id:id,header:headData,reqBody:reqBody)
                } else if complete {self.close(client,id)} else {self.read(client,id:id,header:buffer)}
            } else if buffer.count>16384 || complete {self.close(client,id)} else {self.read(client,id:id,header:buffer)}
        }
    }
    private func close(_ client:NWConnection,_ id:UUID){client.cancel();clients.removeValue(forKey:id)}
    private func handleMemoryAPI(_ relative:String,_ reqBody:Data)->(String,Data) {
        guard let obj=(try? JSONSerialization.jsonObject(with:reqBody)) as? [String:Any] else {
            return ("400 Bad Request", Data(#"{"error":"invalid json"}"#.utf8))
        }
        if relative == "api/memory/upsert" {
            let list=(obj["items"] as? [[String:Any]]) ?? [obj]
            var upserted=0
            for item in list.prefix(64) {
                guard let id=item["id"] as? String,let content=item["content"] as? String else{continue}
                let personaID=item["persona_id"] as? String ?? ""
                let scope=item["scope"] as? String ?? "private"
                let source=item["source"] as? String ?? "chat"
                let importance=(item["importance"] as? NSNumber)?.doubleValue ?? 1.0
                let createdAt=(item["created_at"] as? NSNumber)?.int64Value ?? Int64(Date().timeIntervalSince1970)
                memoryIndex.upsert(id:id,personaID:personaID,scope:scope,source:source,content:content,importance:importance,createdAt:createdAt)
                upserted+=1
            }
            let out=(try? JSONSerialization.data(withJSONObject:["ok":true,"upserted":upserted])) ?? Data("{}".utf8)
            return ("200 OK", out)
        }
        let query=obj["query"] as? String ?? ""
        let personaID=obj["persona_id"] as? String ?? ""
        let scope=obj["scope"] as? String ?? "private"
        let limit=max(1,min(5,(obj["limit"] as? NSNumber)?.intValue ?? 5))
        let hits=memoryIndex.search(query:query,personaID:personaID,scope:scope,limit:limit)
        let logs=(scope == "private") ? memoryIndex.recentLifeLogs(personaID:personaID,days:7,limit:3) : []
        let payload:[String:Any]=[
            "items":hits.map{["id":$0.id,"scope":$0.scope,"source":$0.source,"content":$0.content,"created_at":$0.createdAt]},
            "life_logs":logs.map{["id":$0.id,"category":$0.category,"detail":$0.detail,"created_at":$0.createdAt]}
        ]
        let out=(try? JSONSerialization.data(withJSONObject:payload)) ?? Data(#"{"items":[],"life_logs":[]}"#.utf8)
        return ("200 OK", out)
    }
    private func handleAssistantAPI(_ relative:String,_ reqBody:Data)->(String,Data) {
        let obj=(try? JSONSerialization.jsonObject(with:reqBody)) as? [String:Any] ?? [:]
        if relative == "api/assistant/proactive" {
            let pid=(obj["persona_id"] as? String).flatMap{$0.isEmpty ? nil : $0}
            let due=CompanionAssistantKit.popDueProactive(personaID:pid,index:memoryIndex)
            let payload:[String:Any]=["items":due.map{["id":$0.id,"persona_id":$0.personaID,"character_name":$0.characterName,"content":$0.content,"fire_at":$0.fireAt]}]
            let out=(try? JSONSerialization.data(withJSONObject:payload)) ?? Data(#"{"items":[]}"#.utf8)
            return ("200 OK", out)
        }
        let text=obj["text"] as? String ?? ""
        let personaID=obj["persona_id"] as? String ?? ""
        let charName=obj["character_name"] as? String ?? ""
        let parsed=SpokenDialogue.extractTags(text)
        let actions=parsed.actions
        let idx=memoryIndex
        Task { @MainActor in
            if !personaID.isEmpty { CompanionAssistantKit.shared.noteChatActivity(personaID:personaID,characterName:charName) }
            if !actions.isEmpty { CompanionAssistantKit.shared.dispatch(actions,personaID:personaID,index:idx) }
        }
        let out=(try? JSONSerialization.data(withJSONObject:["ok":true,"clean_text":parsed.cleanText,"action_count":actions.count])) ?? Data(#"{"ok":true}"#.utf8)
        return ("200 OK", out)
    }
    private func respond(_ client:NWConnection,id:UUID,header:Data,reqBody:Data) {
        let text=String(decoding:header,as:UTF8.self),lines=text.components(separatedBy:"\r\n")
        let request=(lines.first ?? "").split(separator:" ")
        var status="404 Not Found",body=Data("Not found".utf8),mime="text/plain; charset=utf-8"
        if request.count==3,
           lines.contains(where:{$0.lowercased()=="host: 127.0.0.1:\(bindPort)"}),
           let path=String(request[1]).components(separatedBy:"?").first?.removingPercentEncoding,
           path.hasPrefix("/"+token+"/") {
            let method=String(request[0])
            let relative=String(path.dropFirst(token.count+2))
            if method=="POST",(relative=="api/memory/upsert" || relative=="api/memory/search") {
                let res=handleMemoryAPI(relative,reqBody)
                status=res.0;body=res.1;mime="application/json; charset=utf-8"
            } else if method=="POST",(relative=="api/assistant/dispatch" || relative=="api/assistant/proactive") {
                let res=handleAssistantAPI(relative,reqBody)
                status=res.0;body=res.1;mime="application/json; charset=utf-8"
            } else if ["GET","HEAD"].contains(method),VoiceManifest.safePath(relative) {
                let isPresentation=relative.hasPrefix("presentation-data/") && presentationRoot != nil
                let isSticker=relative.hasPrefix("qiban-stickers/") && stickerRoot != nil
                let isArt=relative.hasPrefix("art/") && artRoot != nil
                let base=isPresentation ? presentationRoot! : isSticker ? stickerRoot! : isArt ? artRoot! : root
                let name=isPresentation ? String(relative.dropFirst(18)) : isSticker ? String(relative.dropFirst(15)) : isArt ? String(relative.dropFirst(4)) : relative
                let ext=URL(fileURLWithPath:name).pathExtension.lowercased()
                let subRootAllowed:Bool
                if isPresentation {
                    subRootAllowed = !name.hasSuffix(".html") && !name.hasSuffix(".js") && !name.hasSuffix(".mjs") && !name.hasSuffix(".svg")
                } else if isSticker {
                    subRootAllowed = ["png","jpg","jpeg","webp","gif"].contains(ext)
                } else if isArt {
                    subRootAllowed = ["png","jpg","jpeg","webp","gif","mp3","m4a","wav","json"].contains(ext)
                } else {
                    subRootAllowed = true
                }
                if subRootAllowed {
                    let rawFile=base.appendingPathComponent(name)
                    let file=rawFile.resolvingSymlinksInPath().standardizedFileURL
                    if file.path.hasPrefix(base.path+"/"),
                       let vals=try? rawFile.resourceValues(forKeys:[.isRegularFileKey,.isSymbolicLinkKey,.fileSizeKey]),
                       vals.isRegularFile == true, vals.isSymbolicLink == false,
                       let size=vals.fileSize, size<=64*1024*1024,
                       let data=try? Data(contentsOf:file,options:.mappedIfSafe) {
                        body=data;status="200 OK";mime=Self.mime(ext)
                    }
                }
            }
        }
        // WebKit asks for byte ranges before it will play/seek local AAC media.
        var rangeHeader=""
        if status=="200 OK",let range=lines.first(where:{$0.lowercased().hasPrefix("range:")}) {
            let value=range.dropFirst(6).trimmingCharacters(in:.whitespaces)
            let pieces=value.hasPrefix("bytes=") ? String(value.dropFirst(6)).split(separator:"-",omittingEmptySubsequences:false):[]
            let size=body.count
            if pieces.count==2,!pieces[0].isEmpty,let start=Int(pieces[0]),let end=pieces[1].isEmpty ? size-1:Int(pieces[1]),start>=0,start<size,end>=start {
                let last=min(end,size-1);body=body.subdata(in:start..<(last+1));status="206 Partial Content"
                rangeHeader="Content-Range: bytes \(start)-\(last)/\(size)\r\n"
            } else if pieces.count==2,pieces[0].isEmpty,let suffix=Int(pieces[1]),suffix>0,size>0 {
                let start=max(0,size-suffix);body=body.subdata(in:start..<size);status="206 Partial Content"
                rangeHeader="Content-Range: bytes \(start)-\(size-1)/\(size)\r\n"
            } else {body=Data();status="416 Range Not Satisfiable";rangeHeader="Content-Range: bytes */\(size)\r\n"}
        }
        let csp="default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' data: blob: https:; connect-src 'self' data: blob:; worker-src 'self' blob:; object-src 'none'; frame-src 'none'"
        var response=Data("HTTP/1.1 \(status)\r\nContent-Type: \(mime)\r\nContent-Length: \(body.count)\r\nAccept-Ranges: bytes\r\n\(rangeHeader)Connection: close\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nContent-Security-Policy: \(csp)\r\n\r\n".utf8)
        if request.first != "HEAD" {response.append(body)}
        client.send(content:response,completion:.contentProcessed{[weak self] _ in self?.close(client,id)})
    }
    private static func mime(_ ext:String)->String {
        ["html":"text/html; charset=utf-8","js":"text/javascript; charset=utf-8","mjs":"text/javascript; charset=utf-8","css":"text/css; charset=utf-8","json":"application/json; charset=utf-8","svg":"image/svg+xml","png":"image/png","jpg":"image/jpeg","jpeg":"image/jpeg","webp":"image/webp","gif":"image/gif","ico":"image/x-icon","mp3":"audio/mpeg","m4a":"audio/mp4","wav":"audio/wav","txt":"text/plain; charset=utf-8","md":"text/plain; charset=utf-8","woff2":"font/woff2","pdf":"application/pdf" ][ext.lowercased()] ?? "application/octet-stream"
    }
}
