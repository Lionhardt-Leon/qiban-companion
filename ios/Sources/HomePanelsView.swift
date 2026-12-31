import SwiftUI

/// Phase 6B Settings Tuning Console: dual theme + accent swatches + 6-stage taptic/audio engine controls & audition pad.
struct AppearanceAndTapticConsoleView: View {
    @Binding var uiThemeMode: String
    @Binding var uiAccentId: String
    @Binding var uiCustomAccentHex: String
    let palette: QibanThemePalette
    let onThemeChanged: () -> Void

    @ObservedObject private var taptic = TapticPreferences.shared
    @State private var showingRailEditor = false

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Picker("外观主题（双态联动）", selection: Binding(
                get: { uiThemeMode },
                set: { next in
                    uiThemeMode = next
                    uiAccentId = QibanThemeTokens.pairedAccentId(uiAccentId, for: next)
                    onThemeChanged()
                }
            )) {
                Text("暗夜丝绒（Obsidian）").tag("obsidian")
                Text("暖调宣纸（Paper）").tag("paper")
                Text("跟随系统").tag("system")
            }
            .padding(16)

            Divider().padding(.leading, 16)

            VStack(alignment: .leading, spacing: 10) {
                Text("主题强调色").font(.subheadline.weight(.medium))
                HStack(spacing: 12) {
                    ForEach(QibanThemeTokens.accentPresets) { preset in
                        let selected = uiAccentId == preset.id
                        Button {
                            uiAccentId = preset.id
                            TapticAudioEngine.shared.play(.tick(slotIndex: 1))
                            onThemeChanged()
                        } label: {
                            VStack(spacing: 4) {
                                Circle()
                                    .fill(preset.color)
                                    .frame(width: 28, height: 28)
                                    .overlay(
                                        Circle().stroke(palette.primaryText, lineWidth: selected ? 2.5 : 0)
                                            .padding(-3)
                                    )
                                Text(preset.name)
                                    .font(.system(size: 10, weight: selected ? .semibold : .regular))
                                    .foregroundStyle(selected ? palette.accent : palette.secondaryText)
                            }
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("强调色：\(preset.name)")
                    }
                }
            }
            .padding(16)

            Divider().padding(.leading, 16)

            Picker("边缘快切触发侧", selection: Binding(
                get: { taptic.triggerEdge },
                set: { next in
                    taptic.triggerEdge = next
                    TapticAudioEngine.shared.play(.tick(slotIndex: 2))
                }
            )) {
                ForEach(EdgeTriggerSide.allCases) { side in
                    Text(side.label).tag(side)
                }
            }
            .padding(16)

            Divider().padding(.leading, 16)

            Button {
                TapticAudioEngine.shared.play(.tick(slotIndex: 1))
                showingRailEditor = true
            } label: {
                HStack {
                    Label("自定义侧滑快切栏（排序 / 显示隐藏）", systemImage: "slider.horizontal.3")
                        .foregroundStyle(palette.primaryText)
                    Spacer()
                    Image(systemName: "chevron.right")
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(palette.secondaryText)
                }
                .padding(16)
            }
            .buttonStyle(.plain)
            .sheet(isPresented: $showingRailEditor) {
                EdgeQuickRailEditorSheet(palette: palette)
            }

            Divider().padding(.leading, 16)

            Toggle(isOn: $taptic.hapticEnabled) {
                Label("交互震动反馈（六段式）", systemImage: "iphone.radiowaves.left.and.right")
            }
            .tint(palette.accent)
            .padding(16)

            if taptic.hapticEnabled {
                VStack(alignment: .leading, spacing: 10) {
                    HStack {
                        Text("震动强度").font(.footnote).foregroundStyle(palette.secondaryText)
                        Spacer()
                        Text("\(Int(round(taptic.hapticStrength * 100)))%")
                            .font(.caption.monospacedDigit()).foregroundStyle(palette.accent)
                    }
                    Slider(value: $taptic.hapticStrength, in: 0...1, step: 0.05)
                        .tint(palette.accent)
                    HStack(spacing: 8) {
                        ForEach(TapticStrengthPreset.allCases) { preset in
                            let active = abs(taptic.hapticStrength - preset.value) < 0.04
                            Button {
                                taptic.hapticStrength = preset.value
                                TapticAudioEngine.shared.play(.homeAnchor)
                            } label: {
                                Text("\(preset.label) \(String(format: "%.2f", preset.value))")
                                    .font(.caption.weight(active ? .semibold : .medium))
                                    .frame(maxWidth: .infinity)
                                    .padding(.vertical, 7)
                                    .background(active ? palette.accent : palette.elevated, in: Capsule())
                                    .foregroundStyle(active ? QibanThemeTokens.accentInk(for: palette.accentHex) : palette.primaryText)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
                .padding(.horizontal, 16)
                .padding(.bottom, 16)
            }

            Divider().padding(.leading, 16)

            Toggle(isOn: $taptic.soundEnabled) {
                Label("交互微音效（与音乐共存 · 播音自动静默）", systemImage: "waveform.path.ecg")
            }
            .tint(palette.accent)
            .padding(16)

            if taptic.soundEnabled {
                VStack(alignment: .leading, spacing: 10) {
                    HStack {
                        Text("微音效音量").font(.footnote).foregroundStyle(palette.secondaryText)
                        Spacer()
                        Text("\(Int(round(taptic.soundVolume * 100)))%")
                            .font(.caption.monospacedDigit()).foregroundStyle(palette.accent)
                    }
                    Slider(value: $taptic.soundVolume, in: 0...1, step: 0.05)
                        .tint(palette.accent)
                    Picker("微音效音色", selection: Binding(
                        get: { taptic.timbre },
                        set: { next in
                            taptic.timbre = next
                            TapticAudioEngine.shared.play(.confirm)
                        }
                    )) {
                        ForEach(TapticTimbre.allCases) { item in
                            Text(item.label).tag(item)
                        }
                    }
                    .pickerStyle(.segmented)
                }
                .padding(.horizontal, 16)
                .padding(.bottom, 16)
            }

            Divider().padding(.leading, 16)

            VStack(alignment: .leading, spacing: 10) {
                Text("六段节奏试听面板").font(.footnote.weight(.semibold)).foregroundStyle(palette.secondaryText)
                LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible()), GridItem(.flexible())], spacing: 8) {
                    auditionButton("1.拉出", cue: .reveal)
                    auditionButton("2.刻度", cue: .tick(slotIndex: 2))
                    auditionButton("3.归位", cue: .homeAnchor)
                    auditionButton("4.确认", cue: .confirm)
                    auditionButton("5.取消", cue: .cancel)
                    auditionButton("6.越界", cue: .boundary)
                }
            }
            .padding(16)
        }
    }

    private func auditionButton(_ title: String, cue: TapticCue) -> some View {
        Button {
            TapticAudioEngine.shared.play(cue)
        } label: {
            Text(title)
                .font(.caption.weight(.medium))
                .frame(maxWidth: .infinity)
                .padding(.vertical, 9)
                .background(palette.elevated, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).stroke(palette.borderHairline))
                .foregroundStyle(palette.primaryText)
        }
        .buttonStyle(.plain)
    }
}

/// Phase 6B Stage & Actions Sheet opened via Edge Quick Rail slot 3 ("舞台").
struct HomeStageSheetView: View {
    let palette: QibanThemePalette
    let isPortrait: Bool
    let isSnowbreak: Bool
    let isHeimdallQ: Bool
    let hasHeimdallQPack: Bool
    let isChibiActive: Bool
    let interactionModeLabel: String
    let availableActions: [String]
    let portraitActions: [String]
    let snowbreakSavedCharacters: [String]
    let snowbreakAvailableModes: [String]
    let snowbreakCompanionMode: String
    let snowbreakAvailableOutfits: [String]
    let snowbreakCompanionOutfit: String
    let snowbreakActions: [String]
    let stageActions: [CharacterAction]
    let supportsProcedural: Bool
    let environmentActive: Bool
    let orientationMode: AppOrientationMode
    let deskPetKeepAwake: Bool
    let outfitDisplayLabel: (String) -> String
    let sourceActionLabel: (String) -> String

    let onClose: () -> Void
    let onBodyCommand: (BodyCommand) -> Void
    let onBodyGesture: (String) -> Void
    let onShowBodyState: () -> Void
    let onShowMood: () -> Void
    let onToggleEnvironment: () -> Void
    let onPortraitAction: (String) -> Void
    let onSelectSnowbreakChar: (String) -> Void
    let onToggleChibi: (Bool) -> Void
    let onSelectMode: (String) -> Void
    let onSelectOutfit: (String) -> Void
    let onPlaySnowbreakAction: (String) -> Void
    let onEditTouch: () -> Void
    let onOfficialTouchPoints: () -> Void
    let onEditModel: () -> Void
    let onEditFrame: () -> Void
    let onEditLighting: () -> Void
    let onEditDance: () -> Void
    let onNativeAction: (String) -> Void
    let onDemoMotion: () -> Void
    let onToggleNativeEdit: () -> Void
    let onStopAction: () -> Void
    let onSelectOrientation: (AppOrientationMode) -> Void
    let onToggleKeepAwake: () -> Void
    let onEnterCleanDesk: () -> Void
    let onOpenDiary: () -> Void

    var body: some View {
        NavigationStack {
            List {
                if isSnowbreak {
                    if snowbreakAvailableModes.count > 1 {
                        Section("陪伴模式") {
                            Button(snowbreakCompanionMode == "standing" ? "✓ 看板娘（站立）" : "看板娘（站立）") {
                                onClose(); onSelectMode("standing")
                            }
                            Button(snowbreakCompanionMode == "interaction" ? "✓ " + interactionModeLabel : interactionModeLabel) {
                                onClose(); onSelectMode("interaction")
                            }
                        }
                    }
                    if snowbreakAvailableOutfits.count > 1 {
                        Section(isHeimdallQ ? "切换海姆达尔 Q版小人" : "服饰／形态") {
                            ForEach(snowbreakAvailableOutfits, id: \.self) { outfit in
                                let title = outfitDisplayLabel(outfit)
                                Button(snowbreakCompanionOutfit == outfit ? "✓ \(title)" : title) {
                                    onClose(); onSelectOutfit(outfit)
                                }
                            }
                        }
                    }
                    Section("形态与比例") {
                        Button(!isChibiActive ? "✓ 1:1 原比例" : "1:1 原比例") { onClose(); onToggleChibi(false) }
                        Button(isChibiActive ? "✓ 海姆达尔 Q版小人" : (hasHeimdallQPack ? "海姆达尔 Q版小人（官方小人）" : "Q版大头身")) {
                            onClose(); onToggleChibi(true)
                        }
                    }
                    if snowbreakSavedCharacters.count > 1 {
                        Section("已保存角色切换") {
                            ForEach(snowbreakSavedCharacters, id: \.self) { id in
                                Button("切换到\(SnowbreakStage.displayName(for: id))") { onClose(); onSelectSnowbreakChar(id) }
                            }
                        }
                    }
                }

                Section("状态与动作") {
                    Button("查看当前身体状态") { onClose(); onShowBodyState() }
                    Button("心情与行为状态") { onClose(); onShowMood() }
                    Button(environmentActive ? "停止环境聆听" : "环境声音反馈（本机）") { onClose(); onToggleEnvironment() }
                    Button("停止动作") { onClose(); onStopAction() }
                    if isPortrait {
                        ForEach(portraitActions, id: \.self) { id in
                            Button(DialogueMotion.portraitActionLabel(id)) { onClose(); onPortraitAction(id) }
                        }
                    } else if isSnowbreak {
                        ForEach(snowbreakActions, id: \.self) { id in
                            Button(sourceActionLabel(id)) { onClose(); onPlaySnowbreakAction(id) }
                        }
                    } else {
                        ForEach(stageActions) { action in
                            Button(action.name) { onClose(); onNativeAction(action.id) }
                        }
                        if supportsProcedural {
                            Button("自由动作示范：抬手") { onClose(); onDemoMotion() }
                        }
                        Button("展示编辑：移动 / 旋转 / 缩放") { onClose(); onToggleNativeEdit() }
                    }
                }

                let bodyCommands = BodyCommand.allCases.filter { availableActions.contains($0.rawValue) }
                if !bodyCommands.isEmpty {
                    Section("身体控制") {
                        ForEach(bodyCommands, id: \.rawValue) { cmd in
                            Button(cmd.label) { onClose(); onBodyCommand(cmd) }
                        }
                    }
                }

                let gestures = BodyGesture.ids.filter { availableActions.contains($0) }
                if !gestures.isEmpty {
                    Section("更多肢体动作") {
                        ForEach(gestures, id: \.self) { id in
                            Button(BodyGesture.catalog.first { $0.id == id }?.meaning ?? id) { onClose(); onBodyGesture(id) }
                        }
                    }
                }

                if isSnowbreak {
                    Section("舞台微调与采光") {
                        Button("精细触碰表面标注") { onClose(); onEditTouch() }
                        Button("显示／隐藏原作触点") { onClose(); onOfficialTouchPoints() }
                        Button("仅移动角色（场景不动）") { onClose(); onEditModel() }
                        Button("整体场景与镜头编辑") { onClose(); onEditFrame() }
                        Button("采光与材质") { onClose(); onEditLighting() }
                        Button("舞蹈幅度与节奏") { onClose(); onEditDance() }
                    }
                }

                Section("桌宠展示与日记") {
                    ForEach(AppOrientationMode.allCases) { mode in
                        Button(orientationMode == mode ? "✓ \(mode.label)" : mode.label) {
                            onClose(); onSelectOrientation(mode)
                        }
                    }
                    Button(deskPetKeepAwake ? "✓ 桌宠屏幕常亮" : "桌宠屏幕常亮（防息屏）") {
                        onClose(); onToggleKeepAwake()
                    }
                    Button("纯净桌宠显示（隐藏界面）") { onClose(); onEnterCleanDesk() }
                    Button("陪伴日记") { onClose(); onOpenDiary() }
                }
            }
            .navigationTitle("舞台与互动")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("完成", action: onClose)
                }
            }
        }
        .preferredColorScheme(palette.colorScheme)
        .tint(palette.accent)
    }
}

/// Phase 6D Partner Hub Sheet opened via Edge Quick Rail slot 2 ("伙伴"):
/// Direct switcher & importer for 3D Snowbreak characters, 2D official portraits, and native models.
struct PartnerHubSheetView: View {
    let palette: QibanThemePalette
    let currentName: String
    let activeEngine: String
    let snowbreakCharacterID: String
    let snowbreakSavedCharacters: [String]
    let portraitModels: [PortraitSelection]
    let portraitSelectedID: String
    let hasNativeCharacter: Bool
    let nativeCharacterName: String

    let onClose: () -> Void
    let onSelectSnowbreak: (String) -> Void
    let onSelectPortrait: (PortraitSelection) -> Void
    let onSelectNative: () -> Void
    let onImportSnowbreak: () -> Void
    let onImportPortrait: () -> Void
    let onOpenNativePreview: () -> Void
    let onOpenPersona: () -> Void

    private var engineLabel: String {
        switch activeEngine {
        case "snowbreak": return "3D 互动舞台"
        case "portrait": return "官方 2D 立绘"
        default: return "本地 3D 伙伴"
        }
    }

    var body: some View {
        NavigationStack {
            List {
                Section("当前陪伴") {
                    HStack(spacing: 12) {
                        Image(systemName: "person.crop.circle.fill")
                            .font(.system(size: 36))
                            .foregroundStyle(palette.accent)
                        VStack(alignment: .leading, spacing: 3) {
                            Text(currentName).font(.headline).foregroundStyle(palette.primaryText)
                            Text(engineLabel).font(.caption).foregroundStyle(palette.secondaryText)
                        }
                        Spacer()
                    }
                    .padding(.vertical, 4)
                }

                if !snowbreakSavedCharacters.isEmpty {
                    Section("已保存的 3D 伙伴") {
                        ForEach(snowbreakSavedCharacters, id: \.self) { id in
                            let isCurrent = activeEngine == "snowbreak" && snowbreakCharacterID == id
                            Button {
                                onClose()
                                onSelectSnowbreak(id)
                            } label: {
                                HStack {
                                    Text(SnowbreakStage.displayName(for: id)).foregroundStyle(palette.primaryText)
                                    Spacer()
                                    if isCurrent {
                                        Image(systemName: "checkmark.circle.fill").foregroundStyle(palette.accent)
                                    }
                                }
                            }
                        }
                    }
                }

                if !portraitModels.isEmpty {
                    Section("官方 2D 动态立绘") {
                        ForEach(portraitModels) { model in
                            let isCurrent = activeEngine == "portrait" && portraitSelectedID == model.id
                            Button {
                                onClose()
                                onSelectPortrait(model)
                            } label: {
                                HStack {
                                    Text(model.name).foregroundStyle(palette.primaryText)
                                    Spacer()
                                    if isCurrent {
                                        Image(systemName: "checkmark.circle.fill").foregroundStyle(palette.accent)
                                    }
                                }
                            }
                        }
                    }
                }

                if hasNativeCharacter {
                    Section("本地 3D 模型") {
                        Button {
                            onClose()
                            onSelectNative()
                        } label: {
                            HStack {
                                Text(nativeCharacterName.isEmpty ? "本地伙伴" : nativeCharacterName).foregroundStyle(palette.primaryText)
                                Spacer()
                                if activeEngine == "native" {
                                    Image(systemName: "checkmark.circle.fill").foregroundStyle(palette.accent)
                                }
                            }
                        }
                    }
                }

                Section("导入与管理") {
                    Button {
                        onClose()
                        onImportSnowbreak()
                    } label: {
                        Label("导入 3D 角色包 (.snowbreak) / 通用动作", systemImage: "person.crop.rectangle.stack")
                    }
                    Button {
                        onClose()
                        onImportPortrait()
                    } label: {
                        Label("导入官方 2D 立绘 (.qstage)", systemImage: "person.crop.rectangle")
                    }
                    Button {
                        onClose()
                        onOpenNativePreview()
                    } label: {
                        Label("本地 3D 角色导入与预览 (.character.json)", systemImage: "cube")
                    }
                    Button {
                        onClose()
                        onOpenPersona()
                    } label: {
                        Label("人设卡与陪伴设定", systemImage: "person.text.rectangle")
                    }
                }
            }
            .navigationTitle("切换 / 导入伙伴")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button { onClose() } label: {
                        HStack(spacing: 4) {
                            Image(systemName: "chevron.left")
                            Text("返回")
                        }
                    }
                    .foregroundStyle(palette.accent)
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("完成", action: onClose)
                        .foregroundStyle(palette.accent)
                }
            }
        }
        .preferredColorScheme(palette.colorScheme)
        .tint(palette.accent)
    }
}
