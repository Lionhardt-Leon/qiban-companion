import CoreGraphics
import Foundation
import XCTest
@testable import QibanCompanion

final class OfficeSlice3ParityTests: XCTestCase {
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

    private func makeTempDir(_ prefix: String) throws -> URL {
        let dir = FileManager.default.temporaryDirectory
            .appendingPathComponent("\(prefix)-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    func testOfficeCatalogTolerantDecodeQuarantineAndOrphanCleanup() throws {
        let root = try makeTempDir("qiban-s3-catalog-maint")
        defer { try? FileManager.default.removeItem(at: root) }
        let catalogDir = root.appendingPathComponent(OfficeFileCatalogStore.directoryName, isDirectory: true)
        let clock = AtomicClock(1_736_000_000_000)
        let store = OfficeFileCatalogStore(rootDirectory: catalogDir, nowMs: { clock.next() })

        let alpha = try store.saveFile(fileName: "alpha.txt", base64: nil, text: "A")
        let beta = try store.saveFile(fileName: "beta.docx", base64: nil, text: "B")

        let manifestURL = catalogDir.appendingPathComponent(OfficeFileCatalogStore.manifestFileName)
        let rawObj = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: manifestURL)) as? [String: Any])
        var items = try XCTUnwrap(rawObj["items"] as? [Any])
        items.append(["id": "", "fileName": "bad-id.txt", "ext": "txt"])
        items.append(["id": "bad-ext", "fileName": "evil.exe", "ext": "exe"])
        items.append(["id": "bad-path", "fileName": "../escape.txt", "ext": "txt"])
        items.append("not-an-object")
        let mutatedData = try JSONSerialization.data(withJSONObject: ["version": 1, "items": items])
        try mutatedData.write(to: manifestURL)

        let healed = try store.listFiles()
        XCTAssertEqual(healed.totalCount, 2)
        XCTAssertTrue(healed.items.contains { $0.id == alpha.entry.id })
        XCTAssertTrue(healed.items.contains { $0.id == beta.entry.id })

        let repairedObj = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: manifestURL)) as? [String: Any])
        let repairedItems = try XCTUnwrap(repairedObj["items"] as? [[String: Any]])
        XCTAssertEqual(repairedItems.count, 2)

        try Data("{corrupt json".utf8).write(to: manifestURL)
        let afterCorrupt = try store.listFiles()
        XCTAssertEqual(afterCorrupt.totalCount, 0)
        let afterCorruptNames = try FileManager.default.contentsOfDirectory(atPath: catalogDir.path)
        XCTAssertTrue(afterCorruptNames.contains { $0.hasPrefix("manifest.json.corrupt-") })

        let orphanURL = catalogDir.appendingPathComponent("orphan-leftover.tmp")
        try Data("orphan".utf8).write(to: orphanURL)
        _ = try store.saveFile(fileName: "gamma.txt", base64: nil, text: "G")

        let cleared = try store.clearAll()
        XCTAssertEqual(cleared, 1)
        let remaining = try FileManager.default.contentsOfDirectory(atPath: catalogDir.path)
        XCTAssertEqual(remaining, [OfficeFileCatalogStore.manifestFileName])
    }

    @MainActor
    func testOfficeCatalogRenameAllRulesAndBridgeAlias() async throws {
        let root = try makeTempDir("qiban-s3-catalog-rename")
        defer { try? FileManager.default.removeItem(at: root) }
        let catalogDir = root.appendingPathComponent(OfficeFileCatalogStore.directoryName, isDirectory: true)
        let clock = AtomicClock(1_736_100_000_000)
        let store = OfficeFileCatalogStore(rootDirectory: catalogDir, nowMs: { clock.next() })

        let report = try store.saveFile(fileName: "report.txt", base64: nil, text: "Q1 report")
        _ = try store.saveFile(fileName: "other.txt", base64: nil, text: "Other")

        let renamed = try store.rename(id: report.entry.id, newFileName: "summary.txt")
        XCTAssertEqual(renamed.id, report.entry.id)
        XCTAssertEqual(renamed.fileName, "summary.txt")
        XCTAssertEqual(renamed.createdAt, report.entry.createdAt)
        XCTAssertEqual(try store.readFile(id: report.entry.id).text, "Q1 report")
        XCTAssertFalse(FileManager.default.fileExists(atPath: catalogDir.appendingPathComponent("report.txt").path))

        let autoExt = try store.rename(id: report.entry.id, newFileName: "  weekly  ")
        XCTAssertEqual(autoExt.fileName, "weekly.txt")

        let idempotent = try store.rename(id: report.entry.id, newFileName: "weekly.txt")
        XCTAssertEqual(idempotent.fileName, "weekly.txt")

        XCTAssertThrowsError(try store.rename(id: report.entry.id, newFileName: "weekly.md"))
        XCTAssertThrowsError(try store.rename(id: report.entry.id, newFileName: "../escape.txt"))
        XCTAssertThrowsError(try store.rename(id: report.entry.id, newFileName: "sub/bad.txt"))
        XCTAssertThrowsError(try store.rename(id: report.entry.id, newFileName: "win\\bad.txt"))
        XCTAssertThrowsError(try store.rename(id: report.entry.id, newFileName: "   "))
        XCTAssertThrowsError(try store.rename(id: report.entry.id, newFileName: "OTHER.TXT"))
        XCTAssertThrowsError(try store.rename(id: report.entry.id, newFileName: "manifest.json"))
        XCTAssertThrowsError(try store.rename(id: "missing-id", newFileName: "abc.txt"))

        let caseRenamed = try store.rename(id: report.entry.id, newFileName: "Weekly.TXT")
        XCTAssertEqual(caseRenamed.fileName, "Weekly.txt")
        XCTAssertEqual(try store.readFile(id: report.entry.id).text, "Q1 report")

        let bridge = OfficeFilesBridge(store: store)
        let bridgeResp = try await bridge.handle("officeFilesRename", body: ["id": report.entry.id, "newFileName": "final_note"], presenter: nil)
        XCTAssertEqual(bridgeResp["ok"] as? Bool, true)
        let entryDict = try XCTUnwrap(bridgeResp["entry"] as? [String: Any])
        XCTAssertEqual(entryDict["fileName"] as? String, "final_note.txt")
    }

    func testUnifiedMemoryLoopbackAssistantScopeAndLifeLogsAlignment() async throws {
        let root = try makeTempDir("qiban-s3-mem")
        defer { try? FileManager.default.removeItem(at: root) }
        let index = UnifiedMemoryIndex(
            url: root.appendingPathComponent("memory.sqlite3"),
            notificationCenter: NotificationCenter()
        )
        defer { index.close() }

        let now = Int64(Date().timeIntervalSince1970)
        index.logLife(id: "log_1", personaID: "enya", category: "工作", detail: "完成切片3复盘", createdAt: now - 300)
        let handler = UnifiedMemoryLoopback.makeAsyncHandler(memoryIndex: index)

        let upsertBadRaw = await handler(
            "api/memory/upsert",
            Data(#"{"id":"m1","content":"secret","scope":"  ASSISTANT  "}"#.utf8)
        )
        let upsertBad = try XCTUnwrap(upsertBadRaw)
        XCTAssertEqual(upsertBad.0, "400 Bad Request")

        let mixedBadRaw = await handler(
            "api/memory/upsert",
            Data(#"{"items":[{"id":"ok1","content":"hello","scope":"private"},{"id":"bad1","content":"no","scope":"assistant"}]}"#.utf8)
        )
        let mixedBad = try XCTUnwrap(mixedBadRaw)
        XCTAssertEqual(mixedBad.0, "400 Bad Request")
        XCTAssertEqual(index.count(), 0)

        let replaceBadRaw = await handler(
            "api/memory/replace_chat",
            Data(#"{"items":[{"id":"c1","content":"hi","scope":"assistant"}]}"#.utf8)
        )
        let replaceBad = try XCTUnwrap(replaceBadRaw)
        XCTAssertEqual(replaceBad.0, "400 Bad Request")

        let searchBadRaw = await handler(
            "api/memory/search",
            Data(#"{"query":"切片","persona_id":"enya","scope":"assistant"}"#.utf8)
        )
        let searchBad = try XCTUnwrap(searchBadRaw)
        XCTAssertEqual(searchBad.0, "400 Bad Request")

        let emptyScopeRespRaw = await handler(
            "api/memory/search",
            Data(#"{"query":"复盘","persona_id":"enya","scope":""}"#.utf8)
        )
        let emptyScopeResp = try XCTUnwrap(emptyScopeRespRaw)
        XCTAssertEqual(emptyScopeResp.0, "200 OK")
        let emptyObj = try XCTUnwrap(JSONSerialization.jsonObject(with: emptyScopeResp.1) as? [String: Any])
        let emptyLogs = try XCTUnwrap(emptyObj["life_logs"] as? [[String: Any]])
        XCTAssertEqual(emptyLogs.count, 1)

        let spacedRespRaw = await handler(
            "api/memory/search",
            Data(#"{"query":"复盘","persona_id":"enya","scope":"  private  "}"#.utf8)
        )
        let spacedResp = try XCTUnwrap(spacedRespRaw)
        let spacedObj = try XCTUnwrap(JSONSerialization.jsonObject(with: spacedResp.1) as? [String: Any])
        let spacedLogs = try XCTUnwrap(spacedObj["life_logs"] as? [[String: Any]])
        XCTAssertEqual(spacedLogs.count, 1)

        let globalRespRaw = await handler(
            "api/memory/search",
            Data(#"{"query":"复盘","persona_id":"enya","scope":"global"}"#.utf8)
        )
        let globalResp = try XCTUnwrap(globalRespRaw)
        let globalObj = try XCTUnwrap(JSONSerialization.jsonObject(with: globalResp.1) as? [String: Any])
        let globalLogs = try XCTUnwrap(globalObj["life_logs"] as? [[String: Any]])
        XCTAssertTrue(globalLogs.isEmpty)
    }

    func testOfflineVisionOcrPixelClamp() throws {
        let wide = OfflineVisionOcrService.scaledPixelSize(width: 8000, height: 4000, maxSide: 4096)
        XCTAssertEqual(wide.width, 4096)
        XCTAssertEqual(wide.height, 2048)

        let tall = OfflineVisionOcrService.scaledPixelSize(width: 2000, height: 6000, maxSide: 3000)
        XCTAssertEqual(tall.width, 1000)
        XCTAssertEqual(tall.height, 3000)

        let fit = OfflineVisionOcrService.scaledPixelSize(width: 1024, height: 768, maxSide: 4096)
        XCTAssertEqual(fit.width, 1024)
        XCTAssertEqual(fit.height, 768)

        let colorSpace = CGColorSpaceCreateDeviceRGB()
        let ctx = try XCTUnwrap(CGContext(
            data: nil,
            width: 512,
            height: 256,
            bitsPerComponent: 8,
            bytesPerRow: 0,
            space: colorSpace,
            bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
        ))
        let srcImage = try XCTUnwrap(ctx.makeImage())
        let clamped = try XCTUnwrap(OfflineVisionOcrService.clampCGImage(srcImage, maxSide: 256))
        XCTAssertEqual(clamped.width, 256)
        XCTAssertEqual(clamped.height, 128)

        let untouched = try XCTUnwrap(OfflineVisionOcrService.clampCGImage(srcImage, maxSide: 4096))
        XCTAssertEqual(untouched.width, 512)
        XCTAssertEqual(untouched.height, 256)
    }

    @MainActor
    func testOfficeVoiceNotePolicyAndSessionState() async throws {
        XCTAssertEqual(OfficeVoiceNotePolicy.normalizeLanguage(nil), "zh-CN")
        XCTAssertEqual(OfficeVoiceNotePolicy.normalizeLanguage("  en_US "), "en-US")

        let denied = OfficeVoiceNotePolicy.permissionDeniedPayload()
        XCTAssertEqual(denied["ok"] as? Bool, false)
        XCTAssertEqual(denied["code"] as? String, "not-allowed")

        let unsupported = OfficeVoiceNotePolicy.unsupportedPayload()
        XCTAssertEqual(unsupported["ok"] as? Bool, false)
        XCTAssertEqual(unsupported["unsupported"] as? Bool, true)
        XCTAssertEqual(unsupported["code"] as? String, "service-not-allowed")

        XCTAssertEqual(
            OfficeVoiceNotePolicy.mapErrorCode(domain: "kAFAssistantErrorDomain", code: 1110, description: ""),
            "no-speech"
        )
        XCTAssertEqual(
            OfficeVoiceNotePolicy.mapErrorCode(domain: "kAFAssistantErrorDomain", code: 1700, description: ""),
            "not-allowed"
        )
        XCTAssertEqual(
            OfficeVoiceNotePolicy.mapErrorCode(domain: "kAFAssistantErrorDomain", code: 216, description: ""),
            "aborted"
        )
        XCTAssertEqual(
            OfficeVoiceNotePolicy.mapErrorCode(domain: "other", code: 1, description: "Network offline"),
            "network"
        )

        let script = try XCTUnwrap(OfficeVoiceNotePolicy.eventDispatchScript(detail: [
            "type": "partial",
            "text": "你好'世界\"\n\u{2028}end"
        ]))
        XCTAssertTrue(script.contains("qiban:office-voice-note"))
        XCTAssertTrue(script.contains("\\u2028"))

        var state = OfficeVoiceNoteSessionState()
        let t1 = state.beginPending()
        XCTAssertTrue(state.markStarted(generation: t1))
        XCTAssertEqual(state.recordTranscript("你好", generation: t1), "你好")

        let t2 = state.beginPending()
        XCTAssertNil(state.recordTranscript("过期内容", generation: t1))
        XCTAssertNil(state.finish(generation: t1))
        XCTAssertTrue(state.markStarted(generation: t2))
        XCTAssertEqual(state.recordTranscript("新内容", generation: t2), "新内容")
        let stopped1 = state.forceStop()
        XCTAssertTrue(stopped1.wasActive)
        XCTAssertEqual(stopped1.transcript, "新内容")
        let stopped2 = state.forceStop()
        XCTAssertFalse(stopped2.wasActive)
        XCTAssertEqual(stopped2.transcript, "新内容")

        let handlesStart = OfficeVoiceNoteBridge.handlesCommand("officeVoiceNoteStart")
        let handlesStop = OfficeVoiceNoteBridge.handlesCommand("officeVoiceNoteStop")
        let handlesOther = OfficeVoiceNoteBridge.handlesCommand("unknown")
        XCTAssertTrue(handlesStart && handlesStop && !handlesOther)

        let bridge = OfficeVoiceNoteBridge()
        let suspendedResp = try await bridge.handle("officeVoiceNoteStart", body: ["lang": "zh-CN"], suspended: true) { _ in }
        XCTAssertEqual(suspendedResp["ok"] as? Bool, false)
        XCTAssertEqual(suspendedResp["code"] as? String, "aborted")
    }
}
