import Network
import SwiftUI
import WebKit

@MainActor final class CardGameController:NSObject,ObservableObject,WKScriptMessageHandlerWithReply,WKNavigationDelegate {
    static let port:UInt16=49158
    @Published var error:String?
    @Published var ready=false
    @Published var importing=false
    @Published var importingBusy=false
    @Published var importProgress:Double=0
    @Published var notice:String?
    @Published var returnRequested=false
    private(set) var webView:WKWebView?
    private var server:ChatModuleServer?
    private let library=CardGameLibrary()
    private let store:LocalStore
    private var lifecycle=UUID()
    private var networkTasks:[UUID:Task<Void,Never>]=[:]
    private var suspended=false
    private var closing=false
    private var closed=false
    private var contentProcessTerminated=false
    private var closeTask: Task<Void, Never>?
    private let redirects=CardGameNoRedirect()
    private let discovery=PhoneCardRoomBrowser()
    private var joinedRoute:(id:String,token:String,endpoint:NWEndpoint)?
    private static var idleBeforeHosting:Bool?
    static func restoreIdleTimer() {
        if let previous = idleBeforeHosting {
            UIApplication.shared.isIdleTimerDisabled = previous
            idleBeforeHosting = nil
        }
    }
    private var importTicket=UUID()
    init(store:LocalStore){self.store=store;super.init()}
    func start() async {
        guard !Task.isCancelled, webView == nil, server == nil else { return }
        let ticket = lifecycle
        closed = false
        closing = false
        contentProcessTerminated = false
        returnRequested = false
        do {
            guard let root = Bundle.main.url(forResource: "tycoon", withExtension: nil) else {
                throw CompanionError.message("本版缺少牌桌程序。")
            }
            guard FileManager.default.fileExists(atPath: root.appendingPathComponent("index.html").path) else {
                throw CompanionError.message("牌桌首页没有正确打包，请安装完整更新包。")
            }
            let server = ChatModuleServer(root: root, port: Self.port, artRoot: library.artRoot)
            self.server = server
            do {
                try await server.start()
            } catch {
                try Task.checkCancellation()
                guard lifecycle == ticket else {
                    server.stop()
                    return
                }
                try? await Task.sleep(nanoseconds: 180_000_000)
                try Task.checkCancellation()
                guard lifecycle == ticket else {
                    server.stop()
                    return
                }
                try await server.start()
            }
            try Task.checkCancellation()
            guard lifecycle == ticket else {
                server.stop()
                return
            }
            let (html, response) = try await URLSession.shared.data(from: server.pageURL)
            try Task.checkCancellation()
            guard lifecycle == ticket else {
                server.stop()
                return
            }
            guard (response as? HTTPURLResponse)?.statusCode == 200,
                  String(decoding: html, as: UTF8.self).contains("app.mjs") else {
                throw CompanionError.message("本机牌桌页面载入失败，可点“重新打开”。")
            }
            let content = WKUserContentController()
            content.addScriptMessageHandler(WeakScriptMessageReplyProxy(self), contentWorld: .page, name: "qibanGame")
            let config = WKWebViewConfiguration()
            config.userContentController = content
            config.websiteDataStore = .default()
            config.mediaTypesRequiringUserActionForPlayback = []
            let view = WKWebView(frame: .zero, configuration: config)
            view.navigationDelegate=self
            view.isOpaque = false
            view.backgroundColor = .black
            webView = view
            view.load(URLRequest(url: server.pageURL))
            objectWillChange.send()
        } catch {
            guard lifecycle == ticket else { return }
            server?.stop()
            server = nil
            if !Task.isCancelled { self.error = error.localizedDescription }
        }
    }

    func dispose() {
        lifecycle = UUID()
        importTicket = UUID()
        closeTask?.cancel()
        closeTask = nil
        joinedRoute = nil
        discovery.stop()
        networkTasks.values.forEach { $0.cancel() }
        networkTasks.removeAll()
        if let view = webView {
            view.configuration.userContentController.removeScriptMessageHandler(forName: "qibanGame", contentWorld: .page)
            view.stopLoading()
            view.navigationDelegate = nil
            view.uiDelegate = nil
        }
        webView = nil
        server?.stop()
        server = nil
        ready = false
        contentProcessTerminated = false
        returnRequested = false
        closing = false
    }

    func retry() {
        closed = false
        dispose()
        error = nil
        let ticket = lifecycle
        Task {
            guard lifecycle == ticket else { return }
            await start()
        }
    }

    func close(_ finished: @MainActor @escaping () -> Void) {
        guard !closing, !closed else { return }
        closing = true
        let view = webView
        let shouldFlush = view != nil && ready && !contentProcessTerminated && !returnRequested
        closeTask = Task { @MainActor [weak self] in
            if shouldFlush, let view {
                await WebViewAsyncTimeout.run(seconds: 1.2) {
                    _ = try? await view.callAsyncJavaScript(
                        "if(window.QibanCards) await window.QibanCards.flush();",
                        arguments: [:],
                        in: nil,
                        contentWorld: .page
                    )
                }
            }
            guard let self else {
                finished()
                return
            }
            guard !self.closed else {
                self.closing = false
                return
            }
            self.closed = true
            self.closeTask = nil
            self.dispose()
            finished()
        }
    }

    func suspend(_ flag: Bool) {
        suspended = flag
        if flag {
            networkTasks.values.forEach { $0.cancel() }
            networkTasks.removeAll()
        }
        guard !contentProcessTerminated else { return }
        webView?.evaluateJavaScript(flag ? "window.QibanCards?.suspend()" : "window.QibanCards?.resume()", completionHandler: nil)
    }
    func install(_ url:URL){
        guard !importingBusy else{return};importingBusy=true;importProgress=0;notice=nil;error=nil
        let ticket=UUID();importTicket=ticket
        Task {defer{importingBusy=false};do{let library=self.library;let result=try await Task.detached{try library.install(url){done,total in Task{@MainActor [weak self] in guard let self=self,self.importingBusy,self.importTicket==ticket else{return};self.importProgress=Double(done)/Double(max(1,total))}}}.value
                guard importTicket==ticket else{return}
                importProgress=1;notice="已导入「\(result.title)」：\(result.characters) 个角色，\(result.images) 张图片。"
                if let view=webView{_ = try? await view.callAsyncJavaScript("if(window.QibanCards) await window.QibanCards.reloadArt();",arguments:[:],in:nil,contentWorld:.page)}
            }
            catch{if importTicket==ticket {self.error=error.localizedDescription}}}
    }
    func userContentController(_ userContentController:WKUserContentController,didReceive message:WKScriptMessage,replyHandler:@escaping(Any?,String?)->Void){
        guard message.frameInfo.isMainFrame,let url=message.frameInfo.request.url,let server=server,url.host=="127.0.0.1",url.port==Int(Self.port),url.path.hasPrefix("/"+server.token+"/"),
              let body=message.body as? [String:Any],let command=body["command"] as? String else{replyHandler(nil,"牌桌仅接受本地主页面请求。");return}
        let ticket=lifecycle,id=UUID()
        let task=Task {defer{networkTasks.removeValue(forKey:id)}
            do{let value=try await execute(command,body:body);guard lifecycle==ticket else{replyHandler(nil,"牌桌已关闭。");return};replyHandler(value,nil)}
            catch{replyHandler(nil,error.localizedDescription)}}
        if ["request","nearbyRequest","hostRequest"].contains(command){networkTasks[id]=task}
    }
    private func execute(_ command:String,body:[String:Any]) async throws -> Any {
        switch command {
        case "ready":ready=true;return ["ok":true]
        case "bootstrap":
            let personas=store.archive.settings.personas
            let names=Array(Set(([personas?.userName ?? ""]+(personas?.cards.map(\.userName) ?? [])).filter{!$0.isEmpty})).sorted()
            return ["state":try library.state() as Any? ?? NSNull(),"characters":try library.catalog(),"themes":try library.themeCatalog(),"personas":names.map{["name":$0]},"phoneHosting":true,"hostInfo":await PhoneCardRoomServer.shared.info()]
        case "catalog":return ["characters":try library.catalog(),"themes":try library.themeCatalog()]
        case "persist":guard let text=body["value"] as? String else{throw CompanionError.message("缺少牌桌存档。")};try library.persist(text);return ["ok":true]
        case "importArt":importing=true;return ["ok":true]
        case "returnToCompanion":returnRequested=true;return ["ok":true]
        case "hostRoom":
            guard !suspended,let input=body["input"] as? [String:Any],let source=Bundle.main.url(forResource:"tycoon",withExtension:nil)?.appendingPathComponent("native-runtime.js") else{throw CompanionError.message("本机牌桌暂时不可用。")}
            let result=try await PhoneCardRoomServer.shared.start(source:source,input:input)
            if Self.idleBeforeHosting==nil{Self.idleBeforeHosting=UIApplication.shared.isIdleTimerDisabled};UIApplication.shared.isIdleTimerDisabled=true
            return result
        case "phoneInfo":return await PhoneCardRoomServer.shared.info()
        case "stopPhoneHost":
            await PhoneCardRoomServer.shared.stop();if let previous=Self.idleBeforeHosting{UIApplication.shared.isIdleTimerDisabled=previous;Self.idleBeforeHosting=nil};return ["stopped":true]
        case "hostRequest":
            guard !suspended,let input=body["body"] as? [String:Any] else{throw CompanionError.message("本机房间请求无效。")}
            return try await PhoneCardRoomServer.shared.request(input)
        case "discoverRooms":
            discovery.start{[weak self] rows,message in Task{@MainActor in
                guard let self=self,let view=self.webView else{return}
                _ = try? await view.callAsyncJavaScript("window.QibanCards?.nearbyChanged(rooms,message);",arguments:["rooms":rows,"message":message as Any? ?? NSNull()],in:nil,contentWorld:.page)
            }};return ["searching":true]
        case "stopDiscovery":discovery.stop();return ["stopped":true]
        case "nearbyRequest":
            guard !suspended,networkTasks.count<=4,let id=body["id"] as? String,id.count<=80,let input=body["body"] as? [String:Any] else{throw CompanionError.message("附近房间请求无效。")}
            let bytes=try JSONSerialization.data(withJSONObject:input);guard bytes.count<=1_700_000 else{throw CompanionError.message("联机图片过大。")}
            let op=input["op"] as? String, token=input["token"] as? String
            let endpoint:NWEndpoint
            if op != "join", let route=joinedRoute, route.id==id, route.token==token {
                endpoint=route.endpoint
            } else {endpoint=try await discovery.endpoint(id)}
            try Task.checkCancellation()
            let result=try await PhoneCardRoomRequest().run(endpoint:endpoint,body:bytes)
            try Task.checkCancellation()
            if op=="join", result["state"] != nil, let joined=result["token"] as? String, !joined.isEmpty {
                joinedRoute=(id,joined,endpoint)
            } else if op=="leave", result["left"] as? Bool == true, joinedRoute?.id==id, joinedRoute?.token==token {
                joinedRoute=nil
            }
            return result
        case "copyText":guard let text=body["text"] as? String,text.count<=4096 else{throw CompanionError.message("复制内容过长。")};UIPasteboard.general.string=text;return ["copied":true]
        case "request":
            guard !suspended,networkTasks.count<=4,let address=body["url"] as? String,address.utf8.count<=2048,let url=URL(string:address),
                  ["http","https"].contains(url.scheme?.lowercased() ?? ""),let host=url.host,!host.isEmpty,!LoopbackHostGuard.isBlocked(host),url.user==nil,url.password==nil,url.query==nil,url.fragment==nil,url.path.hasSuffix("/api"),
                  let key=body["key"] as? String,key.count<=4096,!key.contains("\r"),!key.contains("\n"),let object=body["body"] as? [String:Any] else{throw CompanionError.message("房间服务地址或请求无效。")}
            let bytes=try JSONSerialization.data(withJSONObject:object);guard bytes.count<=1_700_000 else{throw CompanionError.message("联机图片或请求过大。")}
            var request=URLRequest(url:url);request.httpMethod="POST";request.httpBody=bytes;request.timeoutInterval=12
            request.setValue("application/json",forHTTPHeaderField:"Content-Type");request.setValue(key,forHTTPHeaderField:"X-Qiban-Server-Key")
            let config=URLSessionConfiguration.ephemeral;config.urlCache=nil;config.httpCookieStorage=nil;config.timeoutIntervalForRequest=12;config.timeoutIntervalForResource=15
            let session=URLSession(configuration:config,delegate:redirects,delegateQueue:nil);defer{session.invalidateAndCancel()}
            let (data, http) = try await ServiceClient.boundedResponse(
                request, session: session, limit: 8 * 1024 * 1024, label: "房间服务"
            )
            guard let result=(try? JSONSerialization.jsonObject(with:data)) as? [String:Any] else{throw CompanionError.message("地址没有返回牌桌服务的数据，请检查端口与路径。")}
            if !(200..<300).contains(http.statusCode){return ["error":result["error"] as? String ?? "服务返回 \(http.statusCode)"]}
            return result
        default:throw CompanionError.message("不支持的牌桌操作。")
        }
    }
    func webView(_ webView:WKWebView,decidePolicyFor navigationAction:WKNavigationAction,decisionHandler:@escaping(WKNavigationActionPolicy)->Void){
        guard let url=navigationAction.request.url,let server=server,url.host=="127.0.0.1",url.port==Int(Self.port),url.path.hasPrefix("/"+server.token+"/"),navigationAction.targetFrame?.isMainFrame==true else{decisionHandler(.cancel);return};decisionHandler(.allow)
    }
    func webView(_ webView:WKWebView,didFailProvisionalNavigation navigation:WKNavigation!,withError error:Error){if (error as NSError).code != NSURLErrorCancelled{self.error=error.localizedDescription}}
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        guard self.webView === webView else { return }
        CoreDiagnostics.shared.recordWebViewTerminated("game")
        ready = false
        contentProcessTerminated = true
        networkTasks.values.forEach { $0.cancel() }
        networkTasks.removeAll()
        self.error = "牌桌页面被系统回收，可点“重新打开”。"
    }
}
private final class CardGameNoRedirect:NSObject,URLSessionTaskDelegate,@unchecked Sendable {
    func urlSession(_ session:URLSession,task:URLSessionTask,willPerformHTTPRedirection response:HTTPURLResponse,newRequest request:URLRequest,completionHandler:@escaping(URLRequest?)->Void){completionHandler(nil)}
}
@MainActor struct CardGameView:View {
    @StateObject private var controller:CardGameController
    @Environment(\.scenePhase) private var scenePhase
    let onClose: @MainActor () -> Void
    init(store: LocalStore, onClose: @MainActor @escaping () -> Void) {
        _controller = StateObject(wrappedValue: CardGameController(store: store))
        self.onClose = onClose
    }
    var body:some View {
        ZStack(alignment:.bottom){
            if let view=controller.webView{CardGameSurface(view:view).ignoresSafeArea()}else{VStack(spacing:16){ProgressView("正在摆好原版牌桌…");if controller.error != nil{Button("重新打开"){controller.retry()}};Button("返回陪伴"){finish()}}.frame(maxWidth:.infinity,maxHeight:.infinity)}
            VStack(spacing:6){
                if controller.importingBusy{VStack{ProgressView(value:controller.importProgress);Text("正在校验并导入视听资源… \(Int(controller.importProgress*100))%").font(.caption)}.padding(12).background(.ultraThinMaterial)}
                if let notice=controller.notice{HStack{Text(notice).font(.caption);Button("知道了"){controller.notice=nil}}.padding(10).background(.ultraThinMaterial).foregroundStyle(.green).accessibilityIdentifier("cardArtImportSuccess")}
                if let error=controller.error{HStack{Text(error).font(.caption);Button("关闭提示"){controller.error=nil};Button("返回陪伴"){finish()}}.padding(10).background(.ultraThinMaterial).foregroundStyle(.red)}
            }.padding(.horizontal,24).padding(.bottom,12)
        }.background(.black).preferredColorScheme(.dark).tint(.white).statusBarHidden(true)
        .interactiveDismissDisabled()
        .task {
            GameOrientation.setGame(true)
            await controller.start()
        }
        .onDisappear {
            if !controller.importing && !controller.importingBusy {
                controller.dispose()
                Task { await PhoneCardRoomServer.shared.stop() }
                CardGameController.restoreIdleTimer()
                GameOrientation.setGame(false)
            }
        }
        .onChange(of: scenePhase) {
            controller.suspend($0 == .background)
        }
        .onChange(of:controller.returnRequested){if $0{finish()}}
        .sheet(isPresented:$controller.importing){CharacterDocumentPicker{result in controller.importing=false;do{if let url=try result.get(){controller.install(url)}}catch{controller.error=error.localizedDescription}}}
    }
    private func finish(){controller.close{GameOrientation.setGame(false);onClose()}}
}
private struct CardGameSurface:UIViewRepresentable {let view:WKWebView;func makeUIView(context:Context)->WKWebView{view};func updateUIView(_ uiView:WKWebView,context:Context){}}
