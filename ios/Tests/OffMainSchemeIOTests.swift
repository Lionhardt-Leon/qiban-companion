import Foundation
import WebKit
import XCTest
@testable import QibanCompanion

final class OffMainSchemeIOTests: XCTestCase {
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

    private final class MockURLSchemeTask: NSObject, WKURLSchemeTask, @unchecked Sendable {
        let request: URLRequest
        private let lock = NSLock()
        private var responseCount = 0
        private var dataCount = 0
        private var finishCount = 0
        private var errorCount = 0
        private var receivedData = Data()
        private var allCallbacksOnMainThread = true
        var onComplete: (() -> Void)?

        init(url: URL) {
            self.request = URLRequest(url: url)
            super.init()
        }

        func didReceive(_ response: URLResponse) {
            let isMain = Thread.isMainThread
            lock.lock()
            responseCount += 1
            allCallbacksOnMainThread = allCallbacksOnMainThread && isMain
            lock.unlock()
        }

        func didReceive(_ data: Data) {
            let isMain = Thread.isMainThread
            lock.lock()
            dataCount += 1
            receivedData.append(data)
            allCallbacksOnMainThread = allCallbacksOnMainThread && isMain
            lock.unlock()
        }

        func didFinish() {
            let isMain = Thread.isMainThread
            lock.lock()
            finishCount += 1
            allCallbacksOnMainThread = allCallbacksOnMainThread && isMain
            let callback = onComplete
            lock.unlock()
            callback?()
        }

        func didFailWithError(_ error: Error) {
            let isMain = Thread.isMainThread
            lock.lock()
            errorCount += 1
            allCallbacksOnMainThread = allCallbacksOnMainThread && isMain
            let callback = onComplete
            lock.unlock()
            callback?()
        }

        func snapshot() -> (responses: Int, chunks: Int, finishes: Int, errors: Int, bytes: Int, mainOnly: Bool) {
            lock.lock()
            defer { lock.unlock() }
            return (responseCount, dataCount, finishCount, errorCount, receivedData.count, allCallbacksOnMainThread)
        }
    }

    private func makeTempDir(_ prefix: String) throws -> URL {
        let dir = FileManager.default.temporaryDirectory
            .appendingPathComponent("\(prefix)-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    @MainActor
    func testSnowbreakSchemeDecodesOffMainThreadAndDeliversOnMainThread() throws {
        let dir = try makeTempDir("snow-offmain")
        defer { try? FileManager.default.removeItem(at: dir) }

        let library = SnowbreakLibrary(directory: dir)
        try SnowbreakFixture.data.write(to: library.current)

        let probe = ThreadProbe()
        let scheme = SnowbreakScheme(library: library) { _ in
            probe.recordCurrentThread()
        }
        let webView = WKWebView(frame: .zero)
        let indexURL = try XCTUnwrap(URL(string: "companion-snowbreak://local/pkg-index/current.snowbreak"))
        let entryURL = try XCTUnwrap(
            URL(string: "companion-snowbreak://local/pkg-entry/current.snowbreak/bd5f62238baef3d7fce884423d5a9a04ab3f6e4362127cb4d0a8b90746116754")
        )

        for targetURL in [indexURL, entryURL] {
            let task = MockURLSchemeTask(url: targetURL)
            let done = expectation(description: "scheme finished \(targetURL.path)")
            task.onComplete = { done.fulfill() }
            scheme.webView(webView, start: task)
            wait(for: [done], timeout: 5.0)

            let snap = task.snapshot()
            XCTAssertEqual(snap.responses, 1)
            XCTAssertEqual(snap.chunks, 1)
            XCTAssertEqual(snap.finishes, 1)
            XCTAssertEqual(snap.errors, 0)
            XCTAssertGreaterThan(snap.bytes, 0)
            XCTAssertTrue(snap.mainOnly, "WKURLSchemeTask callbacks must execute on the main thread")
        }

        XCTAssertEqual(probe.callCount, 2)
        XCTAssertFalse(probe.ranOnMainThread, "ZIP mapping and inflation must run off the main thread")
        XCTAssertEqual(SnowbreakScheme.defaultMaxConcurrentOperations(physicalMemory: 6 * 1024 * 1024 * 1024), 1)
        XCTAssertEqual(SnowbreakScheme.defaultMaxConcurrentOperations(physicalMemory: 8 * 1024 * 1024 * 1024), 2)
        XCTAssertEqual(scheme.activeTaskCount, 0)
        XCTAssertTrue(scheme.hasCachedArchive)
        scheme.clearCache()
        XCTAssertFalse(scheme.hasCachedArchive)
    }

    @MainActor
    func testSnowbreakSchemeStopCoversPreStartMidDecodeAndPreDeliveryWindows() throws {
        let dir = try makeTempDir("snow-stop")
        defer { try? FileManager.default.removeItem(at: dir) }

        let library = SnowbreakLibrary(directory: dir)
        try SnowbreakFixture.data.write(to: library.current)
        let webView = WKWebView(frame: .zero)
        let url = try XCTUnwrap(URL(string: "companion-snowbreak://local/pkg-index/current.snowbreak"))

        // Window 1: stop before background operation starts.
        let suspendedQueue = OperationQueue()
        suspendedQueue.isSuspended = true
        let preStartScheme = SnowbreakScheme(library: library, workQueue: suspendedQueue)
        let preStartTask = MockURLSchemeTask(url: url)
        preStartScheme.webView(webView, start: preStartTask)
        preStartScheme.webView(webView, stop: preStartTask)
        suspendedQueue.isSuspended = false
        suspendedQueue.waitUntilAllOperationsAreFinished()
        RunLoop.current.run(until: Date().addingTimeInterval(0.1))
        let preSnap = preStartTask.snapshot()
        XCTAssertEqual(preSnap.responses + preSnap.chunks + preSnap.finishes + preSnap.errors, 0)
        XCTAssertEqual(preStartScheme.activeTaskCount, 0)

        // Window 2: stop while worker thread is actively decoding.
        let entered = DispatchSemaphore(value: 0)
        let release = DispatchSemaphore(value: 0)
        let midScheme = SnowbreakScheme(library: library) { _ in
            entered.signal()
            _ = release.wait(timeout: .now() + 5.0)
        }
        let midTask = MockURLSchemeTask(url: url)
        midScheme.webView(webView, start: midTask)
        XCTAssertEqual(entered.wait(timeout: .now() + 3.0), .success)
        midScheme.webView(webView, stop: midTask)
        release.signal()
        RunLoop.current.run(until: Date().addingTimeInterval(0.15))
        let midSnap = midTask.snapshot()
        XCTAssertEqual(midSnap.responses + midSnap.chunks + midSnap.finishes + midSnap.errors, 0)
        XCTAssertEqual(midScheme.activeTaskCount, 0)

        // Window 3: stop after worker enqueued DispatchQueue.main.async but before main queue executes.
        let deliveryQueue = OperationQueue()
        let raceScheme = SnowbreakScheme(library: library, workQueue: deliveryQueue)
        let raceTask = MockURLSchemeTask(url: url)
        raceScheme.webView(webView, start: raceTask)
        deliveryQueue.waitUntilAllOperationsAreFinished()
        raceScheme.webView(webView, stop: raceTask)
        RunLoop.current.run(until: Date().addingTimeInterval(0.15))
        let raceSnap = raceTask.snapshot()
        XCTAssertEqual(raceSnap.responses + raceSnap.chunks + raceSnap.finishes + raceSnap.errors, 0)
        XCTAssertEqual(raceScheme.activeTaskCount, 0)
    }

    @MainActor
    func testSnowbreakSchemeConcurrentRequestsWithClearCacheAreThreadSafe() throws {
        let dir = try makeTempDir("snow-concurrent")
        defer { try? FileManager.default.removeItem(at: dir) }

        let library = SnowbreakLibrary(directory: dir)
        try SnowbreakFixture.data.write(to: library.current)

        let scheme = SnowbreakScheme(library: library)
        let webView = WKWebView(frame: .zero)
        let urls = try [
            XCTUnwrap(URL(string: "companion-snowbreak://local/pkg-index/current.snowbreak")),
            XCTUnwrap(URL(string: "companion-snowbreak://local/pkg-entry/current.snowbreak/bd5f62238baef3d7fce884423d5a9a04ab3f6e4362127cb4d0a8b90746116754")),
            XCTUnwrap(URL(string: "companion-snowbreak://local/pkg-entry/current.snowbreak/a5e2e9c1a40d7c49be134da567271bb4a8e867ef71819023648ade9496974bb3"))
        ]

        var expectations: [XCTestExpectation] = []
        var tasks: [MockURLSchemeTask] = []
        let clearGroup = DispatchGroup()

        for idx in 0..<12 {
            let task = MockURLSchemeTask(url: urls[idx % urls.count])
            let exp = expectation(description: "concurrent-task-\(idx)")
            task.onComplete = { exp.fulfill() }
            tasks.append(task)
            expectations.append(exp)
            scheme.webView(webView, start: task)
            if idx % 3 == 0 {
                scheme.clearCache()
            }
        }
        clearGroup.enter()
        DispatchQueue.global(qos: .utility).async {
            for _ in 0..<8 {
                scheme.clearCache()
            }
            clearGroup.leave()
        }

        wait(for: expectations, timeout: 10.0)
        XCTAssertEqual(clearGroup.wait(timeout: .now() + 5.0), .success)
        for task in tasks {
            let snap = task.snapshot()
            XCTAssertEqual(snap.finishes, 1)
            XCTAssertEqual(snap.errors, 0)
            XCTAssertGreaterThan(snap.bytes, 0)
            XCTAssertTrue(snap.mainOnly)
        }
        scheme.clearCache()
        XCTAssertFalse(scheme.hasCachedArchive)
        XCTAssertEqual(scheme.activeTaskCount, 0)
    }

    @MainActor
    func testPortraitSchemeReadsOffMainThreadAndRespectsStop() throws {
        let dir = try makeTempDir("portrait-scheme")
        defer { try? FileManager.default.removeItem(at: dir) }

        let actorDir = dir.appendingPathComponent("pack1/actor1", isDirectory: true)
        try FileManager.default.createDirectory(at: actorDir, withIntermediateDirectories: true)
        try Data(#"{"skeleton":{"spine":"3.8.99"}}"#.utf8)
            .write(to: actorDir.appendingPathComponent("skel.json"))

        let library = PortraitLibrary(directory: dir)
        let probe = ThreadProbe()
        let scheme = PortraitScheme(library: library) { _ in
            probe.recordCurrentThread()
        }
        let webView = WKWebView(frame: .zero)
        let assetURL = try XCTUnwrap(URL(string: "companion-portrait://local/presentation-data/pack1/actor1/skel.json"))

        let task = MockURLSchemeTask(url: assetURL)
        let done = expectation(description: "portrait asset loaded")
        task.onComplete = { done.fulfill() }
        scheme.webView(webView, start: task)
        wait(for: [done], timeout: 5.0)

        let snap = task.snapshot()
        XCTAssertEqual(snap.finishes, 1)
        XCTAssertEqual(snap.errors, 0)
        XCTAssertGreaterThan(snap.bytes, 0)
        XCTAssertTrue(snap.mainOnly)
        XCTAssertFalse(probe.ranOnMainThread, "PortraitScheme disk reads must run off the main thread")

        let deliveryQueue = OperationQueue()
        let stopScheme = PortraitScheme(library: library, workQueue: deliveryQueue)
        let stoppedTask = MockURLSchemeTask(url: assetURL)
        stopScheme.webView(webView, start: stoppedTask)
        deliveryQueue.waitUntilAllOperationsAreFinished()
        stopScheme.webView(webView, stop: stoppedTask)
        RunLoop.current.run(until: Date().addingTimeInterval(0.15))

        let stoppedSnap = stoppedTask.snapshot()
        XCTAssertEqual(stoppedSnap.responses + stoppedSnap.chunks + stoppedSnap.finishes + stoppedSnap.errors, 0)
        XCTAssertEqual(stopScheme.activeTaskCount, 0)
    }
}
