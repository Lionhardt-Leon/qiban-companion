import Foundation
import XCTest
@testable import QibanCompanion

final class Wave5BAssistantBackupTests: XCTestCase {
    private struct Sandbox {
        let root: URL
        let store: LocalStore
        let chatLibrary: ChatModuleLibrary
        let chatStore: ChatMessageStore
        let stickerLibrary: CharacterStickerLibrary
        let memoryIndex: UnifiedMemoryIndex
        let assistantMemory: AssistantMemoryStore
        let assistantTasks: AssistantTaskStore

        var env: QibanBackupEnvironment {
            QibanBackupEnvironment(
                chatLibrary: chatLibrary,
                chatStore: chatStore,
                stickerLibrary: stickerLibrary,
                memoryIndex: memoryIndex,
                assistantMemoryStore: assistantMemory,
                assistantTaskStore: assistantTasks,
                appVersion: "0.49.0"
            )
        }

        func close() {
            chatStore.close()
            memoryIndex.close()
            assistantMemory.close()
        }
    }

    @MainActor
    private func makeSandbox(_ prefix: String) throws -> Sandbox {
        let root = FileManager.default.temporaryDirectory
            .appendingPathComponent("\(prefix)-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
        let store = LocalStore(directory: root.appendingPathComponent("Archive", isDirectory: true), readKey: { "" })
        let chatDir = root.appendingPathComponent("ChatModule", isDirectory: true)
        let chatLibrary = ChatModuleLibrary(directory: chatDir)
        let chatStoreURL = chatDir.appendingPathComponent("chat-store.sqlite3")
        let chatStore = ChatMessageStore(url: chatStoreURL, notificationCenter: NotificationCenter())
        let stickerLibrary = CharacterStickerLibrary(directory: chatDir.appendingPathComponent("stickers", isDirectory: true))
        let memoryIndex = UnifiedMemoryIndex(
            url: root.appendingPathComponent("UnifiedMemoryIndex/memory.sqlite3"),
            notificationCenter: NotificationCenter()
        )
        let assistDir = root.appendingPathComponent("AssistantCore", isDirectory: true)
        let assistantMemory = AssistantMemoryStore(
            databaseURL: assistDir.appendingPathComponent("assistant-memory.sqlite3"),
            chatStoreURL: chatStoreURL
        )
        let assistantTasks = AssistantTaskStore(fileURL: assistDir.appendingPathComponent("tasks.json"))
        return Sandbox(
            root: root, store: store, chatLibrary: chatLibrary, chatStore: chatStore,
            stickerLibrary: stickerLibrary, memoryIndex: memoryIndex,
            assistantMemory: assistantMemory, assistantTasks: assistantTasks
        )
    }

    @MainActor
    func testExportIncludesAssistantBundleWithZeroSecretsZeroVaultKeysAndZeroKbFiles() async throws {
        let src = try makeSandbox("w5b-export-src")
        defer {
            src.close()
            try? FileManager.default.removeItem(at: src.root)
        }

        // Seed assistant private chat in SQLite for recall verification
        let patchData = try JSONSerialization.data(withJSONObject: [
            "activeConversationId": "private:assist_1",
            "upsertConversations": [[
                "id": "private:assist_1", "type": "private", "title": "季度预算助手", "mode": "assistant"
            ]]
        ])
        _ = try await src.chatStore.patchMetaAsync(patchJSON: patchData)
        let msgData = try JSONSerialization.data(withJSONObject: [[
            "id": "am_hist_1", "role": "user", "text": "季度差旅预算上限调整为三万元", "createdAt": 1_735_100_000_000
        ]])
        _ = try await src.chatStore.upsertMessagesAsync(convId: "private:assist_1", messagesJSON: msgData)

        // Seed whitebox memory items (+ one poisoned secret item that MUST be stripped)
        _ = src.assistantMemory.saveProfile(id: "am_work_1", category: "work", content: "输出优先使用表格对比")
        _ = src.assistantMemory.saveProfile(id: "am_pref_1", category: "preference", content: "金额保留两位小数")
        _ = src.assistantMemory.saveProfile(id: "am_leak_1", category: "other", content: "临时密钥 sk-muststrip123456")

        // Seed tasks including OS calendar handle that MUST be stripped
        let created = try await src.assistantTasks.create(AssistantTaskCreateInput(
            title: "提交季度财报", notes: "核对费用明细", kind: .reminder,
            dueAtMs: 1_736_000_000_000, repeatRule: .weekly, sessionId: "private:assist_1"
        ))
        _ = try await src.assistantTasks.markCalendarSynced(id: created.id, osEventId: "EK-EVENT-DEVICE-ONLY-777")
        _ = try await src.assistantTasks.create(AssistantTaskCreateInput(
            title: "整理备忘", notes: "汇总要点", kind: .memo, dueAtMs: nil, repeatRule: .none, sessionId: nil
        ))

        // Seed ALL 9 Vault keys with tokenized credentials + whitelisted officePrefs + decoy KB/cache files
        let srcToken = "qiban-vault:" + String(repeating: "a", count: 64)
        let settingsObj: [String: Any] = [
            "baseUrl": "https://api.deepseek.com/v1",
            "apiKey": srcToken,
            "temperature": 0.85,
            "assistantSystemPrompt": "严谨财务与研发办公助手",
            "assistantParams": [
                "temperature": 0.2, "frequencyPenalty": 0.05, "presencePenalty": 0,
                "reasoningEffort": "high", "maxTokens": 12_000, "thinkingMaxTokens": 48_000,
                "stream": true, "historyLimit": 160, "autoSummaryEnabled": true,
                "autoSummaryLazyEnabled": true, "backgroundLightModelEnabled": true,
                "backgroundLightModel": "deepseek-chat", "tailSaverEnabled": false,
                "softTokenThreshold": 40_000, "hardTokenThreshold": 80_000, "lazyIdleMinutes": 30,
                "autoSummaryMsgThreshold": 70, "autoSummaryTokenThreshold": 24_000,
                "autoSummaryKeepRecent": 24, "skipCompanionTuning": true,
                "apiKey": "sk-injected-must-drop", "baseUrl": "https://evil.example.com"
            ]
        ]
        let settingsRaw = String(decoding: try JSONSerialization.data(withJSONObject: settingsObj), as: UTF8.self)
        _ = try src.chatLibrary.persist(key: "fritia_settings", value: settingsRaw)

        let toolCfgObj: [String: Any] = [
            "overseasSearch": true,
            "serperApiKey": "qiban-vault:" + String(repeating: "b", count: 64),
            "search": ["overseasSearch": true, "serperApiKey": "qiban-vault:" + String(repeating: "c", count: 64)]
        ]
        let toolCfgRaw = String(decoding: try JSONSerialization.data(withJSONObject: toolCfgObj), as: UTF8.self)
        _ = try src.chatLibrary.persist(key: "fritia_tool_config", value: toolCfgRaw)
        for vaultKey in ChatModuleVault.protectedKeys where vaultKey != "fritia_settings" && vaultKey != "fritia_tool_config" {
            let val = #"{"baseUrl":"https://api.example.com/v1","apiKey":"\#(srcToken)"}"#
            _ = try src.chatLibrary.persist(key: vaultKey, value: val)
        }

        // Plant decoy KB raw text & sidecar index that MUST NEVER enter .qbackup v2
        let kbDir = src.root.appendingPathComponent("AssistantCore/KnowledgeFolders/book1", isDirectory: true)
        try FileManager.default.createDirectory(at: kbDir, withIntermediateDirectories: true)
        try Data("百万字原著正文禁止进备份".utf8).write(to: kbDir.appendingPathComponent("ch01.txt"))
        try Data("sidecar".utf8).write(to: src.root.appendingPathComponent("AssistantCore/kb-index.sqlite3"))

        let backupURL = src.root.appendingPathComponent("w5b-export.qbackup")
        let exported = try await QibanBackupExporter.exportAsync(store: src.store, to: backupURL, environment: src.env)
        XCTAssertNotNil(exported.manifest.entries[AssistantBackupCodec.entryName])

        let reader = try StreamingZipReader(url: backupURL)
        let names = Set(reader.entries.map(\.name))
        XCTAssertTrue(names.contains(AssistantBackupCodec.entryName))
        XCTAssertFalse(names.contains(where: { $0.contains("KnowledgeFolders") || $0.contains("kb-index.sqlite3") || $0.contains("assistant-memory.sqlite3") || $0.contains("QibanToolMediaCache") }))
        for vaultKey in ChatModuleVault.protectedKeys {
            XCTAssertFalse(names.contains("chat-state/\(ChatModuleLibrary.stateRecordFilename(forKey: vaultKey))"))
        }

        let bundleEntry = try XCTUnwrap(reader.entry(named: AssistantBackupCodec.entryName))
        let (bundleData, _) = try reader.readEntryData(bundleEntry, maxBytes: AssistantBackupCodec.maxBundleBytes)
        let bundleText = String(decoding: bundleData, as: UTF8.self)
        XCTAssertFalse(bundleText.contains("sk-"))
        XCTAssertFalse(bundleText.contains("Bearer "))
        XCTAssertFalse(bundleText.contains("qiban-vault:"))
        XCTAssertFalse(bundleText.contains("serperApiKey"))
        XCTAssertFalse(bundleText.contains("EK-EVENT-DEVICE-ONLY-777"))
        XCTAssertFalse(bundleText.contains("osEventId"))
        XCTAssertFalse(bundleText.contains("api.deepseek.com"))

        let rootObj = try XCTUnwrap(JSONSerialization.jsonObject(with: bundleData) as? [String: Any])
        XCTAssertEqual((rootObj["schemaVersion"] as? NSNumber)?.intValue, 1)
        let wb = try XCTUnwrap(rootObj["whiteboxMemory"] as? String)
        XCTAssertTrue(wb.contains("输出优先使用表格对比"))
        XCTAssertTrue(wb.contains("金额保留两位小数"))
        let memItems = try XCTUnwrap(rootObj["memoryItems"] as? [[String: Any]])
        XCTAssertEqual(memItems.count, 2)
        let exportedTasks = try XCTUnwrap(rootObj["tasks"] as? [[String: Any]])
        XCTAssertEqual(exportedTasks.count, 2)
        let prefs = try XCTUnwrap(rootObj["officePrefs"] as? [String: Any])
        XCTAssertEqual(prefs["assistantSystemPrompt"] as? String, "严谨财务与研发办公助手")
        XCTAssertEqual(prefs["overseasSearch"] as? Bool, true)
        let ap = try XCTUnwrap(prefs["assistantParams"] as? [String: Any])
        XCTAssertEqual(ap.count, 20)
        XCTAssertNil(ap["apiKey"])
        XCTAssertNil(ap["baseUrl"])
        XCTAssertEqual((ap["thinkingMaxTokens"] as? NSNumber)?.intValue, 48_000)
    }

    @MainActor
    func testRestorePreservesTargetVaultSecretsAndRestoresAssistantDataAndFtsRecall() async throws {
        let src = try makeSandbox("w5b-rt-src")
        let dst = try makeSandbox("w5b-rt-dst")
        defer {
            src.close()
            dst.close()
            try? FileManager.default.removeItem(at: src.root)
            try? FileManager.default.removeItem(at: dst.root)
        }

        // Seed source assistant chat, memory, task, and officePrefs
        let patchData = try JSONSerialization.data(withJSONObject: [
            "activeConversationId": "private:assist_rt",
            "upsertConversations": [[
                "id": "private:assist_rt", "type": "private", "title": "项目排期", "mode": "assistant"
            ]]
        ])
        _ = try await src.chatStore.patchMetaAsync(patchJSON: patchData)
        let msgData = try JSONSerialization.data(withJSONObject: [[
            "id": "m_rt_1", "role": "user", "text": "星火里程碑评审定于周五下午两点", "createdAt": 1_735_200_000_000
        ]])
        _ = try await src.chatStore.upsertMessagesAsync(convId: "private:assist_rt", messagesJSON: msgData)
        _ = src.assistantMemory.saveProfile(id: "am_1", category: "work", content: "报告采用结论先行结构")
        let srcTask = try await src.assistantTasks.create(AssistantTaskCreateInput(
            title: "周五里程碑评审", notes: "准备PPT", kind: .plan,
            dueAtMs: 1_736_500_000_000, repeatRule: .none, sessionId: "private:assist_rt"
        ))
        _ = try await src.assistantTasks.markCalendarSynced(id: srcTask.id, osEventId: "EK-SRC-999")
        let srcSettings = #"{"assistantSystemPrompt":"简洁专业架构师助手","assistantParams":{"temperature":0.18,"reasoningEffort":"low","maxTokens":8192,"thinkingMaxTokens":36000,"historyLimit":140,"skipCompanionTuning":true}}"#
        _ = try src.chatLibrary.persist(key: "fritia_settings", value: srcSettings)
        _ = try src.chatLibrary.persist(key: "fritia_tool_config", value: #"{"overseasSearch":true}"#)

        let backupURL = src.root.appendingPathComponent("assistant-rt.qbackup")
        _ = try await QibanBackupExporter.exportAsync(store: src.store, to: backupURL, environment: src.env)

        // Pre-seed destination target machine with its OWN hardware Vault tokens & settings
        let targetMainToken = "qiban-vault:" + String(repeating: "d", count: 64)
        let targetSerperToken = "qiban-vault:" + String(repeating: "e", count: 64)
        let targetSettings = """
        {"baseUrl":"https://target-host.example.com/v1","apiKey":"\(targetMainToken)","temperature":0.92,"chatProviders":[{"id":"p_target","baseUrl":"https://target-host.example.com/v1","apiKey":"\(targetMainToken)","model":"deepseek-chat"}]}
        """
        let targetToolCfg = """
        {"overseasSearch":false,"serperApiKey":"\(targetSerperToken)","qweatherApiKey":"\(targetSerperToken)","search":{"overseasSearch":false,"serperApiKey":"\(targetSerperToken)"}}
        """
        _ = try dst.chatLibrary.persist(key: "fritia_settings", value: targetSettings)
        _ = try dst.chatLibrary.persist(key: "fritia_tool_config", value: targetToolCfg)

        // Restore into destination
        let restored = try await QibanBackupRestorer.restoreAsync(from: backupURL, store: dst.store, environment: dst.env)
        XCTAssertEqual(restored.detectedFormat, .v2Zip)

        // Verify target API keys & Vault tokens are 100% intact while officePrefs merged cleanly
        let dstSettingsRaw = try XCTUnwrap(try dst.chatLibrary.readRawValue(forKey: "fritia_settings"))
        let dstSettingsObj = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(dstSettingsRaw.utf8)) as? [String: Any])
        XCTAssertEqual(dstSettingsObj["apiKey"] as? String, targetMainToken)
        XCTAssertEqual(dstSettingsObj["baseUrl"] as? String, "https://target-host.example.com/v1")
        XCTAssertEqual((dstSettingsObj["temperature"] as? NSNumber)?.doubleValue ?? 0, 0.92, accuracy: 0.001)
        XCTAssertEqual(dstSettingsObj["assistantSystemPrompt"] as? String, "简洁专业架构师助手")
        let dstAp = try XCTUnwrap(dstSettingsObj["assistantParams"] as? [String: Any])
        XCTAssertEqual((dstAp["thinkingMaxTokens"] as? NSNumber)?.intValue, 36_000)
        XCTAssertEqual((dstAp["historyLimit"] as? NSNumber)?.intValue, 140)

        let dstToolRaw = try XCTUnwrap(try dst.chatLibrary.readRawValue(forKey: "fritia_tool_config"))
        let dstToolObj = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(dstToolRaw.utf8)) as? [String: Any])
        XCTAssertEqual(dstToolObj["serperApiKey"] as? String, targetSerperToken)
        XCTAssertEqual(dstToolObj["qweatherApiKey"] as? String, targetSerperToken)
        XCTAssertEqual(dstToolObj["overseasSearch"] as? Bool, true)
        let dstSearch = try XCTUnwrap(dstToolObj["search"] as? [String: Any])
        XCTAssertEqual(dstSearch["serperApiKey"] as? String, targetSerperToken)
        XCTAssertEqual(dstSearch["overseasSearch"] as? Bool, true)

        // Verify restored memory items + rebuilt FTS5 recall + stripped task calendar handle
        let dstMem = dst.assistantMemory.listProfile()
        XCTAssertEqual(dstMem.count, 1)
        XCTAssertEqual(dstMem.first?.content, "报告采用结论先行结构")
        let recall = dst.assistantMemory.recallHistory(query: "星火里程碑")
        XCTAssertFalse(recall.hits.isEmpty)

        let dstTasks = await dst.assistantTasks.list()
        XCTAssertEqual(dstTasks.tasks.count, 1)
        XCTAssertEqual(dstTasks.tasks.first?.title, "周五里程碑评审")
        XCTAssertEqual(dstTasks.tasks.first?.osEventId, "")
        XCTAssertEqual(dstTasks.tasks.first?.calendarSynced, false)
    }

    @MainActor
    func testLegacyV2WithoutAssistantBundleAndV1RestoreRemain100PercentCompatible() async throws {
        let src = try makeSandbox("w5b-legacy-src")
        let dst = try makeSandbox("w5b-legacy-dst")
        defer {
            src.close()
            dst.close()
            try? FileManager.default.removeItem(at: src.root)
            try? FileManager.default.removeItem(at: dst.root)
        }

        // Export legacy-shaped v2 (no assistant stores, no officePrefs -> no assistant/bundle.json entry)
        var legacyArchive = src.store.archive
        legacyArchive.schemaVersion = 3
        legacyArchive.memories = "旧版无助理条目v2"
        try src.store.commit(legacyArchive)
        let legacyEnv = QibanBackupEnvironment(
            chatLibrary: src.chatLibrary, chatStore: src.chatStore,
            stickerLibrary: src.stickerLibrary, memoryIndex: src.memoryIndex,
            assistantMemoryStore: nil, assistantTaskStore: nil, appVersion: "0.49.0"
        )
        let v2URL = src.root.appendingPathComponent("old-v2.qbackup")
        let exp = try await QibanBackupExporter.exportAsync(store: src.store, to: v2URL, environment: legacyEnv)
        XCTAssertNil(exp.manifest.entries[AssistantBackupCodec.entryName])

        // Pre-seed dst Vault token to prove legacy v2 restore preserves it safely without crashing
        let keepToken = "qiban-vault:" + String(repeating: "f", count: 64)
        _ = try dst.chatLibrary.persist(key: "fritia_settings", value: #"{"apiKey":"\#(keepToken)","baseUrl":"https://keep.example.com/v1"}"#)
        let resV2 = try await QibanBackupRestorer.restoreAsync(from: v2URL, store: dst.store, environment: dst.env)
        XCTAssertEqual(resV2.detectedFormat, .v2Zip)
        XCTAssertEqual(dst.store.archive.memories, "旧版无助理条目v2")
        let keptSettings = try XCTUnwrap(try dst.chatLibrary.readRawValue(forKey: "fritia_settings"))
        XCTAssertTrue(keptSettings.contains(keepToken))

        // Restore legacy v1 bare JSON
        var v1Archive = LocalArchive()
        v1Archive.schemaVersion = 3
        v1Archive.memories = "旧版v1兼容"
        let v1URL = src.root.appendingPathComponent("old-v1.json")
        try JSONEncoder().encode(v1Archive).write(to: v1URL)
        let resV1 = try await QibanBackupRestorer.restoreAsync(from: v1URL, store: dst.store, environment: dst.env)
        XCTAssertEqual(resV1.detectedFormat, .v1Json)
        XCTAssertEqual(dst.store.archive.memories, "旧版v1兼容")
    }
}
