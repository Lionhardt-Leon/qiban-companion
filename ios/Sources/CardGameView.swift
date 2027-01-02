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
    private var isViewVisible=false
    private var pendingTeardownAfterImport=false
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
        suspended = false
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
            try await CardGameRemoteClient.startAndVerify(server: server) { [weak self] in
                self?.lifecycle == ticket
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

    func markViewVisible() {
        isViewVisible = true
        pendingTeardownAfterImport = false
    }
    func handleViewDisappear() {
        isViewVisible = false
        if importing {
            pendingTeardownAfterImport = true
        } else {
            teardownOnLeave()
        }
    }
    func handleImportSheetDismissed() {
        importing = false
        if pendingTeardownAfterImport && !isViewVisible {
            pendingTeardownAfterImport = false
            teardownOnLeave()
        }
    }
    func teardownOnLeave() {
        dispose()
        Task { await PhoneCardRoomServer.shared.stop() }
        Self.restoreIdleTimer()
        GameOrientation.setGame(false)
    }

    func suspend(_ flag: Bool) {
        guard suspended != flag else { return }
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
            return try await CardGameRemoteClient.bootstrapPayload(store: store, library: library)
        case "catalog":return ["characters":try library.catalog(),"themes":try library.themeCatalog()]
        case "persist":guard let text=body["value"] as? String else{throw CompanionError.message("缺少牌桌存档。")};try library.persist(text);return ["ok":true]
        case "importArt":importing=true;return ["ok":true]
        case "returnToCompanion":returnRequested=true;return ["ok":true]
        case "hostRoom":
            let ticket=lifecycle
            guard !suspended,let input=body["input"] as? [String:Any],let source=Bundle.main.url(forResource:"tycoon",withExtension:nil)?.appendingPathComponent("native-runtime.js") else{throw CompanionError.message("本机牌桌暂时不可用。")}
            let result=try await PhoneCardRoomServer.shared.start(source:source,input:input)
            guard lifecycle == ticket else {
                await PhoneCardRoomServer.shared.stop()
                throw CompanionError.message("牌桌已关闭。")
            }
            if Self.idleBeforeHosting==nil{Self.idleBeforeHosting=UIApplication.shared.isIdleTimerDisabled};UIApplication.shared.isIdleTimerDisabled=true
            return result
        case "phoneInfo":return await PhoneCardRoomServer.shared.info()
        case "stopPhoneHost":
            await PhoneCardRoomServer.shared.stop();if let previous=Self.idleBeforeHosting{UIApplication.shared.isIdleTimerDisabled=previous;Self.idleBeforeHosting=nil};return ["stopped":true]
        case "hostRequest":
            guard !suspended,let input=body["body"] as? [String:Any] else{throw CompanionError.message("本机房间请求无效。")}
            return try await PhoneCardRoomServer.shared.request(input)
        case "discoverRooms":
            let ticket=lifecycle
            discovery.start{[weak self] rows,message in Task{@MainActor in
                guard let self=self,self.lifecycle==ticket,let view=self.webView else{return}
                _ = try? await view.callAsyncJavaScript("window.QibanCards?.nearbyChanged(rooms,message);",arguments:["rooms":rows,"message":message as Any? ?? NSNull()],in:nil,contentWorld:.page)
            }};return ["searching":true]
        case "stopDiscovery":discovery.stop();return ["stopped":true]
        case "nearbyRequest":
            guard !suspended,networkTasks.count<=4,let id=body["id"] as? String,id.count<=80,let input=body["body"] as? [String:Any] else{throw CompanionError.message("附近房间请求无效。")}
            let bytes = try CardGameRemoteClient.encodePayload(input, limitMessage: "联机图片过大。")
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
            guard !suspended, networkTasks.count <= 4 else {
                throw CompanionError.message("房间服务地址或请求无效。")
            }
            return try await CardGameRemoteClient.post(body: body, redirects: redirects)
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
        webView.configuration.userContentController.removeScriptMessageHandler(forName: "qibanGame", contentWorld: .page)
        webView.stopLoading()
        webView.navigationDelegate = nil
        webView.uiDelegate = nil
        self.webView = nil
        self.error = "牌桌页面被系统回收，可点“重新打开”。"
    }
}
@MainActor struct CardGameView: View {
    @StateObject private var controller: CardGameController
    @Environment(\.scenePhase) private var scenePhase
    let onClose: @MainActor () -> Void
    init(store: LocalStore, onClose: @MainActor @escaping () -> Void) {
        _controller = StateObject(wrappedValue: CardGameController(store: store))
        self.onClose = onClose
    }
    var body: some View {
        ZStack(alignment: .bottom) {
            if let view = controller.webView {
                CardGameSurface(view: view).ignoresSafeArea()
            } else {
                CardGamePlaceholderView(
                    hasError: controller.error != nil,
                    onRetry: { controller.retry() },
                    onClose: { finish() }
                )
            }
            CardGameOverlayBar(controller: controller, onClose: { finish() })
        }
        .background(.black)
        .preferredColorScheme(.dark)
        .tint(.white)
        .statusBarHidden(true)
        .interactiveDismissDisabled()
        .onAppear { controller.markViewVisible() }
        .task {
            GameOrientation.setGame(true)
            await controller.start()
        }
        .onDisappear { controller.handleViewDisappear() }
        .onChange(of: scenePhase) { _, phase in
            if phase == .background { controller.suspend(true) }
            else if phase == .active { controller.suspend(false) }
        }
        .onChange(of: controller.returnRequested) {
            if $0 { finish() }
        }
        .sheet(
            isPresented: $controller.importing,
            onDismiss: { controller.handleImportSheetDismissed() }
        ) {
            CharacterDocumentPicker { result in
                controller.importing = false
                do {
                    if let url = try result.get() {
                        controller.install(url)
                    }
                } catch {
                    controller.error = error.localizedDescription
                }
            }
        }
    }
    private func finish() {
        controller.close {
            GameOrientation.setGame(false)
            onClose()
        }
    }
}
