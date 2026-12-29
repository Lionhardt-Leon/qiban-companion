import SwiftUI
import WebKit

@MainActor struct ChatModuleView: View {
    @EnvironmentObject private var callManager: VoiceCallManager
    @ObservedObject private var controller: ChatModuleController
    @Environment(\.scenePhase) private var scenePhase
    @AppStorage("uiThemeMode") private var uiThemeMode = "obsidian"
    @AppStorage(QibanThemeTokens.accentDefaultsKey) private var uiAccentId = "champagne"
    @AppStorage(QibanThemeTokens.customAccentDefaultsKey) private var uiCustomAccentHex = ""
    @StateObject private var portraits = PortraitStage(deferInitialLoad: true)
    private let disposeOnDisappear: Bool
    let isVisible: Bool

    init(controller: ChatModuleController, isVisible: Bool = true, disposeOnDisappear: Bool = false) {
        self._controller = ObservedObject(wrappedValue: controller)
        self.isVisible = isVisible
        self.disposeOnDisappear = disposeOnDisappear
    }

    init(store: LocalStore, speech: CompanionSpeech, appearance: String = "", onClose: @escaping () -> Void) {
        let controller = ChatModuleController(store: store, speech: speech, appearance: appearance)
        controller.onClose = onClose
        self._controller = ObservedObject(wrappedValue: controller)
        self.isVisible = true
        self.disposeOnDisappear = true
    }

    var body: some View {
        let palette = QibanThemeTokens.palette(for: uiThemeMode, accentId: uiAccentId, customHex: uiCustomAccentHex)
        ZStack {
            palette.canvas.ignoresSafeArea()
            if controller.ready, let view = controller.webView {
                ChatWebSurface(view: view, canvasColor: palette.uiCanvas)
                    .transaction { $0.animation = nil }
                    .ignoresSafeArea(.container, edges: .top)
            } else {
                landing(palette: palette)
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if !controller.status.isEmpty || controller.recoveryStalled || controller.error != nil {
                VStack(spacing: 0) {
                    if controller.recoveryStalled {
                        VStack(spacing: 8) {
                            Text(controller.status.isEmpty ? "本地通讯恢复超时，请点击重连。" : controller.status)
                                .font(.footnote)
                                .foregroundStyle(.secondary)
                            HStack(spacing: 16) {
                                Button("返回陪伴") { controller.close() }
                                Button("立即重连") { controller.manualReconnect() }
                                    .buttonStyle(.borderedProminent)
                            }
                        }
                        .padding(12)
                        .frame(maxWidth: .infinity)
                        .background(palette.surface)
                    } else if !controller.status.isEmpty {
                        ProgressView(controller.status).font(.caption).padding(10)
                    }
                    if let error = controller.error {
                        VStack(spacing: 8) {
                            Text(error).font(.footnote).foregroundStyle(.red)
                            HStack(spacing: 16) {
                                Button("返回陪伴") { controller.close() }
                                Button("立即重连") {
                                    controller.error = nil
                                    if controller.webView != nil { controller.manualReconnect() } else { controller.reopen() }
                                }
                                if controller.canRecoverState { Button("导出恢复副本") { controller.exportRecoveryCopy() } }
                            }
                        }.padding(12).frame(maxWidth: .infinity).background(palette.surface)
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(palette.canvas.ignoresSafeArea())
        .preferredColorScheme(palette.colorScheme)
        .tint(palette.accent)
        .task {
            controller.onOpenCallTheme = { callManager.showingThemeSheet = true }
            controller.onStartCall = { mode, cardID, characterName, conversationID, _, animations in
                callManager.start(
                    mode: mode,
                    store: controller.store,
                    speech: controller.speech,
                    cardID: cardID,
                    characterName: characterName,
                    conversationID: conversationID,
                    actionsProvider: animations.isEmpty ? nil : { animations },
                    onChatTurn: { userID, userText, assistantID, assistantText, spokenChinese, spokenJapanese, expressionId in
                        guard !conversationID.isEmpty else { return }
                        controller.emitCallTurn(
                            conversationID: conversationID,
                            userID: userID,
                            userText: userText,
                            assistantID: assistantID,
                            assistantText: assistantText,
                            spokenChinese: spokenChinese,
                            spokenJapanese: spokenJapanese,
                            expressionId: expressionId
                        )
                    }
                )
            }
            if isVisible { CompanionAssistantKit.shared.inChatModule = true }
            await controller.start()
        }
        .onChange(of: isVisible) { _, visible in
            CompanionAssistantKit.shared.inChatModule = visible
        }
        .onDisappear {
            CompanionAssistantKit.shared.inChatModule = false
            if disposeOnDisappear { controller.dispose() }
        }
        .onChange(of: scenePhase) { _, phase in
            guard isVisible else { return }
            callManager.handleScenePhase(phase)
            if phase == .background && callManager.active && callManager.mode == .fullPhone {
                controller.cancelRequests()
            } else if phase == .background {
                controller.suspend(true)
            } else if phase == .active {
                controller.suspend(false)
            }
        }
        .overlay {
            if isVisible {
                ZStack { VoiceCallOverlay(); AssistantApprovalOverlay() }
            }
        }
        .sheet(item: $controller.pane, onDismiss: { if controller.ready { controller.refresh() } }) { pane in
            Group {
                switch pane {
                case .portrait: PortraitImportView(stage: portraits).onAppear { portraits.refreshAsync() }.safeAreaInset(edge: .top) { HStack { Spacer(); Button("完成") { controller.pane = nil }.padding() } }
                case .api: SettingsView(onClose: { controller.pane = nil })
                case .speech: SpeechSettingsView().safeAreaInset(edge: .top) { HStack { Spacer(); Button("完成") { controller.pane = nil }.padding() } }
                case .persona: PersonaView(modelKey: "native", modelName: "即时通讯", actions: [], onClose: { controller.pane = nil }, initialCardID: controller.selectedCardID, applyToModel: false)
                }
            }.preferredColorScheme(palette.colorScheme).tint(palette.accent)
        }
        .sheet(item: $controller.exportFile, onDismiss: { controller.finishExport(saved: false) }) { file in
            ChatExportPicker(url: file.url) { controller.finishExport(saved: $0) }
        }
    }

    private func landing(palette: QibanThemePalette) -> some View {
        VStack(spacing: 16) {
            HStack {
                Button { controller.close() } label: { Label("返回陪伴", systemImage: "chevron.left") }
                    .padding(.horizontal, 16).padding(.vertical, 10)
                Spacer()
            }
            Spacer()
            Image(systemName: "bubble.left.and.bubble.right.fill").font(.system(size: 48)).foregroundStyle(palette.accent)
            Text("正在启动本地通讯").font(.title3.bold())
            Text("内置极简通讯前端已随 App 就绪，自动衔接现有人设、聊天记录、媒体库与密钥保险箱。")
                .font(.footnote).foregroundStyle(.secondary).multilineTextAlignment(.center).padding(.horizontal, 32)
            Spacer()
        }.frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

private struct ChatWebSurface: UIViewRepresentable {
    let view: WKWebView
    let canvasColor: UIColor

    func makeUIView(context: Context) -> NonAnimatedWebViewContainer {
        let container = NonAnimatedWebViewContainer(webView: view, backgroundColor: canvasColor, opaque: true)
        container.updateBackground(canvasColor, opaque: true)
        return container
    }

    func updateUIView(_ uiView: NonAnimatedWebViewContainer, context: Context) {
        uiView.isOpaque = true
        uiView.attach(view)
        uiView.updateBackground(canvasColor, opaque: true)
    }
}

private struct ChatExportPicker: UIViewControllerRepresentable {
    let url: URL
    let finished: (Bool) -> Void
    func makeCoordinator() -> Coordinator { Coordinator(finished) }
    func makeUIViewController(context: Context) -> UIDocumentPickerViewController {
        let picker = UIDocumentPickerViewController(forExporting: [url], asCopy: true)
        picker.delegate = context.coordinator
        return picker
    }
    func updateUIViewController(_ uiViewController: UIDocumentPickerViewController, context: Context) {}
    final class Coordinator: NSObject, UIDocumentPickerDelegate {
        let finished: (Bool) -> Void
        init(_ finished: @escaping (Bool) -> Void) { self.finished = finished }
        func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) { finished(!urls.isEmpty) }
        func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) { finished(false) }
    }
}
