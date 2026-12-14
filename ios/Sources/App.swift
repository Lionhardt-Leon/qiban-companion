import SwiftUI
import UniformTypeIdentifiers

@main struct QibanCompanionApp: App {
    @UIApplicationDelegateAdaptor(CompanionAppDelegate.self) private var appDelegate
    @StateObject private var store = LocalStore()
    @StateObject private var speech = CompanionSpeech()
    @StateObject private var callManager = VoiceCallManager()
    init() {
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("--ui-enya-fixture") {
            let library = SnowbreakLibrary()
            try? FileManager.default.createDirectory(at:library.directory,withIntermediateDirectories:true)
            try? SnowbreakFixture.data.write(to:library.current,options:.atomic)
            UserDefaults.standard.set("snowbreak",forKey:"characterEngine")
        } else if ProcessInfo.processInfo.arguments.contains("--ui-character-import-fixture") {
            UserDefaults.standard.set("native",forKey:"characterEngine")
        }
        if ProcessInfo.processInfo.arguments.contains("--ui-dialogue-fixture") {
            let directory = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
                .appendingPathComponent("UITestDialogue", isDirectory: true)
            try? FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
            var archive = LocalArchive()
            archive.settings.endpoint = "https://example.invalid/v1"; archive.settings.model = "ui-fixture"
            try? JSONEncoder().encode(archive).write(to: directory.appendingPathComponent("archive-v1.json"), options: .atomic)
            _store = StateObject(wrappedValue: LocalStore(directory: directory, readKey: { "" },
                replyProvider: { _, _, history, _, actions in
                    try await Task.sleep(nanoseconds: 200_000_000)
                    let input=history.last?.content ?? ""
                    let command=BodyCommand.resolve(input)?.rawValue ?? "hello"
                    if input == "举起右手" {return try DialogueMotion.parse(#"{"reply":"我不想抬起来。","decision":"refuse","action":"raise_right_hand"}"#,actions:actions)}
                    let data=try JSONSerialization.data(withJSONObject:["reply":"欢迎回来。","decision":"accept","action":command])
                    return try DialogueMotion.parse(String(decoding:data,as:UTF8.self),actions:actions)
                }))
        }
        if ProcessInfo.processInfo.arguments.contains("--ui-character-import-fixture") {
            UserDefaults.standard.removeObject(forKey:"nativePresentation")
            let fixture = Data(#"{"characterPackageVersion":2,"name":"UI import triangle","parts":[{"mesh":{"name":"UI import triangle","vertices":[[0,0,0],[1,0,0],[0,1,0]],"trianglesBySubmesh":[[[0,1,2]]]},"materials":[{"name":"fixture"}]}],"textures":{},"backgrounds":{"Morning_BG":"iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR4nGPUiMpjYGBgYgADAAskAPQif5QoAAAAAElFTkSuQmCC"}}"#.utf8)
            var testData = fixture
            if var json = (try? JSONSerialization.jsonObject(with: fixture)) as? [String: Any],
               var parts = json["parts"] as? [[String: Any]] {
                let identity: [Float] = [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]
                let position: [Float] = [0.2, 0, 0]
                let bytes = position.withUnsafeBufferPointer { Data(buffer: $0) }.base64EncodedString()
                var rootMatrix = identity; rootMatrix[3] = 0.5; rootMatrix[7] = 0.42
                var bind = identity; bind[3] = -0.5; bind[7] = -0.42
                var nodes: [[String:Any]] = [["name":"Root_M","matrix":rootMatrix]]
                @discardableResult func bone(_ name:String,_ parent:Int,_ x:Float,_ y:Float,_ z:Float = 0) -> Int {
                    var m = identity; m[3] = x; m[7] = y; m[11] = z
                    nodes.append(["name":name,"parent":parent,"matrix":m]); return nodes.count-1
                }
                let chest = bone("Chest_M",0,0,0.25)
                bone("Head_M",chest,0,0.14)
                for side in ["L","R"] {
                    let sign:Float = side == "L" ? -1 : 1
                    let shoulder = bone("Shoulder_"+side,chest,sign*0.12,0.04)
                    let elbow = bone("Elbow_"+side,shoulder,sign*0.02,-0.15)
                    bone("Wrist_"+side,elbow,sign*0.01,-0.14,0.01)
                    let hip = bone("Hip_"+side,0,sign*0.06,-0.03)
                    let knee = bone("Knee_"+side,hip,0,-0.15,0.02)
                    bone("Ankle_"+side,knee,0,-0.15,-0.02)
                }
                parts[0]["skin"] = ["vertices": [[0,0,0],[1,0,0],[0,1,0]], "normals": Array(repeating: [0,0,1], count: 3),
                    "weights": Array(repeating: [1,0,0,0], count: 3), "indices": Array(repeating: [0,0,0,0], count: 3),
                    "joints": [0], "bindMatrices": [bind], "morphs": []]
                json["parts"] = parts; json["characterPackageVersion"] = 3
                json["motion"] = ["fps": 30, "frameCount": 601, "loop": true, "nodes": nodes, "tracks": []]
                json["actions"] = [["id": "hello", "name": "挥手打招呼", "fps": 30, "frameCount": 601,
                    "rotations": [], "positions": [["node": 0, "values": bytes]], "scales": [], "morphs": []]]
                testData = (try? JSONSerialization.data(withJSONObject: json)) ?? fixture
            }
            if let directory = try? LocalCharacterFiles.directory() {
                try? testData.write(to: directory.appendingPathComponent("UITest-Triangle.json"), options: .atomic)
            }
        }
        #endif
    }
    var body: some Scene {
        WindowGroup {
            RootView().environmentObject(store).environmentObject(speech).environmentObject(callManager)
                .alert("提示", isPresented: Binding(get: { store.error != nil }, set: { if !$0 { store.error = nil } })) {
                    Button("知道了") { store.error = nil }
                } message: { Text(store.error ?? "") }
                .task {
                    let snapshot = store.archive
                    await Task.detached(priority: .utility) { UnifiedMemoryIndex.shared.ensureBuilt(archive: snapshot) }.value
                    CompanionAssistantKit.shared.deliverDueToHome(store: store)
                }
                .onReceive(NotificationCenter.default.publisher(for: UIApplication.didEnterBackgroundNotification)) { _ in
                    CompanionAssistantKit.shared.handleEnterBackground(store: store)
                }
                .onReceive(NotificationCenter.default.publisher(for: UIApplication.didBecomeActiveNotification)) { _ in
                    CompanionAssistantKit.shared.deliverDueToHome(store: store)
                }
        }
    }
}

struct RootView: View {
    var body: some View {
        CompanionHome()
    }
}

struct ConversationView: View {
    var onClose: (() -> Void)? = nil
    @Environment(\.dismiss) private var dismiss
    @EnvironmentObject private var store: LocalStore
    @EnvironmentObject private var speech: CompanionSpeech
    @AppStorage("uiThemeMode") private var uiThemeMode = "obsidian"
    @AppStorage(QibanThemeTokens.accentDefaultsKey) private var uiAccentId = "champagne"
    @AppStorage(QibanThemeTokens.customAccentDefaultsKey) private var uiCustomAccentHex = ""
    @State private var draft = ""
    @State private var useSearch = false

    private var palette: QibanThemePalette {
        QibanThemeTokens.palette(for: uiThemeMode, accentId: uiAccentId, customHex: uiCustomAccentHex)
    }
    private var companionName: String {
        let n = store.currentCard?.name.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        return n.isEmpty ? "主页对话" : n
    }
    private func closeView() {
        if let onClose { onClose() } else { dismiss() }
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                ScrollViewReader { proxy in
                    ScrollView {
                        LazyVStack(alignment: .leading, spacing: 14) {
                            if store.archive.messages.isEmpty {
                                Text("在设置中连接你的 API，再聊聊今天的事。")
                                    .foregroundStyle(palette.secondaryText).padding(.vertical, 32)
                            }
                            ForEach(store.archive.messages) { message in
                                let isUser = message.role == "user"
                                VStack(alignment: .leading, spacing: 6) {
                                    Text(isUser ? "你" : companionName)
                                        .font(.caption.weight(.medium))
                                        .foregroundStyle(isUser ? palette.accent : palette.secondaryText)
                                    Text(message.displayContent)
                                        .foregroundStyle(palette.primaryText)
                                        .textSelection(.enabled)
                                    if let japanese = message.resolvedSpokenJapanese {
                                        Text(japanese).font(.caption).foregroundStyle(palette.secondaryText).textSelection(.enabled)
                                    }
                                    CitationLinks(sources: message.sources ?? [])
                                    if message.role == "assistant" {
                                        Button {
                                            speech.speak(message, preferences: store.archive.settings.speech ?? SpeechPreferences(), remote: store.archive.settings.services?.tts)
                                        } label: {
                                            Label("朗读", systemImage: "speaker.wave.2")
                                        }
                                        .font(.caption)
                                        .foregroundStyle(palette.accent)
                                    }
                                }
                                .padding(13)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .background(isUser ? palette.accent.opacity(palette.isLight ? 0.12 : 0.18) : palette.surface)
                                .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(palette.borderHairline))
                                .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                                .id(message.id)
                            }
                            if store.busy { ProgressView("正在回复…").tint(palette.accent) }
                        }.padding()
                    }
                    .background(palette.canvas)
                    .onChange(of: store.archive.messages.count) { _ in
                        if let last = store.archive.messages.last { proxy.scrollTo(last.id, anchor: .bottom) }
                    }
                }
                if store.busy {
                    Button("停止回复") { store.cancel() }.foregroundStyle(palette.accent).padding(8)
                } else if store.archive.messages.last?.role == "user" {
                    Button("重新请求回复") { store.retry() }.foregroundStyle(palette.accent).padding(8)
                }
                if store.archive.settings.services?.search.enabled == true { SearchToggle(enabled: $useSearch).padding(.horizontal) }
                HStack(alignment: .bottom, spacing: 10) {
                    TextField("想说点什么…", text: $draft, axis: .vertical)
                        .lineLimit(1...5)
                        .foregroundStyle(palette.primaryText)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 9)
                        .background(palette.surface, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(palette.borderHairline))
                    Button {
                        let before = store.archive.messages.count
                        store.send(draft, search: useSearch && store.archive.settings.services?.search.enabled == true)
                        if store.archive.messages.count > before { draft = "" }
                    } label: {
                        Image(systemName: "arrow.up.circle.fill")
                            .font(.title)
                            .foregroundStyle(palette.accent)
                    }
                    .accessibilityLabel("发送")
                    .disabled(store.busy || !store.storageReady || draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
                .padding()
                .background(palette.canvas)
            }
            .background(palette.canvas)
            .navigationTitle(companionName)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button { closeView() } label: {
                        HStack(spacing: 4) {
                            Image(systemName: "chevron.left")
                            Text("完成")
                        }
                    }
                    .foregroundStyle(palette.accent)
                }
                ToolbarItem(placement: .topBarTrailing) {
                    RestartConversationButton()
                        .foregroundStyle(palette.accent)
                }
            }
        }
        .preferredColorScheme(palette.colorScheme)
        .tint(palette.accent)
    }
}

struct RestartConversationButton:View {
    @EnvironmentObject private var store:LocalStore
    @State private var confirming = false
    var onReset:() -> Void = {}
    var body:some View {
        Button {confirming = true} label:{Label("开启新对话",systemImage:"plus.bubble")}
            .accessibilityIdentifier("restartConversation")
            .confirmationDialog("开启一段新对话？",isPresented:$confirming,titleVisibility:.visible) {
                Button("新建并保留当前对话") {
                    do {try store.restartConversation();onReset()} catch {store.error = error.localizedDescription}
                }
                Button("取消",role:.cancel) {}
            } message:{Text("当前对话会保存在历史列表，随时可切换回来。新对话使用独立的消息、记忆与日记。")}
    }
}

struct MemoryView: View {
    @EnvironmentObject private var store: LocalStore
    @State private var text = ""
    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextEditor(text: $text).frame(minHeight: 220)
                    Button("保存记忆") {
                        do { try store.saveMemories(text) } catch { store.error = error.localizedDescription }
                    }.disabled(!store.storageReady)
                } header: { Text("希望她记住的事") } footer: {
                    Text("保存的记忆会随对话发送给你配置的 API。当前由你手动编辑，不会自动提取。人设按人设页限制完整发送，保存的记忆最多注入12000字；实际总上下文容量取决于所选模型和接口。")
                }
            }.navigationTitle("记忆")
                .onAppear { text = store.archive.memories }
        }
    }
}

struct DiaryView: View {
    @EnvironmentObject private var store: LocalStore
    @ObservedObject private var tracker = DailyInteractionTracker.shared
    @State private var draft = ""
    @State private var notice = ""

    private var activeCharacterName: String {
        store.currentCard?.name.isEmpty == false ? store.currentCard!.name : "伙伴"
    }

    var body: some View {
        NavigationStack {
            List {
                todaySummarySection
                Section("手动写下今天") {
                    TextEditor(text: $draft).frame(minHeight: 96)
                    Button("保存手动日记") {
                        do { try store.addDiary(draft); draft = ""; notice = "已保存手动日记。" }
                        catch { store.error = error.localizedDescription }
                    }.disabled(!store.storageReady || draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
                Section("本地日记（共 \(store.archive.diary.count) 篇）") {
                    if store.archive.diary.isEmpty {
                        Text("还没有日记，点击上方「立即用 AI 总结今日日记」或开启 24 小时自动记录。")
                            .font(.footnote).foregroundStyle(.secondary)
                    }
                    ForEach(store.archive.diary) { entry in
                        VStack(alignment: .leading, spacing: 8) {
                            Text(entry.createdAt, style: .date).font(.caption).foregroundStyle(.secondary)
                            Text(entry.text).textSelection(.enabled)
                        }.padding(.vertical, 6)
                    }
                    .onDelete { offsets in
                        do { try store.deleteDiary(at: offsets) }
                        catch { store.error = error.localizedDescription }
                    }
                }
            }
            .navigationTitle("日记")
            .onAppear { tracker.autoGenerateIfDue(store: store) }
        }
    }

    @ViewBuilder
    private var todaySummarySection: some View {
        let today = tracker.todayRecord(cardID: store.currentCard?.id, characterName: activeCharacterName)
        Section("今日与「\(activeCharacterName)」的互动统计") {
            VStack(alignment: .leading, spacing: 8) {
                HStack(spacing: 14) {
                    Label("通话 \(today.callMinutes) 分钟", systemImage: "phone.fill")
                        .font(.caption.bold())
                        .foregroundStyle(Color.indigo)
                    Label("触碰 \(today.touchCount) 次", systemImage: "hand.tap.fill")
                        .font(.caption.bold())
                        .foregroundStyle(Color.pink)
                    Label("对话 \(today.totalMessages) 轮", systemImage: "bubble.left.and.bubble.right.fill")
                        .font(.caption.bold())
                        .foregroundStyle(Color.mint)
                }
                Text(today.summaryLine)
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
            .padding(.vertical, 4)

            Toggle("每 24 小时自动生成互动日记", isOn: $tracker.autoDiaryEnabled)

            Button {
                notice = ""
                Task {
                    do {
                        _ = try await tracker.generateDiary(store: store)
                        notice = "已根据今日互动数据生成「\(activeCharacterName)」的日记。"
                    } catch {
                        store.error = error.localizedDescription
                    }
                }
            } label: {
                if tracker.generating {
                    HStack(spacing: 8) {
                        ProgressView()
                        Text("正在总结今日互动日记…")
                    }
                } else {
                    Label("立即用 AI 总结今日日记", systemImage: "sparkles")
                }
            }
            .disabled(tracker.generating || !store.storageReady)

            if !notice.isEmpty {
                Text(notice).font(.caption).foregroundStyle(Color.mint)
            }
        }
    }
}

struct BackupDocument: FileDocument {
    static var readableContentTypes: [UTType] { [.json] }
    var data: Data
    init(data: Data) { self.data = data }
    init(configuration: ReadConfiguration) throws { data = configuration.file.regularFileContents ?? Data() }
    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper { FileWrapper(regularFileWithContents: data) }
}

struct SettingsView: View {
    var onClose:(()->Void)? = nil
    @EnvironmentObject private var store: LocalStore
    @State private var settings = APISettings()
    @State private var key = ""
    @State private var keyReady = false
    @State private var exporting = false
    @State private var importing = false
    @State private var backup = BackupDocument(data: Data())
    @State private var pendingImport: Data?
    @State private var saved = false
    @AppStorage("uiThemeMode") private var uiThemeMode = "obsidian"
    @AppStorage(QibanThemeTokens.accentDefaultsKey) private var uiAccentId = "champagne"
    @AppStorage(QibanThemeTokens.customAccentDefaultsKey) private var uiCustomAccentHex = ""
    @State private var presets: [APIPreset] = APIPresetStore.cachedSnapshot()
    @State private var presetName = ""
    @State private var selectedPresetID: UUID? = nil
    @State private var presetNotice = ""
    @AppStorage(AppleHardwareBudget.modeDefaultsKey) private var performanceModeRaw = PerformanceMode.balanced.rawValue
    @State private var memoryFootprintMB: Double = 0
    @State private var memoryReleaseNotice = ""
    @ObservedObject private var assistant = CompanionAssistantKit.shared
    @State private var depth0Presets: [Depth0Preset] = Depth0Store.defaultPresets
    @AppStorage(Depth0Store.frequencyPenaltyKey) private var frequencyPenalty: Double = 0.0

    private var palette: QibanThemePalette {
        QibanThemeTokens.palette(for: uiThemeMode, accentId: uiAccentId, customHex: uiCustomAccentHex)
    }

    private var selectedPerformanceMode: PerformanceMode {
        PerformanceMode(rawValue: performanceModeRaw) ?? .balanced
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("性能与内存调度") {
                    Picker("运行模式", selection: $performanceModeRaw) {
                        ForEach(PerformanceMode.allCases) { mode in
                            Text(mode.shortTitle).tag(mode.rawValue)
                        }
                    }
                    .pickerStyle(.segmented)
                    .onChange(of: performanceModeRaw) { next in
                        let mode = PerformanceMode(rawValue: next) ?? .balanced
                        NotificationCenter.default.post(name: AppleHardwareBudget.modeChangedNotification, object: nil, userInfo: ["mode": mode.rawValue, "reloadOnTierChange": true])
                        memoryFootprintMB = AppleHardwareBudget.memoryFootprintMB
                        memoryReleaseNotice = "已切换至「\(mode.title)」，帧率与显存预算已即时生效。"
                    }
                    Text(selectedPerformanceMode.summary)
                        .font(.caption).foregroundStyle(.secondary)
                    HStack {
                        Text("主进程内存：\(String(format: "%.1f", memoryFootprintMB)) MB")
                        Spacer()
                        Text("热状态：\(AppleHardwareBudget.thermalLabel)")
                    }
                    .font(.caption.monospacedDigit()).foregroundStyle(.secondary)
                    Text("单角色/互动场景包上限已提升至 1 GB（采用原生内存映射流式按需解压，加载大场景不占满 JS 堆内存）。")
                        .font(.caption2).foregroundStyle(.secondary)
                    HStack(spacing: 12) {
                        Button("释放缓存") {
                            URLCache.shared.removeAllCachedResponses()
                            NotificationCenter.default.post(name: AppleHardwareBudget.releaseMemoryNotification, object: nil, userInfo: ["reload": false])
                            DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) {
                                memoryFootprintMB = AppleHardwareBudget.memoryFootprintMB
                                memoryReleaseNotice = "已清理网络、贴图索引与渲染临时缓存。"
                            }
                        }
                        Spacer()
                        Button("重建渲染释放显存") {
                            URLCache.shared.removeAllCachedResponses()
                            NotificationCenter.default.post(name: AppleHardwareBudget.releaseMemoryNotification, object: nil, userInfo: ["reload": true])
                            DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) {
                                memoryFootprintMB = AppleHardwareBudget.memoryFootprintMB
                                memoryReleaseNotice = "已重建 3D 渲染管线并释放历史显存占用。"
                            }
                        }
                    }
                    if !memoryReleaseNotice.isEmpty {
                        Text(memoryReleaseNotice).font(.caption).foregroundStyle(Color.mint)
                    }
                }
                Section {
                    NavigationLink { ServiceSettingsView() } label: {
                        Label("独立功能接口", systemImage: "network")
                    }.accessibilityIdentifier("independentServices")
                    Text("分别配置识图、联网搜索、TTS 和语音识别。未启用的功能沿用原设置。")
                        .font(.caption).foregroundStyle(.secondary)
                }
                apiPresetManagerSection
                mainAPISection
                Section {
                    Text("系统提示词、用户身份、AI 角色卡与身体能力，请在主页设置 → 人设与陪伴中管理。 ")
                        .font(.footnote).foregroundStyle(.secondary)
                }
                Section {
                    Button(saved ? "已保存" : "保存设置") {
                        do { try store.saveSettings(settings, key: key); saved = true }
                        catch { store.error = error.localizedDescription }
                    }.disabled(store.busy || !store.storageReady || !keyReady)
                }
                backupSection
                Section("主动陪伴与现实助手") {
                    Toggle("离场主动问候（12小时冷却）", isOn: $assistant.proactiveEnabled)
                    Toggle("通知隐私脱敏（仅显示收到新消息）", isOn: $assistant.privacyRedacted)
                    Text("退后台前短时预生成 1 条惦记消息，4~12 小时后送达并自动避开 0:00–8:00；日历与提醒写入均需你点击确认卡批准。")
                        .font(.caption).foregroundStyle(.secondary)
                }
                depth0SettingsSection
                Section {
                    Text("仅在发起对话时连接你配置的服务。最近最多 30 条消息及人设、记忆用于上下文；日记不会自动发送。没有官方登录或自动更新。")
                        .font(.footnote).foregroundStyle(.secondary)
                }
            }
            .navigationTitle("设置")
            .navigationBarTitleDisplayMode(.inline)
            .preferredColorScheme(palette.colorScheme)
            .tint(palette.accent)
            .toolbar { if let close = onClose { ToolbarItem(placement: .confirmationAction) { Button("完成", action: close).foregroundStyle(palette.accent) } } }
            .task {
                settings = store.archive.settings
                let loaded = await Task.detached(priority: .userInitiated) {
                    (APIPresetStore.load(), Depth0Store.loadPresets(), AppleHardwareBudget.memoryFootprintMB)
                }.value
                presets = loaded.0
                depth0Presets = loaded.1
                memoryFootprintMB = loaded.2
                if let match = presets.first(where: { $0.endpoint == settings.endpoint && $0.model == settings.model }) {
                    selectedPresetID = match.id
                    presetName = match.name
                }
                do { key = try await store.loadMainKeyAsync(); keyReady = true }
                catch { keyReady = false; store.error = error.localizedDescription }
            }
            .onChange(of: settings.endpoint) { _ in saved = false }
            .onChange(of: settings.model) { _ in saved = false }
            .onChange(of: key) { _ in saved = false }
            .onChange(of: settings.persona) { _ in saved = false }
            .onChange(of: settings.temperature) { _ in saved = false }
            .fileExporter(isPresented: $exporting, document: backup, contentType: .json, defaultFilename: "companion-backup") { result in
                backup = BackupDocument(data: Data())
                if case .failure(let error) = result { store.error = error.localizedDescription }
            }
            .fileImporter(isPresented: $importing, allowedContentTypes: [.json]) { result in
                do {
                    let url = try result.get()
                    let granted = url.startAccessingSecurityScopedResource()
                    defer { if granted { url.stopAccessingSecurityScopedResource() } }
                    if let size = try url.resourceValues(forKeys: [.fileSizeKey]).fileSize {
                        try LocalStore.checkBackupSize(size)
                    }
                    let file = try FileHandle(forReadingFrom: url)
                    defer { try? file.close() }
                    let data = try file.read(upToCount: LocalStore.backupByteLimit + 1) ?? Data()
                    try LocalStore.checkBackupSize(data.count)
                    pendingImport = data
                } catch { store.error = error.localizedDescription }
            }
            .confirmationDialog("恢复将替换当前聊天、记忆、日记和设置。接口地址改变时会清除旧密钥，需重新填写。", isPresented: Binding(
                get: { pendingImport != nil }, set: { if !$0 { pendingImport = nil } })) {
                Button("确认恢复", role: .destructive) {
                    guard let data = pendingImport else { return }
                    do {
                        try store.restore(data)
                        settings = store.archive.settings
                        key = try store.mainKey()
                        saved = false
                    }
                    catch { store.error = error.localizedDescription }
                    pendingImport = nil
                }
                Button("取消", role: .cancel) { pendingImport = nil }
            }
        }.frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    @ViewBuilder
    private var apiPresetManagerSection: some View {
        Section {
            if presets.isEmpty {
                Text("暂无已保存的 API 配置。可在下方填好地址、密钥和模型后点「存为新预设」，以后一键切换。")
                    .font(.caption).foregroundStyle(.secondary)
            } else {
                ForEach(presets) { preset in
                    HStack(spacing: 10) {
                        Button {
                            applyPreset(preset)
                        } label: {
                            HStack(spacing: 8) {
                                Image(systemName: (settings.endpoint == preset.endpoint && settings.model == preset.model) ? "checkmark.circle.fill" : "circle")
                                    .foregroundStyle((settings.endpoint == preset.endpoint && settings.model == preset.model) ? Color.mint : Color.secondary)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(preset.name).font(.subheadline.bold()).foregroundStyle(Color.primary)
                                    Text("\(preset.model) · \(URL(string: preset.endpoint)?.host ?? preset.endpoint)")
                                        .font(.caption2).foregroundStyle(.secondary).lineLimit(1)
                                }
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)

                        Button(role: .destructive) {
                            do {
                                presets = try APIPresetStore.delete(id: preset.id)
                                if selectedPresetID == preset.id { selectedPresetID = nil }
                                presetNotice = "已删除预设「\(preset.name)」。"
                            } catch {
                                store.error = error.localizedDescription
                            }
                        } label: {
                            Image(systemName: "trash").font(.caption)
                        }
                        .buttonStyle(.borderless)
                    }
                }
            }
            TextField("预设名称（如 DeepSeek 官方 / Gemini 中转）", text: $presetName)
                .textInputAutocapitalization(.never)
            HStack(spacing: 12) {
                Button("存为新预设") {
                    savePreset(updatingID: nil)
                }
                .buttonStyle(.borderedProminent)
                .disabled(settings.endpoint.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || settings.model.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)

                if let selectedID = selectedPresetID, presets.contains(where: { $0.id == selectedID }) {
                    Button("覆盖当前预设") {
                        savePreset(updatingID: selectedID)
                    }
                    .buttonStyle(.bordered)
                }
            }
            if !presetNotice.isEmpty {
                Text(presetNotice).font(.caption).foregroundStyle(Color.mint)
            }
        } header: {
            Text("API 配置管理器（一键切换）")
        } footer: {
            Text("每套预设的 API Key 独立加密保存在本机钥匙串，切换时自动填入并生效。")
        }
    }

    @ViewBuilder
    private var mainAPISection: some View {
        Section {
            TextField("HTTPS 接口地址", text: Binding(get: { settings.endpoint }, set: { address in
                if APIKeyStore.identity(address) != APIKeyStore.identity(settings.endpoint) { key = "" }
                settings.endpoint = address
            }))
            .keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
            SecureField("API Key（本地服务可留空）", text: $key)
                .textInputAutocapitalization(.never).autocorrectionDisabled()
            TextField("模型名称", text: $settings.model)
                .textInputAutocapitalization(.never).autocorrectionDisabled()
            Slider(value: $settings.temperature, in: 0...2, step: 0.05)
            Text("温度：\(settings.temperature, specifier: "%.2f")").font(.caption)
        } header: { Text("主对话 API") } footer: {
            Text("支持 OpenAI 兼容的 Chat Completions。填写完整接口路径或以 /v1 结尾的地址；当前仅支持 HTTPS。密钥保存在本机钥匙串，不包含在备份中。")
        }
    }

    @ViewBuilder
    private var backupSection: some View {
        Section {
            Button("导出本地备份") {
                do { backup = BackupDocument(data: try store.export()); exporting = true }
                catch { store.error = error.localizedDescription }
            }.disabled(!store.storageReady)
            Button("从备份恢复") { importing = true }.disabled(store.busy || !store.storageReady)
        } header: { Text("数据") } footer: {
            Text("备份包含聊天、记忆、日记、人设和接口地址，不含密钥。恢复前自动保留当前资料快照。备份文件为明文，请妥善保管。")
        }
    }

    @ViewBuilder
    private var depth0SettingsSection: some View {
        Section {
            Slider(value: $frequencyPenalty, in: 0...1, step: 0.05)
            Text("频率惩罚 (frequency_penalty)：\(frequencyPenalty, specifier: "%.2f")（建议 DeepSeek 0.25–0.45，0 为不传）")
                .font(.caption).foregroundStyle(.secondary)
            ForEach($depth0Presets) { $slot in
                VStack(alignment: .leading, spacing: 6) {
                    HStack {
                        Text("槽 \(slot.id)").font(.caption.bold()).foregroundStyle(.secondary)
                        TextField("槽位短名", text: $slot.name).textFieldStyle(.roundedBorder)
                        if !slot.content.isEmpty { Button("清空") { slot.content = "" }.font(.caption) }
                    }
                    TextEditor(text: $slot.content).frame(minHeight: 88, maxHeight: 160).font(.footnote)
                        .overlay(RoundedRectangle(cornerRadius: 8).stroke(.secondary.opacity(0.28)))
                }.padding(.vertical, 4)
            }
        } header: { Text("Depth 0 阅后即焚预设（3 槽）") } footer: {
            Text("仅保存在本机偏好设置，发包时临时追加到最后一条用户消息末尾，不写入历史与备份，不伤 KV-Cache；语音通话与后台任务自动跳过，不限字数。")
        }
        .onChange(of: depth0Presets) { _, next in Depth0Store.savePresets(next) }
    }

    private func applyPreset(_ preset: APIPreset) {
        do {
            let loadedKey = try APIPresetStore.readKey(id: preset.id)
            settings.endpoint = preset.endpoint
            settings.model = preset.model
            settings.temperature = preset.temperature
            key = loadedKey
            selectedPresetID = preset.id
            presetName = preset.name
            try store.saveSettings(settings, key: loadedKey)
            saved = true
            presetNotice = "已切换并启用「\(preset.name)」。"
        } catch {
            store.error = error.localizedDescription
        }
    }

    private func savePreset(updatingID: UUID?) {
        let fallbackName = settings.model.isEmpty ? (URL(string: settings.endpoint)?.host ?? "新接口") : settings.model
        let finalName = presetName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? fallbackName : presetName
        do {
            presets = try APIPresetStore.upsert(
                id: updatingID,
                name: finalName,
                endpoint: settings.endpoint,
                model: settings.model,
                temperature: settings.temperature,
                apiKey: key
            )
            if let match = presets.first(where: { $0.endpoint == settings.endpoint && $0.model == settings.model && $0.name == finalName.trimmingCharacters(in: .whitespacesAndNewlines) }) {
                selectedPresetID = match.id
            }
            presetName = finalName
            presetNotice = updatingID == nil ? "已保存 API 预设「\(finalName)」。" : "已更新 API 预设「\(finalName)」。"
        } catch {
            store.error = error.localizedDescription
        }
    }
}
