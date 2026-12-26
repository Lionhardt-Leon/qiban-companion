import XCTest
import UIKit
import CryptoKit
@testable import QibanCompanion

final class ChatModuleLibraryTests: XCTestCase {
    func testQuotaUsesEncodedTotalAndLegacyRecoveryPreservesOriginals() throws {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at:root) }
        let library = ChatModuleLibrary(directory:root,stateLimit:180)
        let large = String(repeating:"中文",count:19)
        try library.persist(key:"fritia_a",value:large)
        XCTAssertThrowsError(try library.persist(key:"fritia_b",value:large))
        XCTAssertEqual(try library.state(),["fritia_a":large])
        try library.persist(key:"fritia_a",value:"short")
        try library.persist(key:"fritia_b",value:large)
        try library.persist(key:"fritia_b",value:nil)
        XCTAssertEqual(try library.state(),["fritia_a":"short"])

        let legacy = ChatModuleLibrary(directory:root)
        try legacy.persist(key:"fritia_a",value:large)
        try legacy.persist(key:"fritia_b",value:large)
        XCTAssertThrowsError(try library.state())
        let output=root.appendingPathComponent("recovery")
        try library.exportStateRecords(to:output)
        let exported=try FileManager.default.contentsOfDirectory(at:output,includingPropertiesForKeys:nil)
        XCTAssertEqual(exported.count,2)
        for file in exported {
            let original=root.appendingPathComponent("state").appendingPathComponent(file.lastPathComponent)
            XCTAssertEqual(try Data(contentsOf:file),try Data(contentsOf:original))
        }
        try library.persist(key:"fritia_b",value:nil)
        XCTAssertEqual(try library.state(),["fritia_a":large])
    }

    func testConcurrentFinalSlotDoesNotOverfillArchive() throws {
        let root=FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer {try? FileManager.default.removeItem(at:root)}
        let library=ChatModuleLibrary(directory:root,stateLimit:160)
        DispatchQueue.concurrentPerform(iterations:8) { i in
            do { try library.persist(key:"fritia_\(i)",value:String(repeating:"x",count:90)) }
            catch is ChatModuleLibrary.CapacityError {}
            catch { XCTFail(error.localizedDescription) }
        }
        XCTAssertEqual(try library.state().count,1)
    }

    func testVaultWhitelistProtectsAllSevenKeysAndPreservesManagedTokens() throws {
        let vaultKeys = [
            "fritia-settings", "fritia_archive_sync", "fritia_mcp_tool_config",
            "fritia_settings", "fritia_archive_config", "fritia_mcp_config", "fritia_tool_config"
        ]
        let tokenRef = "qiban-vault:" + String(repeating: "a", count: 64)
        for key in vaultKeys {
            // Missing valid service baseUrl with plaintext secret must be rejected (no plaintext fallthrough).
            XCTAssertThrowsError(try ChatModuleVault.protect(#"{"apiKey":"sk-plain-secret"}"#, key: key), "vault must reject plaintext secret without baseUrl for \(key)")
            // Managed sentinel on qiban.app and already-tokenized vault refs pass through safely.
            let managed = try ChatModuleVault.protect(#"{"baseUrl":"https://qiban.app/v1","apiKey":"qiban-app-managed"}"#, key: key)
            XCTAssertTrue(managed.contains("qiban-app-managed"))
            let tokenized = try ChatModuleVault.protect(#"{"baseUrl":"https://api.example.com/v1","apiKey":"\#(tokenRef)"}"#, key: key)
            XCTAssertTrue(tokenized.contains(tokenRef))
        }
        // Non-vault fritia_ state keys pass through verbatim without parsing errors.
        let raw = "用户通讯数据"
        XCTAssertEqual(try ChatModuleVault.protect(raw, key: "fritia_next_chat_store"), raw)
    }

    func testBuiltInChatShellIsDefaultAndBundlesAllRealAdapters() throws {
        // Built-in chat-shell is the sole default communications frontend with zero external import needed.
        let builtIn = try XCTUnwrap(ChatShellConfig.builtInSiteURL())
        XCTAssertEqual(ChatShellConfig.resolveSiteRoot(), builtIn)

        let indexHTML = try String(contentsOf: builtIn.appendingPathComponent("index.html"), encoding: .utf8)
        XCTAssertTrue(indexHTML.contains("<head>"))
        XCTAssertTrue(indexHTML.contains("adapter/bridge.js"))
        XCTAssertTrue(indexHTML.contains("js/ui_boot.js"))
        XCTAssertTrue(FileManager.default.fileExists(atPath: builtIn.appendingPathComponent("js/ui_boot.js").path))
        XCTAssertFalse(FileManager.default.fileExists(atPath: builtIn.appendingPathComponent("RULES.md").path))

        // Verify ALL 11 shared adapter files are real non-symlink copies with zero ../../chat-adapter dev shims.
        let sharedAdapters = [
            "bridge.js", "kv-cache.js", "identity.js", "message-ops.js", "contact-repair.js",
            "session-ops.js", "kb-memory-core.js", "stickers-core.js", "gal-state.js",
            "roundtable-pool.js", "group-tts.js"
        ]
        for name in sharedAdapters {
            let fileURL = builtIn.appendingPathComponent("adapter").appendingPathComponent(name)
            let vals = try fileURL.resourceValues(forKeys: [.isRegularFileKey, .isSymbolicLinkKey])
            XCTAssertEqual(vals.isRegularFile, true, "adapter/\(name) must be a regular file in bundle")
            XCTAssertEqual(vals.isSymbolicLink, false, "adapter/\(name) must not be a symlink")
            let content = try String(contentsOf: fileURL, encoding: .utf8)
            XCTAssertFalse(content.contains("../../chat-adapter"), "adapter/\(name) must not keep dev shim path")
            XCTAssertFalse(content.contains("GPL-3.0"), "adapter/\(name) must not carry GPL-3.0 header")
        }

        // Verify BOTH stage2d runtime files are real non-symlink copies with zero ../../web/stage2d dev shims.
        for name in ["player.mjs", "skeleton.mjs"] {
            let fileURL = builtIn.appendingPathComponent("stage2d").appendingPathComponent(name)
            let vals = try fileURL.resourceValues(forKeys: [.isRegularFileKey, .isSymbolicLinkKey])
            XCTAssertEqual(vals.isRegularFile, true, "stage2d/\(name) must be a regular file in bundle")
            XCTAssertEqual(vals.isSymbolicLink, false, "stage2d/\(name) must not be a symlink")
            let content = try String(contentsOf: fileURL, encoding: .utf8)
            XCTAssertFalse(content.contains("../../web/stage2d"), "stage2d/\(name) must not keep dev shim path")
        }

        let bridgeJS = try String(contentsOf: builtIn.appendingPathComponent("adapter/bridge.js"), encoding: .utf8)
        XCTAssertTrue(bridgeJS.contains("messageHandlers"), "postBuildScripts must stage real chat-adapter/bridge.js")
        let kvCacheJS = try String(contentsOf: builtIn.appendingPathComponent("adapter/kv-cache.js"), encoding: .utf8)
        XCTAssertTrue(kvCacheJS.contains("applyDepth0Tail"), "postBuildScripts must stage real chat-adapter/kv-cache.js")
    }

    func testExtractPdfTextRespectsLimitsAndRejectsInvalidData() throws {
        let bounds = CGRect(x: 0, y: 0, width: 320, height: 240)
        let renderer = UIGraphicsPDFRenderer(bounds: bounds)
        let pdfData = renderer.pdfData { ctx in
            let attrs: [NSAttributedString.Key: Any] = [.font: UIFont.systemFont(ofSize: 16)]
            ctx.beginPage()
            NSString(string: "Qiban Phase 5 PDF Page One").draw(at: CGPoint(x: 20, y: 20), withAttributes: attrs)
            ctx.beginPage()
            NSString(string: "Second Page Secret Details").draw(at: CGPoint(x: 20, y: 20), withAttributes: attrs)
        }
        let full = try ChatModuleController.extractPdfTextData(pdfData, maxPages: 10, maxChars: 120_000)
        XCTAssertEqual(full.pageCount, 2)
        XCTAssertEqual(full.extractedPages, 2)
        XCTAssertFalse(full.truncated)
        XCTAssertTrue(full.text.contains("Qiban Phase 5 PDF Page One"))
        XCTAssertTrue(full.text.contains("Second Page Secret Details"))

        let capped = try ChatModuleController.extractPdfTextData(pdfData, maxPages: 1, maxChars: 120_000)
        XCTAssertEqual(capped.extractedPages, 1)
        XCTAssertTrue(capped.truncated)
        XCTAssertFalse(capped.text.contains("Second Page"))

        XCTAssertThrowsError(try ChatModuleController.extractPdfTextData(Data("not a pdf".utf8)))
    }

    func testExportStateRecordsExcludesGroupPoolApiKeys() throws {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: root) }
        let library = ChatModuleLibrary(directory: root)
        let poolSecret = "sk-ios-group-pool-extra-secret-999"
        let ttsSecret = "sk-ios-group-tts-extra-secret-888"
        var vaultMem: [String: Data] = [:]
        let poolJson = #"{"coordinationMode":"parallel","extraKeysText":"\#(poolSecret)\nsk-second-key | https://api.example.com/v1 | gpt-4o"}"#
        let ttsJson = #"{"enabled":true,"extraTtsEndpointsText":"https://tts.example.com/v1/audio/speech | \#(ttsSecret) | tts-1 | alloy"}"#
        let protectedPool = try ChatModuleVault.protect(poolJson, key: "fritia_qiban_group_pool_v1", defaultBase: "https://api.main.example.com/v1") { id, data in vaultMem[id] = data }
        let protectedTts = try ChatModuleVault.protect(ttsJson, key: "fritia_qiban_group_tts_v1") { id, data in vaultMem[id] = data }
        XCTAssertFalse(protectedPool.contains(poolSecret))
        XCTAssertFalse(protectedPool.contains("sk-second-key"))
        XCTAssertTrue(protectedPool.contains("qiban-vault:"))
        XCTAssertFalse(protectedTts.contains(ttsSecret))
        XCTAssertTrue(protectedTts.contains("qiban-vault:"))
        XCTAssertEqual(vaultMem.count, 3)
        XCTAssertFalse(ChatModuleVault.hasPlaintextSecret(protectedPool, key: "fritia_qiban_group_pool_v1"))
        XCTAssertFalse(ChatModuleVault.hasPlaintextSecret(protectedTts, key: "fritia_qiban_group_tts_v1"))
        XCTAssertTrue(ChatModuleVault.hasPlaintextSecret(poolJson, key: "fritia_qiban_group_pool_v1"))
        XCTAssertTrue(ChatModuleVault.hasPlaintextSecret(ttsJson, key: "fritia_qiban_group_tts_v1"))
        // Idempotent on re-protect without re-touching Keychain.
        XCTAssertEqual(try ChatModuleVault.protect(protectedPool, key: "fritia_qiban_group_pool_v1"), protectedPool)
        XCTAssertEqual(try ChatModuleVault.protect(protectedTts, key: "fritia_qiban_group_tts_v1"), protectedTts)

        try library.persist(key: "fritia_qiban_group_pool_v1", value: protectedPool)
        try library.persist(key: "fritia_qiban_group_tts_v1", value: protectedTts)
        try library.persist(key: "fritia_qiban_native_archive", value: #"{"schemaVersion":3,"memories":"dup"}"#)
        try library.persist(key: "fritia_next_chat_store", value: #"{"version":1,"conversations":[]}"#)

        XCTAssertTrue(ChatModuleVault.isExcludedFromExport("fritia_qiban_group_pool_v1"))
        XCTAssertTrue(ChatModuleVault.isExcludedFromExport("fritia_qiban_group_tts_v1"))
        XCTAssertTrue(ChatModuleVault.isExcludedFromExport("fritia_qiban_native_archive"))
        let sanitized = try ChatModuleVault.sanitizeStorageForExport(try library.state())
        XCTAssertNil(sanitized["fritia_qiban_group_pool_v1"])
        XCTAssertNil(sanitized["fritia_qiban_group_tts_v1"])
        XCTAssertNil(sanitized["fritia_qiban_native_archive"])
        XCTAssertNotNil(sanitized["fritia_next_chat_store"])

        let output = root.appendingPathComponent("recovery-export")
        try library.exportStateRecords(to: output)
        let exported = try FileManager.default.contentsOfDirectory(at: output, includingPropertiesForKeys: nil)
        XCTAssertEqual(exported.count, 1)
        for file in exported {
            let text = try String(contentsOf: file, encoding: .utf8)
            XCTAssertFalse(text.contains("fritia_qiban_group_pool_v1"))
            XCTAssertFalse(text.contains("fritia_qiban_group_tts_v1"))
            XCTAssertFalse(text.contains("fritia_qiban_native_archive"))
            XCTAssertFalse(text.contains(poolSecret))
            XCTAssertFalse(text.contains(ttsSecret))
            XCTAssertTrue(text.contains("fritia_next_chat_store"))
        }

        // Verify reusable API URLSession helper preserves ephemeral / NoRedirects / timeout settings.
        let session = APIClient.makeSession(timeout: 120)
        defer { session.invalidateAndCancel() }
        XCTAssertNil(session.configuration.httpCookieStorage)
        XCTAssertNil(session.configuration.urlCache)
        XCTAssertEqual(session.configuration.timeoutIntervalForResource, 120)
        XCTAssertTrue(session.delegate is NoRedirects)
    }

    @MainActor
    func testChatBootstrapIncludesUserDescriptionAndOmitsNativeArchive() throws {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: root) }
        let store = LocalStore(directory: root)
        try store.prepareChatSharing()
        var next = store.archive
        next.settings.personas?.userDescription = "喜欢深夜听雨的工程师"
        try store.commit(next)
        let bootstrap = try store.chatBootstrap()
        XCTAssertEqual(bootstrap["userDescription"] as? String, "喜欢深夜听雨的工程师")
        XCTAssertNil(bootstrap["nativeArchive"])
        let capabilities = try XCTUnwrap(bootstrap["capabilities"] as? [String: Any])
        XCTAssertEqual(capabilities["chatMessageStore"] as? Bool, true)
        XCTAssertEqual(capabilities["unifiedMemory"] as? Bool, true)
        XCTAssertEqual(capabilities["localMemoryApi"] as? Bool, true)
    }

    func testCoreDiagnosticsReportCompletenessAndZeroSecretRedaction() throws {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: root) }
        try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
        let archiveURL = root.appendingPathComponent("archive-v1.json")
        try Data("{\"schemaVersion\":3}".utf8).write(to: archiveURL)
        let lib = ChatModuleLibrary(directory: root.appendingPathComponent("ChatModule"))
        try lib.persist(key: "fritia_next_chat_store", value: #"{"version":1,"conversations":[]}"#)
        try lib.persist(key: "fritia_long_term_memory", value: String(repeating: "L", count: 512))

        let (storage, hygiene) = CoreDiagnostics.collectStorageAndHygiene(archiveURL: archiveURL, chatLibrary: lib)
        XCTAssertEqual(storage["archiveFile"] as? String, "archive-v1.json")
        XCTAssertEqual(hygiene["groupTtsProtected"] as? Bool, true)
        XCTAssertEqual(hygiene["groupPoolProtected"] as? Bool, true)
        XCTAssertEqual(hygiene["plaintextLeakDetected"] as? Bool, false)
        let dead = try XCTUnwrap(storage["legacyDeadWeight"] as? [String: Any])
        XCTAssertGreaterThanOrEqual((dead["totalBytes"] as? Int) ?? 0, 512)

        let fakeSecret = "sk-core-diag-ios-secret-123456"
        let fakeVault = "qiban-vault:" + String(repeating: "b", count: 64)
        let synthRow: [String: Any] = ["ts": "now", "engine": "hq", "voiceID": "v1", "backend": "CoreML", "fallback": false, "elapsedMs": 120.0, "audioSec": 2.0, "rtf": 0.06, "ok": true]
        let fakeTtsOnnx: [String: Any] = ["sharedBertResident": false, "recentSyntheses": [synthRow]]
        let snowRow: [String: Any] = ["mounted": true, "visible": true, "ready": true, "paused": false, "terminatedCount": 0]
        let fakeWebviews: [String: Any] = ["snowbreak": snowRow]
        let fakeThermal: [String: Any] = ["thermalState": "nominal", "lowPowerMode": false, "renderMode": "balanced"]
        let fakeSnapshot: [String: Any] = [
            "schema": CoreDiagnostics.schema,
            "generatedAt": CoreDiagnostics.isoTimestamp(),
            "platform": "ios",
            "appVersion": "1.0",
            "device": "iPhone test \(fakeSecret) \(fakeVault)",
            "memory": CoreDiagnostics.shared.memoryProbe(),
            "stage": ["activeEngine": "snowbreak"],
            "mainThread": CoreDiagnostics.shared.mainThreadProbe(),
            "storage": storage,
            "ttsOnnx": fakeTtsOnnx,
            "webviews": fakeWebviews,
            "thermalBudget": fakeThermal,
            "hygiene": hygiene
        ]
        let md = CoreDiagnostics.renderMarkdown(snapshot: fakeSnapshot)
        XCTAssertTrue(md.contains("qiban-core-diag/1"))
        XCTAssertTrue(md.contains("## 1. 内存占用（memory）"))
        XCTAssertTrue(md.contains("## 8. 安全卫生与 Vault 校验（hygiene）"))
        XCTAssertFalse(md.contains(fakeSecret))
        XCTAssertFalse(md.contains(fakeVault))
        XCTAssertFalse(md.contains("qiban-vault:"))

        // Simulator-safe memoryProbe check: when os_proc_available_memory() returns 0,
        // availableMemoryMB renders cleanly without misleading "0.0 MB" or "— MB".
        var simSnapshot = fakeSnapshot
        let simMemory: [String: Any] = [
            "physFootprintMB": 142.5,
            "availableMemorySupported": false,
            "availableMemoryBytes": NSNull(),
            "availableMemoryMB": NSNull(),
            "physicalMemoryMB": 4096.0,
            "headroomRatio": NSNull()
        ]
        simSnapshot["memory"] = simMemory
        let simMd = CoreDiagnostics.renderMarkdown(snapshot: simSnapshot)
        XCTAssertTrue(simMd.contains("不可用"))
        XCTAssertFalse(simMd.contains("— MB"))
    }

    func testStateMigratesLegacyPlaintextGroupTtsAndGroupPoolOnDisk() throws {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: root) }
        let chatDir = root.appendingPathComponent("ChatModule", isDirectory: true)
        let stateDir = chatDir.appendingPathComponent("state", isDirectory: true)
        try FileManager.default.createDirectory(at: stateDir, withIntermediateDirectories: true)
        let archiveURL = root.appendingPathComponent("archive-v1.json")
        try Data("{\"schemaVersion\":3}".utf8).write(to: archiveURL)

        struct RawRecord: Codable { let key: String; let value: String }
        func writeLegacy(_ key: String, _ value: String) throws -> URL {
            let name = SHA256.hash(data: Data(key.utf8)).map { String(format: "%02x", $0) }.joined() + ".json"
            let url = stateDir.appendingPathComponent(name)
            try JSONEncoder().encode(RawRecord(key: key, value: value)).write(to: url, options: .atomic)
            return url
        }

        let legacyTtsSecret = "sk-legacy-disk-tts-secret-4242"
        let legacyPoolSecret = "sk-legacy-disk-pool-secret-5353"
        let settingsJson = #"{"defaultChatProviderId":"custom","chatProviders":[{"id":"custom","baseUrl":"https://provider.example.invalid/v1","apiKey":"qiban-vault:\#(String(repeating: "d", count: 64))"}]}"#
        _ = try writeLegacy("fritia_settings", settingsJson)
        let ttsFile = try writeLegacy("fritia_qiban_group_tts_v1", #"{"enabled":true,"extraTtsEndpointsText":"https://tts.example.invalid/v1/audio/speech | \#(legacyTtsSecret) | tts-1 | nova"}"#)
        let poolFile = try writeLegacy("fritia_qiban_group_pool_v1", #"{"coordinationMode":"parallel","extraKeysText":"\#(legacyPoolSecret)"}"#)

        let lib = ChatModuleLibrary(directory: chatDir)
        let (_, beforeHygiene) = CoreDiagnostics.collectStorageAndHygiene(archiveURL: archiveURL, chatLibrary: lib)
        XCTAssertEqual(beforeHygiene["status"] as? String, "fail")
        XCTAssertEqual(beforeHygiene["plaintextLeakDetected"] as? Bool, true)
        let beforeLeaks = try XCTUnwrap(beforeHygiene["plaintextLeakKeys"] as? [String])
        XCTAssertEqual(beforeLeaks, ["fritia_qiban_group_pool_v1", "fritia_qiban_group_tts_v1"])

        var vaultMem: [String: Data] = [:]
        let migrated = try lib.state { id, data in vaultMem[id] = data }
        XCTAssertEqual(vaultMem.count, 2)
        XCTAssertFalse((migrated["fritia_qiban_group_tts_v1"] ?? "").contains(legacyTtsSecret))
        XCTAssertTrue((migrated["fritia_qiban_group_tts_v1"] ?? "").contains("qiban-vault:"))
        XCTAssertFalse((migrated["fritia_qiban_group_pool_v1"] ?? "").contains(legacyPoolSecret))
        XCTAssertTrue((migrated["fritia_qiban_group_pool_v1"] ?? "").contains("qiban-vault:"))

        // Verify disk files were atomically rewritten with zero plaintext remaining.
        let diskTts = try String(contentsOf: ttsFile, encoding: .utf8)
        let diskPool = try String(contentsOf: poolFile, encoding: .utf8)
        XCTAssertFalse(diskTts.contains(legacyTtsSecret))
        XCTAssertTrue(diskTts.contains("qiban-vault:"))
        XCTAssertFalse(diskPool.contains(legacyPoolSecret))
        XCTAssertTrue(diskPool.contains("qiban-vault:"))

        // Verify pure pool key inherited defaultChatProviderId baseUrl from fritia_settings.
        let vaultObjects = vaultMem.values.compactMap { (try? JSONSerialization.jsonObject(with: $0)) as? [String: String] }
        XCTAssertTrue(vaultObjects.contains { $0["base"] == "https://provider.example.invalid/v1" && $0["value"] == legacyPoolSecret })

        let (_, afterHygiene) = CoreDiagnostics.collectStorageAndHygiene(archiveURL: archiveURL, chatLibrary: lib)
        XCTAssertEqual(afterHygiene["status"] as? String, "pass")
        XCTAssertEqual(afterHygiene["plaintextLeakDetected"] as? Bool, false)
    }
}
