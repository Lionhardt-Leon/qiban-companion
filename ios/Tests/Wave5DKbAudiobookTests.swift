import Foundation
import UIKit
import XCTest
@testable import QibanCompanion

final class Wave5DKbAudiobookTests: XCTestCase {
    @MainActor
    private final class MockMediaDriver: KbAudiobookMediaDriver {
        struct Info: Equatable {
            let album: String
            let title: String
            let playbackRate: Double
            let chapterIndex: Int
            let chapterCount: Int
        }

        var currentInfo: Info?
        var clearCount = 0
        var remoteEnabled = false
        var lastHandler: (@MainActor @Sendable (String) -> Void)?

        func applyNowPlaying(
            album: String,
            title: String,
            playbackRate: Double,
            chapterIndex: Int,
            chapterCount: Int
        ) {
            currentInfo = Info(
                album: album,
                title: title,
                playbackRate: playbackRate,
                chapterIndex: chapterIndex,
                chapterCount: chapterCount
            )
        }

        func clearNowPlaying() {
            currentInfo = nil
            clearCount += 1
        }

        func setRemoteCommandsEnabled(
            _ enabled: Bool,
            onCommand: @escaping @MainActor @Sendable (String) -> Void
        ) {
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

    private func encodeJSON(_ obj: [String: Any]) throws -> Data {
        try JSONSerialization.data(withJSONObject: obj, options: [.sortedKeys])
    }

    private func decodeJSON(_ data: Data) throws -> [String: Any] {
        try XCTUnwrap(JSONSerialization.jsonObject(with: data) as? [String: Any])
    }

    func testSearchSortChapterAscAndChapterDescAcross100Chapters() async throws {
        let dir = try makeTempDir("w5d2-ios-sort")
        defer { try? FileManager.default.removeItem(at: dir) }
        let store = AssistantKbStore(
            foldersRoot: dir.appendingPathComponent("KnowledgeFolders", isDirectory: true),
            indexDatabaseURL: dir.appendingPathComponent("QibanKbIndex/kb-index.sqlite3"),
            nowMs: { 1_767_140_000_000 }
        )
        defer { store.close() }
        let bridge = AssistantKbBridge(store: store)

        var novel = ""
        for ch in 1...100 {
            novel += "第\(ch)章 银帆纪事\(ch)\n"
            if ch == 2 {
                novel += "少年在海港初次拾得青铜星盘碎片。\n"
            } else if ch == 15 {
                novel += "长老提及青铜星盘与古塔的关联，并再次确认青铜星盘刻痕。\n"
            } else if ch == 90 {
                novel += String(repeating: "终战前夕青铜星盘发出共鸣光芒，众人围绕青铜星盘展开决战。", count: 10) + "\n"
            } else {
                novel += "海风吹过灯塔与石阶，商船按时靠岸。\n"
            }
            novel += "\n"
        }

        let impResp = await bridge.handlePost(
            relative: "api/assistant-kb/import",
            reqBody: try encodeJSON(["name": "银帆纪事", "filename": "silver.txt", "text": novel])
        )
        let impJSON = try decodeJSON(try XCTUnwrap(impResp).1)
        let folderId = try XCTUnwrap((impJSON["folder"] as? [String: Any])?["folderId"] as? String)

        let ascResp = await bridge.handlePost(
            relative: "api/assistant-kb/search",
            reqBody: try encodeJSON([
                "folderId": folderId,
                "query": "青铜星盘",
                "sort": "chapter_asc",
                "limit": 10
            ])
        )
        let ascJSON = try decodeJSON(try XCTUnwrap(ascResp).1)
        XCTAssertEqual(ascJSON["sort"] as? String, "chapter_asc")
        let ascHits = try XCTUnwrap(ascJSON["hits"] as? [[String: Any]])
        let ascChapters = ascHits.compactMap { $0["chapterIndex"] as? Int }
        XCTAssertEqual(ascChapters, [2, 15, 90])

        let descResp = await bridge.handlePost(
            relative: "api/assistant-kb/search",
            reqBody: try encodeJSON([
                "folderId": folderId,
                "query": "青铜星盘",
                "sort": "chapter_desc",
                "limit": 10
            ])
        )
        let descJSON = try decodeJSON(try XCTUnwrap(descResp).1)
        XCTAssertEqual(descJSON["sort"] as? String, "chapter_desc")
        let descHits = try XCTUnwrap(descJSON["hits"] as? [[String: Any]])
        let descChapters = descHits.compactMap { $0["chapterIndex"] as? Int }
        XCTAssertEqual(descChapters, [90, 15, 2])
    }

    func testSummaryAndArchiveMarkdownReadFullUpTo12000WhileChapterKeepsSafeWindow() async throws {
        let dir = try makeTempDir("w5d2-ios-read")
        defer { try? FileManager.default.removeItem(at: dir) }
        let store = AssistantKbStore(
            foldersRoot: dir.appendingPathComponent("KnowledgeFolders", isDirectory: true),
            indexDatabaseURL: dir.appendingPathComponent("QibanKbIndex/kb-index.sqlite3"),
            nowMs: { 1_767_140_000_000 }
        )
        defer { store.close() }
        let bridge = AssistantKbBridge(store: store)

        let longChBody = "第一章 超长原著章节\n" + String(repeating: "原著正文段落测试内容。", count: 900) + "\n\n第二章 尾声\n简短尾声正文。"
        let impResp = await bridge.handlePost(
            relative: "api/assistant-kb/import",
            reqBody: try encodeJSON(["name": "精读测试", "filename": "read.txt", "text": longChBody])
        )
        let impJSON = try decodeJSON(try XCTUnwrap(impResp).1)
        let folderId = try XCTUnwrap((impJSON["folder"] as? [String: Any])?["folderId"] as? String)

        let overviewTail = "【全卷尾声伏笔收束锚点】"
        let overviewText = "# 分卷与分章梗概\n" + String(repeating: "卷目剧情摘要与人物动线记录。", count: 650) + overviewTail
        XCTAssertGreaterThan(overviewText.count, 8_500)
        XCTAssertLessThan(overviewText.count, 12_000)

        let writeOv = await bridge.handlePost(
            relative: "api/assistant-kb/write-file",
            reqBody: try encodeJSON([
                "folderId": folderId,
                "path": AssistantKbLimits.overviewPath,
                "content": overviewText
            ])
        )
        XCTAssertEqual(try XCTUnwrap(writeOv).0, "200 OK")

        let readOv = await bridge.handlePost(
            relative: "api/assistant-kb/read-range",
            reqBody: try encodeJSON(["folderId": folderId, "path": AssistantKbLimits.overviewPath])
        )
        let ovJSON = try decodeJSON(try XCTUnwrap(readOv).1)
        let ovContent = try XCTUnwrap(ovJSON["content"] as? String)
        XCTAssertEqual(ovJSON["hasMore"] as? Bool, false)
        XCTAssertEqual(ovJSON["totalChars"] as? Int, overviewText.unicodeScalars.count)
        XCTAssertTrue(ovContent.hasSuffix(overviewTail))

        let readCh = await bridge.handlePost(
            relative: "api/assistant-kb/read-range",
            reqBody: try encodeJSON(["folderId": folderId, "chapterIndex": 1])
        )
        let chJSON = try decodeJSON(try XCTUnwrap(readCh).1)
        XCTAssertEqual(chJSON["limit"] as? Int, AssistantKbLimits.defaultReadLimit)
        XCTAssertEqual(chJSON["hasMore"] as? Bool, true)
        XCTAssertEqual(chJSON["nextOffset"] as? Int, AssistantKbLimits.defaultReadLimit)
    }

    @MainActor
    func testAudiobookRemoteControllerLifecycleAndBackgroundReclaimExemption() async {
        let driver = MockMediaDriver()
        let center = NotificationCenter()
        var resident = true
        var unloadReasons: [SpeechUnloadReason] = []
        var receivedActions: [String] = []

        let lifecycle = SpeechMemoryLifecycle(
            idleTimeout: 10.0,
            backgroundDelay: 0.12,
            notificationCenter: center,
            useUIKitBackgroundTask: false,
            hasResidentResources: { resident },
            isPlaybackBusy: { false },
            isSynthesisActive: { false },
            onStopNonCallPlayback: {},
            onAbortBackgroundSynthesis: {},
            onMemoryWarning: {},
            onUnload: { _, _, reason in
                unloadReasons.append(reason)
                resident = false
            }
        )

        let remote = KbAudiobookRemoteController(driver: driver, pauseClearDelaySeconds: 0.15)
        remote.bindCallbacks(
            onPlayingStateChanged: { playing in
                lifecycle.setAudiobookPlaying(playing)
            },
            onRemoteCommand: { action in
                receivedActions.append(action)
            }
        )

        remote.updateNowPlaying(
            bookTitle: "雪境编年史",
            chapterTitle: "第 3 章 白塔钟声",
            chapterIndex: 3,
            chapterCount: 100,
            isPlaying: true
        )
        XCTAssertTrue(remote.isAudiobookPlaying)
        XCTAssertTrue(remote.isRemoteActive)
        XCTAssertTrue(driver.remoteEnabled)
        XCTAssertEqual(driver.currentInfo?.album, "雪境编年史")
        XCTAssertEqual(driver.currentInfo?.playbackRate, 1.0)
        XCTAssertTrue(lifecycle.isBackgroundReclaimExempt)

        // Screen lock while audiobook is actively playing MUST exempt 12s background ONNX reclaim.
        center.post(name: UIApplication.didEnterBackgroundNotification, object: nil)
        try? await Task.sleep(nanoseconds: 220_000_000)
        XCTAssertTrue(resident)
        XCTAssertTrue(unloadReasons.isEmpty)

        // Headphone remote controls forward valid actions and reject invalid ones.
        driver.lastHandler?("next")
        driver.lastHandler?("previous")
        XCTAssertEqual(receivedActions, ["next", "previous"])
        XCTAssertEqual(
            KbAudiobookRemoteController.jsCommandDispatchScript(for: "togglePlayPause"),
            "window.QibanNative?.onAudiobookRemoteCommand?.('togglePlayPause');"
        )
        XCTAssertNil(KbAudiobookRemoteController.jsCommandDispatchScript(for: "evil();"))

        // Pausing immediately restores background reclaim and auto-clears NowPlaying after pause timeout.
        remote.updateNowPlaying(
            bookTitle: "雪境编年史",
            chapterTitle: "第 3 章 白塔钟声",
            chapterIndex: 3,
            chapterCount: 100,
            isPlaying: false
        )
        XCTAssertFalse(remote.isAudiobookPlaying)
        XCTAssertFalse(lifecycle.isBackgroundReclaimExempt)
        XCTAssertEqual(driver.currentInfo?.playbackRate, 0.0)

        try? await Task.sleep(nanoseconds: 260_000_000)
        XCTAssertFalse(resident)
        XCTAssertEqual(unloadReasons, [.backgroundReclaim])
        XCTAssertFalse(remote.isRemoteActive)
        XCTAssertFalse(driver.remoteEnabled)
        XCTAssertNil(driver.currentInfo)

        withExtendedLifetime(lifecycle) {}
    }
}
