import Foundation
import XCTest
@testable import QibanCompanion

final class Wave5COfficeHubTests: XCTestCase {
    private final class AtomicClock: @unchecked Sendable {
        private let lock = NSLock()
        private var current: Int64
        init(_ initial: Int64) { self.current = initial }
        func next(step: Int64 = 1_000) -> Int64 {
            lock.lock()
            defer { lock.unlock() }
            current += step
            return current
        }
    }

    @MainActor
    func testEdgeQuickRailCustomizationGuardrailsMigrationAndPersistence() {
        let suiteName = "qiban.w5c.rail.\(UUID().uuidString)"
        guard let defaults = UserDefaults(suiteName: suiteName) else {
            XCTFail("Failed to allocate isolated UserDefaults suite")
            return
        }
        defer { defaults.removePersistentDomain(forName: suiteName) }

        // 1. Default layout includes `.office` immediately below `.chat`
        let store = EdgeQuickRailStore(defaults: defaults, key: "rail_cfg")
        XCTAssertEqual(store.visibleSlots, [.chat, .office, .partner, .stage, .ar, .table, .settings])

        // 2. Reorder & hide non-core + core slots
        XCTAssertTrue(store.moveSlot(.office, offset: -1))
        XCTAssertEqual(store.visibleSlots.first, .office)
        XCTAssertTrue(store.setVisible(.partner, false))
        XCTAssertTrue(store.setVisible(.stage, false))
        XCTAssertTrue(store.setVisible(.ar, false))
        XCTAssertTrue(store.setVisible(.table, false))
        XCTAssertTrue(store.setVisible(.settings, false))
        XCTAssertTrue(store.setVisible(.office, false))

        // 3. Anti-lockout guardrail: hiding the final remaining core slot (.chat) must be rejected
        XCTAssertFalse(store.canHide(.chat))
        XCTAssertFalse(store.setVisible(.chat, false))
        XCTAssertEqual(store.visibleSlots, [.chat])

        // 4. Persistence survives fresh EdgeQuickRailStore reload
        let reloaded = EdgeQuickRailStore(defaults: defaults, key: "rail_cfg")
        XCTAssertEqual(reloaded.visibleSlots, [.chat])
        XCTAssertEqual(reloaded.orderedSlots.first, .office)

        // 5. Reset restores full default order with `.office` below `.chat`
        reloaded.resetToDefault()
        XCTAssertEqual(reloaded.visibleSlots, EdgeQuickRailSlot.defaultOrder)

        // 6. Legacy upgrade migration: old config without `office` smoothly inserts `.office` below `.chat` and visible
        let legacyJSON = #"{"version":1,"order":["chat","partner","stage","ar","table","settings"],"hidden":["table"]}"#
        defaults.set(legacyJSON, forKey: "rail_legacy")
        let migrated = EdgeQuickRailStore(defaults: defaults, key: "rail_legacy")
        XCTAssertEqual(migrated.orderedSlots[0], .chat)
        XCTAssertEqual(migrated.orderedSlots[1], .office)
        XCTAssertTrue(migrated.isVisible(.office))
        XCTAssertFalse(migrated.isVisible(.table))

        // 7. Tampered JSON hiding ALL slots automatically un-hides `.chat`
        let tamperedJSON = #"{"version":1,"knownSlots":["chat","office","partner","stage","ar","table","settings"],"order":["chat","office","partner","stage","ar","table","settings"],"hidden":["chat","office","partner","stage","ar","table","settings"]}"#
        let healed = EdgeQuickRailLayoutSnapshot.decode(jsonString: tamperedJSON)
        XCTAssertEqual(healed.visibleSlots, [.chat])
    }

    func testOfficeFileCatalogSecurityDedupeSelfHealAndBackupExclusion() async throws {
        let root = FileManager.default.temporaryDirectory
            .appendingPathComponent("qiban-w5c-catalog-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: root) }

        let catalogDir = root.appendingPathComponent(OfficeFileCatalogStore.directoryName, isDirectory: true)
        let clock = AtomicClock(1_735_500_000_000)
        let store = OfficeFileCatalogStore(rootDirectory: catalogDir, nowMs: { clock.next() })

        // 1. Whitelist rejection & path traversal rejection
        XCTAssertThrowsError(try store.saveFile(fileName: "malware.exe", base64: nil, text: "bad"))
        XCTAssertThrowsError(try store.saveFile(fileName: "script.sh", base64: nil, text: "echo hi"))
        XCTAssertThrowsError(try store.saveFile(fileName: "../escape.txt", base64: nil, text: "no"))
        XCTAssertThrowsError(try store.saveFile(fileName: "sub/nested.docx", base64: nil, text: "no"))
        XCTAssertThrowsError(try store.saveFile(fileName: "win\\path.txt", base64: nil, text: "no"))
        XCTAssertThrowsError(try store.saveFile(fileName: "ctrl\u{0007}bad.txt", base64: nil, text: "no"))
        XCTAssertThrowsError(try store.saveFile(fileName: "noext", base64: nil, text: "no"))

        // 2. Hard 32 MiB size ceiling rejection (no huge allocation needed for base64 length check)
        let oversizedText = String(repeating: "A", count: OfficeFileCatalogStore.maxFileBytes + 1)
        XCTAssertThrowsError(try store.saveFile(fileName: "huge.txt", base64: nil, text: oversizedText))

        // 3. Valid saves across categories + duplicate filename auto-numbering + manifest.json collision guard
        let doc1 = try store.saveFile(
            fileName: "季度复盘.docx",
            base64: Data("PK\u{0003}\u{0004}docx1".utf8).base64EncodedString(),
            text: nil,
            conversationId: "private:office_1",
            conversationTitle: "Q4 汇报讨论",
            messageId: "msg_1",
            source: "docgen",
            summary: "2 节 · 1 表格"
        )
        XCTAssertEqual(doc1.entry.fileName, "季度复盘.docx")
        XCTAssertEqual(doc1.entry.category, "word")

        let doc2 = try store.saveFile(
            fileName: "季度复盘.docx",
            base64: Data("PK\u{0003}\u{0004}docx2".utf8).base64EncodedString(),
            text: nil,
            conversationId: "private:office_1",
            conversationTitle: "Q4 汇报讨论",
            messageId: "msg_2",
            source: "docgen"
        )
        XCTAssertEqual(doc2.entry.fileName, "季度复盘 (2).docx")

        let manifestCollision = try store.saveFile(
            fileName: "manifest.json",
            base64: nil,
            text: #"{"hello":"world"}"#,
            conversationId: "private:office_2",
            conversationTitle: "配置导出",
            source: "docgen"
        )
        XCTAssertEqual(manifestCollision.entry.fileName, "manifest (2).json")
        XCTAssertEqual(manifestCollision.entry.category, "chart")

        let txtSaved = try store.saveFile(
            fileName: "会议纪要.txt",
            base64: nil,
            text: "第一行结论\n第二行待办",
            conversationId: "private:office_2",
            conversationTitle: "周例会",
            source: "docgen"
        )
        XCTAssertEqual(txtSaved.entry.category, "text")

        let chartCsv = try store.saveFile(
            fileName: "营收趋势.csv",
            base64: nil,
            text: "维度,数值\nQ1,100",
            conversationId: "private:office_1",
            conversationTitle: "Q4 汇报讨论",
            source: "chart"
        )
        XCTAssertEqual(chartCsv.entry.category, "chart")

        // 4. Descending createdAt order + category & query filtering + readFile
        let listed = try store.listFiles()
        XCTAssertEqual(listed.totalCount, 5)
        XCTAssertEqual(listed.items.first?.id, chartCsv.entry.id)
        XCTAssertEqual(listed.items.last?.id, doc1.entry.id)

        let wordOnly = try store.listFiles(category: "word")
        XCTAssertEqual(wordOnly.items.count, 2)
        let byConv = try store.listFiles(query: "周例会")
        XCTAssertEqual(byConv.items.count, 1)
        XCTAssertEqual(byConv.items.first?.fileName, "会议纪要.txt")

        let readTxt = try store.readFile(id: txtSaved.entry.id)
        XCTAssertEqual(readTxt.text, "第一行结论\n第二行待办")

        // 5. Self-healing list automatically prunes entries whose disk file disappeared
        let vanishedURL = catalogDir.appendingPathComponent(doc2.entry.fileName)
        try FileManager.default.removeItem(at: vanishedURL)
        let afterHeal = try store.listFiles()
        XCTAssertEqual(afterHeal.totalCount, 4)
        XCTAssertFalse(afterHeal.items.contains { $0.id == doc2.entry.id })

        // 6. Strict exclusion from `.qbackup` v2 export
        let archiveDir = root.appendingPathComponent("Archive", isDirectory: true)
        let chatDir = root.appendingPathComponent("ChatModule", isDirectory: true)
        let assistDir = root.appendingPathComponent("AssistantCore", isDirectory: true)
        let chatStoreURL = chatDir.appendingPathComponent("chat-store.sqlite3")
        let chatStore = ChatMessageStore(url: chatStoreURL, notificationCenter: NotificationCenter())
        let memoryIndex = UnifiedMemoryIndex(
            url: root.appendingPathComponent("UnifiedMemoryIndex/memory.sqlite3"),
            notificationCenter: NotificationCenter()
        )
        let assistantMemory = AssistantMemoryStore(
            databaseURL: assistDir.appendingPathComponent("assistant-memory.sqlite3"),
            chatStoreURL: chatStoreURL
        )
        defer {
            chatStore.close()
            memoryIndex.close()
            assistantMemory.close()
        }
        let localStore = await MainActor.run {
            LocalStore(directory: archiveDir, readKey: { "" })
        }
        let archiveBytes = try await MainActor.run { try localStore.archiveData() }
        let env = QibanBackupEnvironment(
            chatLibrary: ChatModuleLibrary(directory: chatDir),
            chatStore: chatStore,
            stickerLibrary: CharacterStickerLibrary(directory: chatDir.appendingPathComponent("stickers", isDirectory: true)),
            memoryIndex: memoryIndex,
            assistantMemoryStore: assistantMemory,
            assistantTaskStore: AssistantTaskStore(fileURL: assistDir.appendingPathComponent("tasks.json")),
            appVersion: "0.49.0"
        )
        let backupURL = root.appendingPathComponent("verify-exclude.qbackup")
        let exportRes = try await QibanBackupExporter.exportOffMainAsync(
            archiveSource: .encodedData(archiveBytes),
            to: backupURL,
            environment: env
        )
        let reader = try StreamingZipReader(url: exportRes.fileURL)
        let entryNames = reader.entries.map(\.name)
        XCTAssertFalse(entryNames.contains { $0.contains("QibanOfficeFiles") || $0.contains("季度复盘") || $0.contains("会议纪要") })

        // 7. Single delete & clearAll
        let del = try store.deleteFile(id: doc1.entry.id)
        XCTAssertTrue(del.deleted)
        XCTAssertEqual(del.totalCount, 3)

        let cleared = try store.clearAll()
        XCTAssertEqual(cleared, 3)
        let emptyList = try store.listFiles()
        XCTAssertEqual(emptyList.totalCount, 0)
        XCTAssertEqual(emptyList.totalBytes, 0)
    }
}
