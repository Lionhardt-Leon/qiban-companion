import Compression
import Foundation
import WebKit

/// Memory-mapped streaming ZIP scheme handler for `.snowbreak` character packages.
/// Releases in-memory mapped archive handles on load completion, model switch, or memory pressure
/// while leaving verified `.snowbreak` files on disk for fast on-demand reopening.
final class SnowbreakScheme: NSObject, WKURLSchemeHandler, @unchecked Sendable {
    struct ZipEntry {
        let offset: Int
        let compressed: Int
        let original: Int
        let method: UInt16
    }

    struct MappedArchive {
        let path: String
        let modTime: TimeInterval
        let size: Int
        let data: Data
        let total: Int
        let entries: [String: ZipEntry]
    }

    static let lowMemoryConcurrencyThresholdBytes: UInt64 = 6 * 1024 * 1024 * 1024

    static func defaultMaxConcurrentOperations(
        physicalMemory: UInt64 = ProcessInfo.processInfo.physicalMemory
    ) -> Int {
        physicalMemory <= lowMemoryConcurrencyThresholdBytes ? 1 : 2
    }

    let library: SnowbreakLibrary
    private let lock = NSLock()
    private let openLock = NSLock()
    private let taskRegistry = SchemeTaskRegistry()
    private let workQueue: OperationQueue
    private let onBeforeResolve: (@Sendable (URL) -> Void)?
    private var cached: MappedArchive?
    private var cacheGeneration: UInt64 = 0

    init(
        library: SnowbreakLibrary,
        workQueue: OperationQueue? = nil,
        onBeforeResolve: (@Sendable (URL) -> Void)? = nil
    ) {
        self.library = library
        if let workQueue {
            self.workQueue = workQueue
        } else {
            let queue = OperationQueue()
            queue.name = "qiban.snowbreak.scheme.io"
            queue.qualityOfService = .userInitiated
            queue.maxConcurrentOperationCount = Self.defaultMaxConcurrentOperations()
            self.workQueue = queue
        }
        self.onBeforeResolve = onBeforeResolve
        super.init()
    }

    var activeTaskCount: Int {
        taskRegistry.activeTaskCount
    }

    var hasCachedArchive: Bool {
        lock.lock()
        defer { lock.unlock() }
        return cached != nil
    }

    func clearCache() {
        lock.lock()
        cacheGeneration &+= 1
        cached = nil
        lock.unlock()
    }

    private func validPackageName(_ name: String) -> Bool {
        name == "current.snowbreak"
            || name.range(of: "^staged-[A-Fa-f0-9-]{36}\\.snowbreak$", options: .regularExpression) != nil
    }

    private func resolvePackageFile(_ name: String) throws -> URL {
        guard validPackageName(name) else { throw URLError(.badURL) }
        let direct = library.directory.appendingPathComponent(name)
        if FileManager.default.fileExists(atPath: direct.path) { return direct }
        if name.hasPrefix("staged-"), library.hasCurrent { return library.current }
        throw URLError(.fileDoesNotExist)
    }

    private static func readU16(_ bytes: UnsafeRawBufferPointer, _ offset: Int) -> UInt16 {
        UInt16(bytes[offset]) | (UInt16(bytes[offset + 1]) << 8)
    }

    private static func readU32(_ bytes: UnsafeRawBufferPointer, _ offset: Int) -> UInt32 {
        UInt32(bytes[offset])
            | (UInt32(bytes[offset + 1]) << 8)
            | (UInt32(bytes[offset + 2]) << 16)
            | (UInt32(bytes[offset + 3]) << 24)
    }

    private func openMapped(_ name: String) throws -> MappedArchive {
        let file = try resolvePackageFile(name)
        let values = try file.resourceValues(forKeys: [.fileSizeKey, .contentModificationDateKey])
        let size = values.fileSize ?? 0
        guard size >= 22, size <= SnowbreakLibrary.maxPackageBytes else {
            throw URLError(.dataLengthExceedsMaximum)
        }
        let mtime = values.contentModificationDate?.timeIntervalSince1970 ?? 0

        lock.lock()
        if let hit = cached, hit.path == file.path, hit.size == size, hit.modTime == mtime {
            lock.unlock()
            return hit
        }
        lock.unlock()

        openLock.lock()
        defer { openLock.unlock() }

        lock.lock()
        if let hit = cached, hit.path == file.path, hit.size == size, hit.modTime == mtime {
            lock.unlock()
            return hit
        }
        let generation = cacheGeneration
        lock.unlock()

        let data = try Data(contentsOf: file, options: .mappedIfSafe)
        var entries: [String: ZipEntry] = [:]
        var totalDecoded = 0

        try data.withUnsafeBytes { raw in
            let len = raw.count
            var eocd = -1
            let minPos = max(0, len - 65557)
            var i = len - 22
            while i >= minPos {
                if Self.readU32(raw, i) == 0x06054b50 && i + 22 + Int(Self.readU16(raw, i + 20)) == len {
                    eocd = i
                    break
                }
                i -= 1
            }
            guard eocd >= 0, Self.readU16(raw, eocd + 4) == 0, Self.readU16(raw, eocd + 6) == 0 else {
                throw URLError(.cannotDecodeContentData)
            }
            let count = Int(Self.readU16(raw, eocd + 10))
            let start = Int(Self.readU32(raw, eocd + 16))
            let cdSize = Int(Self.readU32(raw, eocd + 12))
            guard count > 0, count <= 1024, start + cdSize == eocd, Int(Self.readU16(raw, eocd + 8)) == count else {
                throw URLError(.cannotDecodeContentData)
            }
            var pos = start
            for _ in 0..<count {
                guard pos + 46 <= eocd, Self.readU32(raw, pos) == 0x02014b50 else {
                    throw URLError(.cannotDecodeContentData)
                }
                let flags = Self.readU16(raw, pos + 8)
                let method = Self.readU16(raw, pos + 10)
                let compSize = Int(Self.readU32(raw, pos + 20))
                let origSize = Int(Self.readU32(raw, pos + 24))
                let nLen = Int(Self.readU16(raw, pos + 28))
                let extraLen = Int(Self.readU16(raw, pos + 30))
                let commentLen = Int(Self.readU16(raw, pos + 32))
                let localOff = Int(Self.readU32(raw, pos + 42))
                guard pos + 46 + nLen + extraLen + commentLen <= eocd else {
                    throw URLError(.cannotDecodeContentData)
                }
                let nameData = Data(
                    bytesNoCopy: UnsafeMutableRawPointer(mutating: raw.baseAddress!.advanced(by: pos + 46)),
                    count: nLen,
                    deallocator: .none
                )
                guard let entryName = String(data: nameData, encoding: .utf8),
                      entryName == "manifest.json"
                          || entryName.range(of: "^assets/[a-f0-9]{64}$", options: .regularExpression) != nil,
                      entries[entryName] == nil else {
                    throw URLError(.cannotDecodeContentData)
                }
                guard (flags & 1) == 0, (method == 0 || method == 8), origSize <= 128 * 1024 * 1024 else {
                    throw URLError(.cannotDecodeContentData)
                }
                totalDecoded += origSize
                guard totalDecoded <= SnowbreakLibrary.maxDecodedBytes else {
                    throw URLError(.dataLengthExceedsMaximum)
                }
                guard localOff + 30 <= start, Self.readU32(raw, localOff) == 0x04034b50 else {
                    throw URLError(.cannotDecodeContentData)
                }
                let ln = Int(Self.readU16(raw, localOff + 26))
                let le = Int(Self.readU16(raw, localOff + 28))
                let dataOff = localOff + 30 + ln + le
                guard dataOff + compSize <= start else { throw URLError(.cannotDecodeContentData) }
                entries[entryName] = ZipEntry(offset: dataOff, compressed: compSize, original: origSize, method: method)
                pos += 46 + nLen + extraLen + commentLen
            }
            guard pos == eocd, entries["manifest.json"] != nil else {
                throw URLError(.cannotDecodeContentData)
            }
        }

        let mapped = MappedArchive(
            path: file.path,
            modTime: mtime,
            size: size,
            data: data,
            total: totalDecoded,
            entries: entries
        )
        lock.lock()
        if cacheGeneration == generation {
            cached = mapped
        }
        lock.unlock()
        return mapped
    }

    private func extractEntry(_ archive: MappedArchive, name: String) throws -> Data {
        let started = ProcessInfo.processInfo.systemUptime
        defer {
            CoreDiagnostics.shared.recordTiming(
                "schemeZipInflateMaxMs",
                ms: (ProcessInfo.processInfo.systemUptime - started) * 1000
            )
        }
        guard let entry = archive.entries[name] else { throw URLError(.fileDoesNotExist) }
        if entry.original == 0 { return Data() }
        if entry.method == 0 {
            return archive.data.subdata(in: entry.offset..<(entry.offset + entry.compressed))
        }
        var out = Data(count: entry.original + 64)
        let decodedCount: Int = out.withUnsafeMutableBytes { dstBuf in
            archive.data.withUnsafeBytes { srcBuf in
                guard let dstPtr = dstBuf.bindMemory(to: UInt8.self).baseAddress,
                      let srcBase = srcBuf.bindMemory(to: UInt8.self).baseAddress else { return 0 }
                return compression_decode_buffer(
                    dstPtr,
                    entry.original + 64,
                    srcBase.advanced(by: entry.offset),
                    entry.compressed,
                    nil,
                    COMPRESSION_ZLIB
                )
            }
        }
        guard decodedCount == entry.original else { throw URLError(.cannotDecodeContentData) }
        out.count = decodedCount
        return out
    }

    func resource(_ url: URL) throws -> (Data, String) {
        guard url.scheme == "companion-snowbreak", url.host == "local", url.query == nil else {
            throw URLError(.badURL)
        }
        if ["/index.html", "/host.js"].contains(url.path) {
            guard let root = Bundle.main.resourceURL?.appendingPathComponent("WebAssets") else {
                throw URLError(.fileDoesNotExist)
            }
            let mime = url.path.hasSuffix(".js") ? "application/javascript" : "text/html"
            return (try Data(contentsOf: root.appendingPathComponent(url.lastPathComponent)), mime)
        }
        let comps = url.pathComponents
        if comps.count == 3, comps[1] == "pkg-index" {
            let archive = try openMapped(comps[2])
            let manifestData = try extractEntry(archive, name: "manifest.json")
            let manifestObj = try JSONSerialization.jsonObject(with: manifestData)
            let payload: [String: Any] = [
                "names": Array(archive.entries.keys),
                "total": archive.total,
                "manifest": manifestObj
            ]
            return (try JSONSerialization.data(withJSONObject: payload), "application/json")
        }
        if comps.count == 4, comps[1] == "pkg-entry" {
            let assetId = comps[3]
            guard assetId.range(of: "^[a-f0-9]{64}$", options: .regularExpression) != nil else {
                throw URLError(.badURL)
            }
            let archive = try openMapped(comps[2])
            let assetData = try extractEntry(archive, name: "assets/" + assetId)
            return (assetData, "application/octet-stream")
        }
        let name = url.lastPathComponent
        guard url.path == "/package/" + name else { throw URLError(.badURL) }
        let file = try resolvePackageFile(name)
        guard let size = try file.resourceValues(forKeys: [.fileSizeKey]).fileSize,
              size <= SnowbreakLibrary.maxPackageBytes else {
            throw URLError(.dataLengthExceedsMaximum)
        }
        return (try Data(contentsOf: file, options: .mappedIfSafe), "application/octet-stream")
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
