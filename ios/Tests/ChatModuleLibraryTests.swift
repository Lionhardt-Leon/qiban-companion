import XCTest
import UIKit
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
        let poolJson = #"{"coordinationMode":"parallel","extraKeysText":"\#(poolSecret)\nsk-second-key | https://api.example.com/v1 | gpt-4o"}"#
        try library.persist(key: "fritia_qiban_group_pool_v1", value: poolJson)
        try library.persist(key: "fritia_qiban_native_archive", value: #"{"schemaVersion":3,"memories":"dup"}"#)
        try library.persist(key: "fritia_next_chat_store", value: #"{"version":1,"conversations":[]}"#)

        XCTAssertTrue(ChatModuleVault.isExcludedFromExport("fritia_qiban_group_pool_v1"))
        XCTAssertTrue(ChatModuleVault.isExcludedFromExport("fritia_qiban_native_archive"))
        let sanitized = try ChatModuleVault.sanitizeStorageForExport(try library.state())
        XCTAssertNil(sanitized["fritia_qiban_group_pool_v1"])
        XCTAssertNil(sanitized["fritia_qiban_native_archive"])
        XCTAssertNotNil(sanitized["fritia_next_chat_store"])

        let output = root.appendingPathComponent("recovery-export")
        try library.exportStateRecords(to: output)
        let exported = try FileManager.default.contentsOfDirectory(at: output, includingPropertiesForKeys: nil)
        XCTAssertEqual(exported.count, 1)
        for file in exported {
            let text = try String(contentsOf: file, encoding: .utf8)
            XCTAssertFalse(text.contains("fritia_qiban_group_pool_v1"))
            XCTAssertFalse(text.contains("fritia_qiban_native_archive"))
            XCTAssertFalse(text.contains(poolSecret))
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
}
