import Foundation
import Network

/// Serves a verified static module only on the loopback address.
/// `stateLock` is a strict leaf micro-lock over pure value state (nanosecond hold, zero I/O),
/// removing all `@MainActor` `queue.sync` lock convoys; file reads & POST run off `queue`.
final class ChatModuleServer: @unchecked Sendable {
    private struct RuntimeState {
        var running = false
        var hasListener = false
        var stoppedExplicitly = false
        var restartAttempt = 0
        var activeStartTask: Task<Bool, Never>?
        var generation: UInt64 = 0
        var activePort: UInt16 = ChatModuleServer.port
    }

    private final class StartAttempt: @unchecked Sendable {
        private let lock = NSLock()
        private var continuation: CheckedContinuation<Void, Error>?
        private var timeoutItem: DispatchWorkItem?
        private let onFinish: @Sendable () -> Void
        init(continuation: CheckedContinuation<Void, Error>, onFinish: @escaping @Sendable () -> Void) {
            self.continuation = continuation
            self.onFinish = onFinish
        }
        func setTimeout(_ item: DispatchWorkItem) {
            lock.lock()
            let active = continuation != nil
            if active { timeoutItem = item }
            lock.unlock()
            if !active { item.cancel() }
        }
        @discardableResult
        func finish(_ outcome: Result<Void, Error>) -> Bool {
            lock.lock()
            guard let cont = continuation else {
                lock.unlock()
                return false
            }
            continuation = nil
            let timeout = timeoutItem
            timeoutItem = nil
            lock.unlock()
            timeout?.cancel()
            onFinish()
            if case .failure(let err) = outcome {
                cont.resume(throwing: err)
            } else {
                cont.resume()
            }
            return true
        }
    }

    let queue = DispatchQueue(label: "qiban.chat.static")
    private let ioQueue = DispatchQueue(label: "qiban.chat.static.io", qos: .userInitiated, attributes: .concurrent)
    private let stateLock = NSLock()
    private var state = RuntimeState()
    private var listener: NWListener?
    private var clients: [UUID: NWConnection] = [:]
    private var buffers: [UUID: Data] = [:]
    private var largeBodyIDs: Set<UUID> = []
    private var restartWork: DispatchWorkItem?
    private var activeStartAttempt: StartAttempt?
    private let root: URL
    private let bindPort: UInt16
    private let artRoot: URL?
    private let presentationRoot: URL?
    private let stickerRoot: URL?
    private let postHandler: (@Sendable (String, Data) -> (String, Data)?)?
    private let asyncPostHandler: (@Sendable (String, Data) async -> (String, Data)?)?
    private let asyncGetHandler: (@Sendable (String, String?) async -> (String, String, Data)?)?
    let token = UUID().uuidString
    static let port:UInt16=49157

    var activePort: UInt16 { updateState { $0.activePort } }
    var pageURL: URL { URL(string: "http://127.0.0.1:\(activePort)/\(token)/index.html")! }
    var isListening: Bool { updateState { $0.running && $0.hasListener } }
    func diagnosticsSnapshot() -> [String: Any] {
        let snap = updateState { (listening: $0.running && $0.hasListener, attempt: $0.restartAttempt, port: $0.activePort) }
        return ["isListening": snap.listening, "restartAttempt": snap.attempt, "port": Int(snap.port)]
    }

    init(root: URL, port: UInt16 = ChatModuleServer.port, artRoot: URL? = nil,
         presentationRoot: URL? = nil, stickerRoot: URL? = nil,
         postHandler: (@Sendable (String, Data) -> (String, Data)?)? = nil,
         asyncPostHandler: (@Sendable (String, Data) async -> (String, Data)?)? = nil,
         asyncGetHandler: (@Sendable (String, String?) async -> (String, String, Data)?)? = nil) {
        self.root = root.resolvingSymlinksInPath().standardizedFileURL
        self.bindPort = port
        self.state.activePort = port
        self.artRoot = artRoot?.resolvingSymlinksInPath().standardizedFileURL
        self.presentationRoot = presentationRoot?.resolvingSymlinksInPath().standardizedFileURL
        self.stickerRoot = stickerRoot?.resolvingSymlinksInPath().standardizedFileURL
        self.postHandler = postHandler
        self.asyncPostHandler = asyncPostHandler
        self.asyncGetHandler = asyncGetHandler
    }

    deinit {
        activeStartAttempt?.finish(.failure(CancellationError()))
        restartWork?.cancel()
        listener?.stateUpdateHandler = nil
        listener?.cancel()
        clients.values.forEach { $0.cancel() }
    }
    private func updateState<T>(_ body: (inout RuntimeState) -> T) -> T {
        stateLock.lock()
        defer { stateLock.unlock() }
        return body(&state)
    }
    private func listeningStatus() -> (listening: Bool, stopped: Bool) {
        updateState { ($0.running && $0.hasListener, $0.stoppedExplicitly) }
    }
    private func setListening(_ value: Bool, ticket: UInt64, resolvedPort: UInt16? = nil) {
        updateState { s in
            guard s.generation == ticket else { return }
            s.running = value
            s.hasListener = value
            if let resolvedPort, resolvedPort > 0 { s.activePort = resolvedPort }
            if value { s.restartAttempt = 0 }
        }
    }
    private func teardownNetworkLocked(includeClients: Bool) {
        let attempt = activeStartAttempt
        activeStartAttempt = nil
        attempt?.finish(.failure(CancellationError()))
        restartWork?.cancel()
        restartWork = nil
        listener?.stateUpdateHandler = nil
        listener?.cancel()
        listener = nil
        if includeClients {
            clients.values.forEach { $0.cancel() }
            clients.removeAll()
            buffers.removeAll()
            largeBodyIDs.removeAll()
        }
    }

    func start(useEphemeralPort: Bool = false) async throws {
        let ticket = updateState { s -> UInt64 in
            s.generation &+= 1
            s.stoppedExplicitly = false
            s.running = false
            s.hasListener = false
            return s.generation
        }
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
            queue.async { [weak self] in
                guard let self, self.updateState({ $0.generation }) == ticket else {
                    continuation.resume(throwing: CancellationError())
                    return
                }
                self.teardownNetworkLocked(includeClients: true)
                do {
                    let parameters = NWParameters(tls: nil, tcp: NWProtocolTCP.Options())
                    parameters.allowLocalEndpointReuse = true
                    guard let targetPort = useEphemeralPort ? NWEndpoint.Port.any : NWEndpoint.Port(rawValue: self.bindPort) else {
                        continuation.resume(throwing: CompanionError.message("本地静态服务端口无效。"))
                        return
                    }
                    parameters.requiredLocalEndpoint = .hostPort(host: "127.0.0.1", port: targetPort)
                    let listener = try NWListener(using: parameters)
                    self.listener = listener
                    let attempt = StartAttempt(continuation: continuation) { [weak self] in
                        self?.activeStartAttempt = nil
                    }
                    self.activeStartAttempt = attempt
                    let timeout = DispatchWorkItem { [weak self, weak listener, attempt] in
                        if let self, self.listener === listener {
                            self.listener?.stateUpdateHandler = nil
                            self.listener?.cancel()
                            self.listener = nil
                            self.setListening(false, ticket: ticket)
                        }
                        attempt.finish(.failure(CompanionError.message("本地静态服务启动超时，请重试。")))
                    }
                    attempt.setTimeout(timeout)
                    self.queue.asyncAfter(deadline: .now() + 5, execute: timeout)
                    listener.stateUpdateHandler = { [weak self, weak listener, attempt] state in
                        guard let self else {
                            attempt.finish(.failure(CancellationError()))
                            return
                        }
                        let isCurrent = (self.listener === listener) && (self.updateState { $0.generation } == ticket)
                        switch state {
                        case .ready where isCurrent:
                            self.setListening(true, ticket: ticket, resolvedPort: listener?.port?.rawValue)
                            attempt.finish(.success(()))
                        case .ready:
                            listener?.stateUpdateHandler = nil
                            listener?.cancel()
                            attempt.finish(.failure(CancellationError()))
                        case .failed(let error), .waiting(let error):
                            listener?.stateUpdateHandler = nil
                            listener?.cancel()
                            if isCurrent {
                                self.listener = nil
                                self.setListening(false, ticket: ticket)
                            }
                            if !attempt.finish(.failure(error)), isCurrent {
                                self.scheduleRestartLocked()
                            }
                        case .cancelled:
                            if isCurrent {
                                self.listener = nil
                                self.setListening(false, ticket: ticket)
                            }
                            attempt.finish(.failure(CancellationError()))
                        default:
                            break
                        }
                    }
                    listener.newConnectionHandler = { [weak self] connection in self?.accept(connection) }
                    listener.start(queue: self.queue)
                } catch {
                    continuation.resume(throwing: error)
                }
            }
        }
    }

    private func scheduleRestartLocked() {
        guard restartWork == nil else { return }
        let attempt: Int? = updateState { s in
            guard !s.stoppedExplicitly, s.restartAttempt < 5 else { return nil }
            s.restartAttempt += 1
            return s.restartAttempt
        }
        guard let attempt else { return }
        let item = DispatchWorkItem { [weak self] in
            guard let self else { return }
            self.restartWork = nil
            let status = self.listeningStatus()
            guard !status.stopped, !status.listening else { return }
            Task.detached(priority: .utility) { [weak self] in _ = await self?.ensureRunning() }
        }
        restartWork = item
        queue.asyncAfter(deadline: .now() + min(2.0, 0.25 * Double(attempt)), execute: item)
    }

    @discardableResult
    func ensureRunning() async -> Bool {
        let initial = listeningStatus()
        if initial.listening { return true }
        if initial.stopped { return false }
        let task = updateState { s -> Task<Bool, Never> in
            if let existing = s.activeStartTask { return existing }
            let created = Task.detached(priority: .userInitiated) { [weak self] in
                defer { self?.updateState { $0.activeStartTask = nil } }
                guard let self else { return false }
                for attempt in 0..<2 {
                    let cur = self.listeningStatus()
                    if cur.listening { return true }
                    if cur.stopped { return false }
                    do {
                        try await self.start()
                        return true
                    } catch {
                        if attempt == 0 { try? await Task.sleep(nanoseconds: 180_000_000) }
                    }
                }
                return self.isListening
            }
            s.activeStartTask = created
            return created
        }
        return await task.value
    }

    @discardableResult
    func forceRestart() async -> Bool {
        let prev = updateState { s -> Task<Bool, Never>? in
            let existing = s.activeStartTask
            s.activeStartTask = nil
            return existing
        }
        prev?.cancel()
        if (try? await start(useEphemeralPort: false)) != nil {
            return true
        }
        return (try? await start(useEphemeralPort: true)) != nil
    }

    func simulateListenerDropForTesting() {
        updateState { s in
            s.generation &+= 1
            s.running = false
            s.hasListener = false
        }
        queue.async { [weak self] in self?.teardownNetworkLocked(includeClients: true) }
    }
    func stop() {
        updateState { s in
            s.generation &+= 1
            s.stoppedExplicitly = true
            s.running = false
            s.hasListener = false
        }
        queue.async { [weak self] in self?.teardownNetworkLocked(includeClients: true) }
    }
    private func accept(_ client:NWConnection) {
        guard clients.count < 32 else { client.cancel(); return }
        let id=UUID();clients[id]=client;client.start(queue:queue)
        buffers[id] = Data()
        queue.asyncAfter(deadline:.now()+45){[weak self] in if self?.clients[id] != nil{self?.close(client,id)}}
        read(client, id: id)
    }
    private func maxBodyBytes(forHeader headText: String) -> Int {
        let req = (headText.components(separatedBy: "\r\n").first ?? "").split(separator: " ")
        let path = req.count == 3 ? String(req[1]).components(separatedBy: "?").first?.removingPercentEncoding : nil
        if path == "/\(token)/api/assistant-kb/import" { return 32 * 1024 * 1024 }
        if path?.hasPrefix("/\(token)/api/assistant-kb/") == true { return 8 * 1024 * 1024 }
        if path?.hasPrefix("/\(token)/api/chat-store/") == true { return 16 * 1024 * 1024 }
        if path?.hasPrefix("/\(token)/api/memory/") == true { return 4 * 1024 * 1024 }
        return path?.hasPrefix("/\(token)/api/tools/") == true ? 8 * 1024 * 1024 : 524_288
    }
    private func read(_ client: NWConnection, id: UUID) {
        client.receive(minimumIncompleteLength: 1, maximumLength: 262_144) { [weak self] data, _, complete, error in
            guard let self, error == nil, var buffer = self.buffers.removeValue(forKey: id) else {
                self?.close(client, id)
                return
            }
            if let data { buffer.append(data) }
            if let sep = buffer.range(of: Data("\r\n\r\n".utf8)) {
                let headData = buffer.subdata(in: 0..<min(sep.lowerBound, 16_385))
                let headText = String(decoding: headData, as: UTF8.self)
                let maxBody = self.maxBodyBytes(forHeader: headText)
                guard case .success(let contentLength) = ChatModuleServerHttpGuard.parseAndValidateContentLength(headText: headText) else {
                    self.sendResponse(Self.formatHTTP(status: "400 Bad Request", mime: "application/json; charset=utf-8", body: Data(#"{"ok":false,"error":"invalid headers"}"#.utf8)), to: client, id: id)
                    return
                }
                let bodyBytes = buffer.count - sep.upperBound
                if sep.lowerBound > 16_384 || contentLength < 0 || (contentLength <= maxBody && (bodyBytes > maxBody || (bodyBytes < contentLength && complete))) {
                    self.close(client, id)
                } else if contentLength > maxBody {
                    let resp = Self.formatHTTP(status: "413 Payload Too Large", mime: "application/json; charset=utf-8", body: Data(#"{"ok":false,"error":"request body exceeds limit"}"#.utf8))
                    self.sendResponse(resp, to: client, id: id)
                } else if contentLength > ChatModuleServerHttpGuard.largeBodyThresholdBytes, !self.largeBodyIDs.contains(id), self.largeBodyIDs.count >= ChatModuleServerHttpGuard.maxConcurrentLargeBodies {
                    self.sendResponse(Self.formatHTTP(status: "429 Too Many Requests", mime: "application/json; charset=utf-8", body: Data(#"{"ok":false,"error":"too many concurrent uploads"}"#.utf8)), to: client, id: id)
                } else if bodyBytes >= contentLength {
                    let reqBody = contentLength > 0 ? buffer.subdata(in: sep.upperBound..<(sep.upperBound + contentLength)) : Data()
                    self.dispatchRequest(client, id: id, header: headData, reqBody: reqBody)
                } else {
                    if contentLength > ChatModuleServerHttpGuard.largeBodyThresholdBytes { self.largeBodyIDs.insert(id) }
                    self.buffers[id] = buffer
                    self.read(client, id: id)
                }
            } else if buffer.count <= 16_384 && !complete {
                self.buffers[id] = buffer
                self.read(client, id: id)
            } else {
                self.close(client, id)
            }
        }
    }
    private func close(_ client: NWConnection, _ id: UUID) {
        client.cancel()
        clients.removeValue(forKey: id)
        buffers.removeValue(forKey: id)
        largeBodyIDs.remove(id)
    }

    private func sendResponse(_ response: Data, to client: NWConnection, id: UUID) {
        queue.async { [weak self] in
            guard let self, self.clients[id] != nil else { return }
            client.send(content: response, completion: .contentProcessed { [weak self] _ in self?.close(client, id) })
        }
    }
    private func dispatchRequest(_ client: NWConnection, id: UUID, header: Data, reqBody: Data) {
        let lines = String(decoding: header, as: UTF8.self).components(separatedBy: "\r\n")
        let request = (lines.first ?? "").split(separator: " ")
        let isHead = (request.first == "HEAD")
        let currentPort = activePort
        guard request.count == 3,
              ChatModuleServerHttpGuard.isValidLoopbackHost(lines: lines, expectedPort: currentPort),
              let path = String(request[1]).components(separatedBy: "?").first?.removingPercentEncoding else {
            sendResponse(Self.formatHTTP(isHead: isHead), to: client, id: id)
            return
        }
        let method = String(request[0])
        if ["GET", "HEAD"].contains(method), path == "/favicon.ico" {
            sendResponse(Self.formatHTTP(status: "204 No Content", mime: "image/x-icon", body: Data(), isHead: isHead), to: client, id: id)
            return
        }
        let relative: String
        if path.hasPrefix("/" + token + "/") {
            let rawRelative = String(path.dropFirst(token.count + 2))
            let isMediaSubpath = ["GET", "HEAD"].contains(method)
                && !rawRelative.contains("..")
                && !rawRelative.contains("\\")
                && rawRelative.hasSuffix("/api/tools/media-cache")
            relative = isMediaSubpath ? "api/tools/media-cache" : rawRelative
        } else {
            sendResponse(Self.formatHTTP(isHead: isHead), to: client, id: id)
            return
        }
        if ["GET", "HEAD"].contains(method), relative == "api/health" {
            sendResponse(Self.formatHTTP(status: "200 OK", mime: "application/json; charset=utf-8", body: Data(#"{"ok":true}"#.utf8), isHead: isHead), to: client, id: id)
            return
        }
        if method == "POST", let asyncHandler = asyncPostHandler {
            Task.detached(priority: .userInitiated) { [weak self] in
                guard let self else { return }
                self.sendResponse(Self.jsonOrNotFound(await asyncHandler(relative, reqBody)), to: client, id: id)
            }
            return
        }
        if method == "POST", let syncHandler = postHandler {
            ioQueue.async { [weak self] in
                guard let self else { return }
                self.sendResponse(Self.jsonOrNotFound(syncHandler(relative, reqBody)), to: client, id: id)
            }
            return
        }
        if ["GET", "HEAD"].contains(method), relative.hasPrefix("api/"), let asyncGet = asyncGetHandler {
            let queryString = String(request[1]).split(separator: "?", maxSplits: 1).dropFirst().first.map(String.init)
            Task.detached(priority: .userInitiated) { [weak self] in
                guard let self else { return }
                let resp: Data
                if let res = await asyncGet(relative, queryString) {
                    resp = Self.formatHTTP(status: res.0, mime: res.1, body: res.2, isHead: isHead)
                } else {
                    resp = Self.formatHTTP(isHead: isHead)
                }
                self.sendResponse(resp, to: client, id: id)
            }
            return
        }
        if ["GET", "HEAD"].contains(method), VoiceManifest.safePath(relative) {
            let rangeLine = lines.first(where: { $0.lowercased().hasPrefix("range:") })
            ioQueue.async { [weak self] in
                guard let self else { return }
                self.sendResponse(self.buildStaticFileResponse(relative: relative, rangeLine: rangeLine, isHead: isHead), to: client, id: id)
            }
            return
        }
        sendResponse(Self.formatHTTP(isHead: isHead), to: client, id: id)
    }

    private func buildStaticFileResponse(relative: String, rangeLine: String?, isHead: Bool) -> Data {
        let isPresentation=relative.hasPrefix("presentation-data/") && presentationRoot != nil
        let isSticker=relative.hasPrefix("qiban-stickers/") && stickerRoot != nil
        let isArt=relative.hasPrefix("art/") && artRoot != nil
        let base=isPresentation ? presentationRoot! : isSticker ? stickerRoot! : isArt ? artRoot! : root
        let name=isPresentation ? String(relative.dropFirst(18)) : isSticker ? String(relative.dropFirst(15)) : isArt ? String(relative.dropFirst(4)) : relative
        let ext=URL(fileURLWithPath:name).pathExtension.lowercased()
        let subRootAllowed:Bool
        if isPresentation { subRootAllowed = ChatModuleServerHttpGuard.isPresentationExtensionAllowed(ext) }
        else if isSticker { subRootAllowed = ["png","jpg","jpeg","webp","gif"].contains(ext) }
        else if isArt { subRootAllowed = ["png","jpg","jpeg","webp","gif","mp3","m4a","wav","json"].contains(ext) }
        else { subRootAllowed = true }
        var status = "404 Not Found", body = Data("Not found".utf8), mime = "text/plain; charset=utf-8"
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
        var rangeHeader = ""
        if status == "200 OK", let range = rangeLine {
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
        return Self.formatHTTP(status: status, mime: mime, body: body, rangeHeader: rangeHeader, isHead: isHead)
    }

    private static func jsonOrNotFound(_ res: (String, Data)?) -> Data {
        guard let res else { return formatHTTP() }
        return formatHTTP(status: res.0, mime: "application/json; charset=utf-8", body: res.1)
    }
    private static func formatHTTP(
        status: String = "404 Not Found",
        mime: String = "text/plain; charset=utf-8",
        body: Data = Data("Not found".utf8),
        rangeHeader: String = "",
        isHead: Bool = false
    ) -> Data {
        let csp="default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' data: blob: https:; connect-src 'self' data: blob:; worker-src 'self' blob:; object-src 'none'; frame-src 'none'; base-uri 'self'"
        var response=Data("HTTP/1.1 \(status)\r\nContent-Type: \(mime)\r\nContent-Length: \(body.count)\r\nAccept-Ranges: bytes\r\n\(rangeHeader)Connection: close\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nContent-Security-Policy: \(csp)\r\n\r\n".utf8)
        if !isHead { response.append(body) }
        return response
    }
    private static func mime(_ ext:String)->String {
        ["html":"text/html; charset=utf-8","js":"text/javascript; charset=utf-8","mjs":"text/javascript; charset=utf-8","css":"text/css; charset=utf-8","json":"application/json; charset=utf-8","svg":"image/svg+xml","png":"image/png","jpg":"image/jpeg","jpeg":"image/jpeg","webp":"image/webp","gif":"image/gif","ico":"image/x-icon","mp3":"audio/mpeg","m4a":"audio/mp4","wav":"audio/wav","txt":"text/plain; charset=utf-8","md":"text/plain; charset=utf-8","woff2":"font/woff2","pdf":"application/pdf" ][ext.lowercased()] ?? "application/octet-stream"
    }
}
