import SwiftUI
import SceneKit

private enum HomeSheet: String, Identifiable {
    case settings, character, api, history, diary, memory, embodiment, snowbreak, persona, speech, messenger, games, sessions, portraits
    var id: String { rawValue }
}

struct CompanionHome: View {
    @EnvironmentObject private var store: LocalStore
    @EnvironmentObject private var speech:CompanionSpeech
    @EnvironmentObject private var callManager: VoiceCallManager
    @Environment(\.scenePhase) private var scenePhase
    @StateObject private var stage = CompanionStage()
    @StateObject private var snowbreak = SnowbreakStage()
    @StateObject private var portrait = PortraitStage(deferInitialLoad: true)
    @StateObject private var thermalMemoryGuard = StageThermalMemoryGuard()
    @StateObject private var senses = CompanionSenses()
    @StateObject private var camera = RearCamera()
    @StateObject private var ar = SnowbreakARController()
    @AppStorage("appOrientationMode") private var orientationModeRaw = AppOrientationMode.auto.rawValue
    @AppStorage("deskPetKeepAwake") private var deskPetKeepAwake = false
    @AppStorage("proportionMode") private var proportionMode = "normal"
    @AppStorage("deferredInteraction") private var deferredInteraction = true
    @AppStorage("uiThemeMode") private var uiThemeMode = "obsidian"
    @AppStorage(QibanThemeTokens.accentDefaultsKey) private var uiAccentId = "champagne"
    @AppStorage(QibanThemeTokens.customAccentDefaultsKey) private var uiCustomAccentHex = ""
    @State private var showLegacyDataCompat = false
    @State private var arPlacementMode = false
    @State private var arVisionAttach = false
    @State private var cleanDeskMode = false
    @State private var hudHidden = false
    @State private var captionExpanded = false
    @State private var showingStageSheet = false
    @State private var showingPartnerSheet = false
    @State private var showingRailEditor = false
    @State private var stageSheetPresented = false
    @State private var partnerSheetPresented = false
    @State private var cachedHasNativeCharacter = false
    @State private var hotChatController: ChatModuleController?
    @State private var chatVisible = false
    @State private var stageCompositingHidden = false
    @State private var deferredStageResumeTask: Task<Void, Never>?
    @State private var deferredStageHideTask: Task<Void, Never>?
    private var hudVisibility: HomeStageHudVisibility {
        HomeStageHudVisibility(
            chatVisible: chatVisible,
            cleanDeskMode: cleanDeskMode,
            hudHidden: hudHidden,
            arPlacing: isSnowbreak && ar.active && (!ar.placed || arPlacementMode),
            partnerSheetPresented: partnerSheetPresented,
            stageSheetPresented: stageSheetPresented,
            isStageSwitchingOrLoading: HomeStageHudVisibility.isStageLoading(
                engine: engine,
                portraitReady: portrait.ready,
                portraitHasModels: !portrait.models.isEmpty,
                portraitHasError: portrait.error != nil,
                snowbreakReady: snowbreak.ready,
                snowbreakHasError: snowbreak.error != nil,
                nativeLoading: stage.loading
            ),
            railEditorPresented: showingRailEditor
        )
    }
    private var activePalette: QibanThemePalette {
        QibanThemeTokens.palette(for: uiThemeMode, accentId: uiAccentId, customHex: uiCustomAccentHex)
    }
    private var stageHudPalette: QibanThemePalette {
        QibanThemeTokens.stageDarkPalette(accentId: uiAccentId, customHex: uiCustomAccentHex)
    }
    private var isHomeActive: Bool {
        HomeStageHudVisibility.isHomeActive(
            scenePhaseActive: scenePhase == .active,
            hasFullScreenSheet: sheet != nil,
            chatVisible: chatVisible,
            partnerSheetPresented: partnerSheetPresented,
            stageSheetPresented: stageSheetPresented,
            railEditorPresented: showingRailEditor
        )
    }
    @State private var lastNormalCharacterID: String?
    @State private var lastPinchScale: CGFloat = 1
    @State private var lastRotateAngle: Angle = .zero
    private var isHeimdallQ: Bool { snowbreak.characterID == "HeimdallQ" }
    private var hasHeimdallQPack: Bool { snowbreak.savedCharacters.contains("HeimdallQ") }
    private var isChibiActive: Bool { isHeimdallQ || proportionMode == "chibi" }
    private var orientationMode: AppOrientationMode { AppOrientationMode(rawValue: orientationModeRaw) ?? .auto }
    @State private var preparingSend = false
    @State private var photoPicker = false
    @State private var imageFilePicker = false
    @State private var attachedImage:CameraFrame?
    @State private var attachedThumbnail:UIImage?
    @State private var wasBackgrounded=false
    @State private var localVisionBusy=false
    @State private var localVisionResult=""
    @State private var showingLocalVision=false
    @State private var localVisionTicket=UUID()
    @State private var showingBodyState = false
    @AppStorage("selfAppearanceImagePolicy") private var selfAppearanceImagePolicy = "questions"
    @AppStorage("characterEngine") private var engine = "native"
    @State private var sheet: HomeSheet?
    @State private var draft = ""
    @State private var useSearch=false
    @State private var depth0Slot = Depth0Store.activeSlot()
    @State private var depth0Label = Depth0Store.activeLabel()
    @State private var depth0Notice = ""
    @State private var pendingMotionRevision: Int?
    @State private var waitingBodyAction:WaitingBodyAction?
    @State private var greetedModels=Set<String>()
    @State private var showingMood=false
    @State private var nativeEditing = false
    @State private var nativeRotating = false
    @State private var nativePresentation = ScenePresentation.load()
    @AppStorage("showSceneBackground") private var showBackground = true
    @AppStorage("sceneBackgroundName") private var backgroundName = "Morning_BG"
    @AppStorage("touchAI") private var touchAI = true
    @State private var pendingTouches=TouchReplyQueue()
    @State private var lastTouchSummary="尚无本轮触碰记录"
    @State private var lastTouchAt:TimeInterval=0
    private var recentTouchSummary:String {ProcessInfo.processInfo.systemUptime-lastTouchAt<=30 ? lastTouchSummary:"最近没有新的触碰"}
    @State private var touchTicket=UUID()
    @AppStorage("snowbreakVoice") private var snowbreakVoice = true
    private static let sourceActionLabels:[String:String] = ["snowbreak_home_jealous":"芬妮 · 吃醋","snowbreak_home_marry":"芬妮 · 婚礼互动","snowbreak_home_sigh":"芬妮 · 叹气","snowbreak_home_stage":"芬妮 · 主页展示","snowbreak_home_stand":"站立待机","snowbreak_home_login":"看板娘 · 登录招呼","snowbreak_home_invite":"看板娘 · 邀请","snowbreak_home_shy":"看板娘 · 害羞","snowbreak_home_check":"看板娘 · 检查","snowbreak_home_kiss":"看板娘 · 亲吻","snowbreak_show_02":"互动展示 02","snowbreak_show_03":"互动展示 03","snowbreak_show_04":"互动展示 04","snowbreak_show_05":"互动展示 05","snowbreak_sequence":"完整展示片段","snowbreak_idle_01":"互动待机变化 01","snowbreak_idle_02":"互动待机变化 02","snowbreak_head":"头部原作反应","snowbreak_left":"左手原作反应","snowbreak_right":"右手原作反应","enya_yuki_hello":"学习 Yuki · 挥手","enya_yuki_Yes":"学习 Yuki · 点头","enya_yuki_No":"学习 Yuki · 摇头","enya_yuki_Peace_hand":"学习 Yuki · 比 V","enya_yuki_dance_90bpm":"站立舞蹈 · 90 BPM","enya_yuki_dance_120bpm":"站立舞蹈 · 120 BPM","enya_yuki_f_vibe_dance_60_bpm_002":"站立舞蹈 · 60 BPM"]
    private func sourceActionLabel(_ id:String)->String {DialogueMotion.fennyScenes.first{$0.id == id}?.label ?? snowbreak.universalLabels[id] ?? snowbreak.sampleLabels[id] ?? Self.sourceActionLabels[id] ?? id}
    private var isSnowbreak:Bool { engine == "snowbreak" }
    private var isPortrait:Bool {engine == "portrait"}
    private var interactionModeLabel:String {["Fenny","Katya"].contains(snowbreak.characterID) ? "皮肤互动":"皮肤互动（坐姿）"}
    private var availableActions:[String] { isPortrait ? portrait.actions : isSnowbreak ? snowbreak.dialogueActions : stage.dialogueActions }
    private var modelEditing:Bool {isSnowbreak ? snowbreak.isEditing:nativeEditing}
    private var currentRevision:Int { isPortrait ? portrait.interactionRevision : isSnowbreak ? snowbreak.interactionRevision : stage.interactionRevision }
    private var activeAction:String? { isPortrait ? portrait.activeAction : isSnowbreak ? snowbreak.activeAction : stage.activeAction }
    private var modelKey:String {isPortrait ? portrait.modelKey : isSnowbreak ? snowbreak.modelKey:"native"}
    private var modelLabel:String {isPortrait ? portrait.name : isSnowbreak ? snowbreak.characterName:stage.name}
    private func companionContext(_ origin:String) -> CompanionContext {
        CompanionContext(modelKey:modelKey,modelName:modelLabel,
                         mode:isPortrait ? "2D剧情立绘面对面":isSnowbreak ? (ar.active ? "AR 现实投射模式（\(proportionMode == "chibi" ? "Q版大头身" : "1:1原比例") · \(snowbreak.companionMode == "standing" ? "看板娘" : "皮肤互动")）" : (snowbreak.companionMode == "standing" ? "看板娘站立":"皮肤互动场景（以身体实况为准）")):"本地角色展示",
                         activeAction:activeAction ?? "待机",origin:origin,bodyStatus:(modelEditing ? "手动编辑中，自动动作暂停；":"")+(isPortrait ? portrait.bodyState : isSnowbreak ? snowbreak.bodyState:stage.bodyState).summary+"；最近屏幕互动："+recentTouchSummary)
    }
    private func stopReading(){waitingBodyAction=nil;touchTicket=UUID();pendingTouches.removeAll();speech.stop();senses.resumeAfterPlayback()}
    private func stopAction() {waitingBodyAction=nil; if isPortrait {portrait.stop()} else if isSnowbreak { snowbreak.stop() } else { stage.stopAction() } }
    private func performMotion(_ event:DialogueActionEvent){if isPortrait{portrait.play(event.action)}else if isSnowbreak{snowbreak.play(event.action,withVoice:false,automatic:true)}else{stage.performDialogueAction(event.action,motion:event.motion)}}
    private func greetIfReady(){guard isSnowbreak,isHomeActive,!greetedModels.contains(modelKey),let action=CompanionBehavior.greeting(actions:availableActions,mode:snowbreak.companionMode) else{return};greetedModels.insert(modelKey);if isSnowbreak{snowbreak.play(action,withVoice:snowbreakVoice,automatic:true)}else{stage.performDialogueAction(action)}}
    private func pauseHomeRenderers() {
        clearTouches()
        if camera.enabled || camera.starting { camera.stop() }
        if ar.active { ar.pauseSession() }
        if senses.isActive { senses.suspend() }
        if !callManager.active && !(hotChatController?.isAudiobookPlaying ?? false) && speech.busy { speech.stop() }
        if isPortrait { portrait.pause() }
        else if isSnowbreak { snowbreak.pause() }
        else { stage.stop() }
    }
    private func openHotChat() {
        deferredStageResumeTask?.cancel()
        deferredStageResumeTask = nil
        let appearanceText = "载体：" + modelLabel + "；" + companionContext("即时通讯").bodyStatus
        pauseHomeRenderers()
        sheet = nil
        showingStageSheet = false
        showingPartnerSheet = false
        showingRailEditor = false
        stageSheetPresented = false
        partnerSheetPresented = false
        if let existing = hotChatController {
            existing.prepareForegroundShow(appearance: appearanceText)
        } else {
            let controller = ChatModuleController(store: store, speech: speech, appearance: appearanceText)
            controller.keepAliveOnClose = true
            controller.onClose = { closeHotChat() }
            hotChatController = controller
        }
        chatVisible = true
        deferredStageHideTask?.cancel()
        deferredStageHideTask = Task { @MainActor in
            try? await Task.sleep(nanoseconds: 170_000_000)
            guard !Task.isCancelled, chatVisible else { return }
            stageCompositingHidden = true
        }
    }
    private func closeHotChat() {
        deferredStageHideTask?.cancel()
        deferredStageHideTask = nil
        stageCompositingHidden = false
        hotChatController?.prepareBackgroundHide()
        chatVisible = false
        deferredStageResumeTask?.cancel()
        deferredStageResumeTask = Task { @MainActor in
            try? await Task.sleep(nanoseconds: 170_000_000)
            guard !Task.isCancelled, !chatVisible, isHomeActive else { return }
            resumeStage()
        }
    }
    private func handleRailSlot(_ slot: EdgeQuickRailSlot) {
        switch slot {
        case .chat: openHotChat()
        case .office:
            openHotChat()
            hotChatController?.openAssistantHome()
        case .partner: showingPartnerSheet = true
        case .stage: showingStageSheet = true
        case .ar:
            if isSnowbreak { toggleAR() }
            else { store.error = "请先切换至 3D 尘白角色再开启 AR 现实投射。" }
        case .table: sheet = .games
        case .settings: sheet = .settings
        }
    }
    private func syncThemeToHotChat() {
        hotChatController?.applyThemeToWebView(mode: uiThemeMode, accentId: uiAccentId, customAccent: uiCustomAccentHex)
    }
    private func syncCoreDiagSurfaces() {
        CoreDiagnostics.shared.attachHostSurfaces(
            snowbreak: snowbreak,
            portrait: portrait,
            nativeStage: stage,
            chatController: hotChatController,
            activeEngine: engine,
            chatVisible: chatVisible,
            gameVisible: sheet == .games
        )
    }
    private func toggleHudVisibility() {
        guard !cleanDeskMode, !(isSnowbreak && ar.active && (!ar.placed || arPlacementMode)) else { return }
        withAnimation(.easeOut(duration: 0.22)) {
            hudHidden.toggle()
        }
    }
    private func resumeStage() {
        guard isHomeActive else { return }
        if isPortrait {
            if ar.active { ar.stop(); snowbreak.setARMode(false); arPlacementMode = false; arVisionAttach = false }
            stage.stop()
            snowbreak.pause()
            portrait.refreshAsync()
            if let selected = portrait.selected, !store.activatePortrait(id: selected.id, name: selected.name) {
                portrait.pause()
                return
            }
            portrait.resume()
        } else {
            store.activateCompanion(modelKey)
            portrait.teardown()
            if isSnowbreak { stage.stop(); snowbreak.resume(); ar.resumeSessionIfActive(); greetIfReady() }
            else {
                if ar.active { ar.stop(); snowbreak.setARMode(false); arPlacementMode = false; arVisionAttach = false }
                snowbreak.pause(); stage.resume()
            }
        }
    }

    var body: some View {
        withLifecycleObservers(
            withStageReadyObservers(
                withStageEditObservers(
                    withConversationObservers(
                        withSheets(stageAndHudView)
                    )
                )
            )
        )
    }

    @ViewBuilder
    private var stageAndHudView: some View {
        let palette = activePalette
        let hudPalette = stageHudPalette
        let visibility = hudVisibility
        ZStack {
            hudPalette.canvas.ignoresSafeArea()

            // Layer 1: Constant full-screen 3D / 2D Stage Surface (100% decoupled from Home HUD & Chat bounds)
            ZStack {
                if isSnowbreak && ar.active {
                    SnowbreakARCameraView(controller: ar).ignoresSafeArea()
                } else {
                    background.ignoresSafeArea()
                        .contentShape(Rectangle())
                        .onTapGesture { toggleHudVisibility() }
                }
                if isPortrait {
                    PortraitCharacterView(stage: portrait)
                        .transaction { $0.animation = nil }
                        .ignoresSafeArea()
                        .opacity(portrait.ready ? 1.0 : 0.0)
                        .animation(.easeOut(duration: 0.18), value: portrait.ready)
                        .accessibilityIdentifier("portraitScene")
                    if let error = portrait.error {
                        VStack { Text(error); Button("重新载入") { portrait.select(portrait.selectedID) } }
                            .padding(20).background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 18))
                    } else if portrait.models.isEmpty {
                        VStack(spacing: 16) { Text("导入官方2D动态立绘素材"); Button("选择 .qstage 素材包") { sheet = .portraits } }
                    } else if !portrait.ready {
                        ProgressView("正在加载官方2D角色…")
                            .transition(.opacity)
                    }
                } else if isSnowbreak {
                    SnowbreakCharacterView(stage: snowbreak)
                        .id("snowbreak-renderer")
                        .transaction { $0.animation = nil }
                        .ignoresSafeArea()
                        .opacity(snowbreak.ready ? 1.0 : 0.0)
                        .animation(.easeOut(duration: 0.16), value: snowbreak.ready)
                        .accessibilityIdentifier("snowbreakScene")
                    if ar.active && (!ar.placed || arPlacementMode) {
                        arPlacementOverlay.ignoresSafeArea()
                    }
                    if let error = snowbreak.error {
                        VStack { Text(error); Button("返回原伙伴") { engine = "native" } }
                            .padding(24).background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 20))
                    } else if !snowbreak.ready {
                        ProgressView("正在加载本地角色…")
                            .transition(.opacity)
                            .accessibilityIdentifier("snowbreakLoading")
                    }
                } else if let scene = stage.scene {
                    ImmersiveCharacterView(
                        scene: scene, backgroundImage: selectedBackground, showBackground: showBackground,
                        onTouch: nativeEditing ? nil : handleTouch,
                        onEdit: nativeEditing ? editNativeGesture : nil,
                        onView: stage.attachSnapshotView
                    ).id("native-renderer").ignoresSafeArea()
                        .accessibilityElement(children: .ignore)
                        .accessibilityLabel(stage.name).accessibilityIdentifier("companionScene")
                } else {
                    VStack(spacing: 18) {
                        if stage.loading {
                            ProgressView("正在唤醒伙伴…")
                        } else {
                            Image(systemName: "person.crop.circle").font(.system(size: 64)).foregroundStyle(hudPalette.accent)
                            Text(stage.error ?? "把你的伙伴带到这里").multilineTextAlignment(.center)
                            Button("导入伙伴") { showingPartnerSheet = true }.buttonStyle(.borderedProminent)
                        }
                    }.foregroundStyle(hudPalette.primaryText).padding(32)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .ignoresSafeArea()
            .opacity(stageCompositingHidden ? 0.0 : 1.0)
            .allowsHitTesting(!chatVisible)
            .accessibilityHidden(chatVisible)
            .zIndex(10)

            // Layer 2: Home Top & Bottom HUD Overlay (pure sibling — never alters Stage or Chat bounds)
            HomeHudOverlayView(
                palette: hudPalette,
                visibility: visibility,
                chatVisible: chatVisible,
                cleanDeskMode: cleanDeskMode,
                arActive: isSnowbreak && ar.active,
                cameraSession: camera.enabled ? camera.session : nil,
                cameraAnalysisDisabled: store.busy || preparingSend,
                onExitCleanDesk: { cleanDeskMode = false },
                onAnalyzeCamera: { send("看看镜头里的内容，告诉我你看到了什么。") },
                onToggleHud: { toggleHudVisibility() },
                arTopHUD: { arTopHUD },
                composer: { composer }
            )
            .zIndex(15)

            // Layer 3: 0ms Hot-Keepalive Communications Container (pure GPU 0.16s fade, 0 offset hang)
            if let chatCtrl = hotChatController {
                ChatModuleView(controller: chatCtrl, isVisible: chatVisible, disposeOnDisappear: false)
                    .opacity(chatVisible ? 1.0 : 0.0)
                    .allowsHitTesting(chatVisible)
                    .accessibilityHidden(!chatVisible)
                    .animation(.easeOut(duration: 0.16), value: chatVisible)
                    .zIndex(20)
            }

            // Layer 4: Independent Edge Quick Rail Overlay (<=26pt edge hot zone, 100% zero 3D conflict)
            EdgeQuickRailView(
                palette: hudPalette,
                enabled: visibility.showsEdgeQuickRail(hasModalSheet: sheet != nil),
                onSelect: handleRailSlot,
                onCustomize: { showingRailEditor = true }
            )
            .zIndex(30)
        }
        .preferredColorScheme(chatVisible ? palette.colorScheme : .dark)
        .tint(chatVisible ? palette.accent : hudPalette.accent)
    }

    private func withSheets<V: View>(_ content: V) -> some View {
        content
        .sheet(isPresented:$showingLocalVision) {
            NavigationStack {ScrollView {Text(localVisionResult).textSelection(.enabled).padding()}.navigationTitle("本机识图").toolbar {ToolbarItem(placement:.confirmationAction){Button("完成"){showingLocalVision=false}};ToolbarItem(placement:.bottomBar){Button("附到聊天输入"){draft += (draft.isEmpty ? "":"\n")+localVisionResult;showingLocalVision=false}}}}
        }
        .sheet(isPresented:$showingBodyState) {
            BodyStatusInspector {
                if isSnowbreak {await snowbreak.refreshBodyState()}
                return (isPortrait ? portrait.bodyState : isSnowbreak ? snowbreak.bodyState:stage.bodyState).summary
            }
        }
        .sheet(isPresented: $showingRailEditor, onDismiss: {
            resumeStage()
        }) {
            EdgeQuickRailEditorSheet(palette: activePalette)
        }
        .sheet(isPresented:$photoPicker) {ChatPhotoPicker {result in photoPicker = false;do{if let image = try result.get(){attachedImage = image}}catch{store.error = error.localizedDescription}}}
        .sheet(isPresented:$imageFilePicker) {
            CharacterDocumentPicker {result in
                imageFilePicker = false
                do {
                    guard let url = try result.get() else{return}
                    let access = url.startAccessingSecurityScopedResource();defer{if access{url.stopAccessingSecurityScopedResource()}}
                    guard (try url.resourceValues(forKeys:[.fileSizeKey]).fileSize ?? Int.max)<=20_000_000 else {throw CompanionError.message("图片超过20MB。")}
                    attachedImage = try ChatImage.prepare(Data(contentsOf:url))
                }catch{store.error = error.localizedDescription}
            }
        }
        .sheet(isPresented: $showingPartnerSheet, onDismiss: {
            partnerSheetPresented = false
            resumeStage()
        }) {
            PartnerHubSheetView(
                palette: activePalette,
                currentName: store.currentCard?.name ?? modelLabel,
                activeEngine: engine,
                snowbreakCharacterID: snowbreak.characterID,
                snowbreakSavedCharacters: snowbreak.savedCharacters,
                portraitModels: portrait.models,
                portraitSelectedID: portrait.selectedID,
                hasNativeCharacter: cachedHasNativeCharacter,
                nativeCharacterName: stage.name,
                onClose: { showingPartnerSheet = false },
                onSelectSnowbreak: { id in
                    engine = "snowbreak"
                    snowbreak.selectCharacter(id)
                },
                onSelectPortrait: { model in
                    guard store.activatePortrait(id: model.id, name: model.name) else { return }
                    portrait.select(model.id)
                    engine = "portrait"
                },
                onSelectNative: { engine = "native" },
                onImportSnowbreak: { DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { sheet = .snowbreak } },
                onImportPortrait: { DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { sheet = .portraits } },
                onOpenNativePreview: { DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { sheet = .character } },
                onOpenPersona: { DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { sheet = .persona } }
            )
            .presentationDetents([.medium, .large])
            .task {
                snowbreak.refreshLibrarySnapshotAsync()
                portrait.refreshAsync()
                cachedHasNativeCharacter = await Task.detached(priority: .utility) { CharacterLibrary().hasCurrent }.value
            }
        }
        .sheet(isPresented: $showingStageSheet, onDismiss: {
            stageSheetPresented = false
            resumeStage()
        }) {
            HomeStageSheetView(
                palette: activePalette,
                isPortrait: isPortrait,
                isSnowbreak: isSnowbreak,
                isHeimdallQ: isHeimdallQ,
                hasHeimdallQPack: hasHeimdallQPack,
                isChibiActive: isChibiActive,
                interactionModeLabel: interactionModeLabel,
                availableActions: availableActions,
                portraitActions: portrait.actions,
                snowbreakSavedCharacters: snowbreak.savedCharacters,
                snowbreakAvailableModes: snowbreak.availableModes,
                snowbreakCompanionMode: snowbreak.companionMode,
                snowbreakAvailableOutfits: snowbreak.availableOutfits,
                snowbreakCompanionOutfit: snowbreak.companionOutfit,
                snowbreakActions: snowbreak.actions,
                stageActions: stage.actions,
                supportsProcedural: stage.supportsProcedural,
                environmentActive: senses.environment,
                orientationMode: orientationMode,
                deskPetKeepAwake: deskPetKeepAwake,
                outfitDisplayLabel: outfitDisplayLabel,
                sourceActionLabel: sourceActionLabel,
                onClose: { showingStageSheet = false },
                onBodyCommand: { cmd in Task { await performBody(cmd) } },
                onBodyGesture: { id in
                    if isSnowbreak { snowbreak.play(id, withVoice: false) }
                    else { stage.performManualGesture(id) }
                },
                onShowBodyState: { showingBodyState = true },
                onShowMood: { showingMood = true },
                onToggleEnvironment: { speech.stop(); senses.toggleEnvironment() },
                onPortraitAction: { portrait.play($0) },
                onSelectSnowbreakChar: { snowbreak.selectCharacter($0) },
                onToggleChibi: { toggleChibiMode(wantChibi: $0) },
                onSelectMode: { snowbreak.selectVariant(mode: $0) },
                onSelectOutfit: { snowbreak.selectVariant(outfit: $0) },
                onPlaySnowbreakAction: { snowbreak.play($0, withVoice: snowbreakVoice) },
                onEditTouch: { snowbreak.editTouch() },
                onOfficialTouchPoints: { snowbreak.officialTouchPoints() },
                onEditModel: { snowbreak.editModel() },
                onEditFrame: { snowbreak.editFrame() },
                onEditLighting: { snowbreak.editLighting() },
                onEditDance: { snowbreak.editDance() },
                onNativeAction: { stage.playAction($0) },
                onDemoMotion: { stage.demoMotion() },
                onToggleNativeEdit: { stage.stopAction(); nativeEditing.toggle() },
                onStopAction: { stopAction() },
                onSelectOrientation: { mode in
                    orientationModeRaw = mode.rawValue
                    GameOrientation.setUserMode(mode)
                },
                onToggleKeepAwake: {
                    deskPetKeepAwake.toggle()
                    GameOrientation.setKeepAwake(deskPetKeepAwake)
                },
                onEnterCleanDesk: { cleanDeskMode = true },
                onOpenDiary: { sheet = .diary }
            )
            .presentationDetents([.medium, .large])
        }
        .onChange(of: showingPartnerSheet) { _, presented in
            if presented { partnerSheetPresented = true }
        }
        .onChange(of: showingStageSheet) { _, presented in
            if presented { stageSheetPresented = true }
        }
        .fullScreenCover(item: $sheet, onDismiss: {
            depth0Slot = Depth0Store.activeSlot(); depth0Label = Depth0Store.activeLabel()
            resumeStage()
        }) { destination in
            Group {
                switch destination {
                case .settings:
                    homeSettings
                case .character: CharacterPreview(onClose: { sheet = nil })
                case .api: SettingsView(onClose: { sheet = nil })
                case .history: ConversationView(onClose: { sheet = nil })
                case .sessions: ConversationSessionsView()
                case .diary: withClose { DiaryView() }
                case .memory: withClose { MemoryView() }
                case .embodiment: withClose { EmbodimentSettingsView() }
                case .portraits: withClose { PortraitImportView(stage: portrait, onSelect: { model in
                    guard store.activatePortrait(id: model.id, name: model.name) else { return false }
                    engine = "portrait"
                    return true
                }) }
                case .snowbreak: withClose { SnowbreakImportView(stage: snowbreak) }
                case .persona: PersonaView(modelKey: modelKey, modelName: modelLabel, actions: availableActions, onClose: { sheet = nil })
                case .speech: withClose { SpeechSettingsView() }
                case .messenger: EmptyView().onAppear { openHotChat() }
                case .games: CardGameView(store: store, onClose: { sheet = nil })
                }
            }
            .preferredColorScheme(activePalette.colorScheme)
            .tint(activePalette.accent)
        }
        .onChange(of: sheet) { _, newValue in
            if newValue != nil { pauseHomeRenderers() }
            syncCoreDiagSurfaces()
        }
    }

    private func withConversationObservers<V: View>(_ content: V) -> some View {
        content
        .onChange(of:camera.enabled) { _, value in if !value { store.discardCameraFrame() } }
        .onChange(of:senses.utterance?.id) { _, _ in
            guard let event=senses.utterance,!store.busy else{return};send(event.text,origin:"语音转录")
        }
        .onChange(of:senses.sound?.id) { _, _ in
            guard let event=senses.sound,!store.busy,!speech.busy,!modelEditing,!store.archive.settings.endpoint.isEmpty else{return}
            store.send("[环境聆听] "+event.text,actions:availableActions,context:companionContext("环境声音分类"));pendingMotionRevision=currentRevision
        }
        .onChange(of:store.replyForSpeech?.id) { _, _ in
            guard isHomeActive,let reply=store.replyForSpeech else{return}
            let emotion=store.replyEmotion
            if emotion != .neutral,store.dialogueAction == nil {
                if isPortrait {portrait.applyEmotion(emotion)} else if isSnowbreak {snowbreak.applyEmotion(emotion)}
            }
            let preferences=store.archive.settings.speech ?? SpeechPreferences()
            if preferences.autoPlay || senses.conversation {
                senses.preparePlayback()
                speech.speak(reply,preferences:preferences,remote:store.archive.settings.services?.tts,inCall:senses.conversation,emotion:emotion) {success in
                    if success {senses.resumeAfterPlayback()}else{senses.stop()}
                }
            }
        }
        .onChange(of:store.busy) { _, value in if value {waitingBodyAction=nil;speech.stop();senses.prepareReply()}else {if store.error != nil {senses.replyFailed()};scheduleTouches()} }
        .onChange(of:store.conversationID) { _, _ in waitingBodyAction=nil;speech.stop();clearTouches()}
        .onChange(of:store.archive.settings.speech) { _, _ in speech.stop();snowbreak.setOriginalLanguage(store.archive.settings.speech?.language ?? "zh")}
        .onChange(of:store.archive.settings.services) { _, _ in waitingBodyAction=nil;clearTouches();speech.stop();senses.stop();if store.archive.settings.services?.search.enabled != true {useSearch=false}}
        .onChange(of:speech.mouthLevel) { _, value in if isPortrait {portrait.setSpeechLevel(value)}else if isSnowbreak {snowbreak.setSpeechLevel(value)}else{stage.setSpeechLevel(value)}}
        .onChange(of:touchAI) { _, newValue in if !newValue {clearTouches()};snowbreak.setTouchPolicy(newValue && !store.archive.settings.endpoint.isEmpty)}
        .onChange(of:store.archive.settings.endpoint) { _, _ in snowbreak.setTouchPolicy(touchAI && !store.archive.settings.endpoint.isEmpty)}
        .onChange(of:store.dialogueAction?.id){ _, _ in
            guard let event=store.dialogueAction else{return}
            if isHomeActive,!modelEditing,pendingMotionRevision==currentRevision {
                if event.action != "stop",let reply=store.replyForSpeech {
                    let pending=WaitingBodyAction(event:event,messageID:reply.id,conversationID:store.conversationID,revision:currentRevision)
                    if pending.needsSpeechStart(speechBusy:speech.busy,started:speech.playbackStarted){waitingBodyAction=pending}else{performMotion(event)}
                }else{performMotion(event)}
            };pendingMotionRevision=nil
        }
        .onChange(of:speech.playbackStarted?.id){ _, _ in
            guard let started=speech.playbackStarted,let pending=waitingBodyAction else{return};waitingBodyAction=nil
            if isHomeActive,!modelEditing,speech.busy,pending.matches(messageID:started.messageID,conversationID:store.conversationID,revision:currentRevision){performMotion(pending.event)}
        }
        .onChange(of:speech.busy){ _, newValue in if !newValue {waitingBodyAction=nil;scheduleTouches()}}
    }

    private func withStageEditObservers<V: View>(_ content: V) -> some View {
        content
        .onChange(of:snowbreak.isEditing){ _, value in if value{waitingBodyAction=nil}else{scheduleTouches()}}
        .onChange(of:snowbreak.isInteracting){ _, interacting in if !interacting {scheduleTouches()}}
        .onChange(of:deferredInteraction){ _, value in snowbreak.setDeferredFeedback(value)}
        .onChange(of:nativeEditing){ _, value in if value{waitingBodyAction=nil}else{scheduleTouches()}}
        .alert("心情与行为状态",isPresented:$showingMood){Button("关闭",role:.cancel){}}message:{Text(store.mood.summary+"\n当前动作："+(activeAction ?? "待机")+"\n"+store.behaviorStatus+"\n非结构化回复会补一次动作决策请求。行为在语音实际开始时启动。")}
        .onChange(of:snowbreak.touch?.id) { _, _ in
            guard isSnowbreak,let touch=snowbreak.touch else{return};queueTouch(touch.message)
        }
        .onChange(of:snowbreak.blankTapCount) { _, _ in
            guard isSnowbreak, isHomeActive else { return }; toggleHudVisibility()
        }
        .onChange(of:portrait.blankTapCount) { _, _ in
            guard isPortrait, isHomeActive else { return }; toggleHudVisibility()
        }
        .onChange(of:portrait.selectedID){ _, _ in if isPortrait{speech.stop();resumeStage()}}
    }

    private func withStageReadyObservers<V: View>(_ content: V) -> some View {
        content
        .onChange(of: engine) { _, _ in
            clearTouches()
            pendingMotionRevision = nil
            nativeEditing = false
            resumeStage()
            syncCoreDiagSurfaces()
            thermalMemoryGuard.attach(
                snowbreak: snowbreak,
                portrait: portrait,
                nativeStage: stage,
                activeEngine: engine
            )
        }
        .onChange(of:nativePresentation) { _, value in stage.setPresentation(value);value.save() }
        .onChange(of:showBackground) { _, value in snowbreak.sceneVisible(value) }
        .onChange(of: arPlacementMode) { _, placing in
            ar.setShowReticle(!ar.placed || placing)
        }
        .onChange(of: ar.placed) { _, placed in
            ar.setShowReticle(!placed || arPlacementMode)
        }
        .onChange(of:snowbreak.ready) { _, ready in if !ready {clearTouches();waitingBodyAction=nil};if ready {store.activateCompanion(modelKey);snowbreak.sceneVisible(showBackground);snowbreak.setVoice(snowbreakVoice);snowbreak.setOriginalLanguage(store.archive.settings.speech?.language ?? "zh");snowbreak.setTouchPolicy(touchAI && !store.archive.settings.endpoint.isEmpty);snowbreak.setDeferredFeedback(deferredInteraction);snowbreak.setProportionMode(isHeimdallQ ? "normal" : proportionMode);if ar.active { snowbreak.setARMode(true, hideRoom: ar.roomHidden) };greetIfReady() } }
        .onChange(of:snowbreak.characterID){ _, _ in clearTouches();waitingBodyAction=nil;pendingMotionRevision=nil;speech.stop();store.activateCompanion(modelKey)}
        .onChange(of:snowbreakVoice) { _, value in snowbreak.setVoice(value) }
        .onChange(of:stage.name){ _, _ in greetIfReady()}
    }

    private func withLifecycleObservers<V: View>(_ content: V) -> some View {
        content
        .task {
            CoreDiagnostics.shared.installMainThreadMonitor()
            CoreDiagnostics.shared.markColdStartReady()
            syncCoreDiagSurfaces()
            thermalMemoryGuard.attach(snowbreak: snowbreak, portrait: portrait, nativeStage: stage, activeEngine: engine)
            GameOrientation.applySaved()
            let cm = callManager
            let sp = speech
            TapticAudioEngine.shared.isVoiceOrSpeechActive = { [weak cm, weak sp] in
                (cm?.active ?? false) || (sp?.busy ?? false)
            }
            resumeStage()
            DailyInteractionTracker.shared.autoGenerateIfDue(store: store)
        }
        .onChange(of: chatVisible) { _, _ in
            syncCoreDiagSurfaces()
        }
        .onDisappear { localVisionTicket=UUID();localVisionBusy=false;waitingBodyAction=nil;clearTouches();camera.stop();ar.stop();senses.suspend();speech.stop();stage.stop();snowbreak.pause();portrait.pause();hotChatController?.dispose();hotChatController=nil }
        .onChange(of: attachedImage?.jpeg) { _, data in
            attachedThumbnail = data.flatMap { UIImage(data: $0) }
        }
        .onChange(of: ar.active) { _, active in
            snowbreak.setARMode(active, hideRoom: ar.roomHidden)
            arPlacementMode = active
            if !active { arVisionAttach = false }
        }
        .onChange(of: scenePhase) { _, phase in
            switch phase {
            case .active:
                let returningFromBg = wasBackgrounded
                wasBackgrounded = false
                if sheet == nil && !chatVisible {
                    if returningFromBg || !isSnowbreak {
                        resumeStage()
                    }
                    if isSnowbreak {
                        Task { @MainActor in
                            try? await Task.sleep(nanoseconds: 180_000_000)
                            guard isHomeActive else { return }
                            snowbreak.ensureRunning()
                        }
                    }
                    DailyInteractionTracker.shared.autoGenerateIfDue(store: store)
                }
            case .inactive:
                // Pulling down Notification Center / Control Center triggers .inactive while app stays visible;
                // do NOT pause the 3D WebGL renderer or reset AR so dismissing the shade never freezes the character!
                clearTouches()
            case .background:
                wasBackgrounded = true
                clearTouches();camera.stop();ar.pauseSession();senses.suspend()
                if !(callManager.active && callManager.mode == .fullPhone) && !(hotChatController?.isAudiobookPlaying ?? false) { speech.stop() }
                stage.stop();snowbreak.pause();portrait.pause()
            @unknown default:
                break
            }
        }
        .overlay { if sheet == nil && !chatVisible { ZStack { VoiceCallOverlay(); AssistantApprovalOverlay() } } }
        .onAppear {
            if let target = CompanionAppDelegate.consumePendingCompanionTarget() {
                openHotChat()
                hotChatController?.openCompanionChat(target)
            } else if let sid = CompanionAppDelegate.consumePendingAssistantSessionId() {
                openHotChat()
                hotChatController?.openAssistantSession(sid)
            }
        }
        .onReceive(NotificationCenter.default.publisher(for: CompanionAppDelegate.openAssistantSessionNotification)) { note in
            let sid = CompanionAppDelegate.consumePendingAssistantSessionId() ?? (note.userInfo?["sessionId"] as? String)
            if let sid, !sid.isEmpty {
                openHotChat()
                hotChatController?.openAssistantSession(sid)
            }
        }
        .onReceive(NotificationCenter.default.publisher(for: CompanionAppDelegate.openCompanionChatNotification)) { note in
            let target = CompanionAppDelegate.consumePendingCompanionTarget()
                ?? CompanionReminderSupport.companionTarget(fromNotification: note)
            if let target {
                openHotChat()
                hotChatController?.openCompanionChat(target)
            }
        }
    }

    private func analyzeLocally(){
        guard !localVisionBusy else{return};localVisionBusy=true;let ticket=UUID();localVisionTicket=ticket;let selected=attachedImage
        Task {@MainActor in
            defer{if localVisionTicket==ticket{localVisionBusy=false}}
            do {guard let frame=try await selectedFrameForLocalVision(selected) else{throw CompanionError.message("请先选择照片或打开后置主摄。")};let result=try await AppleLocalVision.analyze(frame.jpeg);guard localVisionTicket==ticket,scenePhase == .active else{return};localVisionResult=result.summary;showingLocalVision=true}
            catch {if localVisionTicket==ticket{store.error=error.localizedDescription}}
        }
    }
    private func selectedFrameForLocalVision(_ selected:CameraFrame?) async throws -> CameraFrame? {
        if let selected = selected { return selected }
        if ar.active, let arFrame = ar.captureFrame() { return arFrame }
        return try await camera.frame()
    }
    private func toggleAR() {
        guard isSnowbreak else { return }
        if ar.active {
            ar.stop()
            snowbreak.setARMode(false)
            arPlacementMode = false
            arVisionAttach = false
        } else {
            camera.stop()
            ar.onFrame = { [weak snowbreak] proj, mv, exposure, warmth in
                snowbreak?.pushARFrame(proj: proj, mv: mv, exposure: exposure, warmth: warmth)
            }
            ar.start()
        }
    }
    private func setProportion(_ mode: String) {
        proportionMode = mode == "chibi" ? "chibi" : "normal"
        snowbreak.setProportionMode(isHeimdallQ ? "normal" : proportionMode)
    }
    private func outfitDisplayLabel(_ outfit: String) -> String {
        if let custom = snowbreak.variantLabels[snowbreak.companionMode + "_" + outfit] { return custom }
        return outfit == "underwear" ? "婚纱内衣版" : outfit == "nude" ? "果体版" : outfit == "lv2" ? "Lv2 形态" : (snowbreak.characterID == "Fenny" ? "原婚纱" : "正常服饰")
    }
    private func preferredChibiVariant(for characterID: String) -> String? {
        switch characterID {
        case "Fenny": return "standing_fenny_starshine"
        case "Katya": return "standing_katya"
        case "Longyan": return "standing_longyan"
        default: return nil
        }
    }
    private func toggleChibiMode(wantChibi: Bool) {
        if wantChibi {
            if hasHeimdallQPack {
                if !isHeimdallQ {
                    lastNormalCharacterID = snowbreak.characterID
                    proportionMode = "normal"
                    snowbreak.selectCharacter("HeimdallQ", preferredVariant: preferredChibiVariant(for: snowbreak.characterID))
                }
            } else {
                setProportion("chibi")
            }
        } else {
            proportionMode = "normal"
            if isHeimdallQ {
                let target = lastNormalCharacterID ?? snowbreak.savedCharacters.first(where: { $0 != "HeimdallQ" })
                if let target {
                    snowbreak.selectCharacter(target)
                }
            } else {
                snowbreak.setProportionMode("normal")
            }
        }
    }
    private var arPlacementOverlay: some View {
        ZStack {
            Color.clear.contentShape(Rectangle())
                .onTapGesture(coordinateSpace: .local) { point in
                    ar.placeAtScreenPoint(point)
                    arPlacementMode = false
                    ar.setShowReticle(false)
                }
                .gesture(
                    MagnificationGesture()
                        .onChanged { value in
                            let delta = value / max(0.01, lastPinchScale)
                            lastPinchScale = value
                            ar.adjustScale(factor: Float(delta))
                        }
                        .onEnded { _ in lastPinchScale = 1 }
                )
                .simultaneousGesture(
                    RotationGesture()
                        .onChanged { angle in
                            let delta = angle - lastRotateAngle
                            lastRotateAngle = angle
                            ar.adjustYaw(radians: Float(-delta.radians))
                        }
                        .onEnded { _ in lastRotateAngle = .zero }
                )
            if !ar.placed {
                Image(systemName: "viewfinder")
                    .font(.system(size: 38, weight: .ultraLight))
                    .foregroundStyle(.white.opacity(0.65))
                    .allowsHitTesting(false)
            }
        }
    }
    private var arTopHUD: some View {
        VStack(spacing: 8) {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    arPill("xmark", title: "退出AR", active: false) { toggleAR() }
                    arPill(isChibiActive ? "face.smiling.inverse" : "figure.stand",
                           title: isHeimdallQ ? "海姆达尔Q" : (proportionMode == "chibi" ? "Q版大头" : "1:1原比"),
                           active: isChibiActive) {
                        toggleChibiMode(wantChibi: !isChibiActive)
                    }
                    arPill("cube.transparent",
                           title: ar.scalePreset.label,
                           active: ar.scalePreset == .realScale) {
                        ar.setScalePreset(ar.scalePreset == .tabletop ? .realScale : .tabletop)
                    }
                    arPill("scope", title: arPlacementMode || !ar.placed ? "调整中" : "放置/调高", active: arPlacementMode || !ar.placed) {
                        arPlacementMode.toggle()
                        ar.setShowReticle(!ar.placed || arPlacementMode)
                    }
                    Menu {
                        if !snowbreak.universalARActions.isEmpty {
                            Section("AR 通用互动动作") {
                                ForEach(snowbreak.universalARActions, id: \.self) { id in
                                    Button(sourceActionLabel(id)) { snowbreak.play(id, withVoice: snowbreakVoice) }
                                }
                            }
                        }
                        if snowbreak.availableModes.count > 1 {
                            Section("模式切换") {
                                Button(snowbreak.companionMode == "standing" ? "✓ 看板娘（站立）" : "看板娘（站立）") { snowbreak.selectVariant(mode: "standing") }
                                Button(snowbreak.companionMode == "interaction" ? "✓ " + interactionModeLabel : interactionModeLabel) { snowbreak.selectVariant(mode: "interaction") }
                            }
                        }
                        if snowbreak.availableOutfits.count > 1 {
                            Section(isHeimdallQ ? "切换海姆达尔 Q版小人" : "服饰／形态") {
                                ForEach(snowbreak.availableOutfits, id: \.self) { outfit in
                                    let title = outfitDisplayLabel(outfit)
                                    Button(snowbreak.companionOutfit == outfit ? "✓ \(title)" : title) { snowbreak.selectVariant(outfit: outfit) }
                                }
                            }
                        }
                        Section("角色切换") {
                            ForEach(snowbreak.savedCharacters, id: \.self) { id in
                                Button("切换到\(SnowbreakStage.displayName(for: id))") { snowbreak.selectCharacter(id) }
                            }
                        }
                        Section("角色专属动作") {
                            ForEach(snowbreak.actions.filter { !$0.hasPrefix("universal_ar_") }, id: \.self) { id in
                                Button(sourceActionLabel(id)) { snowbreak.play(id, withVoice: snowbreakVoice) }
                            }
                        }
                        Section("AR 场景") {
                            Button(ar.roomHidden ? "显示原游戏房间／家具" : "隐藏原游戏房间（纯现实背景）") {
                                let nextHidden = !ar.roomHidden
                                ar.setRoomHidden(nextHidden)
                                snowbreak.setARMode(true, hideRoom: nextHidden)
                            }
                            Button("重新放置锚点") {
                                ar.resetPlacement()
                                arPlacementMode = true
                            }
                            Button("停止当前动作") { stopAction() }
                        }
                    } label: {
                        HStack(spacing: 4) {
                            Image(systemName: "figure.dance").font(.system(size: 13))
                            Text("动作/角色").font(.caption.weight(.medium))
                        }
                        .foregroundStyle(.white).padding(.horizontal, 11).padding(.vertical, 7)
                        .background(.ultraThinMaterial, in: Capsule())
                        .overlay(Capsule().stroke(.white.opacity(0.25)))
                    }
                    arPill("camera.viewfinder", title: "看看现实", active: arVisionAttach) {
                        send("看看 AR 镜头里的现实画面，告诉我你看到了什么。")
                    }
                    Menu {
                        ForEach(AppOrientationMode.allCases) { mode in
                            Button(orientationMode == mode ? "✓ \(mode.label)" : mode.label) {
                                orientationModeRaw = mode.rawValue
                                GameOrientation.setUserMode(mode)
                            }
                        }
                        Divider()
                        Button(deskPetKeepAwake ? "✓ 桌宠屏幕常亮" : "桌宠屏幕常亮") {
                            deskPetKeepAwake.toggle()
                            GameOrientation.setKeepAwake(deskPetKeepAwake)
                        }
                    } label: {
                        HStack(spacing: 4) {
                            Image(systemName: orientationMode.icon).font(.system(size: 13))
                            Text(orientationMode.shortLabel).font(.caption.weight(.medium))
                        }
                        .foregroundStyle(.white).padding(.horizontal, 11).padding(.vertical, 7)
                        .background(.ultraThinMaterial, in: Capsule())
                        .overlay(Capsule().stroke(.white.opacity(0.25)))
                    }
                    arPill("eye", title: "纯净", active: false) { cleanDeskMode = true }
                }.padding(.horizontal, 14)
            }.padding(.top, 8)
            if !ar.placed || arPlacementMode {
                VStack(spacing: 8) {
                    Text(ar.statusHint.isEmpty ? "点地面／桌面重放 · 双指缩放旋转 · 可微调贴地高度" : ar.statusHint)
                        .font(.caption2).foregroundStyle(.white).multilineTextAlignment(.center)
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            Button(ar.placed ? "完成调整" : "确认放置") {
                                if !ar.placed { ar.confirmCurrentPlacement() }
                                arPlacementMode = false
                                ar.setShowReticle(false)
                            }
                            .font(.caption.bold()).padding(.horizontal, 14).padding(.vertical, 7)
                            .background(.white, in: Capsule()).foregroundStyle(.black)

                            Button("自动吸地") { ar.snapToDetectedFloor() }
                                .font(.caption.weight(.medium)).padding(.horizontal, 11).padding(.vertical, 7)
                                .background(Color.teal.opacity(0.75), in: Capsule()).foregroundStyle(.white)

                            Button("降落 ↓") { ar.adjustHeight(delta: -0.06) }
                                .font(.caption).padding(.horizontal, 10).padding(.vertical, 7)
                                .background(.ultraThinMaterial, in: Capsule()).foregroundStyle(.white)

                            Button("抬高 ↑") { ar.adjustHeight(delta: 0.06) }
                                .font(.caption).padding(.horizontal, 10).padding(.vertical, 7)
                                .background(.ultraThinMaterial, in: Capsule()).foregroundStyle(.white)

                            Button("缩小 -") { ar.adjustScale(factor: 0.85) }
                                .font(.caption).padding(.horizontal, 10).padding(.vertical, 7)
                                .background(.ultraThinMaterial, in: Capsule()).foregroundStyle(.white)

                            Button("放大 +") { ar.adjustScale(factor: 1.18) }
                                .font(.caption).padding(.horizontal, 10).padding(.vertical, 7)
                                .background(.ultraThinMaterial, in: Capsule()).foregroundStyle(.white)
                        }
                    }
                }
                .padding(.horizontal, 12).padding(.vertical, 9)
                .background(.black.opacity(0.62), in: RoundedRectangle(cornerRadius: 16))
                .overlay(RoundedRectangle(cornerRadius: 16).stroke(.white.opacity(0.2)))
                .padding(.horizontal, 14)
            }
            Spacer()
        }
    }
    private func arPill(_ icon: String, title: String, active: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 4) {
                Image(systemName: icon).font(.system(size: 13))
                Text(title).font(.caption.weight(.medium))
            }
            .foregroundStyle(active ? .black : .white)
            .padding(.horizontal, 11).padding(.vertical, 7)
            .background(active ? AnyShapeStyle(.white) : AnyShapeStyle(.ultraThinMaterial), in: Capsule())
            .overlay(Capsule().stroke(.white.opacity(active ? 0.9 : 0.25)))
        }
    }
    private var background: some View {
        GeometryReader { proxy in
            if showBackground, let image = stage.backgrounds[backgroundName] ?? stage.backgrounds.values.first {
                Image(uiImage: image).resizable().scaledToFill()
                    .frame(width: proxy.size.width, height: proxy.size.height).clipped()
            } else {
                LinearGradient(colors: showBackground ? [Color(red: 0.2, green: 0.16, blue: 0.23), Color(red: 0.06, green: 0.04, blue: 0.1)] : [.black, .black],
                               startPoint: .topLeading, endPoint: .bottomTrailing)
            }
        }
    }

    private var selectedBackground: UIImage? {
        stage.backgrounds[backgroundName] ?? stage.backgrounds.sorted(by: { $0.key < $1.key }).first?.value
    }

    private var composer: some View {
        let palette = stageHudPalette
        return VStack(spacing: 10) {
            if store.archive.settings.services?.search.enabled == true {
                SearchToggle(enabled: $useSearch).foregroundStyle(palette.primaryText).padding(.horizontal)
            }
            if let image = attachedImage, let thumbnail = attachedThumbnail {
                HStack(spacing: 12) {
                    Image(uiImage: thumbnail).resizable().scaledToFit().frame(width: 64, height: 64)
                    Text(image.source.label + "\n发送时交给当前识图 API，不写入备份").font(.caption).foregroundStyle(palette.primaryText)
                    Spacer()
                    Button("移除") { attachedImage = nil }.foregroundStyle(palette.accent)
                }
                .padding(10).background(palette.hudGlass, in: RoundedRectangle(cornerRadius: 16))
                .overlay(RoundedRectangle(cornerRadius: 16).stroke(palette.borderHairline))
                .padding(.horizontal, 18).accessibilityIdentifier("pendingChatImage")
            }
            if store.archive.messages.isEmpty, let card = store.currentCard, !card.firstMessages.isEmpty {
                Menu("使用角色开场白") {
                    ForEach(card.firstMessages.indices, id: \.self) { index in
                        Button(String(card.firstMessages[index].prefix(60))) {
                            do { try store.insertGreeting(index) } catch { store.error = error.localizedDescription }
                        }
                    }
                }.font(.caption).foregroundStyle(palette.accent).accessibilityIdentifier("personaGreeting")
            }
            if !isSnowbreak, nativeEditing {
                NativePresentationPanel(value: $nativePresentation, rotating: $nativeRotating) { nativeEditing = false; nativePresentation.save() }
            }
            if isSnowbreak, snowbreak.ready {
                Text(snowbreak.variantIDs.count >= 2 ? "\(snowbreak.characterName) · \(snowbreak.companionMode == "standing" ? "看板娘" : "皮肤互动") · \(snowbreak.outfitLabel)" : snowbreak.characterName + "已就绪")
                    .font(.caption2).foregroundStyle(palette.secondaryText).accessibilityIdentifier("snowbreakReady")
            }
            if isSnowbreak, let notice = snowbreak.notice {
                Text(notice).font(.caption).foregroundStyle(palette.secondaryText).padding(.horizontal)
            }
            if !isSnowbreak, let status = stage.touchStatus {
                Text(status).font(.caption).foregroundStyle(palette.primaryText).padding(8)
                    .background(palette.hudGlass, in: Capsule())
                    .overlay(Capsule().stroke(palette.borderHairline))
                    .accessibilityIdentifier("characterTouchStatus")
            }
            if let action = activeAction {
                Button("正在播放：\(action) · 点击停止") { stopAction() }
                    .font(.caption).foregroundStyle(palette.primaryText).padding(8)
                    .background(palette.hudGlass, in: Capsule())
                    .overlay(Capsule().stroke(palette.borderHairline))
                    .accessibilityIdentifier("activeCharacterAction")
            }
            if let reply = store.archive.messages.last, reply.role == "assistant" {
                VStack(spacing: 0) {
                    HStack(spacing: 8) {
                        Button {
                            withAnimation(.spring(response: 0.22, dampingFraction: 0.86)) {
                                captionExpanded.toggle()
                            }
                        } label: {
                            HStack(spacing: 4) {
                                Image(systemName: captionExpanded ? "chevron.down" : "chevron.up")
                                    .font(.system(size: 10, weight: .semibold))
                                Text(captionExpanded ? "收起全文" : "展开全文")
                                    .font(.caption2.weight(.medium))
                            }
                            .foregroundStyle(palette.secondaryText)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 4)
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel(captionExpanded ? "收起台词全文" : "展开台词全文")

                        Spacer()

                        Button {
                            sheet = .history
                        } label: {
                            HStack(spacing: 3) {
                                Image(systemName: "clock.arrow.circlepath")
                                    .font(.system(size: 10.5, weight: .semibold))
                                Text("历史对话")
                                    .font(.caption2.weight(.semibold))
                            }
                            .foregroundStyle(palette.accent)
                            .padding(.horizontal, 9)
                            .padding(.vertical, 4)
                            .background(palette.accent.opacity(0.14), in: Capsule())
                        }
                        .buttonStyle(.plain)
                        .accessibilityIdentifier("openHomeHistory")
                    }
                    .padding(.horizontal, 10)
                    .padding(.top, 6)
                    .padding(.bottom, 4)

                    ScrollView(.vertical, showsIndicators: captionExpanded) {
                        Button {
                            withAnimation(.spring(response: 0.22, dampingFraction: 0.86)) {
                                captionExpanded.toggle()
                            }
                        } label: {
                            Text(reply.displayContent)
                                .font(.system(size: 15.5))
                                .lineSpacing(3)
                                .foregroundStyle(palette.primaryText)
                                .multilineTextAlignment(.leading)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .padding(.horizontal, 14)
                                .padding(.bottom, 12)
                                .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel(reply.displayContent)
                        .accessibilityHint("轻点展开或收起全文，可上下滑动阅读")
                        .accessibilityIdentifier("latestCompanionReply")
                    }
                    .frame(maxHeight: captionExpanded ? 290 : 108)
                }
                .background(palette.hudGlass, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(palette.borderHairline))
                .padding(.horizontal, 20)
                if let sources = reply.sources, !sources.isEmpty {
                    Menu {
                        ForEach(sources) { source in
                            if let url = source.link { Link(source.title, destination: url) }
                        }
                    } label: {
                        Label("本轮检索来源（\(sources.count)）", systemImage: "link")
                    }.font(.caption).foregroundStyle(palette.accent)
                }
            }
            if store.busy {
                Button("正在思考… 点击停止") { store.cancel() }.font(.subheadline).foregroundStyle(palette.accent)
            } else if store.archive.settings.endpoint.isEmpty {
                Button("在设置中连接你的 API") { sheet = .api }.font(.footnote).foregroundStyle(palette.secondaryText)
            }
            if !senses.status.isEmpty { Text(senses.status).font(.caption).foregroundStyle(palette.primaryText).lineLimit(2) }
            if !speech.status.isEmpty { Text(speech.status).font(.caption).foregroundStyle(palette.primaryText).lineLimit(2).padding(.horizontal) }
            if speech.busy { Button("停止朗读") { stopReading() }.font(.caption).foregroundStyle(palette.accent) }
            if !camera.status.isEmpty { Text(camera.status).font(.caption2).foregroundStyle(palette.secondaryText).lineLimit(2).padding(.horizontal) }
            HStack(spacing: 8) {
                Button {
                    let res = Depth0Store.cycleSlot()
                    depth0Slot = res.slot; depth0Label = res.label
                    if let note = res.notice {
                        depth0Notice = note
                        DispatchQueue.main.asyncAfter(deadline: .now() + 2.4) { if depth0Notice == note { depth0Notice = "" } }
                    }
                } label: {
                    Text(depth0Label).font(.caption2.weight(.semibold)).lineLimit(1)
                        .foregroundStyle(depth0Slot > 0 ? QibanThemeTokens.accentInk(for: palette.accentHex) : palette.secondaryText)
                        .padding(.horizontal, 10).padding(.vertical, 5)
                        .background(depth0Slot > 0 ? palette.accent : palette.hudGlass, in: Capsule())
                        .overlay(Capsule().stroke(depth0Slot > 0 ? palette.accent : palette.borderHairline))
                }.accessibilityIdentifier("homeDepth0Toggle")
                if !depth0Notice.isEmpty { Text(depth0Notice).font(.caption2).foregroundStyle(palette.accent).lineLimit(1) }
                Spacer()
            }.padding(.horizontal, 16)
            HStack(spacing: 8) {
                circle("paperplane", label: "发送消息", enabled: !store.busy && !preparingSend && (!draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || attachedImage != nil)) { send() }
                TextField("输入消息……", text: $draft, axis: .vertical).lineLimit(1...4)
                    .foregroundStyle(palette.primaryText)
                    .padding(.horizontal, 16).padding(.vertical, 14)
                    .background(palette.hudGlass, in: Capsule())
                    .overlay(Capsule().stroke(palette.borderHairline))
                    .accessibilityIdentifier("homeMessageInput")
                Menu {
                    Button(ar.active ? (arVisionAttach ? "关闭对话自动带AR画面" : "对话自动附带AR现实画面") : (camera.enabled || camera.starting ? "关闭后置视频" : "开启后置视频")) {
                        if ar.active { arVisionAttach.toggle() } else { camera.toggle() }
                    }
                    Divider()
                    Button("从相册发送图片") { senses.suspend(); photoPicker = true }
                    Button("从文件发送图片") { senses.suspend(); imageFilePicker = true }
                    Button(localVisionBusy ? "正在本机识图…" : "本机识图（已选照片／后摄）") { analyzeLocally() }
                        .disabled(localVisionBusy || (attachedImage == nil && !camera.enabled && !ar.active))
                        .accessibilityIdentifier("analyzeLocally")
                    Button("附上自身模型画面") {
                        Task { do { attachedImage = try await ownPortrait() } catch { store.error = error.localizedDescription } }
                    }
                    Picker("自身形象输入", selection: $selfAppearanceImagePolicy) {
                        Text("仅身体状态文字").tag("off")
                        Text("问及外观时附模型画面").tag("questions")
                        Text("每轮附模型画面（需识图 API）").tag("always")
                    }
                } label: {
                    Image(systemName: ar.active ? (arVisionAttach ? "eye.fill" : "eye") : (camera.enabled ? "video.fill" : "camera.viewfinder"))
                        .font(.system(size: 21, weight: .regular))
                        .foregroundStyle((camera.enabled || arVisionAttach) ? palette.accent : palette.primaryText)
                        .frame(width: 46, height: 46)
                        .background(palette.hudGlass, in: Circle())
                        .overlay(Circle().stroke((camera.enabled || arVisionAttach) ? palette.accent : palette.borderHairline))
                }
                .accessibilityLabel("图片与自身形象")
                .disabled(preparingSend)
                if callManager.active {
                    circle("phone.down.fill", label: "挂断语音通话") { callManager.hangUp() }
                } else {
                    Menu {
                        Button {
                            startHomeCall(mode: .fullPhone)
                        } label: { Label("电话模式（独立界面 · 支持熄屏／蓝牙／视频）", systemImage: "phone.fill") }
                        Button {
                            startHomeCall(mode: .inAppLite)
                        } label: { Label("轻通话模式（保留画面 · 退后台自动挂断）", systemImage: "waveform.circle") }
                        Divider()
                        Button {
                            callManager.showingThemeSheet = true
                        } label: { Label("通话主题／头像与仅蓝牙设置", systemImage: "paintbrush.pointed") }
                    } label: {
                        Image(systemName: "phone.fill").font(.system(size: 21, weight: .regular))
                            .foregroundStyle(palette.primaryText).frame(width: 46, height: 46)
                            .background(palette.hudGlass, in: Circle())
                            .overlay(Circle().stroke(palette.borderHairline))
                    }.accessibilityLabel("开始语音通话")
                }
            }.padding(.horizontal, 14)
        }
        .padding(.top, 24).padding(.bottom, 12)
        .background(LinearGradient(colors: [.clear, palette.hudScrimBottom], startPoint: .top, endPoint: .bottom))
    }

    private func circle(_ icon: String, label: String, enabled: Bool = true, palette overridePalette: QibanThemePalette? = nil, action: @escaping () -> Void) -> some View {
        let palette = overridePalette ?? stageHudPalette
        return Button(action: action) {
            Image(systemName: icon).font(.system(size: 22, weight: .regular))
                .foregroundStyle(palette.primaryText).frame(width: 46, height: 46)
                .background(palette.hudGlass, in: Circle())
                .overlay(Circle().stroke(palette.borderHairline))
        }.accessibilityLabel(label).disabled(!enabled).opacity(enabled ? 1 : 0.4)
    }

    private func send(_ explicitText:String? = nil,origin:String = "文字对话") {
        guard !store.busy,!preparingSend else { return }
        let selectedImage = attachedImage
        let text = explicitText ?? (draft.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty && selectedImage != nil ? (selectedImage?.source == .selfPortrait ? "这是你自己的模型画面，看看你现在的样子。":"请看看这张图片，告诉我你看到了什么。"):draft)
        guard !text.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty else { return }
        preparingSend = true
        touchTicket=UUID();pendingTouches.removeAll()
        speech.stop()
        let conversationID = store.conversationID
        Task { @MainActor in
            defer { preparingSend = false }
            do {
                if isSnowbreak {await snowbreak.refreshBodyState()}
                var images:[CameraFrame] = []
                if let selectedImage = selectedImage {images.append(selectedImage)}
                if ar.active && (arVisionAttach || explicitText?.contains("镜头") == true), let arFrame = ar.captureFrame() { images.append(arFrame) }
                else if let frame = try await camera.frame(){images.append(frame)}
                if (selfAppearanceImagePolicy == "always" || selfAppearanceImagePolicy == "questions" && BodyCommand.asksAppearance(text)),!images.contains(where:{$0.source == .selfPortrait}) {images.append(try await ownPortrait())}
                guard isHomeActive,!store.busy,store.conversationID == conversationID else { return }
                let before = store.archive.messages.count
                senses.prepareReply()
                store.send(text, actions:availableActions, image:images.first,images:Array(images.dropFirst()),context:companionContext(origin),search:useSearch && store.archive.settings.services?.search.enabled==true)
                if store.archive.messages.count > before {
                    attachedImage = nil
                    if explicitText == nil,draft == text { draft = "" }
                    if DialogueMotion.isStopRequest(text) { stopAction() }
                    pendingMotionRevision = currentRevision
                } else { senses.replyFailed() }
            } catch { store.error = error.localizedDescription;senses.replyFailed() }
        }
    }
    private func startHomeCall(mode: VoiceCallMode) {
        guard !store.archive.settings.endpoint.isEmpty else { sheet = .api; return }
        senses.stop(); camera.stop(); speech.stop()
        if mode == .fullPhone { ar.pauseSession() }
        callManager.start(
            mode: mode,
            store: store,
            speech: speech,
            cardID: store.currentCard?.id,
            characterName: store.currentCard?.name ?? modelLabel,
            actionsProvider: { availableActions },
            onHomeAction: { event in performMotion(event) },
            onHomeEmotion: { emotion in
                if isPortrait { portrait.applyEmotion(emotion) }
                else if isSnowbreak { snowbreak.applyEmotion(emotion) }
            }
        )
    }
    private func ownPortrait() async throws -> CameraFrame {if isPortrait{return try await portrait.portrait()};if isSnowbreak{return try await snowbreak.portrait()};return try stage.portrait()}
    private func performBody(_ command:BodyCommand) async {
        if isSnowbreak {_ = await snowbreak.executeBody(command)}
        else {_ = stage.executeBody(command);try? await Task.sleep(nanoseconds:850_000_000)}
    }

    private func handleTouch(_ view: SCNView, _ point: CGPoint, _ kind: String) {
        stage.gaze(x: point.x / max(1, view.bounds.width) * 2 - 1, y: 1 - point.y / max(1, view.bounds.height) * 2, touch: true)
        guard isHomeActive else { return }
        if let touch = stage.touch(in: view, point: point, kind: kind) {
            queueTouch(touch.message)
        } else if kind == "轻触" {
            toggleHudVisibility()
        }
    }
    private func clearTouches(){touchTicket=UUID();pendingTouches.removeAll();lastTouchAt=0;lastTouchSummary="尚无本轮触碰记录"}
    private func queueTouch(_ message:String){
        guard isHomeActive else{return}
        DailyInteractionTracker.shared.recordTouch(cardID: store.currentCard?.id, characterName: store.currentCard?.name ?? modelLabel, rawSummary: message)
        guard touchAI else{return};lastTouchSummary=message;lastTouchAt=ProcessInfo.processInfo.systemUptime
        guard !store.archive.settings.endpoint.isEmpty else{return}
        pendingTouches.append(message);scheduleTouches()
    }
    private func scheduleTouches(){
        guard !pendingTouches.isEmpty,!store.busy,!preparingSend,!speech.busy,!modelEditing,!snowbreak.isInteracting,isHomeActive else{return}
        let ticket=UUID(),conversation=store.conversationID;touchTicket=ticket
        Task{@MainActor in
            try? await Task.sleep(nanoseconds:400_000_000)
            guard ticket==touchTicket,conversation==store.conversationID,!store.busy,!preparingSend,!snowbreak.isInteracting,isHomeActive,touchAI,!pendingTouches.isEmpty else{return}
            let batch=pendingTouches.drain(chatBusy:store.busy,speechBusy:speech.busy,editing:modelEditing || snowbreak.isInteracting);guard !batch.isEmpty else{return};let records=batch.joined(separator:"\n")
            store.send(records,actions:availableActions,context:companionContext("屏幕触碰事件，已合并连续触碰"));pendingMotionRevision=currentRevision
        }
    }

    private func editNativeGesture(_ kind:String,_ delta:CGPoint,_ size:CGSize) {
        if kind == "pinch" { nativePresentation.scale *= Double(delta.x) }
        else if nativeRotating {
            nativePresentation.yaw += Double(delta.x/max(1,size.width))*300
            nativePresentation.pitch += Double(delta.y/max(1,size.height))*100
        } else {
            nativePresentation.x += Double(delta.x/max(1,size.height))*0.86
            nativePresentation.y -= Double(delta.y/max(1,size.height))*0.86
        }
        nativePresentation = nativePresentation.validated()
    }

    private func withClose<Content: View>(@ViewBuilder content: () -> Content) -> some View {
        let palette = activePalette
        return content()
            .safeAreaInset(edge: .top, spacing: 0) {
                HStack {
                    Button { sheet = nil } label: {
                        HStack(spacing: 4) {
                            Image(systemName: "chevron.left")
                            Text("返回")
                        }
                        .font(.body.weight(.medium))
                        .foregroundStyle(palette.accent)
                    }
                    Spacer()
                    Button("完成") { sheet = nil }
                        .font(.body.weight(.semibold))
                        .foregroundStyle(palette.accent)
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 10)
                .background(palette.canvas)
            }
            .preferredColorScheme(palette.colorScheme)
            .tint(palette.accent)
    }

    private var homeSettings: some View {
        let palette = activePalette
        return ScrollView {
            LazyVStack(alignment: .leading, spacing: 26) {
                circle("chevron.left", label: "返回陪伴", palette: palette) { sheet = nil }
                Text("设置").font(.system(size: 34, weight: .bold))
                HStack(spacing: 12) {
                    Button { openHotChat() } label: {
                        Label("通讯", systemImage: "bubble.left.and.bubble.right").font(.headline)
                            .frame(maxWidth: .infinity).padding(16)
                            .background(palette.surface, in: RoundedRectangle(cornerRadius: 16))
                            .overlay(RoundedRectangle(cornerRadius: 16).stroke(palette.borderHairline))
                    }.accessibilityIdentifier("openMessenger")
                    Button { sheet = .games } label: {
                        Label("游戏", systemImage: "suit.spade.fill").font(.headline)
                            .frame(maxWidth: .infinity).padding(16)
                            .background(palette.surface, in: RoundedRectangle(cornerRadius: 16))
                            .overlay(RoundedRectangle(cornerRadius: 16).stroke(palette.borderHairline))
                    }.accessibilityIdentifier("openCardGames")
                }
                RestartConversationButton {
                    senses.suspend(); speech.stop(); pendingMotionRevision = nil; draft = ""; attachedImage = nil
                }
                Button { sheet = .sessions } label: { Label("历史对话／切换对话", systemImage: "bubble.left.and.text.bubble.right") }
                VStack(alignment: .leading, spacing: 10) {
                    Text("我的伙伴").foregroundStyle(palette.secondaryText)
                    VStack(spacing: 16) {
                        Image(systemName: "person.crop.circle.fill").font(.system(size: 64)).foregroundStyle(palette.accent)
                        Text(store.currentCard?.name ?? modelLabel).font(.title.bold())
                        Picker("当前伙伴", selection: Binding(get: { engine }, set: { value in
                            if value == "portrait" {
                                guard let selection = portrait.selected,
                                      store.activatePortrait(id: selection.id, name: selection.name) else { return }
                            }
                            engine = value
                        })) {
                            Text("本地伙伴").tag("native")
                            if !portrait.models.isEmpty { Text("官方 2D · " + portrait.name).tag("portrait") }
                            if snowbreak.hasSavedCurrent || isSnowbreak { Text(snowbreak.characterName).tag("snowbreak") }
                        }
                        if isSnowbreak { Toggle(snowbreak.characterName + "原声", isOn: $snowbreakVoice).tint(palette.accent) }
                        if isSnowbreak, cachedHasNativeCharacter {
                            Button("显示已保存的 Yuki / 本地伙伴") { engine = "native" }
                                .accessibilityIdentifier("switchToNative")
                        }
                        if !isSnowbreak, snowbreak.hasSavedCurrent {
                            Button("显示" + snowbreak.characterName) { engine = "snowbreak" }.accessibilityIdentifier("switchToSnowbreak")
                        }
                        Button { sheet = .character } label: {
                            Label("切换 / 导入伙伴", systemImage: "arrow.triangle.2.circlepath")
                                .font(.headline).foregroundStyle(QibanThemeTokens.accentInk(for: palette.accentHex))
                                .frame(maxWidth: .infinity).padding(14)
                                .background(palette.accent, in: Capsule())
                        }.accessibilityIdentifier("manageCharacter")
                    }.frame(maxWidth: .infinity).padding(20).modifier(SettingsCard(palette: palette))
                }
                settingsSection("外观与交互") {
                    AppearanceAndTapticConsoleView(
                        uiThemeMode: $uiThemeMode,
                        uiAccentId: $uiAccentId,
                        uiCustomAccentHex: $uiCustomAccentHex,
                        palette: palette,
                        onThemeChanged: syncThemeToHotChat
                    )
                    Divider().padding(.leading, 50)
                    Toggle(isOn: $showBackground) { Label("显示背景", systemImage: "person.and.background.dotted") }.tint(palette.accent).padding(16).accessibilityIdentifier("showBackground")
                    Divider().padding(.leading, 50)
                    Picker("屏幕方向（桌宠显示器）", selection: Binding(get: { orientationMode }, set: { mode in
                        orientationModeRaw = mode.rawValue
                        GameOrientation.setUserMode(mode)
                    })) {
                        ForEach(AppOrientationMode.allCases) { mode in
                            Text(mode.label).tag(mode)
                        }
                    }.padding(16)
                    Divider().padding(.leading, 50)
                    Toggle(isOn: Binding(get: { deskPetKeepAwake }, set: { val in
                        deskPetKeepAwake = val
                        GameOrientation.setKeepAwake(val)
                    })) { Label("桌宠模式屏幕常亮", systemImage: "sun.max.fill") }.tint(palette.accent).padding(16)
                    Divider().padding(.leading, 50)
                    Picker("3D 角色比例", selection: Binding(get: { proportionMode }, set: { setProportion($0) })) {
                        Text("1:1 原比例").tag("normal")
                        Text("Q版大头身").tag("chibi")
                    }.padding(16)
                    Divider().padding(.leading, 50)
                    Toggle(isOn: $deferredInteraction) { Label("互动松手后回应（允许自由拉动）", systemImage: "hand.draw") }.tint(palette.accent).padding(16)
                    if !stage.backgrounds.isEmpty {
                        Divider().padding(.leading, 50)
                        Picker("场景", selection: $backgroundName) {
                            ForEach(stage.backgrounds.keys.sorted(), id: \.self) { key in
                                Text(backgroundLabel(key)).tag(key)
                            }
                        }.padding(16)
                    }
                }
                settingsSection("引擎与模型") {
                    settingsRow("模型与自定义 API（含密钥保险箱）", icon: "slider.horizontal.3", identifier: "模型与自定义 API") { sheet = .api }
                    Divider().padding(.leading, 50)
                    settingsRow("人设与陪伴", icon: "person.text.rectangle") { sheet = .persona }
                    Divider().padding(.leading, 50)
                    settingsRow("官方2D立绘／3D展示切换", icon: "person.crop.rectangle") { sheet = .portraits }
                    Divider().padding(.leading, 50)
                    settingsRow("导入尘白角色", icon: "person.crop.rectangle.stack") { sheet = .snowbreak }
                    Divider().padding(.leading, 50)
                    if !isSnowbreak { settingsRow("身体、触碰与光照", icon: "sun.max") { sheet = .embodiment } }
                    else { Text("尘白角色沿用原生 PBR / MatCap 材质、原作动作与场景打光。").font(.caption).foregroundStyle(palette.secondaryText).padding(16) }
                    Divider().padding(.leading, 50)
                    settingsRow("离线语音与中／日配音", icon: "speaker.wave.2") { sheet = .speech }
                }
                settingsSection("数据与同步") {
                    settingsRow(".qbackup / JSON 本地备份与恢复", icon: "externaldrive") { sheet = .api }
                    Divider().padding(.leading, 50)
                    settingsRow("WebDAV 云同步（在通讯设置中管理）", icon: "icloud") { openHotChat() }
                    Divider().padding(.leading, 50)
                    DisclosureGroup(isExpanded: $showLegacyDataCompat) {
                        VStack(spacing: 0) {
                            Text("通讯页已启用 5.5 伴侣灵魂（状态卡、情绪印象档案、总目录与羁绊手信）。下方旧版主页记录仅作兼容保留，不再与新档案冲突。")
                                .font(.caption).foregroundStyle(palette.secondaryText).frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 16).padding(.vertical, 10)
                            Divider().padding(.leading, 50)
                            settingsRow("前往通讯查看 5.5 情绪印象档案", icon: "sparkles") { openHotChat() }
                            Divider().padding(.leading, 50)
                            settingsRow("主页聊天记录", icon: "bubble.left.and.bubble.right") { sheet = .history }
                            Divider().padding(.leading, 50)
                            settingsRow("旧版原生记忆（仅主页兼容）", icon: "heart.text.square") { sheet = .memory }
                            Divider().padding(.leading, 50)
                            settingsRow("旧版原生日记（仅主页兼容）", icon: "book") { sheet = .diary }
                        }
                    } label: {
                        Label("旧版数据与兼容（记忆 / 日记）", systemImage: "archivebox").foregroundStyle(palette.primaryText)
                    }.padding(16)
                }
                settingsSection("自检与诊断") {
                    CoreDiagnosticsSettingsSection(
                        palette: palette,
                        store: store,
                        speech: speech,
                        snowbreak: snowbreak,
                        portrait: portrait,
                        nativeStage: stage,
                        chatController: hotChatController,
                        activeEngine: engine,
                        chatVisible: chatVisible,
                        onOpenChat: { openHotChat() }
                    )
                }
                Text("本地保存 · 自定义服务\n人设、聊天与记忆随角色卡保存。语音和后置识图按需开启。")
                    .font(.footnote).foregroundStyle(palette.secondaryText)
            }.padding(20)
        }
        .safeAreaInset(edge: .top, spacing: 0) { palette.canvas.frame(height: 1).frame(maxWidth: .infinity).background(palette.canvas, ignoresSafeAreaEdges: .top) }
        .background(palette.canvas)
        .foregroundStyle(palette.primaryText)
        .preferredColorScheme(palette.colorScheme)
        .tint(palette.accent)
        .task {
            snowbreak.refreshLibrarySnapshotAsync()
            portrait.refreshAsync()
            cachedHasNativeCharacter = await Task.detached(priority: .utility) { CharacterLibrary().hasCurrent }.value
        }
    }

    private func settingsSection<Content: View>(_ title: String, @ViewBuilder content: () -> Content) -> some View {
        let palette = activePalette
        return VStack(alignment: .leading, spacing: 10) {
            Text(title).font(.subheadline.weight(.semibold)).foregroundStyle(palette.secondaryText).padding(.horizontal, 6)
            VStack(spacing: 0) { content() }.modifier(SettingsCard(palette: palette))
        }
    }

    private func backgroundLabel(_ key: String) -> String {
        ["Morning_BG": "清晨", "SunnyDay_BG": "晴天", "Night_BG": "夜晚"][key] ?? key
    }
    private func settingsRow(_ title: String, icon: String, identifier: String? = nil, action: @escaping () -> Void) -> some View {
        let palette = activePalette
        return Button(action: action) {
            HStack { Label(title, systemImage: icon); Spacer(); Image(systemName: "chevron.right").foregroundStyle(palette.secondaryText) }.padding(16)
        }
        .foregroundStyle(palette.primaryText)
        .accessibilityIdentifier(identifier ?? title)
    }
}

private struct SettingsCard: ViewModifier {
    let palette: QibanThemePalette
    func body(content: Content) -> some View {
        content.background(palette.surface, in: RoundedRectangle(cornerRadius: 24))
            .overlay(RoundedRectangle(cornerRadius: 24).stroke(palette.borderHairline))
    }
}

private struct BodyStatusInspector:View {
    @Environment(\.dismiss) private var dismiss
    @State private var summary = "正在读取播放器身体实况…"
    let read:() async -> String
    var body:some View {
        NavigationStack {
            ScrollView {Text(summary).frame(maxWidth:.infinity,alignment:.leading).padding(22).accessibilityIdentifier("liveBodyState")}
                .navigationTitle("播放器身体实况").navigationBarTitleDisplayMode(.inline)
                .toolbar {Button("关闭"){dismiss()}}
                .task {
                    while !Task.isCancelled {
                        summary = await read()
                        try? await Task.sleep(nanoseconds:200_000_000)
                    }
                }
        }.presentationDetents([.medium])
    }
}
