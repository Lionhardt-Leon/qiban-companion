import Foundation
import XCTest
@testable import QibanCompanion

final class OffMainStageAndBootstrapIOTests: XCTestCase {
    private final class ThreadProbe: @unchecked Sendable {
        private let lock = NSLock()
        private(set) var callCount = 0
        private(set) var ranOnMainThread = false

        func recordCurrentThread() {
            let isMain = Thread.isMainThread
            lock.lock()
            callCount += 1
            if isMain { ranOnMainThread = true }
            lock.unlock()
        }
    }

    private func makeTempDir(_ prefix: String) throws -> URL {
        let dir = FileManager.default.temporaryDirectory
            .appendingPathComponent("\(prefix)-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    @MainActor
    func testSnowbreakStageImportFileRunsOffMainAndSupersedesPriorImport() async throws {
        let dir = try makeTempDir("snow-import")
        defer { try? FileManager.default.removeItem(at: dir) }

        let libraryDir = dir.appendingPathComponent("lib", isDirectory: true)
        let library = SnowbreakLibrary(directory: libraryDir)
        let sourceA = dir.appendingPathComponent("enya-a.snowbreak")
        let sourceB = dir.appendingPathComponent("fenny-b.snowbreak")
        let invalid = dir.appendingPathComponent("bad.snowbreak")
        try SnowbreakFixture.data.write(to: sourceA)
        try SnowbreakFixture.fennyData.write(to: sourceB)
        try Data("not-a-zip-package-at-all-12345".utf8).write(to: invalid)

        let stage = SnowbreakStage(library: library)
        let first = stage.importFile(sourceA)
        let second = stage.importFile(sourceB)
        _ = await first.value
        let secondOK = await second.value

        XCTAssertTrue(secondOK)
        XCTAssertFalse(stage.isImporting)
        XCTAssertNil(stage.error)

        var stagedFiles: [String] = []
        for _ in 0..<60 {
            stagedFiles = ((try? FileManager.default.contentsOfDirectory(atPath: libraryDir.path)) ?? [])
                .filter { $0.hasPrefix("staged-") }
            if stagedFiles.count == 1 { break }
            try await Task.sleep(nanoseconds: 50_000_000)
        }
        XCTAssertEqual(stagedFiles.count, 1, "Superseded import must clean up its orphaned staged file")

        let invalidOK = await stage.importFile(invalid).value
        XCTAssertFalse(invalidOK)
        XCTAssertFalse(stage.isImporting)
        XCTAssertNotNil(stage.error)
    }

    @MainActor
    func testPortraitStageDeferInitialLoadAndAsyncCatalogRefresh() async throws {
        let dir = try makeTempDir("portrait-catalog")
        defer { try? FileManager.default.removeItem(at: dir) }

        let packDir = dir.appendingPathComponent("pack1", isDirectory: true)
        let actorDir = packDir.appendingPathComponent("actor1", isDirectory: true)
        try FileManager.default.createDirectory(at: actorDir, withIntermediateDirectories: true)
        let manifest = """
        {
          "schema": "qiban-stage/1",
          "id": "pack1",
          "title": "测试立绘包",
          "models": [{
            "id": "actor1",
            "name": "恩雅2D",
            "directory": "actor1",
            "renderer": "spine-json",
            "skeleton": "skel.json",
            "atlas": "skel.atlas",
            "textures": ["tex.png"],
            "idle": "idle",
            "animations": ["idle", "happy"],
            "expressions": {"happy": "happy"}
          }],
          "scenes": [],
          "files": {}
        }
        """
        try Data(manifest.utf8).write(to: packDir.appendingPathComponent("stage.json"))
        try Data(#"{"skeleton":{"spine":"3.8.99"}}"#.utf8)
            .write(to: actorDir.appendingPathComponent("skel.json"))

        let library = PortraitLibrary(directory: dir)
        let stage = PortraitStage(deferInitialLoad: true, library: library)
        XCTAssertTrue(stage.models.isEmpty, "deferInitialLoad must defer disk scan")

        await stage.refreshCatalogAsync().value
        XCTAssertEqual(stage.models.count, 1)
        XCTAssertEqual(stage.models.first?.id, "pack1/actor1")
        XCTAssertEqual(stage.selectedID, "pack1/actor1")
        XCTAssertNil(stage.error)
    }

    @MainActor
    func testChatBootstrapAsyncScansStickersOffMainWithSingleDirectoryPass() async throws {
        let root = try makeTempDir("bootstrap-offmain")
        defer { try? FileManager.default.removeItem(at: root) }

        let store = LocalStore(directory: root.appendingPathComponent("store", isDirectory: true))
        try store.prepareChatSharing()
        var next = store.archive
        var personas = try XCTUnwrap(next.settings.personas)
        personas.userDescription = "异步扫描测试用户简介"
        var card2 = PersonaCard()
        card2.name = "芬妮"
        card2.title = "芬妮"
        var card3 = PersonaCard()
        card3.name = "凯茜娅"
        card3.title = "凯茜娅"
        personas.cards.append(contentsOf: [card2, card3])
        next.settings.personas = personas
        try store.commit(next)

        let card1ID = personas.cards[0].id
        let stickerLib = CharacterStickerLibrary(directory: root.appendingPathComponent("stickers", isDirectory: true))
        let card1Dir = stickerLib.folder(for: card1ID)
        try FileManager.default.createDirectory(at: card1Dir, withIntermediateDirectories: true)

        var items: [CharacterStickerItem] = []
        for idx in 1...15 {
            let fileName = "s\(idx).png"
            try Data([0x89, 0x50, 0x4e, 0x47]).write(to: card1Dir.appendingPathComponent(fileName))
            items.append(CharacterStickerItem(
                id: "s\(idx)",
                label: "表情\(idx)",
                file: fileName,
                originalName: fileName,
                mime: "image/png",
                size: 4
            ))
        }
        items.append(CharacterStickerItem(
            id: "missing1", label: "缺失", file: "gone.png", originalName: "gone.png", mime: "image/png", size: 4
        ))
        items.append(CharacterStickerItem(
            id: "unsafe1", label: "越权", file: "../escape.png", originalName: "escape.png", mime: "image/png", size: 4
        ))
        try stickerLib.save(CharacterStickerPack(enabled: true, items: items), for: card1ID)

        let probe = ThreadProbe()
        let bootstrap = try await store.chatBootstrapAsync(stickerLibrary: stickerLib) {
            probe.recordCurrentThread()
        }

        XCTAssertEqual(probe.callCount, 1)
        XCTAssertFalse(probe.ranOnMainThread, "chatBootstrapAsync scanning must execute off the main thread")
        XCTAssertEqual(bootstrap["userDescription"] as? String, "异步扫描测试用户简介")
        XCTAssertNil(bootstrap["nativeArchive"])

        let contacts = try XCTUnwrap(bootstrap["contacts"] as? [[String: Any]])
        XCTAssertEqual(contacts.count, 3)
        let firstContact = try XCTUnwrap(contacts.first { ($0["qibanId"] as? String) == card1ID.uuidString })
        let stickers = try XCTUnwrap(firstContact["stickers"] as? [String: Any])
        let stickerItems = try XCTUnwrap(stickers["items"] as? [[String: Any]])
        XCTAssertEqual(stickerItems.count, 15, "Single-pass directory filter must keep 15 existing files and drop missing/unsafe entries")

        let secondContact = try XCTUnwrap(contacts.first { ($0["qibanId"] as? String) == card2.id.uuidString })
        let secondStickers = try XCTUnwrap(secondContact["stickers"] as? [String: Any])
        let secondItems = try XCTUnwrap(secondStickers["items"] as? [[String: Any]])
        XCTAssertTrue(secondItems.isEmpty)

        // Verify ChatModuleLibrary single-pass enumeration handles empty & populated directories cleanly.
        let chatLib = ChatModuleLibrary(directory: root.appendingPathComponent("chat", isDirectory: true))
        XCTAssertEqual(try chatLib.state(), [:])
        try chatLib.persist(key: "fritia_next_chat_store", value: #"{"version":1}"#)
        XCTAssertEqual(try chatLib.state()["fritia_next_chat_store"], #"{"version":1}"#)
        try chatLib.persist(key: "fritia_nonexistent_delete", value: nil)
    }
}
