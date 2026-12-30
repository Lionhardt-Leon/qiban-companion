import Foundation
import XCTest
@testable import QibanCompanion

final class Wave5BLanTransferTests: XCTestCase {
    private final class AtomicClock: @unchecked Sendable {
        private let lock = NSLock()
        private var current: TimeInterval
        init(_ initial: TimeInterval) { self.current = initial }
        func now() -> TimeInterval {
            lock.lock()
            defer { lock.unlock() }
            return current
        }
        func advance(by seconds: TimeInterval) {
            lock.lock()
            current += seconds
            lock.unlock()
        }
    }

    private func makeEphemeralSession() -> URLSession {
        let cfg = URLSessionConfiguration.ephemeral
        cfg.httpCookieStorage = nil
        cfg.urlCache = nil
        cfg.timeoutIntervalForRequest = 10
        cfg.timeoutIntervalForResource = 15
        return URLSession(configuration: cfg)
    }

    func testPinGateLockoutRotateAndIdleExpiry() {
        let pin = LanTransferPolicy.generatePin()
        XCTAssertEqual(pin.count, 6)
        XCTAssertTrue(pin.allSatisfy(\.isNumber))
        XCTAssertTrue(LanTransferPolicy.constantTimeEquals(pin, pin))
        XCTAssertFalse(LanTransferPolicy.constantTimeEquals(pin, "000000" == pin ? "111111" : "000000"))

        var gate = LanTransferPinGate(pin: "123456", now: 1_000)
        for attempt in 1...4 {
            let outcome = gate.verify(providedPin: "999999", now: 1_000 + Double(attempt))
            XCTAssertEqual(outcome, .invalid(remainingAttempts: 5 - attempt))
        }
        // 5th consecutive failure triggers 60-second lock
        let fifth = gate.verify(providedPin: "999999", now: 1_005)
        XCTAssertEqual(fifth, .locked(remainingSeconds: 60))
        // Even correct PIN is blocked during lockout
        let duringLock = gate.verify(providedPin: "123456", now: 1_030)
        XCTAssertEqual(duringLock, .locked(remainingSeconds: 35))
        // Rotating PIN immediately clears lockout and resets attempts
        gate.rotatePin(newPin: "654321", now: 1_031)
        XCTAssertEqual(gate.lockedRemainingSeconds(now: 1_031), 0)
        XCTAssertEqual(gate.verify(providedPin: "654321", now: 1_032), .ok)
        // Idle expiry after 15 minutes (900 seconds)
        XCTAssertFalse(gate.isExpired(now: 1_032 + 899))
        XCTAssertEqual(gate.verify(providedPin: "654321", now: 1_032 + 901), .expired)
    }

    func testUploadPolicyGuardsAndVpnFakeIpFiltering() throws {
        // Path traversal & illegal extensions rejected
        XCTAssertThrowsError(try LanTransferPolicy.validateUploadSpec(rawTarget: "kb", rawFileName: "../../etc/passwd.txt"))
        XCTAssertThrowsError(try LanTransferPolicy.validateUploadSpec(rawTarget: "kb", rawFileName: "sub/book.txt"))
        XCTAssertThrowsError(try LanTransferPolicy.validateUploadSpec(rawTarget: "kb", rawFileName: "..%2Fevil.txt"))
        XCTAssertThrowsError(try LanTransferPolicy.validateUploadSpec(rawTarget: "kb", rawFileName: "payload.exe"))
        XCTAssertThrowsError(try LanTransferPolicy.validateUploadSpec(rawTarget: "kb", rawFileName: "backup.qbackup"))
        XCTAssertThrowsError(try LanTransferPolicy.validateUploadSpec(rawTarget: "inbox", rawFileName: "note.txt"))
        XCTAssertThrowsError(try LanTransferPolicy.validateUploadSpec(rawTarget: "inbox", rawFileName: "script.sh"))

        // Allowed extensions & exact size caps
        let kbSpec = try LanTransferPolicy.validateUploadSpec(rawTarget: "kb", rawFileName: "%E4%B8%89%E4%BD%93.txt")
        XCTAssertEqual(kbSpec.cleanName, "三体.txt")
        XCTAssertEqual(kbSpec.maxBytes, 32 * 1024 * 1024)
        let backupSpec = try LanTransferPolicy.validateUploadSpec(rawTarget: "inbox", rawFileName: "full.qbackup")
        XCTAssertEqual(backupSpec.maxBytes, 64 * 1024 * 1024)
        let voiceSpec = try LanTransferPolicy.validateUploadSpec(rawTarget: "inbox", rawFileName: "pack.qvoice")
        XCTAssertEqual(voiceSpec.maxBytes, 512 * 1024 * 1024)

        // VPN / Fake-IP / cellular / loopback / link-local filtering
        let candidates: [LanInterfaceCandidate] = [
            LanInterfaceCandidate(interfaceName: "lo0", ipv4: "127.0.0.1", isUp: true, isLoopback: true),
            LanInterfaceCandidate(interfaceName: "utun3", ipv4: "198.18.0.1", isUp: true, isLoopback: false),
            LanInterfaceCandidate(interfaceName: "tun0", ipv4: "10.8.0.2", isUp: true, isLoopback: false),
            LanInterfaceCandidate(interfaceName: "wg0", ipv4: "172.16.9.2", isUp: true, isLoopback: false),
            LanInterfaceCandidate(interfaceName: "pdp_ip0", ipv4: "10.45.12.3", isUp: true, isLoopback: false),
            LanInterfaceCandidate(interfaceName: "en0", ipv4: "198.19.12.34", isUp: true, isLoopback: false),
            LanInterfaceCandidate(interfaceName: "en0", ipv4: "169.254.12.34", isUp: true, isLoopback: false),
            LanInterfaceCandidate(interfaceName: "en1", ipv4: "172.20.10.2", isUp: true, isLoopback: false),
            LanInterfaceCandidate(interfaceName: "en0", ipv4: "10.0.0.8", isUp: true, isLoopback: false),
            LanInterfaceCandidate(interfaceName: "en0", ipv4: "192.168.31.88", isUp: true, isLoopback: false),
            LanInterfaceCandidate(interfaceName: "en2", ipv4: "192.168.5.5", isUp: false, isLoopback: false)
        ]
        let selected = LanTransferNetworkGuard.selectLanIPv4Addresses(from: candidates)
        XCTAssertEqual(selected, ["192.168.31.88", "10.0.0.8", "172.20.10.2"])

        let vpnOnly = LanTransferNetworkGuard.selectLanIPv4Addresses(from: [
            LanInterfaceCandidate(interfaceName: "utun4", ipv4: "198.18.0.1", isUp: true, isLoopback: false),
            LanInterfaceCandidate(interfaceName: "pdp_ip0", ipv4: "10.1.2.3", isUp: true, isLoopback: false)
        ])
        XCTAssertTrue(vpnOnly.isEmpty)
    }

    func testLoopbackServerStreamingUploadToKbAndInboxAndRouteIsolation() async throws {
        let root = FileManager.default.temporaryDirectory
            .appendingPathComponent("w5b2-lan-srv-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: root) }

        let inboxDir = root.appendingPathComponent("QibanLanTransferInbox", isDirectory: true)
        let partDir = inboxDir.appendingPathComponent(".parts", isDirectory: true)
        try FileManager.default.createDirectory(at: partDir, withIntermediateDirectories: true)
        let oldPart = partDir.appendingPathComponent("stale.part")
        try Data("orphan".utf8).write(to: oldPart)
        try FileManager.default.setAttributes(
            [.modificationDate: Date().addingTimeInterval(-30 * 3600)],
            ofItemAtPath: oldPart.path
        )
        let freshPart = partDir.appendingPathComponent("fresh.part")
        try Data("active".utf8).write(to: freshPart)

        let inboxStore = LanTransferInboxStore(rootDirectory: inboxDir)
        XCTAssertFalse(FileManager.default.fileExists(atPath: oldPart.path))
        XCTAssertTrue(FileManager.default.fileExists(atPath: freshPart.path))

        let kbStaging = root.appendingPathComponent("kb-stage", isDirectory: true)
        let kbStore = AssistantKbStore(
            foldersRoot: root.appendingPathComponent("KnowledgeFolders", isDirectory: true),
            indexDatabaseURL: root.appendingPathComponent("kb-index.sqlite3"),
            allowedImportRoots: [kbStaging]
        )
        defer { kbStore.close() }

        let clock = AtomicClock(1_735_500_000)
        // First verify lanUnavailable when no Wi-Fi IP and loopback fallback is disabled
        let offlineServer = LanTransferServer(
            inboxStore: inboxStore,
            kbStagingRoot: kbStaging,
            ipProvider: { [] },
            clock: { clock.now() },
            allowLoopbackFallback: false,
            kbImporter: { _, _, _ in ["ok": true] }
        )
        let offlineSnap = try await offlineServer.start(preferredPorts: [0])
        XCTAssertFalse(offlineSnap.running)
        XCTAssertTrue(offlineSnap.lanUnavailable)
        _ = await offlineServer.stop()

        let server = LanTransferServer(
            inboxStore: inboxStore,
            kbStagingRoot: kbStaging,
            ipProvider: { ["127.0.0.1"] },
            clock: { clock.now() },
            allowLoopbackFallback: true,
            kbImporter: { stagedURL, filename, folderName in
                var req: [String: Any] = ["filePath": stagedURL.path, "filename": filename]
                if let folderName, !folderName.isEmpty { req["name"] = folderName }
                return try kbStore.importDocument(req)
            }
        )
        let started = try await server.start(preferredPorts: [0])
        XCTAssertTrue(started.running)
        XCTAssertGreaterThan(started.port, 0)
        XCTAssertEqual(started.pin.count, 6)

        let base = "http://127.0.0.1:\(started.port)"
        let session = makeEphemeralSession()
        defer { session.finishTasksAndInvalidate() }

        // 1. GET / returns HTML page without PIN
        let (homeData, homeResp) = try await session.data(from: URL(string: "\(base)/")!)
        let homeCode = (homeResp as? HTTPURLResponse)?.statusCode
        XCTAssertEqual(homeCode, 200)
        XCTAssertTrue(String(decoding: homeData, as: UTF8.self).contains("局域网安全快传"))

        // 2. Main loopback / chat-store / vault routes are strictly 404 (never exposed)
        for blockedPath in ["/api/chat-store/bootstrap", "/api/memory/search", "/api/tools/search", "/vault"] {
            var req = URLRequest(url: URL(string: "\(base)\(blockedPath)")!)
            req.httpMethod = "POST"
            req.setValue(started.pin, forHTTPHeaderField: "X-Qiban-Pin")
            let (_, resp) = try await session.data(for: req)
            let code = (resp as? HTTPURLResponse)?.statusCode
            XCTAssertEqual(code, 404, "Blocked route \(blockedPath) must return 404")
        }

        // 3. 5 consecutive wrong PINs trigger HTTP 429 lockout; rotatePin unlocks immediately
        for attempt in 1...5 {
            var pingReq = URLRequest(url: URL(string: "\(base)/api/ping")!)
            pingReq.setValue("000000" == started.pin ? "111111" : "000000", forHTTPHeaderField: "X-Qiban-Pin")
            let (_, resp) = try await session.data(for: pingReq)
            let code = (resp as? HTTPURLResponse)?.statusCode
            XCTAssertEqual(code, attempt < 5 ? 401 : 429)
        }
        let rotated = await server.rotatePin()
        XCTAssertEqual(rotated.lockedRemainingSeconds, 0)
        var okPing = URLRequest(url: URL(string: "\(base)/api/ping")!)
        okPing.setValue(rotated.pin, forHTTPHeaderField: "X-Qiban-Pin")
        let (_, okPingResp) = try await session.data(for: okPing)
        let okPingCode = (okPingResp as? HTTPURLResponse)?.statusCode
        XCTAssertEqual(okPingCode, 200)

        // 4. Streaming multi-chunk (>128 KiB) upload to KB imports directly into AssistantKbStore
        let chapterBody = "第一章 局域网流式传输\n" + String(repeating: "星舰在轨道上平稳航行，校验流式缓冲区。\n", count: 2600)
        let kbPayload = Data(chapterBody.utf8)
        XCTAssertGreaterThan(kbPayload.count, 128 * 1024)
        var kbReq = URLRequest(url: URL(string: "\(base)/api/upload")!)
        kbReq.httpMethod = "POST"
        kbReq.setValue(rotated.pin, forHTTPHeaderField: "X-Qiban-Pin")
        kbReq.setValue("kb", forHTTPHeaderField: "X-Upload-Target")
        kbReq.setValue("novel.txt", forHTTPHeaderField: "X-File-Name")
        kbReq.setValue("%E6%B5%8B%E8%AF%95%E4%B9%A6%E6%9E%B6", forHTTPHeaderField: "X-Kb-Folder")
        kbReq.httpBody = kbPayload
        let (kbRespData, kbResp) = try await session.data(for: kbReq)
        let kbCode = (kbResp as? HTTPURLResponse)?.statusCode
        XCTAssertEqual(kbCode, 200)
        let kbJson = (try? JSONSerialization.jsonObject(with: kbRespData)) as? [String: Any]
        let kbFolder = kbJson?["folder"] as? [String: Any]
        XCTAssertEqual(kbFolder?["name"] as? String, "测试书架")
        XCTAssertGreaterThanOrEqual((kbFolder?["chapterCount"] as? Int) ?? 0, 1)
        XCTAssertEqual(inboxStore.listKbRecords().count, 1)

        // 5. Streaming upload of .qbackup ZIP lands in isolated inbox (not auto-imported)
        let fakeZip = Data([0x50, 0x4B, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00]) + Data(repeating: 0x41, count: 2048)
        var inboxReq = URLRequest(url: URL(string: "\(base)/api/upload")!)
        inboxReq.httpMethod = "POST"
        inboxReq.setValue(rotated.pin, forHTTPHeaderField: "X-Qiban-Pin")
        inboxReq.setValue("inbox", forHTTPHeaderField: "X-Upload-Target")
        inboxReq.setValue("my-backup.qbackup", forHTTPHeaderField: "X-File-Name")
        inboxReq.httpBody = fakeZip
        let (_, inboxResp) = try await session.data(for: inboxReq)
        let inboxCode = (inboxResp as? HTTPURLResponse)?.statusCode
        XCTAssertEqual(inboxCode, 200)
        let items = inboxStore.listInboxItems()
        XCTAssertEqual(items.count, 1)
        XCTAssertEqual(items.first?.filename, "my-backup.qbackup")
        XCTAssertEqual(items.first?.ext, "qbackup")

        // 6. Invalid magic bytes (non-ZIP renamed .qvoice) rejected cleanly with 400
        var badMagicReq = URLRequest(url: URL(string: "\(base)/api/upload")!)
        badMagicReq.httpMethod = "POST"
        badMagicReq.setValue(rotated.pin, forHTTPHeaderField: "X-Qiban-Pin")
        badMagicReq.setValue("inbox", forHTTPHeaderField: "X-Upload-Target")
        badMagicReq.setValue("fake.qvoice", forHTTPHeaderField: "X-File-Name")
        badMagicReq.httpBody = Data("NOT_A_ZIP_HEADER".utf8)
        let (_, badMagicResp) = try await session.data(for: badMagicReq)
        let badMagicCode = (badMagicResp as? HTTPURLResponse)?.statusCode
        XCTAssertEqual(badMagicCode, 400)
        XCTAssertEqual(inboxStore.listInboxItems().count, 1)

        // 7. Advancing clock past 15 minutes auto-closes server on status check
        clock.advance(by: 15 * 60 + 5)
        let expiredSnap = await server.status()
        XCTAssertFalse(expiredSnap.running)
        _ = await server.stop()
    }
}
