import Foundation

/// Binary frame builders for Local File Headers, Central Directory records,
/// ZIP64 EOCD/Locator, and standard EOCD records used by `StreamingZipWriter`.
enum StreamingZipHeaderEncoder {
    struct CentralRecord: Sendable {
        let nameData: Data
        let method: StreamingZipCompressionMethod
        let dosTime: UInt16
        let dosDate: UInt16
        let crc32: UInt32
        let compressedSize: UInt64
        let uncompressedSize: UInt64
        let localHeaderOffset: UInt64
    }

    static func encodeLocalFileHeader(
        nameData: Data,
        method: StreamingZipCompressionMethod,
        dosTime: UInt16,
        dosDate: UInt16,
        reserveZip64: Bool
    ) -> Data {
        var lfh = Data()
        lfh.reserveCapacity(30 + nameData.count + (reserveZip64 ? 20 : 0))
        StreamingZipBinary.appendU32(StreamingZipBinary.localFileHeaderSig, to: &lfh)
        StreamingZipBinary.appendU16(reserveZip64 ? 45 : 20, to: &lfh)
        StreamingZipBinary.appendU16(StreamingZipBinary.utf8Flag, to: &lfh)
        StreamingZipBinary.appendU16(method.rawValue, to: &lfh)
        StreamingZipBinary.appendU16(dosTime, to: &lfh)
        StreamingZipBinary.appendU16(dosDate, to: &lfh)
        StreamingZipBinary.appendU32(0, to: &lfh)
        StreamingZipBinary.appendU32(reserveZip64 ? StreamingZipBinary.sentinelU32 : 0, to: &lfh)
        StreamingZipBinary.appendU32(reserveZip64 ? StreamingZipBinary.sentinelU32 : 0, to: &lfh)
        StreamingZipBinary.appendU16(UInt16(nameData.count), to: &lfh)
        StreamingZipBinary.appendU16(reserveZip64 ? 20 : 0, to: &lfh)
        lfh.append(nameData)
        if reserveZip64 {
            StreamingZipBinary.appendU16(StreamingZipBinary.zip64ExtraHeaderID, to: &lfh)
            StreamingZipBinary.appendU16(16, to: &lfh)
            StreamingZipBinary.appendU64(0, to: &lfh)
            StreamingZipBinary.appendU64(0, to: &lfh)
        }
        return lfh
    }

    static func encodeLocalHeaderPatch(
        crc32: UInt32,
        compressedSize: UInt64,
        uncompressedSize: UInt64,
        isZip64: Bool
    ) -> (basePatch: Data, zip64Patch: Data?) {
        var patch = Data()
        patch.reserveCapacity(12)
        StreamingZipBinary.appendU32(crc32, to: &patch)
        StreamingZipBinary.appendU32(isZip64 ? StreamingZipBinary.sentinelU32 : UInt32(compressedSize), to: &patch)
        StreamingZipBinary.appendU32(isZip64 ? StreamingZipBinary.sentinelU32 : UInt32(uncompressedSize), to: &patch)
        guard isZip64 else { return (patch, nil) }
        var z64 = Data()
        z64.reserveCapacity(16)
        StreamingZipBinary.appendU64(uncompressedSize, to: &z64)
        StreamingZipBinary.appendU64(compressedSize, to: &z64)
        return (patch, z64)
    }

    static func encodeCentralRecord(_ rec: CentralRecord, forceZip64: Bool) -> Data {
        let needZ64Uncomp = forceZip64 || rec.uncompressedSize >= UInt64(StreamingZipBinary.sentinelU32)
        let needZ64Comp = forceZip64 || rec.compressedSize >= UInt64(StreamingZipBinary.sentinelU32)
        let needZ64Off = forceZip64 || rec.localHeaderOffset >= UInt64(StreamingZipBinary.sentinelU32)
        var extra = Data()
        if needZ64Uncomp || needZ64Comp || needZ64Off {
            var payload = Data()
            if needZ64Uncomp { StreamingZipBinary.appendU64(rec.uncompressedSize, to: &payload) }
            if needZ64Comp { StreamingZipBinary.appendU64(rec.compressedSize, to: &payload) }
            if needZ64Off { StreamingZipBinary.appendU64(rec.localHeaderOffset, to: &payload) }
            StreamingZipBinary.appendU16(StreamingZipBinary.zip64ExtraHeaderID, to: &extra)
            StreamingZipBinary.appendU16(UInt16(payload.count), to: &extra)
            extra.append(payload)
        }

        var cd = Data()
        cd.reserveCapacity(46 + rec.nameData.count + extra.count)
        StreamingZipBinary.appendU32(StreamingZipBinary.centralDirectorySig, to: &cd)
        StreamingZipBinary.appendU16(0x032D, to: &cd)
        StreamingZipBinary.appendU16(extra.isEmpty ? 20 : 45, to: &cd)
        StreamingZipBinary.appendU16(StreamingZipBinary.utf8Flag, to: &cd)
        StreamingZipBinary.appendU16(rec.method.rawValue, to: &cd)
        StreamingZipBinary.appendU16(rec.dosTime, to: &cd)
        StreamingZipBinary.appendU16(rec.dosDate, to: &cd)
        StreamingZipBinary.appendU32(rec.crc32, to: &cd)
        StreamingZipBinary.appendU32(needZ64Comp ? StreamingZipBinary.sentinelU32 : UInt32(rec.compressedSize), to: &cd)
        StreamingZipBinary.appendU32(needZ64Uncomp ? StreamingZipBinary.sentinelU32 : UInt32(rec.uncompressedSize), to: &cd)
        StreamingZipBinary.appendU16(UInt16(rec.nameData.count), to: &cd)
        StreamingZipBinary.appendU16(UInt16(extra.count), to: &cd)
        StreamingZipBinary.appendU16(0, to: &cd)
        StreamingZipBinary.appendU16(0, to: &cd)
        StreamingZipBinary.appendU16(0, to: &cd)
        StreamingZipBinary.appendU32(0o100644 << 16, to: &cd)
        StreamingZipBinary.appendU32(needZ64Off ? StreamingZipBinary.sentinelU32 : UInt32(rec.localHeaderOffset), to: &cd)
        cd.append(rec.nameData)
        cd.append(extra)
        return cd
    }

    static func encodeTrailer(
        entryCount: UInt64,
        centralDirectoryBytes: UInt64,
        centralDirectoryOffset: UInt64,
        zip64EOCDOffset: UInt64,
        forceZip64: Bool
    ) -> Data {
        let needZip64 = forceZip64
            || entryCount >= UInt64(StreamingZipBinary.sentinelU16)
            || centralDirectoryBytes >= UInt64(StreamingZipBinary.sentinelU32)
            || centralDirectoryOffset >= UInt64(StreamingZipBinary.sentinelU32)

        var out = Data()
        out.reserveCapacity(needZip64 ? 98 : 22)
        if needZip64 {
            StreamingZipBinary.appendU32(StreamingZipBinary.zip64EocdSig, to: &out)
            StreamingZipBinary.appendU64(44, to: &out)
            StreamingZipBinary.appendU16(0x032D, to: &out)
            StreamingZipBinary.appendU16(45, to: &out)
            StreamingZipBinary.appendU32(0, to: &out)
            StreamingZipBinary.appendU32(0, to: &out)
            StreamingZipBinary.appendU64(entryCount, to: &out)
            StreamingZipBinary.appendU64(entryCount, to: &out)
            StreamingZipBinary.appendU64(centralDirectoryBytes, to: &out)
            StreamingZipBinary.appendU64(centralDirectoryOffset, to: &out)
            StreamingZipBinary.appendU32(StreamingZipBinary.zip64LocatorSig, to: &out)
            StreamingZipBinary.appendU32(0, to: &out)
            StreamingZipBinary.appendU64(zip64EOCDOffset, to: &out)
            StreamingZipBinary.appendU32(1, to: &out)
        }
        StreamingZipBinary.appendU32(StreamingZipBinary.eocdSig, to: &out)
        StreamingZipBinary.appendU16(0, to: &out)
        StreamingZipBinary.appendU16(0, to: &out)
        StreamingZipBinary.appendU16(needZip64 ? StreamingZipBinary.sentinelU16 : UInt16(entryCount), to: &out)
        StreamingZipBinary.appendU16(needZip64 ? StreamingZipBinary.sentinelU16 : UInt16(entryCount), to: &out)
        StreamingZipBinary.appendU32(needZip64 ? StreamingZipBinary.sentinelU32 : UInt32(centralDirectoryBytes), to: &out)
        StreamingZipBinary.appendU32(needZip64 ? StreamingZipBinary.sentinelU32 : UInt32(centralDirectoryOffset), to: &out)
        StreamingZipBinary.appendU16(0, to: &out)
        return out
    }
}
