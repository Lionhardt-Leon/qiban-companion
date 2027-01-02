import AVFoundation
import Foundation
import XCTest
@testable import QibanCompanion

final class VmSlice4IosHardeningTests: XCTestCase {
    @MainActor
    private final class MockMediaDriver: KbAudiobookMediaDriver {
        struct Snapshot: Equatable {
            let album: String
            let title: String
            let playbackRate: Double
            let chapterIndex: Int
            let chapterCount: Int
        }

        var info: Snapshot?
        var remoteEnabled = false
        var lastHandler: (@MainActor @Sendable (String) -> Void)?

        func applyNowPlaying(album: String, title: String, playbackRate: Double, chapterIndex: Int, chapterCount: Int) {
            info = Snapshot(album: album, title: title, playbackRate: playbackRate, chapterIndex: chapterIndex, chapterCount: chapterCount)
        }

        func clearNowPlaying() {
            info = nil
        }

        func setRemoteCommandsEnabled(_ enabled: Bool, onCommand: @escaping @MainActor @Sendable (String) -> Void) {
            remoteEnabled = enabled
            lastHandler = enabled ? onCommand : nil
        }
    }

    private func makeTempDir(_ prefix: String) throws -> URL {
        let dir = FileManager.default.temporaryDirectory
            .appendingPathComponent("\(prefix)-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    func testLanTransferWriteChunksHandlesNonZeroStartIndexSlice() throws {
        let dir = try makeTempDir("t4-slice-write")
        defer { try? FileManager.default.removeItem(at: dir) }
        let outURL = dir.appendingPathComponent("out.bin")
        FileManager.default.createFile(atPath: outURL.path, contents: nil)
        let handle = try FileHandle(forWritingTo: outURL)
        let prefix = Data(repeating: 0xAA, count: 100)
        let expected = Data((0..<(LanTransferPolicy.streamChunkBytes + 512)).map { UInt8($0 % 251) })
        let full = prefix + expected
        let slice = full[100..<full.count]
        XCTAssertEqual(slice.startIndex, 100)
        try LanTransferHttpSession.writeChunks(slice, to: handle, maxCount: slice.count)
        try handle.close()
        let readBack = try Data(contentsOf: outURL)
        XCTAssertEqual(readBack, expected)
    }

    func testLanTransferHttpGuardsBidiAndCspFrameAncestors() throws {
        // Duplicate critical headers -> 400
        let dupLines = [
            "POST /api/upload HTTP/1.1",
            "Host: 127.0.0.1:49188",
            "Host: evil.example:80",
            "X-Qiban-Pin: 123456"
        ]
        XCTAssertThrowsError(try LanTransferHttpSession.parseHeadersStrict(dupLines)) { err in
            XCTAssertEqual((err as? LanTransferError)?.httpStatus, "400 Bad Request")
        }

        // Missing Host -> 400
        let missingHost = LanTransferHttpGuards.validateRequestOrigin(
            headers: [:], activePort: 49188, activeIPs: ["192.168.1.9"]
        )
        XCTAssertEqual(missingHost?.status, "400 Bad Request")

        // Cross-origin Referer -> 403
        let badReferer = LanTransferHttpGuards.validateRequestOrigin(
            headers: ["host": "192.168.1.9:49188", "referer": "http://evil.example/attack"],
            activePort: 49188,
            activeIPs: ["192.168.1.9"]
        )
        XCTAssertEqual(badReferer?.status, "403 Forbidden")

        // Same-origin Referer -> nil (allowed)
        let goodReferer = LanTransferHttpGuards.validateRequestOrigin(
            headers: ["host": "192.168.1.9:49188", "referer": "http://192.168.1.9:49188/?tab=kb"],
            activePort: 49188,
            activeIPs: ["192.168.1.9"]
        )
        XCTAssertNil(goodReferer)

        // Bidi control characters stripped from filename & folder name; post-strip ".." rejected
        let bidiName = "report\u{202E}gpj\u{200F}.txt"
        let (cleanName, ext) = try LanTransferPolicy.sanitizeFilename(bidiName)
        XCTAssertEqual(ext, "txt")
        XCTAssertFalse(cleanName.unicodeScalars.contains(where: LanTransferHttpGuards.isBidiControlScalar))
        XCTAssertThrowsError(try LanTransferPolicy.sanitizeFilename(".\u{202E}.txt"))
        let cleanFolder = LanTransferPolicy.sanitizeKbFolderName("书\u{2066}架\u{2069}\u{061C}名")
        XCTAssertEqual(cleanFolder, "书架名")

        // Empty Origin/Referer headers rejected with 403; userinfo URLs rejected by isSameOrigin
        let emptyOrigin = LanTransferHttpGuards.validateRequestOrigin(
            headers: ["host": "192.168.1.9:49188", "origin": ""], activePort: 49188, activeIPs: ["192.168.1.9"]
        )
        XCTAssertEqual(emptyOrigin?.status, "403 Forbidden")
        let emptyReferer = LanTransferHttpGuards.validateRequestOrigin(
            headers: ["host": "192.168.1.9:49188", "referer": ""], activePort: 49188, activeIPs: ["192.168.1.9"]
        )
        XCTAssertEqual(emptyReferer?.status, "403 Forbidden")
        XCTAssertFalse(LanTransferHttpSession.isSameOrigin(origin: "http://user:pass@192.168.1.9:49188", host: "192.168.1.9:49188"))

        // HTML security headers include X-Frame-Options: DENY & CSP frame-ancestors 'none'
        let htmlResp = String(decoding: LanTransferHttpSession.buildHtmlResponse(Data("ok".utf8)), as: UTF8.self)
        XCTAssertTrue(htmlResp.contains("X-Frame-Options: DENY"))
        XCTAssertTrue(htmlResp.contains("frame-ancestors 'none'"))
    }

    func testAssistantKbResolveInsideRejectsSymlinkEscape() throws {
        let dir = try makeTempDir("t4-kb-symlink")
        defer { try? FileManager.default.removeItem(at: dir) }
        let folderRoot = dir.appendingPathComponent("book", isDirectory: true)
        let outsideDir = dir.appendingPathComponent("outside", isDirectory: true)
        try FileManager.default.createDirectory(at: folderRoot.appendingPathComponent("索引"), withIntermediateDirectories: true)
        try FileManager.default.createDirectory(at: outsideDir, withIntermediateDirectories: true)
        let secret = outsideDir.appendingPathComponent("secret.txt")
        try Data("TOP_SECRET".utf8).write(to: secret)

        let link = folderRoot.appendingPathComponent("索引/escape.md")
        try FileManager.default.createSymbolicLink(at: link, withDestinationURL: secret)
        XCTAssertThrowsError(try AssistantKbPathGuard.resolveInside(folderRoot: folderRoot, relativePath: "索引/escape.md")) { err in
            XCTAssertEqual((err as? AssistantKbError)?.code, .symlinkRejected)
        }
        // Dangling symlink must also be rejected
        let dangling = folderRoot.appendingPathComponent("档案/dangling.md")
        try FileManager.default.createDirectory(at: folderRoot.appendingPathComponent("档案"), withIntermediateDirectories: true)
        try FileManager.default.createSymbolicLink(at: dangling, withDestinationURL: outsideDir.appendingPathComponent("missing.txt"))
        XCTAssertThrowsError(try AssistantKbPathGuard.resolveInside(folderRoot: folderRoot, relativePath: "档案/dangling.md")) { err in
            XCTAssertEqual((err as? AssistantKbError)?.code, .symlinkRejected)
        }
    }

    @MainActor
    func testBackupVerifierCaseInsensitiveDuplicateZipLimitsAndSecretStrip() async throws {
        let dir = try makeTempDir("t4-backup-sec")
        defer { try? FileManager.default.removeItem(at: dir) }

        // 1. Recursive secret stripping defense-in-depth
        let rawObj: [String: Any] = [
            "settings": ["apiKey": "sk-leak", "nested": [["WebDAVPassword": "pw", "ok": "keep"]]]
        ]
        let rawData = try JSONSerialization.data(withJSONObject: rawObj)
        let sanitized = try XCTUnwrap(QibanBackupSafetyHelpers.sanitizedArchiveBytesIfStripped(from: .encodedData(rawData)))
        let text = String(decoding: sanitized, as: UTF8.self)
        XCTAssertFalse(text.contains("sk-leak"))
        XCTAssertFalse(text.contains("WebDAVPassword"))
        XCTAssertTrue(text.contains("keep"))

        // 2. APFS case-insensitive duplicate ZIP rejection
        let dupZip = dir.appendingPathComponent("dup-case.zip")
        let writer = try StreamingZipWriter(url: dupZip)
        _ = try writer.writeEntry(name: "archive-v1.json", method: .deflate, data: Data("{}".utf8))
        _ = try writer.writeEntry(name: "Archive-V1.json", method: .deflate, data: Data("{}".utf8))
        try writer.finish()
        XCTAssertThrowsError(try StreamingZipReader(url: dupZip)) { err in
            if case StreamingZipError.duplicateEntry = err { return }
            XCTFail("Expected duplicateEntry, got \(err)")
        }

        // 3. Derived DB blacklist case-insensitive check
        let upperDbZip = dir.appendingPathComponent("upper-db.qbackup")
        let w2 = try StreamingZipWriter(url: upperDbZip)
        var entries: [String: QibanBackupManifestEntry] = [:]
        for name in QibanBackupPolicy.coreRequiredEntries + ["MEMORY.SQLITE3"] {
            let written = try w2.writeEntry(name: name, method: .deflate, data: Data("{}".utf8))
            entries[name] = QibanBackupManifestEntry(bytes: written.uncompressedSize, sha256: written.sha256, compression: written.method.wireName)
        }
        let manifest = QibanBackupManifest(
            format: QibanBackupPolicy.zipFormatID,
            backupVersion: QibanBackupPolicy.backupVersion,
            schemaVersion: QibanBackupPolicy.schemaVersion,
            createdAt: "2027-01-01T00:00:00Z",
            platform: "ios",
            appVersion: "0.49.0",
            chatStoreSource: "empty",
            excludedVaultKeys: [],
            excludedAuxiliaryKeys: [],
            counts: QibanBackupManifestCounts(characters: 0, conversations: 0, conversationBuckets: 0, messages: 0, chatStateKeys: 0, mediaFiles: 0),
            mediaCoverage: QibanBackupMediaCoverage(nativeStickers: false, indexedDbMediaStore: "deferred-webview-bridge", reservedPrefix: "media/idb/"),
            entries: entries
        )
        _ = try w2.writeEntry(name: "manifest.json", method: .deflate, data: try JSONEncoder().encode(manifest))
        try w2.finish()
        let reader2 = try StreamingZipReader(url: upperDbZip)
        XCTAssertThrowsError(try QibanBackupV2Verifier.decodeAndValidateManifest(reader: reader2))

        // 4. chat-state record/total byte limits
        XCTAssertThrowsError(try QibanBackupSafetyHelpers.validateChatStateFileLimit(entryName: "chat-state/a.json", sizeBytes: QibanBackupSafetyHelpers.chatStateMaxSingleFileBytes + 1))
        var running = QibanBackupSafetyHelpers.chatStateMaxTotalUtf8Bytes - 10
        XCTAssertThrowsError(try QibanBackupSafetyHelpers.validateChatStateRecordLimit(entryName: "chat-state/b.json", recordUtf8Bytes: 11, runningTotalBytes: &running))

        // 5. Game-state round-trip export & restore symmetry
        let gameDir = dir.appendingPathComponent("CardGame", isDirectory: true)
        let gameLib = CardGameLibrary(baseDirectory: gameDir)
        try gameLib.persist(#"{"preferences":{"sound":true}}"#)
        let store = LocalStore(directory: dir.appendingPathComponent("Arch"), readKey: { "" })
        let chatDir = dir.appendingPathComponent("Chat", isDirectory: true)
        let chatStore = ChatMessageStore(url: chatDir.appendingPathComponent("chat-store.sqlite3"), notificationCenter: NotificationCenter())
        defer { chatStore.close() }
        let env = QibanBackupEnvironment(chatLibrary: ChatModuleLibrary(directory: chatDir), chatStore: chatStore, stickerLibrary: CharacterStickerLibrary(directory: chatDir.appendingPathComponent("stickers")), memoryIndex: nil, cardGameLibrary: gameLib)
        let backupURL = dir.appendingPathComponent("with-game.qbackup")
        let exp = try await QibanBackupExporter.exportAsync(store: store, to: backupURL, environment: env)
        XCTAssertNotNil(exp.manifest.entries["game-state.json"])

        let dstGameLib = CardGameLibrary(baseDirectory: dir.appendingPathComponent("DstCardGame", isDirectory: true))
        let dstEnv = QibanBackupEnvironment(chatLibrary: ChatModuleLibrary(directory: dir.appendingPathComponent("DstChat")), chatStore: chatStore, stickerLibrary: CharacterStickerLibrary(directory: dir.appendingPathComponent("DstStickers")), memoryIndex: nil, cardGameLibrary: dstGameLib)
        _ = try await QibanBackupRestorer.restoreAsync(from: backupURL, store: store, environment: dstEnv)
        XCTAssertEqual(try dstGameLib.state(), #"{"preferences":{"sound":true}}"#)
    }

    @MainActor
    func testAudiobookCoordinatorInterruptionRouteChangeResetAndOwnership() async {
        let driver = MockMediaDriver()
        let center = NotificationCenter()
        var actions: [String] = []
        var stopCount = 0
        var resetCount = 0
        var activatedCount = 0
        var lifecyclePlaying = false

        let remote = KbAudiobookRemoteController(driver: driver, pauseClearDelaySeconds: 10.0)
        remote.bindCallbacks(
            onPlayingStateChanged: { lifecyclePlaying = $0 },
            onRemoteCommand: { actions.append($0) }
        )
        let coord = KbAudiobookAudioSessionCoordinator(
            remote: remote,
            notificationCenter: center,
            onStopAudio: { stopCount += 1 },
            onMediaServicesReset: { resetCount += 1 },
            activateSession: { activatedCount += 1 }
        )
        remote.attachAudioCoordinator(coord)

        remote.updateNowPlaying(bookTitle: "书", chapterTitle: "第一章", chapterIndex: 1, chapterCount: 5, isPlaying: true)
        XCTAssertTrue(remote.isAudiobookPlaying)
        XCTAssertTrue(lifecyclePlaying)

        // Interruption .began -> keepAudiobookSession pause -> JS updateNowPlaying(false) -> .ended(.shouldResume)
        XCTAssertTrue(coord.handleInterruptionBegan())
        XCTAssertTrue(coord.pausedByAudioInterruption)
        XCTAssertEqual(stopCount, 1)
        XCTAssertFalse(remote.isAudiobookPlaying)
        XCTAssertFalse(lifecyclePlaying)
        XCTAssertEqual(driver.info?.playbackRate, 0.0)
        remote.updateNowPlaying(bookTitle: "书", chapterTitle: "第一章", chapterIndex: 1, chapterCount: 5, isPlaying: false)
        XCTAssertTrue(coord.pausedByAudioInterruption, "updateNowPlaying(false) under keepAudiobookSession must keep interruption resume flag")
        coord.handleInterruptionEnded(options: .shouldResume)
        XCTAssertFalse(coord.pausedByAudioInterruption)
        XCTAssertEqual(activatedCount, 1)
        XCTAssertEqual(actions, ["pause", "play"])

        // Route change .oldDeviceUnavailable -> stops & dispatches "pause"
        remote.updateNowPlaying(bookTitle: "书", chapterTitle: "第一章", chapterIndex: 1, chapterCount: 5, isPlaying: true)
        XCTAssertTrue(coord.handleRouteChange(reasonRawValue: AVAudioSession.RouteChangeReason.oldDeviceUnavailable.rawValue))
        XCTAssertFalse(remote.isAudiobookPlaying)
        XCTAssertFalse(lifecyclePlaying)
        XCTAssertEqual(driver.info?.playbackRate, 0.0)
        XCTAssertEqual(stopCount, 2)
        XCTAssertEqual(actions.last, "pause")

        // mediaServicesWereReset -> dispatches "stop", clears nowPlaying & lifecycle
        remote.updateNowPlaying(bookTitle: "书", chapterTitle: "第一章", chapterIndex: 1, chapterCount: 5, isPlaying: true)
        coord.handleMediaServicesReset()
        XCTAssertEqual(resetCount, 1)
        XCTAssertFalse(remote.isAudiobookPlaying)
        XCTAssertFalse(lifecyclePlaying)
        XCTAssertNil(driver.info)
        XCTAssertEqual(actions.last, "stop")

        // External clearNowPlaying resets pausedByAudioInterruption so subsequent .ended(.shouldResume) does NOT resume
        remote.updateNowPlaying(bookTitle: "书", chapterTitle: "第一章", chapterIndex: 1, chapterCount: 5, isPlaying: true)
        XCTAssertTrue(remote.shouldKeepSessionInBackground)
        XCTAssertTrue(coord.handleInterruptionBegan())
        XCTAssertFalse(remote.isAudiobookPlaying)
        XCTAssertTrue(remote.shouldKeepSessionInBackground, "interruption pause must keep session alive in background")
        remote.clearNowPlaying(reason: "external_stop")
        XCTAssertFalse(coord.pausedByAudioInterruption)
        XCTAssertFalse(remote.shouldKeepSessionInBackground)
        coord.handleInterruptionEnded(options: .shouldResume)
        XCTAssertEqual(activatedCount, 1)

        // Ownership prevents older deinit main.async closure from clearing newer active owner
        let ownership = KbAudiobookNowPlayingOwnership()
        let oldID = UUID()
        let newID = UUID()
        ownership.claim(oldID)
        XCTAssertTrue(ownership.releaseIfCurrent(oldID))
        XCTAssertTrue(ownership.hasNoOwner())
        ownership.claim(newID)
        XCTAssertFalse(ownership.hasNoOwner(), "Delayed cleanup must see new owner and skip clearing")
        XCTAssertFalse(ownership.releaseIfCurrent(oldID))
        XCTAssertTrue(ownership.isCurrent(newID))
        XCTAssertTrue(ownership.releaseIfCurrent(newID))
        XCTAssertTrue(ownership.hasNoOwner())

        // Rollback removes newly created directory/file when priorURL == nil
        let tmpRoot = FileManager.default.temporaryDirectory.appendingPathComponent("t4-rb-\(UUID().uuidString)", isDirectory: true)
        let newDir = tmpRoot.appendingPathComponent("created", isDirectory: true)
        let newFile = tmpRoot.appendingPathComponent("game.json")
        try? FileManager.default.createDirectory(at: newDir, withIntermediateDirectories: true)
        try? Data("{}".utf8).write(to: newFile)
        QibanBackupFileSwap.rollbackDirectory(priorURL: nil, liveDir: newDir, locked: false, removeIfNoPrior: true)
        QibanBackupSafetyHelpers.rollbackFile(priorURL: nil, liveURL: newFile, removeIfNoPrior: true)
        XCTAssertFalse(FileManager.default.fileExists(atPath: newDir.path))
        XCTAssertFalse(FileManager.default.fileExists(atPath: newFile.path))
        try? FileManager.default.removeItem(at: tmpRoot)
        coord.invalidate()
    }
}
