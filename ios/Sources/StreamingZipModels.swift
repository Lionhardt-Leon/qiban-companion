import Foundation

/// Errors thrown by `StreamingZipWriter` and `StreamingZipReader`.
enum StreamingZipError: Error, LocalizedError, Equatable, Sendable {
    case invalidPath(String)
    case symlinkRejected(String)
    case duplicateEntry(String)
    case unsupportedFeature(String)
    case corruptArchive(String)
    case crcMismatch(entry: String, expected: UInt32, actual: UInt32)
    case sizeMismatch(entry: String, expected: UInt64, actual: UInt64)
    case zipBombDetected(String)
    case ioFailure(String)
    case alreadyFinished

    var errorDescription: String? {
        switch self {
        case .invalidPath(let path):
            return "不安全的 ZIP 条目路径：\(path)"
        case .symlinkRejected(let path):
            return "拒绝包含符号链接的 ZIP 条目：\(path)"
        case .duplicateEntry(let path):
            return "ZIP 包含重复条目：\(path)"
        case .unsupportedFeature(let detail):
            return "不支持的 ZIP 特性：\(detail)"
        case .corruptArchive(let detail):
            return "ZIP 归档损坏：\(detail)"
        case .crcMismatch(let entry, _, _):
            return "ZIP 条目 CRC32 校验失败：\(entry)"
        case .sizeMismatch(let entry, _, _):
            return "ZIP 条目长度校验失败：\(entry)"
        case .zipBombDetected(let detail):
            return "ZIP 解压超过安全上限（防炸弹熔断）：\(detail)"
        case .ioFailure(let detail):
            return "ZIP 文件读写失败：\(detail)"
        case .alreadyFinished:
            return "ZIP 写入器已结束，无法继续追加条目。"
        }
    }
}

enum StreamingZipCompressionMethod: UInt16, Equatable, Sendable {
    case store = 0
    case deflate = 8

    var wireName: String {
        switch self {
        case .store: return "store"
        case .deflate: return "deflate"
        }
    }
}

/// Hard defense limits against Zip Bomb and malformed archives.
struct StreamingZipLimits: Equatable, Sendable {
    static let defaultChunkSize = 65_536 // 64 KiB fixed streaming buffer

    let maxEntryCount: Int
    let maxSingleEntryBytes: UInt64
    let maxTotalUncompressedBytes: UInt64
    let maxCentralDirectoryBytes: Int
    let chunkSize: Int

    static let `default` = StreamingZipLimits(
        maxEntryCount: 8_192,
        maxSingleEntryBytes: 512 * 1024 * 1024,
        maxTotalUncompressedBytes: 1024 * 1024 * 1024,
        maxCentralDirectoryBytes: 16 * 1024 * 1024,
        chunkSize: defaultChunkSize
    )
}

struct StreamingZipEntry: Equatable, Sendable {
    let name: String
    let method: StreamingZipCompressionMethod
    let crc32: UInt32
    let compressedSize: UInt64
    let uncompressedSize: UInt64
    let localHeaderOffset: UInt64
    let externalAttributes: UInt32
    let generalPurposeFlags: UInt16

    var isSymlink: Bool {
        let unixMode = (externalAttributes >> 16) & 0o170000
        return unixMode == 0o120000
    }
}

struct StreamingZipWrittenEntry: Equatable, Sendable {
    let name: String
    let method: StreamingZipCompressionMethod
    let crc32: UInt32
    let compressedSize: UInt64
    let uncompressedSize: UInt64
    let sha256: String
}

struct StreamingZipReadSummary: Equatable, Sendable {
    let bytesRead: UInt64
    let crc32: UInt32
    let sha256: String
}

/// Strict Zip Slip and path-traversal validator shared across writer, reader, and backup restorer.
enum StreamingZipPathValidator {
    static let maxPathByteLength = 1024

    static func isSafeEntryPath(_ raw: String) -> Bool {
        guard !raw.isEmpty,
              raw.utf8.count <= maxPathByteLength,
              !raw.hasPrefix("/"),
              !raw.hasSuffix("/"),
              !raw.contains("\\"),
              !raw.contains("\0"),
              !raw.contains(":") else {
            return false
        }
        let segments = raw.split(separator: "/", omittingEmptySubsequences: false)
        guard !segments.isEmpty else { return false }
        for segment in segments {
            if segment.isEmpty || segment == "." || segment == ".." {
                return false
            }
        }
        return true
    }

    static func safeDestinationURL(root: URL, entryPath: String) throws -> URL {
        guard isSafeEntryPath(entryPath) else {
            throw StreamingZipError.invalidPath(entryPath)
        }
        let resolvedRoot = root.resolvingSymlinksInPath().standardizedFileURL
        let rootPrefix = resolvedRoot.path.hasSuffix("/") ? resolvedRoot.path : resolvedRoot.path + "/"
        var candidate = resolvedRoot
        for segment in entryPath.split(separator: "/") {
            candidate.appendPathComponent(String(segment), isDirectory: false)
        }
        let resolvedCandidate = candidate.standardizedFileURL
        guard resolvedCandidate.path.hasPrefix(rootPrefix) else {
            throw StreamingZipError.invalidPath(entryPath)
        }
        return resolvedCandidate
    }
}

/// Zero-copy little-endian integer encoding/decoding helpers for ZIP frames.
enum StreamingZipBinary {
    static let localFileHeaderSig: UInt32 = 0x0403_4b50
    static let centralDirectorySig: UInt32 = 0x0201_4b50
    static let eocdSig: UInt32 = 0x0605_4b50
    static let zip64EocdSig: UInt32 = 0x0606_4b50
    static let zip64LocatorSig: UInt32 = 0x0706_4b50
    static let zip64ExtraHeaderID: UInt16 = 0x0001
    static let utf8Flag: UInt16 = 0x0800
    static let sentinelU16: UInt16 = 0xFFFF
    static let sentinelU32: UInt32 = 0xFFFF_FFFF

    static func readU16(_ raw: UnsafeRawBufferPointer, at offset: Int) -> UInt16 {
        UInt16(raw[offset]) | (UInt16(raw[offset + 1]) << 8)
    }

    static func readU32(_ raw: UnsafeRawBufferPointer, at offset: Int) -> UInt32 {
        UInt32(raw[offset])
            | (UInt32(raw[offset + 1]) << 8)
            | (UInt32(raw[offset + 2]) << 16)
            | (UInt32(raw[offset + 3]) << 24)
    }

    static func readU64(_ raw: UnsafeRawBufferPointer, at offset: Int) -> UInt64 {
        let lo = UInt64(readU32(raw, at: offset))
        let hi = UInt64(readU32(raw, at: offset + 4))
        return lo | (hi << 32)
    }

    static func appendU16(_ value: UInt16, to data: inout Data) {
        data.append(UInt8(value & 0xFF))
        data.append(UInt8((value >> 8) & 0xFF))
    }

    static func appendU32(_ value: UInt32, to data: inout Data) {
        data.append(UInt8(value & 0xFF))
        data.append(UInt8((value >> 8) & 0xFF))
        data.append(UInt8((value >> 16) & 0xFF))
        data.append(UInt8((value >> 24) & 0xFF))
    }

    static func appendU64(_ value: UInt64, to data: inout Data) {
        appendU32(UInt32(value & 0xFFFF_FFFF), to: &data)
        appendU32(UInt32((value >> 32) & 0xFFFF_FFFF), to: &data)
    }

    static func dosDateTime(for date: Date = Date()) -> (time: UInt16, date: UInt16) {
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = TimeZone(secondsFromGMT: 0) ?? .current
        let comps = cal.dateComponents([.year, .month, .day, .hour, .minute, .second], from: date)
        let year = max(1980, min(2107, comps.year ?? 2026))
        let month = max(1, min(12, comps.month ?? 1))
        let day = max(1, min(31, comps.day ?? 1))
        let hour = max(0, min(23, comps.hour ?? 0))
        let minute = max(0, min(59, comps.minute ?? 0))
        let second = max(0, min(59, comps.second ?? 0))
        let dosTime = UInt16((hour << 11) | (minute << 5) | (second >> 1))
        let dosDate = UInt16(((year - 1980) << 9) | (month << 5) | day)
        return (dosTime, dosDate)
    }

    static func exactRead(_ handle: FileHandle, count: Int) throws -> Data {
        if count == 0 { return Data() }
        var out = Data()
        out.reserveCapacity(count)
        while out.count < count {
            guard let chunk = try handle.read(upToCount: count - out.count), !chunk.isEmpty else {
                throw StreamingZipError.corruptArchive("unexpected EOF while reading \(count) bytes")
            }
            out.append(chunk)
        }
        return out
    }
}
