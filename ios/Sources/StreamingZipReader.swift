import CryptoKit
import Foundation
import zlib

/// O(1) constant-memory (64 KiB buffer) streaming ZIP reader using system `zlib` + `FileHandle`.
/// Supports `STORE` (0), `DEFLATE` (8), and ZIP64, with strict Zip Slip, symlink, CRC-32,
/// and real-time decompressed-byte Zip Bomb circuit-breaking.
final class StreamingZipReader {
    let fileURL: URL
    let fileSize: UInt64
    let limits: StreamingZipLimits
    let entries: [StreamingZipEntry]
    private let entryMap: [String: StreamingZipEntry]
    private let handle: FileHandle
    private let centralDirectoryOffset: UInt64
    private var cumulativeExtractedBytes: UInt64 = 0

    init(url: URL, limits: StreamingZipLimits = .default) throws {
        self.fileURL = url
        self.limits = limits
        self.handle = try FileHandle(forReadingFrom: url)
        do {
            self.fileSize = try handle.seekToEnd()
            let directory = try StreamingZipDirectoryParser.parse(
                handle: handle,
                fileSize: fileSize,
                limits: limits
            )
            self.centralDirectoryOffset = directory.centralDirectoryOffset
            self.entries = directory.entries
            self.entryMap = directory.entryMap
        } catch {
            try? handle.close()
            throw error
        }
    }

    deinit {
        try? handle.close()
    }

    func entry(named name: String) -> StreamingZipEntry? {
        guard let candidate = entryMap[name.lowercased()], candidate.name == name else {
            return nil
        }
        return candidate
    }

    func readEntryData(_ entry: StreamingZipEntry, maxBytes: Int) throws -> (data: Data, sha256: String) {
        let cap = UInt64(max(0, maxBytes))
        guard entry.uncompressedSize <= cap else {
            throw StreamingZipError.zipBombDetected("entry \(entry.name) exceeds read cap \(cap)")
        }
        var output = Data()
        output.reserveCapacity(Int(min(entry.uncompressedSize, cap)))
        let summary = try streamEntry(entry, maxBytes: cap) { chunk in
            output.append(chunk)
        }
        return (output, summary.sha256)
    }

    @discardableResult
    func extractEntry(_ entry: StreamingZipEntry, to destinationURL: URL) throws -> StreamingZipReadSummary {
        let fm = FileManager.default
        try fm.createDirectory(at: destinationURL.deletingLastPathComponent(), withIntermediateDirectories: true)
        if fm.fileExists(atPath: destinationURL.path) {
            try fm.removeItem(at: destinationURL)
        }
        let created = fm.createFile(
            atPath: destinationURL.path,
            contents: nil,
            attributes: [.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication]
        )
        guard created else {
            throw StreamingZipError.ioFailure("unable to create extracted file \(destinationURL.lastPathComponent)")
        }
        let outHandle = try FileHandle(forWritingTo: destinationURL)
        defer { try? outHandle.close() }
        return try streamEntry(entry) { chunk in
            if !chunk.isEmpty {
                try outHandle.write(contentsOf: chunk)
            }
        }
    }

    /// Streams an entry in fixed 64 KiB chunks while validating CRC-32, SHA-256,
    /// declared uncompressed length, and hard Zip Bomb ceilings in real time.
    @discardableResult
    func streamEntry(
        _ entry: StreamingZipEntry,
        maxBytes: UInt64? = nil,
        consume: (Data) throws -> Void
    ) throws -> StreamingZipReadSummary {
        let effectiveMax = min(limits.maxSingleEntryBytes, maxBytes ?? limits.maxSingleEntryBytes)
        guard entry.uncompressedSize <= effectiveMax else {
            throw StreamingZipError.zipBombDetected("entry \(entry.name) declared size \(entry.uncompressedSize) > \(effectiveMax)")
        }
        let dataOffset = try verifyLocalHeaderAndResolveDataOffset(entry)
        guard entry.compressedSize <= centralDirectoryOffset,
              dataOffset <= centralDirectoryOffset - entry.compressedSize else {
            throw StreamingZipError.corruptArchive("entry data range exceeds archive bounds for \(entry.name)")
        }
        try handle.seek(toOffset: dataOffset)

        var runningCRC: UInt32 = 0
        var sha256 = SHA256()
        var producedTotal: UInt64 = 0
        let chunkSize = max(4_096, limits.chunkSize)

        func acceptOutput(_ bytes: UnsafePointer<UInt8>, count: Int) throws {
            guard count > 0 else { return }
            let delta = UInt64(count)
            producedTotal += delta
            if producedTotal > effectiveMax || producedTotal > entry.uncompressedSize {
                throw StreamingZipError.zipBombDetected(
                    "entry \(entry.name) inflated past limit (\(producedTotal) > \(min(effectiveMax, entry.uncompressedSize)))"
                )
            }
            if cumulativeExtractedBytes > limits.maxTotalUncompressedBytes
                || delta > limits.maxTotalUncompressedBytes - cumulativeExtractedBytes {
                throw StreamingZipError.zipBombDetected(
                    "cumulative extracted bytes exceed \(limits.maxTotalUncompressedBytes)"
                )
            }
            cumulativeExtractedBytes += delta
            runningCRC = UInt32(crc32(uLong(runningCRC), bytes, uInt(count)))
            let chunk = Data(bytes: bytes, count: count)
            sha256.update(data: chunk)
            try consume(chunk)
        }

        if entry.method == .store {
            guard entry.compressedSize == entry.uncompressedSize else {
                throw StreamingZipError.corruptArchive("STORE entry compressed/uncompressed mismatch for \(entry.name)")
            }
            var remaining = entry.compressedSize
            while remaining > 0 {
                let toRead = Int(min(remaining, UInt64(chunkSize)))
                let chunk = try StreamingZipBinary.exactRead(handle, count: toRead)
                try chunk.withUnsafeBytes { raw in
                    guard let base = raw.bindMemory(to: UInt8.self).baseAddress else { return }
                    try acceptOutput(base, count: chunk.count)
                }
                remaining -= UInt64(toRead)
            }
        } else {
            try streamInflate(entry: entry, chunkSize: chunkSize, acceptOutput: acceptOutput)
        }

        guard producedTotal == entry.uncompressedSize else {
            throw StreamingZipError.sizeMismatch(entry: entry.name, expected: entry.uncompressedSize, actual: producedTotal)
        }
        guard runningCRC == entry.crc32 else {
            throw StreamingZipError.crcMismatch(entry: entry.name, expected: entry.crc32, actual: runningCRC)
        }
        let digest = sha256.finalize().map { String(format: "%02x", $0) }.joined()
        return StreamingZipReadSummary(bytesRead: producedTotal, crc32: runningCRC, sha256: digest)
    }

    private func streamInflate(
        entry: StreamingZipEntry,
        chunkSize: Int,
        acceptOutput: (UnsafePointer<UInt8>, Int) throws -> Void
    ) throws {
        var zStream = z_stream()
        let initRc = inflateInit2_(&zStream, -MAX_WBITS, ZLIB_VERSION, Int32(MemoryLayout<z_stream>.size))
        guard initRc == Z_OK else {
            throw StreamingZipError.ioFailure("inflateInit2_ failed rc=\(initRc)")
        }
        defer { inflateEnd(&zStream) }

        var outBuffer = [UInt8](repeating: 0, count: chunkSize)
        var remaining = entry.compressedSize
        var reachedEnd = false

        while remaining > 0 && !reachedEnd {
            let toRead = Int(min(remaining, UInt64(chunkSize)))
            let inChunk = try StreamingZipBinary.exactRead(handle, count: toRead)
            remaining -= UInt64(toRead)
            try inChunk.withUnsafeBytes { srcRaw in
                guard let srcBase = srcRaw.bindMemory(to: Bytef.self).baseAddress else { return }
                zStream.next_in = UnsafeMutablePointer(mutating: srcBase)
                zStream.avail_in = uInt(inChunk.count)
                while true {
                    let (rc, produced) = try outBuffer.withUnsafeMutableBufferPointer { dstBuf -> (Int32, Int) in
                        zStream.next_out = dstBuf.baseAddress
                        zStream.avail_out = uInt(dstBuf.count)
                        let status = inflate(&zStream, Z_NO_FLUSH)
                        if status == Z_NEED_DICT || status == Z_DATA_ERROR || status == Z_MEM_ERROR || status == Z_STREAM_ERROR {
                            throw StreamingZipError.corruptArchive("inflate failed rc=\(status) for \(entry.name)")
                        }
                        return (status, dstBuf.count - Int(zStream.avail_out))
                    }
                    if produced > 0 {
                        try outBuffer.withUnsafeBufferPointer { buf in
                            guard let base = buf.baseAddress else { return }
                            try acceptOutput(base, produced)
                        }
                    }
                    if rc == Z_STREAM_END {
                        reachedEnd = true
                        break
                    }
                    if zStream.avail_in == 0 && (produced == 0 || zStream.avail_out > 0) {
                        break
                    }
                }
            }
        }

        if !reachedEnd {
            zStream.next_in = nil
            zStream.avail_in = 0
            while !reachedEnd {
                let (rc, produced) = try outBuffer.withUnsafeMutableBufferPointer { dstBuf -> (Int32, Int) in
                    zStream.next_out = dstBuf.baseAddress
                    zStream.avail_out = uInt(dstBuf.count)
                    let status = inflate(&zStream, Z_FINISH)
                    if status == Z_NEED_DICT || status == Z_DATA_ERROR || status == Z_MEM_ERROR || status == Z_STREAM_ERROR {
                        throw StreamingZipError.corruptArchive("inflate finish failed rc=\(status) for \(entry.name)")
                    }
                    return (status, dstBuf.count - Int(zStream.avail_out))
                }
                if produced > 0 {
                    try outBuffer.withUnsafeBufferPointer { buf in
                        guard let base = buf.baseAddress else { return }
                        try acceptOutput(base, produced)
                    }
                }
                if rc == Z_STREAM_END {
                    reachedEnd = true
                } else if produced == 0 {
                    throw StreamingZipError.corruptArchive("truncated deflate stream for \(entry.name)")
                }
            }
        }
    }

    private func verifyLocalHeaderAndResolveDataOffset(_ entry: StreamingZipEntry) throws -> UInt64 {
        guard entry.localHeaderOffset <= centralDirectoryOffset,
              centralDirectoryOffset - entry.localHeaderOffset >= 30 else {
            throw StreamingZipError.corruptArchive("invalid local header offset for \(entry.name)")
        }
        try handle.seek(toOffset: entry.localHeaderOffset)
        let local = try StreamingZipBinary.exactRead(handle, count: 30)
        let (sig, flags, methodRaw, nameLen, extraLen) = local.withUnsafeBytes { raw in
            (
                StreamingZipBinary.readU32(raw, at: 0),
                StreamingZipBinary.readU16(raw, at: 6),
                StreamingZipBinary.readU16(raw, at: 8),
                Int(StreamingZipBinary.readU16(raw, at: 26)),
                Int(StreamingZipBinary.readU16(raw, at: 28))
            )
        }
        guard sig == StreamingZipBinary.localFileHeaderSig else {
            throw StreamingZipError.corruptArchive("missing local header signature for \(entry.name)")
        }
        guard (flags & 0x0001) == 0 else {
            throw StreamingZipError.unsupportedFeature("encrypted entry \(entry.name)")
        }
        guard methodRaw == entry.method.rawValue else {
            throw StreamingZipError.corruptArchive("compression method mismatch for \(entry.name)")
        }
        guard nameLen > 0, nameLen <= StreamingZipPathValidator.maxPathByteLength else {
            throw StreamingZipError.invalidPath(entry.name)
        }
        let localNameData = try StreamingZipBinary.exactRead(handle, count: nameLen)
        guard String(data: localNameData, encoding: .utf8) == entry.name else {
            throw StreamingZipError.corruptArchive("local filename mismatch for \(entry.name)")
        }
        return entry.localHeaderOffset + 30 + UInt64(nameLen) + UInt64(extraLen)
    }
}
