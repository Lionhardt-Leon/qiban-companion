import Foundation
import Network

/// Serves a verified, user-imported static module only on the loopback address.
/// The stable origin keeps IndexedDB across app restarts; the path is private
/// to this server lifetime and cannot be guessed by another web page.
final class ChatModuleServer:@unchecked Sendable {
    private let queue=DispatchQueue(label:"qiban.chat.static")
    private var listener:NWListener?
    private var clients:[UUID:NWConnection]=[:]
    private var running=false
    private var stoppedExplicitly=false
    private var restartWork:DispatchWorkItem?
    private var restartAttempt=0
    private var activeStartTask:Task<Bool,Never>?
    private let stateLock=NSLock()
    private let root:URL
    private let bindPort:UInt16
    private let artRoot:URL?
    private let presentationRoot:URL?
    private let stickerRoot:URL?
    private let postHandler:((String,Data)->(String,Data)?)?
    let token=UUID().uuidString
    static let port:UInt16=49157
    var pageURL:URL {URL(string:"http://127.0.0.1:\(bindPort)/\(token)/index.html")!}
    var isListening:Bool { queue.sync { running && listener != nil } }
    func diagnosticsSnapshot() -> [String:Any] {
        queue.sync { ["isListening": running && listener != nil, "restartAttempt": restartAttempt, "port": Int(bindPort)] }
    }
    init(root:URL,port:UInt16=ChatModuleServer.port,artRoot:URL?=nil,presentationRoot:URL?=nil,stickerRoot:URL?=nil,postHandler:((String,Data)->(String,Data)?)?=nil){
        self.root=root.resolvingSymlinksInPath().standardizedFileURL
        self.bindPort=port
        self.artRoot=artRoot?.resolvingSymlinksInPath().standardizedFileURL
        self.presentationRoot=presentationRoot?.resolvingSymlinksInPath().standardizedFileURL
        self.stickerRoot=stickerRoot?.resolvingSymlinksInPath().standardizedFileURL
        self.postHandler=postHandler
    }
    func start() async throws {
        try await withCheckedThrowingContinuation { (continuation:CheckedContinuation<Void,Error>) in
            queue.async {
                self.stoppedExplicitly=false
                self.restartWork?.cancel(); self.restartWork=nil
                self.listener?.stateUpdateHandler=nil
                self.listener?.cancel(); self.listener=nil
                self.running=false
                do {
                    let parameters=NWParameters(tls:nil,tcp:NWProtocolTCP.Options())
                    parameters.allowLocalEndpointReuse = true
                    parameters.requiredLocalEndpoint = .hostPort(host:"127.0.0.1",port:NWEndpoint.Port(rawValue:self.bindPort)!)
                    let listener=try NWListener(using:parameters);self.listener=listener
                    var answered=false
                    let timeout=DispatchWorkItem { [weak self, weak listener] in
                        guard !answered else { return }
                        answered=true
                        if self?.listener === listener { self?.listener?.cancel(); self?.listener=nil; self?.running=false }
                        continuation.resume(throwing: CompanionError.message("本地静态服务启动超时，请重试。"))
                    }
                    self.queue.asyncAfter(deadline: .now() + 5, execute: timeout)
                    listener.stateUpdateHandler={[weak self, weak listener] state in
                        guard let self=self else { return }
                        let isCurrent = (self.listener === listener)
                        switch state {
                        case .ready:
                            if isCurrent { self.running=true; self.restartAttempt=0 }
                            if !answered { answered=true; timeout.cancel(); continuation.resume() }
                        case .failed(let error):
                            if isCurrent { self.running=false; self.listener?.cancel(); self.listener=nil }
                            if !answered { answered=true; timeout.cancel(); continuation.resume(throwing:error) }
                            else if isCurrent, !self.stoppedExplicitly { self.scheduleRestartLocked() }
                        case .waiting(let error):
                            if isCurrent { self.running=false }
                            if !answered { answered=true; timeout.cancel(); listener?.cancel(); if isCurrent { self.listener=nil }; continuation.resume(throwing:error) }
                            else if isCurrent, !self.stoppedExplicitly { listener?.cancel(); self.listener=nil; self.scheduleRestartLocked() }
                        case .cancelled:
                            if isCurrent { self.running=false; self.listener=nil }
                            if !answered { answered=true; timeout.cancel(); continuation.resume(throwing:CancellationError()) }
                        default:
                            break
                        }
                    }
                    listener.newConnectionHandler={[weak self] connection in self?.accept(connection)}
                    listener.start(queue:self.queue)
                }catch{continuation.resume(throwing:error)}
            }
        }
    }
    private func scheduleRestartLocked() {
        guard !stoppedExplicitly, restartWork == nil, restartAttempt < 5 else { return }
        restartAttempt += 1
        let delay = min(2.0, 0.25 * Double(restartAttempt))
        let item = DispatchWorkItem { [weak self] in
            guard let self = self else { return }
            self.restartWork = nil
            guard !self.stoppedExplicitly, !self.running else { return }
            Task { _ = await self.ensureRunning() }
        }
        restartWork = item
        queue.asyncAfter(deadline: .now() + delay, execute: item)
    }
    private func clearActiveStartTask() {
        stateLock.lock(); defer { stateLock.unlock() }
        activeStartTask = nil
    }
    private func getOrCreateStartTask(_ factory: () -> Task<Bool, Never>) -> Task<Bool, Never> {
        stateLock.lock(); defer { stateLock.unlock() }
        if let existing = activeStartTask { return existing }
        let created = factory()
        activeStartTask = created
        return created
    }
    @discardableResult
    func ensureRunning() async -> Bool {
        if isListening { return true }
        let stopped = queue.sync { stoppedExplicitly }
        if stopped { return false }
        let task = getOrCreateStartTask {
            Task<Bool, Never> { [weak self] in
                defer { self?.clearActiveStartTask() }
                guard let self else { return false }
                for attempt in 0..<2 {
                    if self.isListening { return true }
                    do { try await self.start(); return true }
                    catch {
                        if attempt == 0 { try? await Task.sleep(nanoseconds: 180_000_000) }
                    }
                }
                return self.isListening
            }
        }
        return await task.value
    }
    func simulateListenerDropForTesting() {
        queue.sync {
            self.running = false
            self.listener?.stateUpdateHandler = nil
            self.listener?.cancel()
            self.listener = nil
            for client in self.clients.values { client.cancel() }
            self.clients.removeAll()
        }
    }
    func stop(){
        queue.async{
            self.stoppedExplicitly=true
            self.running=false
            self.restartWork?.cancel(); self.restartWork=nil
            self.listener?.stateUpdateHandler=nil
            self.listener?.cancel();self.listener=nil
            for client in self.clients.values{client.cancel()};self.clients.removeAll()
        }
    }
    private func accept(_ client:NWConnection) {
        guard clients.count < 32 else { client.cancel(); return }
        let id=UUID();clients[id]=client;client.start(queue:queue)
        queue.asyncAfter(deadline:.now()+15){[weak self] in if self?.clients[id] != nil{self?.close(client,id)}}
        read(client,id:id,header:Data())
    }
    private func read(_ client:NWConnection,id:UUID,header:Data) {
        client.receive(minimumIncompleteLength:1,maximumLength:16384){[weak self] data,_,complete,error in
            guard let self=self else{return};var buffer=header;if let data=data{buffer.append(data)}
            guard buffer.count<=540_672,error==nil else{self.close(client,id);return}
            if let sep=buffer.range(of:Data("\r\n\r\n".utf8)) {
                guard sep.lowerBound<=16384 else{self.close(client,id);return}
                let headData=buffer.subdata(in:0..<sep.lowerBound)
                let headText=String(decoding:headData,as:UTF8.self)
                let contentLength=headText.components(separatedBy:"\r\n").first(where:{$0.lowercased().hasPrefix("content-length:")})
                    .flatMap{Int($0.dropFirst(15).trimmingCharacters(in:.whitespaces))} ?? 0
                guard contentLength>=0,contentLength<=524_288 else{self.close(client,id);return}
                let bodyStart=sep.upperBound
                if buffer.count-bodyStart >= contentLength {
                    let reqBody=contentLength>0 ? buffer.subdata(in:bodyStart..<(bodyStart+contentLength)) : Data()
                    self.respond(client,id:id,header:headData,reqBody:reqBody)
                } else if complete {self.close(client,id)} else {self.read(client,id:id,header:buffer)}
            } else if buffer.count>16384 || complete {self.close(client,id)} else {self.read(client,id:id,header:buffer)}
        }
    }
    private func close(_ client:NWConnection,_ id:UUID){client.cancel();clients.removeValue(forKey:id)}
    private func respond(_ client:NWConnection,id:UUID,header:Data,reqBody:Data) {
        let text=String(decoding:header,as:UTF8.self),lines=text.components(separatedBy:"\r\n")
        let request=(lines.first ?? "").split(separator:" ")
        var status="404 Not Found",body=Data("Not found".utf8),mime="text/plain; charset=utf-8"
        if request.count==3,
           lines.contains(where:{$0.lowercased().replacingOccurrences(of:" ",with:"").trimmingCharacters(in:.whitespacesAndNewlines)=="host:127.0.0.1:\(bindPort)"}),
           let path=String(request[1]).components(separatedBy:"?").first?.removingPercentEncoding,
           path.hasPrefix("/"+token+"/") {
            let method=String(request[0])
            let relative=String(path.dropFirst(token.count+2))
            if method=="POST",let handler=postHandler,let res=handler(relative,reqBody) {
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
