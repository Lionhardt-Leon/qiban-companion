import Foundation

/// MainActor bridge connecting `ChatModuleController` (`lanTransfer*` commands) to the
/// isolated temporary `LanTransferServer`, `LanTransferInboxStore`, and existing native importers.
@MainActor
final class LanTransferBridge {
    private static let supportedCommands: Set<String> = [
        "lanTransferStart",
        "lanTransferStatus",
        "lanTransferStop",
        "lanTransferRotatePin",
        "lanTransferImportItem",
        "lanTransferDeleteItem"
    ]

    let inboxStore: LanTransferInboxStore
    let server: LanTransferServer

    init(
        inboxStore: LanTransferInboxStore = LanTransferInboxStore(),
        kbBridge: AssistantKbBridge = .shared
    ) {
        self.inboxStore = inboxStore
        self.server = LanTransferServer(
            inboxStore: inboxStore,
            kbStagingRoot: AssistantKbImportGuard.defaultStagingRoot,
            kbImporter: { fileURL, filename, folderName in
                var req: [String: Any] = [
                    "filePath": fileURL.path,
                    "filename": filename
                ]
                if let folderName, !folderName.isEmpty {
                    req["name"] = folderName
                }
                return try kbBridge.store.importDocument(req)
            }
        )
    }

    static func handlesCommand(_ command: String) -> Bool {
        supportedCommands.contains(command)
    }

    func stop() {
        server.stopSync()
    }

    func handle(
        _ command: String,
        body: [String: Any],
        store: LocalStore,
        speech: CompanionSpeech,
        onPresentationChanged: @escaping @MainActor () -> Void
    ) async throws -> [String: Any] {
        switch command {
        case "lanTransferStart":
            let snap = try await server.start()
            return snap.toDictionary(
                inboxItems: inboxStore.listInboxItems(),
                kbRecords: inboxStore.listKbRecords()
            )
        case "lanTransferStatus":
            let snap = await server.status()
            return snap.toDictionary(
                inboxItems: inboxStore.listInboxItems(),
                kbRecords: inboxStore.listKbRecords()
            )
        case "lanTransferStop":
            let snap = await server.stop()
            return snap.toDictionary(
                inboxItems: inboxStore.listInboxItems(),
                kbRecords: inboxStore.listKbRecords()
            )
        case "lanTransferRotatePin":
            let snap = await server.rotatePin()
            return snap.toDictionary(
                inboxItems: inboxStore.listInboxItems(),
                kbRecords: inboxStore.listKbRecords()
            )
        case "lanTransferDeleteItem":
            if body["clearAll"] as? Bool == true {
                let cleared = inboxStore.clearAllItems()
                let snap = await server.status()
                var dict = snap.toDictionary(
                    inboxItems: inboxStore.listInboxItems(),
                    kbRecords: inboxStore.listKbRecords()
                )
                dict["cleared"] = cleared
                return dict
            }
            let itemId = (body["itemId"] as? String) ?? ""
            let deleted = inboxStore.deleteItem(id: itemId)
            let snap = await server.status()
            var dict = snap.toDictionary(
                inboxItems: inboxStore.listInboxItems(),
                kbRecords: inboxStore.listKbRecords()
            )
            dict["deleted"] = deleted
            return dict
        case "lanTransferImportItem":
            let itemId = (body["itemId"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            return try await importInboxItem(
                id: itemId,
                store: store,
                speech: speech,
                onPresentationChanged: onPresentationChanged
            )
        default:
            throw CompanionError.message("不支持的局域网快传指令。")
        }
    }

    private func importInboxItem(
        id: String,
        store: LocalStore,
        speech: CompanionSpeech,
        onPresentationChanged: @escaping @MainActor () -> Void
    ) async throws -> [String: Any] {
        guard let found = inboxStore.item(id: id) else {
            throw CompanionError.message("收件箱中未找到该项目，可能已被删除。")
        }
        let item = found.item
        let fileURL = found.fileURL
        let message: String
        var didRestoreBackup = false
        var shouldRemoveFromInbox = true

        switch item.ext.lowercased() {
        case "qbackup":
            let result = try await QibanBackupRestorer.restoreAsync(from: fileURL, store: store)
            didRestoreBackup = true
            let ver = result.detectedFormat == .v2Zip ? "v2 ZIP" : "v1 JSON"
            message = "已从收件箱恢复备份（\(ver)：\(result.restoredConversations) 会话 / \(result.restoredMessages) 消息），本机密钥已保留。"
        case "qvoice":
            message = try await importVoicePack(fileURL: fileURL, speech: speech)
        case "qstage":
            try await Task.detached(priority: .userInitiated) {
                try PortraitLibrary().install(fileURL)
            }.value
            onPresentationChanged()
            message = "官方 2D 动态立绘「\(item.filename)」已导入，可在主页和面对面模式中使用。"
        case "qcards":
            let res = try await Task.detached(priority: .userInitiated) {
                try CardGameLibrary().install(fileURL)
            }.value
            message = "牌桌视听包「\(res.title)」已导入（\(res.characters) 角色 / \(res.images) 图页）。"
        case "qmotion":
            try await Task.detached(priority: .userInitiated) {
                let data = try Data(contentsOf: fileURL)
                _ = try SnowbreakLibrary().saveUniversalMotions(data)
            }.value
            message = "通用 3D / AR 动作包「\(item.filename)」已导入，所有 3D 角色均可使用。"
        case "snowbreak":
            let installedChar = try await importSnowbreakPack(fileURL: fileURL)
            message = "3D 角色包「\(installedChar)」已导入，返回主页即可切换加载。"
        case "qchat":
            shouldRemoveFromInbox = false
            message = "通讯前端已内置于本版 App，无需再导入 .qchat 模块，可直接删除此收件箱条目。"
        default:
            throw CompanionError.message("不支持的离线包格式：.\(item.ext)")
        }

        if shouldRemoveFromInbox {
            inboxStore.deleteItem(id: item.id)
        }
        if didRestoreBackup {
            NotificationCenter.default.post(name: QibanBackupPolicy.didRestoreNotification, object: nil)
        }
        let snap = await server.status()
        var out = snap.toDictionary(
            inboxItems: inboxStore.listInboxItems(),
            kbRecords: inboxStore.listKbRecords()
        )
        out["imported"] = shouldRemoveFromInbox
        out["restoredBackup"] = didRestoreBackup
        out["itemId"] = item.id
        out["message"] = message
        return out
    }

    private func importVoicePack(fileURL: URL, speech: CompanionSpeech) async throws -> String {
        guard speech.tryBeginImporting() else {
            throw CompanionError.message("当前正在导入其他语音包，请稍候重试。")
        }
        defer { speech.endImporting() }
        speech.stop()
        await speech.worker.unload()
        let library = speech.library
        let fastLibrary = speech.fastLibrary
        let kind: String = try await Task.detached(priority: .userInitiated) {
            let probe = try StoredVoiceArchive(url: fileURL)
            let raw = try probe.read("manifest.json", limit: 512 * 1024)
            let header = (try? JSONSerialization.jsonObject(with: raw)) as? [String: Any]
            let schema = (header?["schema"] as? String) ?? ""
            if schema == "qiban-qwen3-voice/1" || schema == "qiban-qwen3-tts/1" || schema.hasPrefix("qiban-qwen3") {
                throw CompanionError.message("该实验格式已废弃，请改用 GPT-SoVITS 或极速轻量化语音包。")
            }
            if schema == "qiban-fast-voice/1" {
                _ = try fastLibrary.importPackage(fileURL) { _ in }
                return "fast"
            }
            _ = try library.importPackage(fileURL) { _ in }
            return "hq"
        }.value
        speech.reload()
        return kind == "fast"
            ? "极速轻量化离线语音包已导入，已保留原有高保真音色。"
            : "高保真离线语音包已导入，可在配音设置中选用。"
    }

    private func importSnowbreakPack(fileURL: URL) async throws -> String {
        try await Task.detached(priority: .userInitiated) {
            let reader = try StreamingZipReader(url: fileURL)
            guard let manifestEntry = reader.entry(named: "manifest.json") else {
                throw CompanionError.message("角色包缺少 manifest.json，请检查文件完整性。")
            }
            let (manifestData, _) = try reader.readEntryData(manifestEntry, maxBytes: 4 * 1024 * 1024)
            guard let obj = (try? JSONSerialization.jsonObject(with: manifestData)) as? [String: Any],
                  let schema = obj["schema"] as? String,
                  ["snowbreak-collection/1", "snowbreak-skin/1", "snowbreak-chibi-collection/1"].contains(schema),
                  let charID = obj["characterId"] as? String,
                  SnowbreakLibrary.supportedCharacters.contains(charID) else {
                throw CompanionError.message("角色包版本或角色标识不受支持。")
            }
            let library = SnowbreakLibrary()
            let staged = try library.stageFile(fileURL)
            try library.commit(staged, characterID: charID)
            return charID
        }.value
    }
}
