import XCTest
@testable import QibanCompanion

final class CoreDiagnosticsAndWalTests: XCTestCase {
    private func makeTempDB(_ name: String = "memory.sqlite3") throws -> (dir: URL, db: URL) {
        let dir = FileManager.default.temporaryDirectory
            .appendingPathComponent("qiban-wal-diag-" + UUID().uuidString, isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return (dir, dir.appendingPathComponent(name))
    }

    func testNSNumberFormattingDistinguishesBooleansFromZeroAndOne() throws {
        let numZero = NSNumber(value: 0)
        let numOne = NSNumber(value: 1)
        let boolFalse = NSNumber(value: false)
        let boolTrue = NSNumber(value: true)

        XCTAssertFalse(CoreDiagnosticsFormatting.isCFBoolean(numZero))
        XCTAssertFalse(CoreDiagnosticsFormatting.isCFBoolean(numOne))
        XCTAssertTrue(CoreDiagnosticsFormatting.isCFBoolean(boolFalse))
        XCTAssertTrue(CoreDiagnosticsFormatting.isCFBoolean(boolTrue))

        XCTAssertEqual(CoreDiagnosticsFormatting.formatScalar(numZero), "0")
        XCTAssertEqual(CoreDiagnosticsFormatting.formatScalar(numOne), "1")
        XCTAssertEqual(CoreDiagnosticsFormatting.formatScalar(boolFalse), "false")
        XCTAssertEqual(CoreDiagnosticsFormatting.formatScalar(boolTrue), "true")
        XCTAssertEqual(CoreDiagnosticsFormatting.formatScalar(false), "false")
        XCTAssertEqual(CoreDiagnosticsFormatting.formatScalar(true), "true")
        XCTAssertEqual(CoreDiagnosticsFormatting.formatScalar(0), "0")
        XCTAssertEqual(CoreDiagnosticsFormatting.formatScalar(1), "1")

        XCTAssertNil(CoreDiagnosticsFormatting.extractBool(numZero))
        XCTAssertNil(CoreDiagnosticsFormatting.extractBool(numOne))
        XCTAssertEqual(CoreDiagnosticsFormatting.extractBool(boolFalse), false)
        XCTAssertEqual(CoreDiagnosticsFormatting.extractBool(boolTrue), true)
        XCTAssertEqual(CoreDiagnosticsFormatting.extractInt(numZero), 0)
        XCTAssertEqual(CoreDiagnosticsFormatting.extractInt(numOne), 1)
        XCTAssertNil(CoreDiagnosticsFormatting.extractInt(boolFalse))
        XCTAssertNil(CoreDiagnosticsFormatting.extractInt(boolTrue))

        // Verify JSONSerialization bridged NSNumbers never produce drawCalls=true or fps=false.
        let jsonRaw = """
        {
          "schema": "qiban-core-diag/1",
          "platform": "ios",
          "stage": {
            "activeEngine": "snowbreak",
            "snowbreak": {
              "performance": {
                "fps": 0,
                "targetFPS": 60,
                "frames": 1,
                "frameDelta": 0,
                "paused": true,
                "drawCalls": 1,
                "triangles": 1200,
                "textures": 1,
                "pixelRatio": 1.5,
                "drawingBufferWidth": 1170,
                "drawingBufferHeight": 2532
              },
              "textureBudget": { "estimatedMiB": 1, "budgetMiB": 512 }
            },
            "portrait2d": {
              "fps": 0,
              "frames": 0,
              "frameDelta": 0,
              "paused": true,
              "drawCalls": 0,
              "textures": 1,
              "lastTriangles": 0,
              "pixelRatio": 1,
              "drawingBufferWidth": 400,
              "drawingBufferHeight": 600,
              "renderer": "webgl1",
              "isContextLost": false
            },
            "galStage": {
              "active": false,
              "chatVisible": true,
              "fps": 0,
              "frames": 1,
              "frameDelta": 0,
              "paused": true,
              "drawCalls": 1,
              "textures": 0,
              "pixelRatio": 2,
              "drawingBufferWidth": 390,
              "drawingBufferHeight": 520,
              "renderer": "webgl2",
              "isContextLost": false
            }
          }
        }
        """
        let obj = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(jsonRaw.utf8)) as? [String: Any])
        let md = CoreDiagnostics.renderMarkdown(snapshot: obj)
        XCTAssertTrue(md.contains("drawCalls=1"))
        XCTAssertTrue(md.contains("fps=0"))
        XCTAssertTrue(md.contains("textures=1"))
        XCTAssertTrue(md.contains("paused=true"))
        XCTAssertTrue(md.contains("isContextLost=false"))
        XCTAssertTrue(md.contains("pixelRatio=1.5"))
        XCTAssertTrue(md.contains("buffer=1170x2532"))
        XCTAssertTrue(md.contains("通讯 GAL 2D"))
        XCTAssertFalse(md.contains("drawCalls=true"))
        XCTAssertFalse(md.contains("fps=false"))
        XCTAssertFalse(md.contains("textures=true"))
    }

    func testThermalGuardRecoveryArchiveAndRafSleepSnapshotFormatting() {
        let decision = StageThermalPolicy.evaluate(
            thermal: .fair,
            lowPowerMode: false,
            preferredMode: .performance,
            physicalMemory: 6 * 1024 * 1024 * 1024
        )
        let thermalSnap = CoreDiagnosticsFormatting.buildThermalBudgetSnapshot(
            decision: decision,
            preferredMode: .performance,
            lowPowerMode: false,
            stage3dBudget: ["estimatedMiB": 48, "budgetMiB": 256],
            onnxBudget: ["threadCount": 2]
        )
        XCTAssertEqual(thermalSnap["rawThermal"] as? String, "fair")
        XCTAssertEqual(thermalSnap["effectiveThermal"] as? String, "serious")
        XCTAssertEqual(thermalSnap["effectiveWebMode"] as? String, "adaptive")
        XCTAssertEqual(thermalSnap["isLowMemoryDevice"] as? Bool, true)

        var recovery = WebContentRecoveryState()
        _ = recovery.handleProcessTerminated(isForegroundVisible: false, now: 100)
        let row = CoreDiagnosticsFormatting.buildWebViewSurfaceRow(
            mounted: true,
            visible: false,
            ready: false,
            paused: true,
            terminatedCount: 1,
            lastTerminatedAt: "2026-12-24T12:00:00.000Z",
            recovery: recovery,
            hasCachedArchive: true
        )
        XCTAssertEqual(row["needsReloadOnForeground"] as? Bool, true)
        XCTAssertEqual(row["exhausted"] as? Bool, false)
        XCTAssertEqual(row["hasCachedArchive"] as? Bool, true)

        let asleepCheck = CoreDiagnosticsFormatting.buildRafSleepCheck(
            surface: "snowbreak",
            windowMs: 500,
            beforePerf: ["frames": NSNumber(value: 120)],
            afterPerf: ["frames": NSNumber(value: 120), "frameDelta": NSNumber(value: 0)]
        )
        XCTAssertEqual(asleepCheck.asleep, true)
        XCTAssertEqual(asleepCheck.frameDelta, 0)
        XCTAssertEqual(asleepCheck.probeFrameDelta, 0)

        let awakeCheck = CoreDiagnosticsFormatting.buildRafSleepCheck(
            surface: "portrait",
            windowMs: 500,
            beforePerf: ["frames": NSNumber(value: 10)],
            afterPerf: ["frames": NSNumber(value: 13), "frameDelta": NSNumber(value: 3)]
        )
        XCTAssertEqual(awakeCheck.asleep, false)
        XCTAssertEqual(awakeCheck.frameDelta, 3)

        let snapshot: [String: Any] = [
            "schema": CoreDiagnostics.schema,
            "platform": "ios",
            "stage": ["activeEngine": "snowbreak", "rafSleepCheck": asleepCheck.toDictionary()],
            "storage": [
                "archiveFile": "archive.json",
                "archiveBytes": 102400,
                "unifiedMemoryIndex": [
                    "dbBytes": 356352,
                    "walBytes": 0,
                    "shmBytes": 32768,
                    "totalBytes": 389120,
                    "walToDbRatio": 0.0,
                    "entryCount": 42
                ]
            ],
            "webviews": [
                "snowbreak": row,
                "portrait": CoreDiagnosticsFormatting.buildWebViewSurfaceRow(
                    mounted: false,
                    visible: false,
                    ready: false,
                    paused: true,
                    terminatedCount: 0,
                    lastTerminatedAt: nil,
                    recovery: WebContentRecoveryState()
                ),
                "snowbreakArchiveCached": true,
                "portraitLazyMounted": false
            ],
            "thermalBudget": thermalSnap,
            "hygiene": ["status": "pass", "groupTtsProtected": true, "groupPoolProtected": true, "plaintextLeakDetected": false]
        ]
        let md = CoreDiagnostics.renderMarkdown(snapshot: snapshot)
        XCTAssertTrue(md.contains("raw=`fair`"))
        XCTAssertTrue(md.contains("effective=`serious`"))
        XCTAssertTrue(md.contains("effectiveWebMode=`adaptive`"))
        XCTAssertTrue(md.contains("低内存设备(<=6GiB)=`true`"))
        XCTAssertTrue(md.contains("SnowbreakScheme.hasCachedArchive`=true"))
        XCTAssertTrue(md.contains("portrait.mounted(view!=nil)`=false"))
        XCTAssertTrue(md.contains("主库 DB="))
        XCTAssertTrue(md.contains("WAL=0.0 KB"))
    }

    func testUnifiedMemoryIndexWalCheckpointTruncatesWalToZeroAndPreservesSearch() throws {
        let (dir, dbURL) = try makeTempDB()
        defer { try? FileManager.default.removeItem(at: dir) }

        let center = NotificationCenter()
        let index = UnifiedMemoryIndex(
            url: dbURL,
            notificationCenter: center,
            walPassiveThresholdBytes: 8 * 1024 * 1024
        )
        defer { index.close() }

        let now: Int64 = 1_800_000_000
        let filler = String(repeating: "日常归档备份流水文本数据片段", count: 24)
        for i in 0..<115 {
            index.upsert(
                id: "wal_bg_\(i)",
                personaID: "enya",
                scope: "private",
                source: "memory",
                content: "背景条目\(i)号观测记录：\(filler)",
                importance: 1.0,
                createdAt: now - Int64((i + 10) * 60)
            )
        }
        for i in 0..<5 {
            index.upsert(
                id: "wal_target_\(i)",
                personaID: "enya",
                scope: "private",
                source: "memory",
                content: "第\(i)条海边烟花星港约定：今晚十点在观景台重逢",
                importance: 1.4,
                createdAt: now - Int64(i * 60)
            )
        }

        let beforeSizes = index.storageBytes()
        XCTAssertGreaterThan(beforeSizes.walBytes, 0, "Continuous writes must populate -wal file before checkpoint")

        let result = index.checkpoint(truncate: true)
        XCTAssertTrue(result.succeeded)
        XCTAssertFalse(result.executedOnMainThread, "WAL checkpoint must never execute on main thread")
        XCTAssertEqual(result.mode, .truncate)

        let afterSizes = index.storageBytes()
        XCTAssertEqual(afterSizes.walBytes, 0, "TRUNCATE checkpoint must shrink -wal file to 0 bytes")
        XCTAssertGreaterThan(afterSizes.dbBytes, 0)
        XCTAssertEqual(index.count(), 120)

        let hits = index.search(query: "海边烟花星港约定", personaID: "enya", scope: "private", limit: 5, now: now)
        XCTAssertEqual(hits.count, 5)
        XCTAssertTrue(hits.allSatisfy { $0.content.contains("海边烟花星港约定") })
    }

    func testUnifiedMemoryIndexReleaseNotificationTruncatesWalInBackground() throws {
        let (dir, dbURL) = try makeTempDB("notify.sqlite3")
        defer { try? FileManager.default.removeItem(at: dir) }

        let center = NotificationCenter()
        let index = UnifiedMemoryIndex(
            url: dbURL,
            notificationCenter: center,
            walPassiveThresholdBytes: 8 * 1024 * 1024
        )
        defer { index.close() }

        let now: Int64 = 1_800_000_000
        let bgBody = String(repeating: "常规巡检归档记录", count: 32)
        for i in 0..<37 {
            index.upsert(
                id: "notif_bg_\(i)",
                personaID: "fenny",
                scope: "private",
                source: "diary",
                content: "背景备忘\(i)号：\(bgBody)",
                importance: 1.0,
                createdAt: now - Int64((i + 5) * 30)
            )
        }
        for i in 0..<3 {
            index.upsert(
                id: "notif_target_\(i)",
                personaID: "fenny",
                scope: "private",
                source: "diary",
                content: "第\(i)条桂花拿铁午后约定：记得加双份浓缩",
                importance: 1.3,
                createdAt: now - Int64(i * 30)
            )
        }
        XCTAssertGreaterThan(index.storageBytes().walBytes, 0)

        center.post(name: AppleHardwareBudget.releaseMemoryNotification, object: nil)
        let deadline = Date().addingTimeInterval(3.0)
        while index.storageBytes().walBytes > 0 && Date() < deadline {
            RunLoop.current.run(until: Date().addingTimeInterval(0.05))
        }
        XCTAssertEqual(index.storageBytes().walBytes, 0)

        let passive = index.checkpoint(truncate: false)
        XCTAssertFalse(passive.executedOnMainThread)
        XCTAssertEqual(passive.mode, .passive)

        let hits = index.search(query: "桂花拿铁", personaID: "fenny", scope: "private", limit: 3, now: now)
        XCTAssertEqual(hits.count, 3)
        XCTAssertTrue(hits.allSatisfy { $0.content.contains("桂花拿铁") })
    }
}
