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

    func testRetainsOnePreviousProgramAndLeavesStateDuringUpgradeAndRollback() throws {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory:true)
        let files = FileManager.default
        let library = ChatModuleLibrary(directory:root)
        defer { try? files.removeItem(at:root) }

        func program(_ url: URL, label: String) throws {
            let site = url.appendingPathComponent("site", isDirectory:true)
            try files.createDirectory(at:site,withIntermediateDirectories:true)
            try label.write(to:site.appendingPathComponent("index.html"),atomically:true,encoding:.utf8)
            try ChatModuleInfo.packageSHA256.write(to:url.appendingPathComponent("package.sha256"),atomically:true,encoding:.utf8)
        }

        let unknown = root.appendingPathComponent("previous-" + UUID().uuidString, isDirectory:true)
        try files.createDirectory(at:unknown,withIntermediateDirectories:true)
        try library.persist(key:"fritia_test",value:"用户通讯数据")
        try program(library.current,label:"original")
        XCTAssertThrowsError(try library.replaceCurrent(with:root.appendingPathComponent("missing-stage")))
        XCTAssertTrue(library.installed)

        for i in 0..<3 {
            let stage = root.appendingPathComponent("staging-" + UUID().uuidString,isDirectory:true)
            try program(stage,label:"upgrade \(i)")
            try library.replaceCurrent(with:stage)
            XCTAssertTrue(library.installed)
            let previous = try files.contentsOfDirectory(at:root,includingPropertiesForKeys:nil).filter {
                $0.lastPathComponent.hasPrefix("previous-") && $0.lastPathComponent != unknown.lastPathComponent
            }
            XCTAssertEqual(previous.count,1)
            let backup = try XCTUnwrap(previous.first).appendingPathComponent("site/index.html")
            XCTAssertEqual(try String(contentsOf:backup,encoding:.utf8), i == 0 ? "original" : "upgrade \(i-1)")
            XCTAssertEqual(try library.state()["fritia_test"],"用户通讯数据")
            XCTAssertTrue(files.fileExists(atPath:unknown.path))
        }
    }

    func testBuiltInChatShellBundleAndToggleRouting() throws {
        let suite = "qiban.chatshell.test." + UUID().uuidString
        let defs = try XCTUnwrap(UserDefaults(suiteName: suite))
        defer { defs.removePersistentDomain(forName: suite) }

        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        defer { try? FileManager.default.removeItem(at: root) }
        let library = ChatModuleLibrary(directory: root)

        // Default off: resolves nil when legacy .qchat is not installed
        XCTAssertFalse(ChatShellConfig.useBuiltIn(defaults: defs))
        XCTAssertNil(ChatShellConfig.resolveSiteRoot(library: library, defaults: defs))

        // Verify built-in chat-shell bundle resources & CSP/Android <head> invariants
        let builtIn = try XCTUnwrap(ChatShellConfig.builtInSiteURL())
        let indexHTML = try String(contentsOf: builtIn.appendingPathComponent("index.html"), encoding: .utf8)
        XCTAssertTrue(indexHTML.contains("<head>"))
        XCTAssertTrue(indexHTML.contains("adapter/bridge.js"))
        XCTAssertTrue(indexHTML.contains("js/ui_boot.js"))
        XCTAssertTrue(FileManager.default.fileExists(atPath: builtIn.appendingPathComponent("js/ui_boot.js").path))

        // Verify ALL 7 shared adapter files are real non-symlink copies with zero ../../chat-adapter dev shims
        let sharedAdapters = ["bridge.js", "kv-cache.js", "identity.js", "message-ops.js", "contact-repair.js", "session-ops.js", "kb-memory-core.js"]
        for name in sharedAdapters {
            let fileURL = builtIn.appendingPathComponent("adapter").appendingPathComponent(name)
            let vals = try fileURL.resourceValues(forKeys: [.isRegularFileKey, .isSymbolicLinkKey])
            XCTAssertEqual(vals.isRegularFile, true, "adapter/\(name) must be a regular file in bundle")
            XCTAssertEqual(vals.isSymbolicLink, false, "adapter/\(name) must not be a symlink")
            let content = try String(contentsOf: fileURL, encoding: .utf8)
            XCTAssertFalse(content.contains("../../chat-adapter"), "adapter/\(name) must not keep dev shim path")
        }
        let bridgeJS = try String(contentsOf: builtIn.appendingPathComponent("adapter/bridge.js"), encoding: .utf8)
        XCTAssertTrue(bridgeJS.contains("messageHandlers"), "postBuildScripts must stage real chat-adapter/bridge.js")
        let kvCacheJS = try String(contentsOf: builtIn.appendingPathComponent("adapter/kv-cache.js"), encoding: .utf8)
        XCTAssertTrue(kvCacheJS.contains("applyDepth0Tail"), "postBuildScripts must stage real chat-adapter/kv-cache.js")

        // Toggle on -> points straight to read-only App Bundle chat-shell without needing .qchat
        defs.set(true, forKey: ChatShellConfig.useBuiltInKey)
        XCTAssertEqual(ChatShellConfig.resolveSiteRoot(library: library, defaults: defs), builtIn)

        // Install legacy .qchat; toggle off -> immediately falls back to legacy library.site
        try FileManager.default.createDirectory(at: library.site, withIntermediateDirectories: true)
        try "<html></html>".write(to: library.site.appendingPathComponent("index.html"), atomically: true, encoding: .utf8)
        try ChatModuleInfo.packageSHA256.write(to: library.current.appendingPathComponent("package.sha256"), atomically: true, encoding: .utf8)
        XCTAssertEqual(ChatShellConfig.resolveSiteRoot(library: library, defaults: defs), builtIn)
        defs.set(false, forKey: ChatShellConfig.useBuiltInKey)
        XCTAssertEqual(ChatShellConfig.resolveSiteRoot(library: library, defaults: defs), library.site)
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
}
