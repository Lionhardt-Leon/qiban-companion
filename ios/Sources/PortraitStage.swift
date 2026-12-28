import SwiftUI
import WebKit

@MainActor final class PortraitStage: NSObject, ObservableObject, WKScriptMessageHandler, WKNavigationDelegate {
    let library: PortraitLibrary
    @Published var models:[PortraitSelection]=[]
    @Published var selectedID=UserDefaults.standard.string(forKey:"portraitSelection") ?? ""
    @Published var ready=false
    @Published var error:String?
    @Published var activeAction:String?
    @Published var blankTapCount=0
    private(set) var interactionRevision=0
    private var view:WKWebView?
    private var hostReady = false
    private var loadRequest: (selectionID: String, token: String)?
    private var paused=true
    private var rafSleepTask: Task<Void, Never>?
    private let recovery = WebContentRecoveryController()
    private var lastThermal = StageThermalLevel.nominal.rawValue
    private var lastMaxFPS = 30
    var isMounted: Bool { view != nil }
    var isPaused: Bool { paused }
    var recoveryState: WebContentRecoveryState { recovery.state }
    func samplePerformance() async -> [String: Any]? {
        guard let view, hostReady else { return nil }
        return (try? await view.evaluateJavaScript("window.QibanPortrait?.performance ? window.QibanPortrait.performance() : null")) as? [String: Any]
    }
    var selected:PortraitSelection? {models.first{$0.id==selectedID} ?? models.first}
    var name:String {selected?.name ?? "官方 2D 角色"}
    var modelKey:String {"portrait:"+(selected?.id ?? "none")}
    var actions:[String] {ready ? (selected?.model["animations"] as? [String] ?? []) : []}
    var bodyState:BodyState {BodyState(lastResult:"当前为官方剧情 2D 动态立绘，只支持素材已有的表情和动画。不能执行 3D 肢体、服饰切换或离屏动作。")}
    private static var cachedModelsByPath: [String: [PortraitSelection]] = [:]
    private var refreshGeneration: UInt64 = 0
    private var refreshTask: Task<Void, Never>?

    override convenience init() { self.init(deferInitialLoad: false) }
    init(deferInitialLoad: Bool, library: PortraitLibrary = PortraitLibrary()) {
        self.library = library
        super.init()
        models = Self.cachedModelsByPath[library.directory.path] ?? []
        if !models.contains(where: { $0.id == selectedID }) { selectedID = models.first?.id ?? "" }
        if !deferInitialLoad { refreshAsync() }
    }
    func refreshAsync() {
        _ = refreshCatalogAsync(reselectAfterLoad: false)
    }
    @discardableResult
    func refreshCatalogAsync(reselectAfterLoad: Bool = false) -> Task<Void, Never> {
        refreshGeneration &+= 1
        let generation = refreshGeneration
        refreshTask?.cancel()
        let lib = self.library
        let task = Task { @MainActor [weak self] in
            do {
                let list = try await StageFileIO.loadPortraitSelections(library: lib)
                guard let self, self.refreshGeneration == generation, !Task.isCancelled else { return }
                Self.cachedModelsByPath[lib.directory.path] = list
                self.models = list
                if !list.contains(where: { $0.id == self.selectedID }) { self.selectedID = list.first?.id ?? "" }
                self.error = nil
                if reselectAfterLoad {
                    if let selected = self.selected { self.select(selected.id) }
                    else { self.resetLoad() }
                } else if self.view != nil, self.hostReady, self.loadRequest == nil {
                    self.load()
                }
            } catch is CancellationError {
                return
            } catch {
                guard let self, self.refreshGeneration == generation else { return }
                self.error = error.localizedDescription
            }
        }
        refreshTask = task
        return task
    }
    func makeView() -> WKWebView {
        if let view = view { return view }
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(PortraitScheme(library: library), forURLScheme: "companion-portrait")
        config.userContentController.add(WeakScriptMessageProxy(self), name: "qibanStage")
        let view = WKWebView(frame: .zero, configuration: config)
        view.navigationDelegate = self
        view.isOpaque = false
        view.backgroundColor = .clear
        view.scrollView.isScrollEnabled = false
        view.scrollView.contentInsetAdjustmentBehavior = .never
        self.view = view
        hostReady = false
        recovery.reset()
        view.load(URLRequest(url: URL(string: "companion-portrait://local/index.html")!))
        return view
    }

    func teardown() {
        rafSleepTask?.cancel()
        rafSleepTask = nil
        paused = true
        recovery.reset()
        guard let activeView = view else {
            hostReady = false
            resetLoad()
            return
        }
        detach(activeView)
    }

    func detach(_ targetView: WKWebView) {
        let isCurrent = (view === targetView)
        if isCurrent {
            rafSleepTask?.cancel()
            rafSleepTask = nil
            paused = true
            recovery.reset()
            view = nil
            hostReady = false
            resetLoad()
        }
        guard isCurrent || targetView.navigationDelegate != nil else { return }
        targetView.evaluateJavaScript(
            "window.QibanPortrait?.receive({type:'pause',value:true});window.QibanPortrait?.receive({type:'dispose'});",
            completionHandler: nil
        )
        targetView.stopLoading()
        targetView.navigationDelegate = nil
        targetView.configuration.userContentController.removeScriptMessageHandler(forName: "qibanStage")
    }

    func applyThermalBudget(thermal: String, maxFPS: Int) {
        lastThermal = thermal
        lastMaxFPS = max(15, min(30, maxFPS))
        guard hostReady, let view else { return }
        let safeThermal = thermal.replacingOccurrences(of: "'", with: "")
        let js = "if(window.QibanPortrait){if(window.QibanPortrait.player){window.QibanPortrait.player.maxFPS=\(lastMaxFPS);}window.QibanPortrait.thermal='\(safeThermal)';}"
        view.evaluateJavaScript(js, completionHandler: nil)
    }

    func select(_ id: String) {
        guard models.contains(where: { $0.id == id }) else { return }
        selectedID = id
        UserDefaults.standard.set(id, forKey: "portraitSelection")
        interactionRevision += 1
        resetLoad()
        error = nil
        recovery.reset()
        if let activeView = view, !hostReady {
            activeView.reload()
            return
        }
        load()
    }

    func reloadAfterImport() {
        _ = refreshCatalogAsync(reselectAfterLoad: true)
    }

    private func resetLoad() {
        loadRequest = nil
        ready = false
        activeAction = nil
    }

    private func load() {
        guard hostReady, let view else { return }
        guard let model = selected else { resetLoad(); return }
        guard loadRequest?.selectionID != model.id else { return }
        let token = UUID().uuidString
        loadRequest = (model.id, token)
        ready = false
        activeAction = nil
        error = nil
        var row = model.model
        row["base"] = nil
        let base = "companion-portrait://local/" + (model.model["base"] as? String ?? "")
        let message: [String: Any] = ["type":"load", "model":row, "base":base, "loadToken":token, "paused":paused]
        Task {
            guard view === self.view, loadRequest?.token == token else { return }
            do {
                _ = try await view.callAsyncJavaScript(
                    "await window.QibanPortrait.receive(message)", arguments:["message":message], in:nil, contentWorld:.page
                )
            } catch {
                guard view === self.view, loadRequest?.token == token else { return }
                resetLoad()
                self.error = error.localizedDescription
            }
        }
    }

    private func send(_ message: [String: Any]) {
        guard let view = view else { return }
        let token = loadRequest?.token
        Task {
            guard view === self.view, token == loadRequest?.token else { return }
            do {
                _ = try await view.callAsyncJavaScript("await window.QibanPortrait?.receive(message)",arguments:["message":message],in:nil,contentWorld:.page)
            } catch {
                guard view === self.view, token == loadRequest?.token else { return }
                self.error = error.localizedDescription
            }
        }
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let view, message.webView === view, message.frameInfo.isMainFrame,
              message.frameInfo.request.url?.scheme == "companion-portrait",
              message.frameInfo.request.url?.host == "local",
              let body = message.body as? [String: Any] else { return }
        switch body["type"] as? String {
        case "hostReady":
            resetLoad()
            hostReady = true
            applyThermalBudget(thermal: lastThermal, maxFPS: lastMaxFPS)
            load()
        case "ready":
            guard let request = loadRequest, request.selectionID == selected?.id,
                  body["id"] as? String == request.selectionID,
                  body["loadToken"] as? String == request.token else { return }
            ready = true
            error = nil
            recovery.markReady()
            send(["type":"pause","value":paused])
        case "blankTap":
            if !paused { blankTapCount += 1 }
        default: break
        }
    }

    private func triggerRecovery(terminated: Bool) {
        recovery.recover(
            terminated: terminated,
            isForegroundVisible: !paused,
            onReload: { [weak self] _, _ in
                guard let self, !self.paused, let activeView = self.view else { return }
                self.hostReady = false
                self.resetLoad()
                self.error = nil
                activeView.reload()
            },
            onExhausted: { [weak self] _ in
                self?.error = "2D 立绘渲染连续中断，请关闭其他高内存应用后重新载入。"
            }
        )
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        guard view === webView else { return }
        CoreDiagnostics.shared.recordWebViewTerminated("portrait")
        hostReady = false
        resetLoad()
        triggerRecovery(terminated: true)
    }
    func play(_ name:String){guard actions.contains(name) else{return};interactionRevision+=1;activeAction=name;send(["type":"expression","name":name,"once":true])}
    static let emotionIntents:[SpeechEmotion:[String]] = [
        .neutral:["idle"],.happy:["happy","greet"],.shy:["shy"],
        .angry:["angry"],.sad:["sad","troubled"],.tease:["wink","proud","happy"]
    ]
    static func resolveEmotionExpression(_ emotion:SpeechEmotion,available:[String])->String? {
        guard let intents=emotionIntents[emotion] else{return nil}
        let parsed=available.compactMap{id in DialogueMotion.portraitActionInfo(id).map{(id,$0)}}
        for intent in intents {
            if let hit=parsed.first(where:{$0.1.intent==intent && !$0.1.isStand}) ?? parsed.first(where:{$0.1.intent==intent}) {return hit.0}
        }
        return nil
    }
    func applyEmotion(_ emotion:SpeechEmotion) {
        guard ready else{return}
        if emotion == .neutral {send(["type":"mood","value":"neutral"]);return}
        guard let expr=Self.resolveEmotionExpression(emotion,available:actions) else{return}
        play(expr)
    }
    func stop(){interactionRevision+=1;activeAction=nil;send(["type":"mood","value":"neutral"])}
    func setSpeechLevel(_ value:Float){if ready{send(["type":"speechLevel","value":value])}}
    func pause(){
        guard !paused else { return }
        paused = true
        recovery.markHidden()
        if view != nil && hostReady {
            send(["type":"pause","value":true])
            rafSleepTask?.cancel()
            rafSleepTask = Task { @MainActor [weak self] in
                guard let self else { return }
                let before = (await self.samplePerformance())?["frames"] as? Int
                try? await Task.sleep(nanoseconds: 500_000_000)
                guard !Task.isCancelled, self.paused else { return }
                let after = (await self.samplePerformance())?["frames"] as? Int
                let delta = (before != nil && after != nil) ? (after! - before!) : nil
                CoreDiagnostics.shared.recordRafSleepCheck(CoreRafSleepCheck(surface: "portrait", verified: delta != nil, paused: true, windowMs: 500, framesBefore: before, framesAfter: after, frameDelta: delta, asleep: delta.map { $0 == 0 }, checkedAt: CoreDiagnostics.isoTimestamp()))
            }
        }
    }
    func resume() {
        rafSleepTask?.cancel()
        rafSleepTask = nil
        paused = false
        if recovery.needsReloadOnForeground {
            triggerRecovery(terminated: false)
            return
        }
        if view != nil {
            load()
            send(["type": "pause", "value": false])
        }
    }
    func portrait() async throws -> CameraFrame {
        guard let view, let request = loadRequest, ready, request.selectionID == selected?.id else {
            throw CompanionError.message("2D 角色还未就绪。")
        }
        let image = try await view.takeSnapshot(configuration: nil)
        guard ready, view === self.view, request.token == loadRequest?.token,
              request.selectionID == selected?.id else {
            throw CompanionError.message("2D 角色已切换，请重新截图。")
        }
        guard let bytes = image.jpegData(compressionQuality: 0.85) else {
            throw CompanionError.message("2D 画面生成失败。")
        }
        return try CameraFrame(jpeg: bytes, source: .selfPortrait)
    }
}
struct PortraitCharacterView: UIViewRepresentable {
    let stage: PortraitStage

    final class Coordinator {
        weak var stage: PortraitStage?
    }

    func makeCoordinator() -> Coordinator {
        Coordinator()
    }

    func makeUIView(context: Context) -> NonAnimatedWebViewContainer {
        context.coordinator.stage = stage
        return NonAnimatedWebViewContainer(webView: stage.makeView(), backgroundColor: .clear)
    }

    func updateUIView(_ container: NonAnimatedWebViewContainer, context: Context) {
        context.coordinator.stage = stage
    }

    static func dismantleUIView(_ container: NonAnimatedWebViewContainer, coordinator: Coordinator) {
        let view = container.webView
        if let stage = coordinator.stage {
            stage.detach(view)
        } else {
            view.evaluateJavaScript(
                "window.QibanPortrait?.receive({type:'pause',value:true});window.QibanPortrait?.receive({type:'dispose'});",
                completionHandler: nil
            )
            view.stopLoading()
            view.navigationDelegate = nil
            view.configuration.userContentController.removeScriptMessageHandler(forName: "qibanStage")
        }
    }
}

@MainActor struct PortraitImportView:View {
    @ObservedObject var stage:PortraitStage
    var onSelect:((PortraitSelection)->Bool)?
    @State private var importing=false
    @State private var busy=false
    @State private var error:String?
    var body:some View {
        ScrollView{VStack(alignment:.leading,spacing:18){Text("官方 2D 动态立绘").font(.title.bold());Text("使用本地剧情骨骼、表情和动作。导入 .qstage 素材包后，可在主页和通讯的面对面对话中使用。").foregroundStyle(.secondary)
            Button("导入 2D 素材包"){importing=true}.buttonStyle(.borderedProminent).disabled(busy)
            if busy{ProgressView("正在校验本地素材…")};if let error=error{Text(error).foregroundStyle(.red)}
            ForEach(stage.models){model in Button{if onSelect?(model) ?? true {stage.select(model.id)}}label:{HStack{Image(systemName:"person.crop.rectangle");Text(model.name);Spacer();if stage.selectedID==model.id{Image(systemName:"checkmark.circle.fill")}}.padding(15).frame(maxWidth:.infinity).background(.white.opacity(0.07),in:RoundedRectangle(cornerRadius:14))}}
            Text("2D 模式支持原作已有的表情演出，3D 互动模型仍可在设置中切回。GAL 配音沿用 App 中／日配音与 TTS。").font(.footnote).foregroundStyle(.secondary)
        }.padding(22)}
        .sheet(isPresented: $importing) {
            CharacterDocumentPicker { result in
                importing = false
                do {
                    if let url = try result.get() {
                        busy = true
                        Task { @MainActor in
                            do {
                                let library = stage.library
                                try await Task.detached(priority: .userInitiated) {
                                    try library.install(url)
                                }.value
                                await stage.refreshCatalogAsync(reselectAfterLoad: true).value
                                error = nil
                            } catch {
                                self.error = error.localizedDescription
                            }
                            busy = false
                        }
                    }
                } catch {
                    self.error = error.localizedDescription
                }
            }
        }
    }
}
