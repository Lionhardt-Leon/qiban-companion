import CryptoKit
import Foundation
import zlib

/// O(1) constant-memory (64 KiB buffer) streaming ZIP writer using system `zlib` + `FileHandle`.
/// Supports `STORE` (0) and `DEFLATE` (8), computes CRC-32 and SHA-256 in a single pass,
/// patches Local File Headers in-place (zero Data Descriptor for Java `ZipInputStream` parity),
/// and supports both synchronous and async-fed incremental entry streaming.
final class StreamingZipWriter {
    /// Active single-entry streaming state allowing async callers to push chunks without holding locks.
    final class ActiveEntry {
        let name: String
        let nameData: Data
        let method: StreamingZipCompressionMethod
        let dosTime: UInt16
        let dosDate: UInt16
        let localHeaderOffset: UInt64
        let reserveZip64: Bool
        var runningCRC: UInt32 = 0
        var sha256 = SHA256()
        var uncompressedSize: UInt64 = 0
        var compressedSize: UInt64 = 0
        var zStream = z_stream()
        var deflateInitialized = false
        var outBuffer: [UInt8]
        var closed = false

        init(
            name: String,
            nameData: Data,
            method: StreamingZipCompressionMethod,
            dosTime: UInt16,
            dosDate: UInt16,
            localHeaderOffset: UInt64,
            reserveZip64: Bool,
            chunkSize: Int
        ) throws {
            self.name = name
            self.nameData = nameData
            self.method = method
            self.dosTime = dosTime
            self.dosDate = dosDate
            self.localHeaderOffset = localHeaderOffset
            self.reserveZip64 = reserveZip64
            self.outBuffer = method == .deflate ? [UInt8](repeating: 0, count: chunkSize) : []
            if method == .deflate {
                let rc = deflateInit2_(
                    &zStream,
                    Z_DEFAULT_COMPRESSION,
                    Z_DEFLATED,
                    -MAX_WBITS,
                    8,
                    Z_DEFAULT_STRATEGY,
                    ZLIB_VERSION,
                    Int32(MemoryLayout<z_stream>.size)
                )
                guard rc == Z_OK else {
                    throw StreamingZipError.ioFailure("deflateInit2_ failed rc=\(rc)")
                }
                deflateInitialized = true
            }
        }

        deinit {
            endDeflateIfNeeded()
        }

        func endDeflateIfNeeded() {
            if deflateInitialized {
                deflateEnd(&zStream)
                deflateInitialized = false
            }
        }
    }

    let fileURL: URL
    private let handle: FileHandle
    private let chunkSize: Int
    private let forceZip64: Bool
    private var records: [StreamingZipHeaderEncoder.CentralRecord] = []
    private var seenNames = Set<String>()
    private var activeEntry: ActiveEntry?
    private var finished = false

    init(
        url: URL,
        chunkSize: Int = StreamingZipLimits.defaultChunkSize,
        forceZip64: Bool = false
    ) throws {
        self.fileURL = url
        self.chunkSize = max(4_096, chunkSize)
        self.forceZip64 = forceZip64
        let fm = FileManager.default
        try fm.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        if fm.fileExists(atPath: url.path) {
            try fm.removeItem(at: url)
        }
        let created = fm.createFile(
            atPath: url.path,
            contents: nil,
            attributes: [.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication]
        )
        guard created else {
            throw StreamingZipError.ioFailure("unable to create zip file at \(url.lastPathComponent)")
        }
        self.handle = try FileHandle(forUpdating: url)
    }

    deinit {
        activeEntry?.endDeflateIfNeeded()
        try? handle.close()
    }

    func beginEntry(
        name: String,
        method: StreamingZipCompressionMethod,
        modifiedAt: Date = Date()
    ) throws {
        guard !finished else { throw StreamingZipError.alreadyFinished }
        guard activeEntry == nil else {
            throw StreamingZipError.ioFailure("previous ZIP entry was not finished before starting \(name)")
        }
        guard StreamingZipPathValidator.isSafeEntryPath(name) else {
            throw StreamingZipError.invalidPath(name)
        }
        guard seenNames.insert(name).inserted else {
            throw StreamingZipError.duplicateEntry(name)
        }
        let nameData = Data(name.utf8)
        let (dosTime, dosDate) = StreamingZipBinary.dosDateTime(for: modifiedAt)
        let localOffset = try handle.offset()
        let reserveZ64 = forceZip64 || localOffset >= UInt64(StreamingZipBinary.sentinelU32)
        let header = StreamingZipHeaderEncoder.encodeLocalFileHeader(
            nameData: nameData,
            method: method,
            dosTime: dosTime,
            dosDate: dosDate,
            reserveZip64: reserveZ64
        )
        try handle.write(contentsOf: header)
        activeEntry = try ActiveEntry(
            name: name,
            nameData: nameData,
            method: method,
            dosTime: dosTime,
            dosDate: dosDate,
            localHeaderOffset: localOffset,
            reserveZip64: reserveZ64,
            chunkSize: chunkSize
        )
    }

    func appendChunk(_ chunk: Data) throws {
        guard let entry = activeEntry, !entry.closed else {
            throw StreamingZipError.ioFailure("no active ZIP entry for appendChunk")
        }
        guard !chunk.isEmpty else { return }
        entry.runningCRC = chunk.withUnsafeBytes { raw in
            guard let base = raw.bindMemory(to: Bytef.self).baseAddress else { return entry.runningCRC }
            return UInt32(crc32(uLong(entry.runningCRC), base, uInt(chunk.count)))
        }
        entry.sha256.update(data: chunk)
        entry.uncompressedSize += UInt64(chunk.count)

        if entry.method == .store {
            try handle.write(contentsOf: chunk)
            entry.compressedSize += UInt64(chunk.count)
            return
        }

        var inputOffset = 0
        while inputOffset < chunk.count {
            let sliceLen = min(chunk.count - inputOffset, Int(uInt.max))
            try chunk.withUnsafeBytes { srcRaw in
                guard let srcBase = srcRaw.bindMemory(to: Bytef.self).baseAddress else { return }
                entry.zStream.next_in = UnsafeMutablePointer(mutating: srcBase.advanced(by: inputOffset))
                entry.zStream.avail_in = uInt(sliceLen)
                while true {
                    let prevIn = entry.zStream.avail_in
                    let (produced, availOut) = try entry.outBuffer.withUnsafeMutableBufferPointer { dstBuf -> (Int, uInt) in
                        entry.zStream.next_out = dstBuf.baseAddress
                        entry.zStream.avail_out = uInt(dstBuf.count)
                        let rc = deflate(&entry.zStream, Z_NO_FLUSH)
                        guard rc == Z_OK || rc == Z_STREAM_END || rc == Z_BUF_ERROR else {
                            throw StreamingZipError.ioFailure("deflate failed rc=\(rc)")
                        }
                        return (dstBuf.count - Int(entry.zStream.avail_out), entry.zStream.avail_out)
                    }
                    if produced > 0 {
                        try handle.write(contentsOf: Data(entry.outBuffer[0..<produced]))
                        entry.compressedSize += UInt64(produced)
                    }
                    if entry.zStream.avail_in == 0 && availOut > 0 { break }
                    if produced == 0 && entry.zStream.avail_in == prevIn {
                        throw StreamingZipError.ioFailure("deflate stalled without consuming input")
                    }
                }
            }
            inputOffset += sliceLen
        }
    }

    @discardableResult
    func endEntry() throws -> StreamingZipWrittenEntry {
        guard let entry = activeEntry, !entry.closed else {
            throw StreamingZipError.ioFailure("no active ZIP entry to finish")
        }
        defer {
            entry.closed = true
            entry.endDeflateIfNeeded()
            activeEntry = nil
        }

        if entry.method == .deflate {
            entry.zStream.next_in = nil
            entry.zStream.avail_in = 0
            while true {
                let (rc, produced) = try entry.outBuffer.withUnsafeMutableBufferPointer { dstBuf -> (Int32, Int) in
                    entry.zStream.next_out = dstBuf.baseAddress
                    entry.zStream.avail_out = uInt(dstBuf.count)
                    let status = deflate(&entry.zStream, Z_FINISH)
                    guard status == Z_OK || status == Z_STREAM_END || status == Z_BUF_ERROR else {
                        throw StreamingZipError.ioFailure("deflate finish failed rc=\(status)")
                    }
                    return (status, dstBuf.count - Int(entry.zStream.avail_out))
                }
                if produced > 0 {
                    try handle.write(contentsOf: Data(entry.outBuffer[0..<produced]))
                    entry.compressedSize += UInt64(produced)
                }
                if rc == Z_STREAM_END { break }
                if rc == Z_BUF_ERROR && produced == 0 {
                    throw StreamingZipError.ioFailure("deflate finish stalled without Z_STREAM_END")
                }
            }
        }

        let endOffset = try handle.offset()
        let exceeds32 = entry.compressedSize >= UInt64(StreamingZipBinary.sentinelU32)
            || entry.uncompressedSize >= UInt64(StreamingZipBinary.sentinelU32)
        if exceeds32 && !entry.reserveZip64 {
            throw StreamingZipError.unsupportedFeature("entry exceeded 4 GiB without ZIP64 header reservation")
        }

        let (basePatch, z64Patch) = StreamingZipHeaderEncoder.encodeLocalHeaderPatch(
            crc32: entry.runningCRC,
            compressedSize: entry.compressedSize,
            uncompressedSize: entry.uncompressedSize,
            isZip64: entry.reserveZip64
        )
        try handle.seek(toOffset: entry.localHeaderOffset + 14)
        try handle.write(contentsOf: basePatch)
        if let z64Patch {
            try handle.seek(toOffset: entry.localHeaderOffset + 30 + UInt64(entry.nameData.count) + 4)
            try handle.write(contentsOf: z64Patch)
        }
        try handle.seek(toOffset: endOffset)

        let digest = entry.sha256.finalize().map { String(format: "%02x", $0) }.joined()
        records.append(StreamingZipHeaderEncoder.CentralRecord(
            nameData: entry.nameData,
            method: entry.method,
            dosTime: entry.dosTime,
            dosDate: entry.dosDate,
            crc32: entry.runningCRC,
            compressedSize: entry.compressedSize,
            uncompressedSize: entry.uncompressedSize,
            localHeaderOffset: entry.localHeaderOffset
        ))
        return StreamingZipWrittenEntry(
            name: entry.name,
            method: entry.method,
            crc32: entry.runningCRC,
            compressedSize: entry.compressedSize,
            uncompressedSize: entry.uncompressedSize,
            sha256: digest
        )
    }

    @discardableResult
    func writeEntry(
        name: String,
        method: StreamingZipCompressionMethod,
        data: Data,
        modifiedAt: Date = Date()
    ) throws -> StreamingZipWrittenEntry {
        try beginEntry(name: name, method: method, modifiedAt: modifiedAt)
        var offset = 0
        while offset < data.count {
            let end = min(data.count, offset + chunkSize)
            try appendChunk(data.subdata(in: offset..<end))
            offset = end
        }
        return try endEntry()
    }

    @discardableResult
    func writeEntry(
        name: String,
        method: StreamingZipCompressionMethod,
        fromFileURL sourceURL: URL,
        modifiedAt: Date = Date()
    ) throws -> StreamingZipWrittenEntry {
        let reader = try FileHandle(forReadingFrom: sourceURL)
        defer { try? reader.close() }
        try beginEntry(name: name, method: method, modifiedAt: modifiedAt)
        while true {
            let chunk: Data? = try autoreleasepool {
                try reader.read(upToCount: chunkSize)
            }
            guard let chunk, !chunk.isEmpty else { break }
            try appendChunk(chunk)
        }
        return try endEntry()
    }

    func finish() throws {
        guard !finished else { return }
        guard activeEntry == nil else {
            throw StreamingZipError.ioFailure("cannot finish ZIP while an entry is still open")
        }
        finished = true
        let cdOffset = try handle.offset()
        var cdBytes: UInt64 = 0
        for rec in records {
            let cd = StreamingZipHeaderEncoder.encodeCentralRecord(rec, forceZip64: forceZip64)
            try handle.write(contentsOf: cd)
            cdBytes += UInt64(cd.count)
        }
        let z64EOCDOffset = try handle.offset()
        let trailer = StreamingZipHeaderEncoder.encodeTrailer(
            entryCount: UInt64(records.count),
            centralDirectoryBytes: cdBytes,
            centralDirectoryOffset: cdOffset,
            zip64EOCDOffset: z64EOCDOffset,
            forceZip64: forceZip64
        )
        try handle.write(contentsOf: trailer)
        try handle.close()
    }
}
