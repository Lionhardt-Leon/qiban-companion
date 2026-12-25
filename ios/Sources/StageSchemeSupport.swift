import Foundation
import WebKit

/// Sendable wrapper used to pass an active WKURLSchemeTask across queue boundaries
/// while strictly touching the underlying task on the main thread only.
final class SchemeTaskBox: @unchecked Sendable {
    let task: WKURLSchemeTask

    init(_ task: WKURLSchemeTask) {
        self.task = task
    }
}

struct RegisteredSchemeTask: Sendable {
    let id: ObjectIdentifier
    let token: UInt64
    let box: SchemeTaskBox
}

/// Thread-safe lifecycle registry for in-flight WKURLSchemeTask instances.
/// Prevents WebKit's fatal `NSInternalInconsistencyException: This task has already been stopped`
/// by tracking active tasks under an isolated NSLock and always verifying active status on the
/// main thread immediately before invoking any WKURLSchemeTask callback.
final class SchemeTaskRegistry: @unchecked Sendable {
    private let lock = NSLock()
    private var activeTokens: [ObjectIdentifier: UInt64] = [:]
    private var nextToken: UInt64 = 0

    var activeTaskCount: Int {
        lock.lock()
        defer { lock.unlock() }
        return activeTokens.count
    }

    func register(_ task: WKURLSchemeTask) -> RegisteredSchemeTask {
        let id = ObjectIdentifier(task)
        lock.lock()
        nextToken &+= 1
        let token = nextToken
        activeTokens[id] = token
        lock.unlock()
        return RegisteredSchemeTask(id: id, token: token, box: SchemeTaskBox(task))
    }

    func stop(_ task: WKURLSchemeTask) {
        let id = ObjectIdentifier(task)
        lock.lock()
        activeTokens.removeValue(forKey: id)
        lock.unlock()
    }

    func isActive(_ entry: RegisteredSchemeTask) -> Bool {
        lock.lock()
        defer { lock.unlock() }
        return activeTokens[entry.id] == entry.token
    }

    func finish(_ entry: RegisteredSchemeTask) {
        lock.lock()
        if activeTokens[entry.id] == entry.token {
            activeTokens.removeValue(forKey: entry.id)
        }
        lock.unlock()
    }

    func deliver(
        _ entry: RegisteredSchemeTask,
        url: URL,
        result: Result<(Data, String), Error>
    ) {
        guard isActive(entry) else { return }
        DispatchQueue.main.async { [weak self] in
            MainActor.assumeIsolated {
                guard let self else { return }
                defer { self.finish(entry) }
                guard self.isActive(entry) else { return }
                let task = entry.box.task
                switch result {
                case .success(let (data, mime)):
                    guard let response = HTTPURLResponse(
                        url: url,
                        statusCode: 200,
                        httpVersion: "HTTP/1.1",
                        headerFields: [
                            "Content-Type": mime,
                            "Content-Length": String(data.count),
                            "Access-Control-Allow-Origin": "*",
                            "Cache-Control": "no-store"
                        ]
                    ) else {
                        task.didFailWithError(URLError(.cannotParseResponse))
                        return
                    }
                    task.didReceive(response)
                    guard self.isActive(entry) else { return }
                    task.didReceive(data)
                    guard self.isActive(entry) else { return }
                    task.didFinish()
                case .failure(let error):
                    task.didFailWithError(error)
                }
            }
        }
    }

    func deliverFailure(_ entry: RegisteredSchemeTask, error: Error) {
        guard isActive(entry) else { return }
        DispatchQueue.main.async { [weak self] in
            MainActor.assumeIsolated {
                guard let self else { return }
                defer { self.finish(entry) }
                guard self.isActive(entry) else { return }
                entry.box.task.didFailWithError(error)
            }
        }
    }
}

/// Off-main-thread WKURLSchemeHandler for 2D Spine portrait assets (textures, atlases, JSON).
final class PortraitScheme: NSObject, WKURLSchemeHandler, @unchecked Sendable {
    private static let maxAssetBytes = 20 * 1024 * 1024
    private static let mimeTypes: [String: String] = [
        "png": "image/png",
        "jpg": "image/jpeg",
        "jpeg": "image/jpeg",
        "webp": "image/webp",
        "json": "application/json"
    ]

    let library: PortraitLibrary
    private let taskRegistry = SchemeTaskRegistry()
    private let workQueue: OperationQueue
    private let onBeforeResolve: (@Sendable (URL) -> Void)?

    init(
        library: PortraitLibrary = PortraitLibrary(),
        workQueue: OperationQueue? = nil,
        onBeforeResolve: (@Sendable (URL) -> Void)? = nil
    ) {
        self.library = library
        if let workQueue {
            self.workQueue = workQueue
        } else {
            let queue = OperationQueue()
            queue.name = "qiban.portrait.scheme.io"
            queue.qualityOfService = .userInitiated
            queue.maxConcurrentOperationCount = 4
            self.workQueue = queue
        }
        self.onBeforeResolve = onBeforeResolve
        super.init()
    }

    var activeTaskCount: Int {
        taskRegistry.activeTaskCount
    }

    func resource(_ url: URL) throws -> (Data, String) {
        guard url.scheme == "companion-portrait", url.host == "local" else {
            throw URLError(.badURL)
        }
        let file: URL
        let mime: String
        if ["/index.html", "/host.js"].contains(url.path),
           let root = Bundle.main.resourceURL?.appendingPathComponent("WebAssets/stage2d") {
            file = root.appendingPathComponent(url.lastPathComponent)
            mime = url.path.hasSuffix(".js") ? "application/javascript" : "text/html"
        } else {
            let prefix = "/presentation-data/"
            guard url.path.hasPrefix(prefix) else {
                throw URLError(.badURL)
            }
            let relative = String(url.path.dropFirst(prefix.count))
            guard PortraitLibrary.dataPath(relative) else {
                throw URLError(.badURL)
            }
            let basePath = library.directory.standardizedFileURL.path
            file = library.directory.appendingPathComponent(relative).standardizedFileURL
            guard file.path.hasPrefix(basePath + "/") else {
                throw URLError(.badURL)
            }
            mime = Self.mimeTypes[file.pathExtension.lowercased()] ?? "text/plain"
        }
        let fileSize = try file.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? Int.max
        guard fileSize <= Self.maxAssetBytes else {
            throw URLError(.dataLengthExceedsMaximum)
        }
        let data = try Data(contentsOf: file, options: .mappedIfSafe)
        return (data, mime)
    }

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        let entry = taskRegistry.register(urlSchemeTask)
        guard let url = urlSchemeTask.request.url else {
            taskRegistry.deliverFailure(entry, error: URLError(.badURL))
            return
        }
        workQueue.addOperation { [weak self] in
            guard let self else { return }
            guard self.taskRegistry.isActive(entry) else { return }
            self.onBeforeResolve?(url)
            guard self.taskRegistry.isActive(entry) else { return }
            let result: Result<(Data, String), Error>
            do {
                result = .success(try self.resource(url))
            } catch {
                result = .failure(error)
            }
            guard self.taskRegistry.isActive(entry) else { return }
            self.taskRegistry.deliver(entry, url: url, result: result)
        }
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {
        taskRegistry.stop(urlSchemeTask)
    }
}
