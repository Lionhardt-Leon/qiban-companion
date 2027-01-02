import AVFoundation
import Foundation
import UIKit
import WebKit

/// Centralized bridge mounting, loopback server route composition, chunked file transfer
/// staging, and native chat-bridge helpers extracted from `ChatModuleController`.
/// Keeps `ChatModuleController` slim while preserving 100% identical runtime semantics.
@MainActor
final class ChatModuleBridgeRegistry {
    private struct WriteSession {
        let handle: FileHandle
        let url: URL
        let expected: Int
        var written: Int
    }

    private(set) var toolProxyRouter: ToolProxyRouter?
    private(set) var assistantTaskBridge: AssistantTaskBridge?
    private var streamingTtsBridge: StreamingTtsBridgeHandler?
    let lanTransferBridge = LanTransferBridge()
    let officeFilesBridge = OfficeFilesBridge()
    let officeInputBridge = OfficeInputBridge()
    let officeVoiceNoteBridge = OfficeVoiceNoteBridge()
    let audiobookRemote = KbAudiobookRemoteController()
    private var writes: [String: WriteSession] = [:]
    var pendingAssistantSessionId: String?
    var pendingCompanionTarget: CompanionNotificationTarget?
    var pendingOpenAssistantHome = false

    func makeServer(
        siteRoot: URL,
        store: LocalStore,
        library: ChatModuleLibrary
    ) -> ChatModuleServer {
        let toolRouter = toolProxyRouter ?? ToolProxyRouter.makeForController(
            store: store,
            chatLibrary: library
        )
        self.toolProxyRouter = toolRouter
        let taskBridge = assistantTaskBridge ?? AssistantTaskBridge.shared
        self.assistantTaskBridge = taskBridge

        let basePost = ToolProxyRouter.composePostHandlers(
            existing: ChatMessageLoopback.composeAsyncHandlers(chatLibrary: library),
            toolRouter: toolRouter
        )
        let assistantPost = AssistantMemoryStore.composePostHandlers(
            existing: AssistantTaskBridge.composePostHandlers(
                existing: basePost,
                taskBridge: taskBridge
            ),
            memoryStore: .shared
        )
        return ChatModuleServer(
            root: siteRoot,
            presentationRoot: PortraitLibrary().directory,
            stickerRoot: CharacterStickerLibrary().directory,
            asyncPostHandler: AssistantKbBridge.composePostHandlers(
                existing: assistantPost,
                kbBridge: .shared
            ),
            asyncGetHandler: toolRouter.makeAsyncGetHandler()
        )
    }

    func invalidateToolKeyCache(forPersistedKey key: String) {
        toolProxyRouter?.invalidateKeyCache(forPersistedKey: key)
    }

    func activeStreamingTtsBridge(
        speech: CompanionSpeech,
        preferencesProvider: @escaping @MainActor @Sendable () -> SpeechPreferences,
        emitEvent: @escaping @MainActor @Sendable ([String: Any]) async -> Void
    ) -> StreamingTtsBridgeHandler {
        if let existing = streamingTtsBridge {
            return existing
        }
        let handler = StreamingTtsBridgeHandler(
            speech: speech,
            preferencesProvider: preferencesProvider,
            emitEvent: emitEvent
        )
        streamingTtsBridge = handler
        return handler
    }

    func beginFile(_ body: [String: Any], tempRoot: URL) throws -> [String: Any] {
        guard writes.count < 2,
              let size = body["size"] as? Int,
              (1...(256 * 1024 * 1024)).contains(size),
              let name = body["name"] as? String,
              name.count <= 180 else {
            throw CompanionError.message("导出文件无效或超过256MB。")
        }
        let safe = URL(fileURLWithPath: name).lastPathComponent
        guard !safe.isEmpty, safe != ".", safe != ".." else {
            throw CompanionError.message("导出文件名无效。")
        }
        let id = UUID().uuidString
        let folder = tempRoot.appendingPathComponent(id, isDirectory: true)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let url = folder.appendingPathComponent(safe)
        guard FileManager.default.createFile(
            atPath: url.path,
            contents: nil,
            attributes: [.protectionKey: FileProtectionType.complete]
        ) else {
            throw CompanionError.message("无法创建导出临时文件。")
        }
        writes[id] = WriteSession(
            handle: try FileHandle(forWritingTo: url),
            url: url,
            expected: size,
            written: 0
        )
        return ["id": id, "chunkBytes": 65536]
    }

    func writeChunk(_ body: [String: Any]) throws -> [String: Any] {
        guard let id = body["id"] as? String,
              var write = writes[id],
              let rawB64 = body["data"] as? String,
              rawB64.utf8.count <= 174_780,
              let data = Data(base64Encoded: rawB64),
              data.count <= 128 * 1024,
              body["offset"] as? Int == write.written,
              write.written + data.count <= write.expected else {
            throw CompanionError.message("导出分块顺序或大小不一致。")
        }
        try write.handle.write(contentsOf: data)
        write.written += data.count
        writes[id] = write
        return ["written": write.written]
    }

    func takeCompletedFile(_ body: [String: Any]) throws -> (url: URL, written: Int) {
        guard let id = body["id"] as? String,
              let write = writes.removeValue(forKey: id) else {
            throw CompanionError.message("导出文件未完整写入。")
        }
        guard write.written == write.expected else {
            try? write.handle.close()
            try? FileManager.default.removeItem(at: write.url.deletingLastPathComponent())
            throw CompanionError.message("导出文件未完整写入。")
        }
        try write.handle.close()
        return (write.url, write.written)
    }

    func stageFileForKbImport(fileURL: URL, written: Int) throws -> [String: Any] {
        let dir = AssistantKbImportGuard.defaultStagingRoot
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let staged = dir.appendingPathComponent("\(UUID().uuidString)_\(fileURL.lastPathComponent)")
        try FileManager.default.moveItem(at: fileURL, to: staged)
        try? FileManager.default.removeItem(at: fileURL.deletingLastPathComponent())
        return ["staged": true, "filePath": staged.path, "size": written]
    }

    func cancelFile(_ body: [String: Any]) {
        if let id = body["id"] as? String,
           let write = writes.removeValue(forKey: id) {
            try? write.handle.close()
            try? FileManager.default.removeItem(at: write.url)
        }
    }

    func dispose() {
        officeVoiceNoteBridge.stopIfActive()
        lanTransferBridge.stop()
        audiobookRemote.invalidate()
        streamingTtsBridge?.stopIfInitialized(reason: .explicitStop)
        streamingTtsBridge = nil
        pendingAssistantSessionId = nil
        pendingCompanionTarget = nil
        pendingOpenAssistantHome = false
        for write in writes.values {
            try? write.handle.close()
        }
        writes.removeAll()
    }

    static func listVoices(store: LocalStore, speech: CompanionSpeech) -> [String: Any] {
        let prefs = store.archive.settings.speech ?? SpeechPreferences()
        let remote = store.archive.settings.services?.tts
        return [
            "language": prefs.language,
            "remoteEnabled": remote?.enabled == true,
            "remoteVoice": remote?.voice ?? "",
            "remoteProtocol": remote?.apiProtocol.rawValue ?? "",
            "qwen3Voices": [] as [[String: String]],
            "fastVoices": speech.fastVoices.map {
                ["id": "fast:" + $0.id, "title": $0.title + "（极速）", "language": $0.language]
            },
            "voices": speech.voices.map {
                ["id": "hq:" + $0.id, "title": $0.title, "language": $0.language]
            }
        ]
    }

    static func configureAudioRoute(_ body: [String: Any]) -> [String: Any] {
        let active = body["active"] as? Bool ?? true
        let bluetoothOnly = body["bluetoothOnly"] as? Bool ?? true
        let speakerphone = body["speakerphone"] as? Bool ?? !bluetoothOnly
        let session = AVAudioSession.sharedInstance()
        do {
            if active {
                let opts: AVAudioSession.CategoryOptions = (!bluetoothOnly && speakerphone)
                    ? [.defaultToSpeaker, .allowBluetooth, .allowBluetoothA2DP]
                    : [.allowBluetooth, .allowBluetoothA2DP]
                try session.setCategory(.playAndRecord, mode: .default, options: opts)
                try session.setActive(true)
                try? session.overrideOutputAudioPort((!bluetoothOnly && speakerphone) ? .speaker : .none)
            } else {
                // .allowBluetooth is illegal with .playback (OSStatus -50); use empty options for clean A2DP/speaker playback.
                try session.setCategory(.playback, mode: .spokenAudio, options: [])
                try? session.overrideOutputAudioPort(.none)
            }
        } catch {}
        let connected = CompanionSpeech.isBluetoothOrHeadphonesConnected()
        let name = session.currentRoute.outputs.first?.portName ?? ""
        return ["connected": connected, "routeName": name, "blocked": bluetoothOnly && !connected]
    }

    static func analyzeSticker(
        _ body: [String: Any],
        suspended: Bool,
        store: LocalStore
    ) async throws -> [String: Any] {
        guard !suspended else { throw CompanionError.message("App 已挂起。") }
        let name = body["name"] as? String ?? ""
        let label = body["label"] as? String ?? ""
        let characterName = body["characterName"] as? String ?? ""
        let cardID = (body["cardID"] as? String).flatMap(UUID.init(uuidString:))
        let stickerID = body["stickerID"] as? String
        let imageData: Data
        let originalName: String
        let currentLabel: String
        if let cardID = cardID,
           let stickerID = stickerID,
           !stickerID.isEmpty,
           (body["dataUrl"] as? String)?.isEmpty != false {
            let loaded = try CharacterStickerLibrary().imageData(stickerID: stickerID, for: cardID)
            imageData = loaded.data
            originalName = loaded.item.originalName
            currentLabel = label.isEmpty ? loaded.item.label : label
        } else if let dataUrl = body["dataUrl"] as? String,
                  dataUrl.utf8.count <= (CharacterStickerLibrary.maxImageBytes * 4 / 3) + 128,
                  let comma = dataUrl.firstIndex(of: ","),
                  let decoded = Data(base64Encoded: String(dataUrl[dataUrl.index(after: comma)...])),
                  decoded.count <= CharacterStickerLibrary.maxImageBytes {
            imageData = decoded
            originalName = name
            currentLabel = label
        } else {
            throw CompanionError.message("无法读取待识别的表情图片。")
        }
        let settings = store.archive.settings
        let mainKey = (try? store.mainKey()) ?? ""
        let result = try await StickerVisionAnalyzer.analyze(
            imageData: imageData,
            originalName: originalName,
            currentLabel: currentLabel,
            characterName: characterName,
            settings: settings,
            mainKey: mainKey
        )
        if let cardID = cardID, let stickerID = stickerID, !stickerID.isEmpty {
            _ = try? CharacterStickerLibrary().updateMetadata(
                stickerID: stickerID,
                label: result.label,
                tags: result.tags,
                details: result.details,
                background: result.background,
                usage: result.usage,
                analyzed: true,
                for: cardID
            )
        }
        return [
            "label": result.label,
            "tags": result.tags,
            "details": result.details,
            "background": result.background,
            "usage": result.usage,
            "analyzed": true
        ]
    }

    static func topPresenter() -> UIViewController? {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        let root = scenes.first(where: { $0.activationState == .foregroundActive })?
            .windows.first(where: { $0.isKeyWindow })?.rootViewController
            ?? scenes.first?.windows.first?.rootViewController
        var current = root
        while let presented = current?.presentedViewController {
            current = presented
        }
        return current
    }

    static func presentAlert(message: String, completion: @escaping () -> Void) {
        guard let presenter = topPresenter() else { completion(); return }
        let alert = UIAlertController(title: "提示", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "好", style: .default) { _ in completion() })
        presenter.present(alert, animated: true)
    }

    static func presentConfirm(message: String, completion: @escaping (Bool) -> Void) {
        guard let presenter = topPresenter() else { completion(false); return }
        let alert = UIAlertController(title: "确认操作", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "取消", style: .cancel) { _ in completion(false) })
        alert.addAction(UIAlertAction(title: "确认", style: .destructive) { _ in completion(true) })
        presenter.present(alert, animated: true)
    }

    static func presentPrompt(prompt: String, defaultText: String?, completion: @escaping (String?) -> Void) {
        guard let presenter = topPresenter() else { completion(nil); return }
        let alert = UIAlertController(title: prompt, message: nil, preferredStyle: .alert)
        alert.addTextField { $0.text = defaultText }
        alert.addAction(UIAlertAction(title: "取消", style: .cancel) { _ in completion(nil) })
        alert.addAction(UIAlertAction(title: "确定", style: .default) { _ in
            completion(alert.textFields?.first?.text)
        })
        presenter.present(alert, animated: true)
    }
}
