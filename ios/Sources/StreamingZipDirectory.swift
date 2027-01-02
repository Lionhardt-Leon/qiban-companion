import Foundation

/// Central Directory, EOCD, and ZIP64 directory parser for `StreamingZipReader`.
/// Enforces entry-count ceilings, Zip Slip path checks, symlink blocking, and declared size caps.
enum StreamingZipDirectoryParser {
    struct ParsedDirectory: Sendable {
        let centralDirectoryOffset: UInt64
        let entries: [StreamingZipEntry]
        let entryMap: [String: StreamingZipEntry]
    }

    static func parse(
        handle: FileHandle,
        fileSize: UInt64,
        limits: StreamingZipLimits
    ) throws -> ParsedDirectory {
        guard fileSize >= 22 else {
            throw StreamingZipError.corruptArchive("archive smaller than 22 bytes")
        }
        let (entryCount, cdSize, cdOffset) = try locateCentralDirectory(
            handle: handle,
            fileSize: fileSize,
            limits: limits
        )
        let (entries, map) = try parseCentralDirectory(
            handle: handle,
            entryCount: entryCount,
            cdSize: cdSize,
            cdOffset: cdOffset,
            limits: limits
        )
        return ParsedDirectory(
            centralDirectoryOffset: cdOffset,
            entries: entries,
            entryMap: map
        )
    }

    private static func locateCentralDirectory(
        handle: FileHandle,
        fileSize: UInt64,
        limits: StreamingZipLimits
    ) throws -> (entryCount: Int, cdSize: Int, cdOffset: UInt64) {
        let tailLen = Int(min(fileSize, 65_557))
        let tailStart = fileSize - UInt64(tailLen)
        try handle.seek(toOffset: tailStart)
        let tail = try StreamingZipBinary.exactRead(handle, count: tailLen)

        var eocdPos = -1
        tail.withUnsafeBytes { raw in
            var idx = tailLen - 22
            while idx >= 0 {
                if StreamingZipBinary.readU32(raw, at: idx) == StreamingZipBinary.eocdSig {
                    let commentLen = Int(StreamingZipBinary.readU16(raw, at: idx + 20))
                    if idx + 22 + commentLen == tailLen {
                        eocdPos = idx
                        break
                    }
                }
                idx -= 1
            }
        }
        guard eocdPos >= 0 else {
            throw StreamingZipError.corruptArchive("missing End of Central Directory record")
        }

        let (disk, cdDisk, diskEntries, totalEntries, cdSize32, cdOff32) = tail.withUnsafeBytes { raw in
            (
                StreamingZipBinary.readU16(raw, at: eocdPos + 4),
                StreamingZipBinary.readU16(raw, at: eocdPos + 6),
                UInt64(StreamingZipBinary.readU16(raw, at: eocdPos + 8)),
                UInt64(StreamingZipBinary.readU16(raw, at: eocdPos + 10)),
                UInt64(StreamingZipBinary.readU32(raw, at: eocdPos + 12)),
                UInt64(StreamingZipBinary.readU32(raw, at: eocdPos + 16))
            )
        }

        let eocdAbsOffset = tailStart + UInt64(eocdPos)
        var resolvedCount = totalEntries
        var resolvedSize = cdSize32
        var resolvedOffset = cdOff32
        var singleDiskOK = (disk == 0 && cdDisk == 0 && diskEntries == totalEntries)

        if eocdAbsOffset >= 20 {
            try handle.seek(toOffset: eocdAbsOffset - 20)
            let loc = try StreamingZipBinary.exactRead(handle, count: 20)
            let (locSig, locDisk, z64Offset, totalDisks) = loc.withUnsafeBytes { raw in
                (
                    StreamingZipBinary.readU32(raw, at: 0),
                    StreamingZipBinary.readU32(raw, at: 4),
                    StreamingZipBinary.readU64(raw, at: 8),
                    StreamingZipBinary.readU32(raw, at: 16)
                )
            }
            if locSig == StreamingZipBinary.zip64LocatorSig {
                let locatorEnd = eocdAbsOffset - 20
                guard locDisk == 0, totalDisks == 1, locatorEnd >= 56, z64Offset <= locatorEnd - 56 else {
                    throw StreamingZipError.corruptArchive("invalid ZIP64 EOCD locator")
                }
                try handle.seek(toOffset: z64Offset)
                let z64 = try StreamingZipBinary.exactRead(handle, count: 56)
                let (zSig, zDisk, zCdDisk, zDiskCount, zTotalCount, zSize, zOff) = z64.withUnsafeBytes { raw in
                    (
                        StreamingZipBinary.readU32(raw, at: 0),
                        StreamingZipBinary.readU32(raw, at: 16),
                        StreamingZipBinary.readU32(raw, at: 20),
                        StreamingZipBinary.readU64(raw, at: 24),
                        StreamingZipBinary.readU64(raw, at: 32),
                        StreamingZipBinary.readU64(raw, at: 40),
                        StreamingZipBinary.readU64(raw, at: 48)
                    )
                }
                guard zSig == StreamingZipBinary.zip64EocdSig, zDisk == 0, zCdDisk == 0, zDiskCount == zTotalCount else {
                    throw StreamingZipError.corruptArchive("invalid ZIP64 EOCD record")
                }
                singleDiskOK = true
                resolvedCount = zTotalCount
                resolvedSize = zSize
                resolvedOffset = zOff
            }
        }

        guard singleDiskOK else {
            throw StreamingZipError.unsupportedFeature("multi-disk ZIP archives are not supported")
        }
        guard resolvedCount <= UInt64(limits.maxEntryCount) else {
            throw StreamingZipError.zipBombDetected("entry count \(resolvedCount) exceeds max \(limits.maxEntryCount)")
        }
        guard resolvedSize <= UInt64(limits.maxCentralDirectoryBytes) else {
            throw StreamingZipError.zipBombDetected("central directory size \(resolvedSize) exceeds limit")
        }
        guard resolvedOffset <= eocdAbsOffset, resolvedSize <= eocdAbsOffset - resolvedOffset else {
            throw StreamingZipError.corruptArchive("central directory offset/size out of bounds")
        }
        return (Int(resolvedCount), Int(resolvedSize), resolvedOffset)
    }

    private static func parseCentralDirectory(
        handle: FileHandle,
        entryCount: Int,
        cdSize: Int,
        cdOffset: UInt64,
        limits: StreamingZipLimits
    ) throws -> (list: [StreamingZipEntry], map: [String: StreamingZipEntry]) {
        try handle.seek(toOffset: cdOffset)
        let cdData = try StreamingZipBinary.exactRead(handle, count: cdSize)
        var list: [StreamingZipEntry] = []
        var map: [String: StreamingZipEntry] = [:]
        list.reserveCapacity(entryCount)
        map.reserveCapacity(entryCount)
        var totalDeclaredUncompressed: UInt64 = 0

        try cdData.withUnsafeBytes { raw in
            var pos = 0
            for _ in 0..<entryCount {
                guard pos + 46 <= raw.count,
                      StreamingZipBinary.readU32(raw, at: pos) == StreamingZipBinary.centralDirectorySig else {
                    throw StreamingZipError.corruptArchive("central directory header truncated or invalid")
                }
                let flags = StreamingZipBinary.readU16(raw, at: pos + 8)
                let methodRaw = StreamingZipBinary.readU16(raw, at: pos + 10)
                let crc = StreamingZipBinary.readU32(raw, at: pos + 16)
                var compSize = UInt64(StreamingZipBinary.readU32(raw, at: pos + 20))
                var uncompSize = UInt64(StreamingZipBinary.readU32(raw, at: pos + 24))
                let nameLen = Int(StreamingZipBinary.readU16(raw, at: pos + 28))
                let extraLen = Int(StreamingZipBinary.readU16(raw, at: pos + 30))
                let commentLen = Int(StreamingZipBinary.readU16(raw, at: pos + 32))
                let extAttr = StreamingZipBinary.readU32(raw, at: pos + 38)
                var localOff = UInt64(StreamingZipBinary.readU32(raw, at: pos + 42))

                let next = pos + 46 + nameLen + extraLen + commentLen
                guard next <= raw.count else {
                    throw StreamingZipError.corruptArchive("central directory entry overflows buffer")
                }
                let nameStart = pos + 46
                let nameData = cdData.subdata(in: nameStart..<(nameStart + nameLen))
                guard let name = String(data: nameData, encoding: .utf8) else {
                    throw StreamingZipError.invalidPath("<non-utf8>")
                }

                let unixMode = (extAttr >> 16) & 0o170000
                if unixMode == 0o120000 {
                    throw StreamingZipError.symlinkRejected(name)
                }
                if name.hasSuffix("/") {
                    let trimmed = String(name.dropLast())
                    if !trimmed.isEmpty && !StreamingZipPathValidator.isSafeEntryPath(trimmed) {
                        throw StreamingZipError.invalidPath(name)
                    }
                    pos = next
                    continue
                }
                guard StreamingZipPathValidator.isSafeEntryPath(name) else {
                    throw StreamingZipError.invalidPath(name)
                }
                guard (flags & 0x0001) == 0 else {
                    throw StreamingZipError.unsupportedFeature("encrypted entry \(name)")
                }
                guard let method = StreamingZipCompressionMethod(rawValue: methodRaw) else {
                    throw StreamingZipError.unsupportedFeature("method \(methodRaw) for \(name)")
                }

                if extraLen > 0 {
                    parseZip64Extra(
                        raw: raw,
                        start: nameStart + nameLen,
                        length: extraLen,
                        uncompSize: &uncompSize,
                        compSize: &compSize,
                        localOff: &localOff
                    )
                }

                guard uncompSize <= limits.maxSingleEntryBytes else {
                    throw StreamingZipError.zipBombDetected("entry \(name) exceeds \(limits.maxSingleEntryBytes) bytes")
                }
                if uncompSize > limits.maxTotalUncompressedBytes - totalDeclaredUncompressed {
                    throw StreamingZipError.zipBombDetected("archive total exceeds \(limits.maxTotalUncompressedBytes) bytes")
                }
                totalDeclaredUncompressed += uncompSize

                let canonicalKey = name.lowercased()
                guard map[canonicalKey] == nil else {
                    throw StreamingZipError.duplicateEntry(name)
                }
                let entry = StreamingZipEntry(
                    name: name,
                    method: method,
                    crc32: crc,
                    compressedSize: compSize,
                    uncompressedSize: uncompSize,
                    localHeaderOffset: localOff,
                    externalAttributes: extAttr,
                    generalPurposeFlags: flags
                )
                list.append(entry)
                map[canonicalKey] = entry
                pos = next
            }
            guard pos == raw.count else {
                throw StreamingZipError.corruptArchive("trailing garbage in central directory")
            }
        }
        return (list, map)
    }

    private static func parseZip64Extra(
        raw: UnsafeRawBufferPointer,
        start: Int,
        length: Int,
        uncompSize: inout UInt64,
        compSize: inout UInt64,
        localOff: inout UInt64
    ) {
        let end = start + length
        var cursor = start
        while cursor + 4 <= end {
            let headerID = StreamingZipBinary.readU16(raw, at: cursor)
            let fieldLen = Int(StreamingZipBinary.readU16(raw, at: cursor + 2))
            cursor += 4
            guard cursor + fieldLen <= end else { break }
            if headerID == StreamingZipBinary.zip64ExtraHeaderID {
                var fieldPos = cursor
                if uncompSize == UInt64(StreamingZipBinary.sentinelU32), fieldPos + 8 <= cursor + fieldLen {
                    uncompSize = StreamingZipBinary.readU64(raw, at: fieldPos)
                    fieldPos += 8
                }
                if compSize == UInt64(StreamingZipBinary.sentinelU32), fieldPos + 8 <= cursor + fieldLen {
                    compSize = StreamingZipBinary.readU64(raw, at: fieldPos)
                    fieldPos += 8
                }
                if localOff == UInt64(StreamingZipBinary.sentinelU32), fieldPos + 8 <= cursor + fieldLen {
                    localOff = StreamingZipBinary.readU64(raw, at: fieldPos)
                }
                return
            }
            cursor += fieldLen
        }
    }
}
