import SwiftUI
import UIKit
import UniformTypeIdentifiers

private struct EmotionRefDocumentPicker: UIViewControllerRepresentable {
    let types: [UTType]
    let completion: (Result<URL?, Error>) -> Void

    func makeCoordinator() -> Coordinator { Coordinator(completion: completion) }

    func makeUIViewController(context: Context) -> UIDocumentPickerViewController {
        let picker = UIDocumentPickerViewController(forOpeningContentTypes: types, asCopy: true)
        picker.delegate = context.coordinator
        picker.allowsMultipleSelection = false
        picker.shouldShowFileExtensions = true
        return picker
    }

    func updateUIViewController(_ controller: UIDocumentPickerViewController, context: Context) {}

    final class Coordinator: NSObject, UIDocumentPickerDelegate {
        let completion: (Result<URL?, Error>) -> Void
        init(completion: @escaping (Result<URL?, Error>) -> Void) { self.completion = completion }
        func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
            completion(.success(urls.first))
        }
        func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
            completion(.success(nil))
        }
    }
}

struct EmotionRefSettingsView: View {
    let draft: SpeechPreferences
    @EnvironmentObject private var speech: CompanionSpeech
    @State private var selectedVoiceID = ""
    @State private var statuses: [EmotionSlotStatus] = []
    @State private var activePick: PickRequest?
    @State private var editingTextSlot: SpeechEmotion?
    @State private var textDraft = ""
    @State private var notice = ""
    @State private var errorMessage: String?
    @State private var busy = false

    private struct PickRequest: Identifiable {
        let id = UUID()
        let emotion: SpeechEmotion
        let isSemantic: Bool
    }

    private var selectedVoice: VoiceManifest.Voice? {
        speech.voices.first(where: { $0.id == selectedVoiceID }) ?? speech.voices.first
    }

    var body: some View {
        Form {
            if speech.voices.isEmpty {
                Section {
                    Text("尚未导入高保真离线语音包（.qvoice）。请先在上一页导入语音包后再配置角色情绪参考槽位。")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            } else {
                Section("目标高保真音色") {
                    Picker("音色", selection: $selectedVoiceID) {
                        ForEach(speech.voices) { voice in
                            Text("\(voice.title)（\(voice.language == "ja" ? "日语" : "中文")）").tag(voice.id)
                        }
                    }
                    Text("情绪参考独立保存在用户目录，后续更新 .qvoice 语音包不会被覆盖。仅导入音频（.wav）会自动启用防错位「声学参考」模式；额外配齐 .prompt_semantic.bin 与对应参考文本可升级为「完整情绪参考」。")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }

                if !notice.isEmpty {
                    Section { Text(notice).font(.caption).foregroundStyle(.green) }
                }
                if let err = errorMessage {
                    Section { Text(err).font(.caption).foregroundStyle(.red) }
                }

                Section("情绪参考槽位（7 槽）") {
                    ForEach(statuses) { slot in
                        slotRow(slot)
                    }
                }
            }
        }
        .navigationTitle("角色情绪参考槽位")
        .navigationBarTitleDisplayMode(.inline)
        .onAppear {
            if selectedVoiceID.isEmpty {
                let clean = VoiceEmotionRefStore.normalizeVoiceID(draft.voiceID)
                selectedVoiceID = speech.voices.first(where: { $0.id == clean })?.id ?? speech.voices.first?.id ?? ""
            }
            refreshStatuses()
        }
        .onChange(of: selectedVoiceID) { _ in
            notice = ""
            errorMessage = nil
            refreshStatuses()
        }
        .sheet(item: $activePick) { req in
            let types: [UTType] = req.isSemantic ? [.data, .content] : [.audio, .wav, .data]
            EmotionRefDocumentPicker(types: types) { result in
                activePick = nil
                handlePick(result, request: req)
            }
        }
        .sheet(item: $editingTextSlot) { emo in
            NavigationStack {
                Form {
                    Section("参考音频对应的原话文本（\(emo.title)）") {
                        TextField("输入与 ref.wav / prompt_semantic.bin 对应的原话", text: $textDraft, axis: .vertical)
                            .lineLimit(3...6)
                        Text("仅在同时导入 prompt_semantic.bin 时生效，用于启用完整情绪参考（分支 A）；留空则自动保持单 WAV 声学参考（分支 B），绝不产生错位杂音。")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }
                    Section {
                        Button("保存参考文本") { saveReferenceText(for: emo) }
                        if !textDraft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                            Button("清空参考文本", role: .destructive) {
                                textDraft = ""
                                saveReferenceText(for: emo)
                            }
                        }
                    }
                }
                .navigationTitle("参考文本 · \(emo.rawValue)")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("关闭") { editingTextSlot = nil }
                    }
                }
            }
            .presentationDetents([.medium])
        }
    }

    @ViewBuilder
    private func slotRow(_ slot: EmotionSlotStatus) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(slot.emotion.title).font(.headline)
                    Text(slot.emotion.rawValue).font(.caption2.monospaced()).foregroundStyle(.secondary)
                }
                Spacer()
                Text(slot.badge.title)
                    .font(.caption.weight(.semibold))
                    .padding(.horizontal, 8)
                    .padding(.vertical, 4)
                    .background(badgeColor(slot.badge).opacity(0.18), in: Capsule())
                    .foregroundStyle(badgeColor(slot.badge))
            }

            if let dur = slot.durationSeconds {
                Text(String(format: "参考时长 %.1fs · 32kHz 单声道 PCM", dur) + (slot.hasPromptSemantic ? " · 已含语义特征" : " · 零错位声学参考"))
                    .font(.caption)
                    .foregroundStyle(.secondary)
            } else if let fb = slot.fallbackEmotion {
                Text("当前未单独配置，合成时将自动近亲降级至「\(fb.title)」。")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }

            if !slot.referenceText.isEmpty {
                Text("参考文本：\(slot.referenceText)")
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .lineLimit(2)
            }

            HStack(spacing: 10) {
                Button("导入 WAV") {
                    activePick = PickRequest(emotion: slot.emotion, isSemantic: false)
                }
                .buttonStyle(.bordered)
                .controlSize(.small)
                .disabled(busy)

                Button("用该情绪试听") {
                    guard let voice = selectedVoice else { return }
                    speech.previewEmotionRef(voice: voice, emotion: slot.emotion, preferences: draft)
                }
                .buttonStyle(.bordered)
                .controlSize(.small)
                .disabled(busy || speech.importing)

                Spacer()

                Menu("更多") {
                    Button("导入语义 .bin（可选）") {
                        activePick = PickRequest(emotion: slot.emotion, isSemantic: true)
                    }
                    Button("编辑参考文本（可选）") {
                        textDraft = slot.referenceText
                        editingTextSlot = slot.emotion
                    }
                    if slot.hasUserOverride || slot.hasPromptSemantic || !slot.referenceText.isEmpty {
                        Divider()
                        Button("清除恢复默认", role: .destructive) {
                            clearSlot(slot.emotion)
                        }
                    }
                }
                .font(.caption)
                .disabled(busy)
            }
        }
        .padding(.vertical, 4)
    }

    private func badgeColor(_ badge: EmotionSlotBadge) -> Color {
        switch badge {
        case .unconfigured: return .secondary
        case .bundled: return .blue
        case .acoustic: return .orange
        case .full: return .green
        }
    }

    private func refreshStatuses() {
        guard let voice = selectedVoice else {
            statuses = []
            return
        }
        let mRoot = speech.modelRoot(for: voice)
        statuses = speech.emotionRefStore.allStatuses(voiceID: voice.id, modelRoot: mRoot)
    }

    private func handlePick(_ result: Result<URL?, Error>, request: PickRequest) {
        guard let voice = selectedVoice else { return }
        switch result {
        case .failure(let err):
            errorMessage = err.localizedDescription
        case .success(let url):
            guard let url = url else { return }
            busy = true
            errorMessage = nil
            notice = ""
            let store = speech.emotionRefStore
            let mRoot = speech.modelRoot(for: voice)
            Task {
                do {
                    if request.isSemantic {
                        _ = try await Task.detached(priority: .userInitiated) {
                            try store.importPromptSemantic(from: url, voiceID: voice.id, modelRoot: mRoot, emotion: request.emotion)
                        }.value
                        speech.invalidateEmotionRefs(voiceID: voice.id, emotion: request.emotion)
                        notice = "已导入「\(request.emotion.title)」语义特征 .bin。"
                    } else {
                        let imported = try await Task.detached(priority: .userInitiated) {
                            try store.importAudio(from: url, voiceID: voice.id, modelRoot: mRoot, emotion: request.emotion)
                        }.value
                        speech.invalidateEmotionRefs(voiceID: voice.id, emotion: request.emotion)
                        notice = imported.durationWarning
                            ?? String(format: "已导入「%@」参考音频（%.1fs，32kHz 单声道 WAV）。", request.emotion.title, imported.durationSeconds)
                    }
                    refreshStatuses()
                } catch {
                    errorMessage = error.localizedDescription
                }
                busy = false
            }
        }
    }

    private func saveReferenceText(for emotion: SpeechEmotion) {
        guard let voice = selectedVoice else { return }
        do {
            _ = try speech.emotionRefStore.saveReferenceText(textDraft, voiceID: voice.id, modelRoot: speech.modelRoot(for: voice), emotion: emotion)
            speech.invalidateEmotionRefs(voiceID: voice.id, emotion: emotion)
            editingTextSlot = nil
            errorMessage = nil
            notice = "已更新「\(emotion.title)」参考文本。"
            refreshStatuses()
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func clearSlot(_ emotion: SpeechEmotion) {
        guard let voice = selectedVoice else { return }
        do {
            _ = try speech.emotionRefStore.deleteSlot(voiceID: voice.id, modelRoot: speech.modelRoot(for: voice), emotion: emotion)
            speech.invalidateEmotionRefs(voiceID: voice.id, emotion: emotion)
            errorMessage = nil
            notice = "已清除「\(emotion.title)」自定义槽位并恢复默认。"
            refreshStatuses()
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}
