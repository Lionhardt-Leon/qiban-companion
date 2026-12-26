import CryptoKit
import Foundation
import XCTest
import zlib
@testable import QibanCompanion

final class StreamingZipEngineTests: XCTestCase {
    private func makeTempDir(_ prefix: String) throws -> URL {
        let dir = FileManager.default.temporaryDirectory
            .appendingPathComponent("\(prefix)-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    private func sha256Hex(_ data: Data) -> String {
        SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
    }

    func testStreamingDeflateStoreEmptyAndLargeMultiChunkRoundTrip() throws {
        let dir = try makeTempDir("zip-roundtrip")
        defer { try? FileManager.default.removeItem(at: dir) }
        let zipURL = dir.appendingPathComponent("multi.qbackup")

        // 300 KiB compressible text (spans 5 x 64 KiB chunks) + 190 KiB pseudo-random binary (STORE).
        let textUnit = "栖伴 Qiban streaming ZIP line — 中文 & emoji 🌊☕️ 0123456789abcdef\n"
        var largeText = Data()
        while largeText.count < 300 * 1024 {
            largeText.append(Data(textUnit.utf8))
        }
        var binaryBytes = [UInt8](repeating: 0, count: 190 * 1024)
        var seed: UInt64 = 0x9E37_79B9_7F4A_7C15
        for idx in 0..<binaryBytes.count {
            seed = seed &* 6364136223846793005 &+ 1442695040888963407
            binaryBytes[idx] = UInt8((seed >> 33) & 0xFF)
        }
        let largeBinary = Data(binaryBytes)
        let sourceBinFile = dir.appendingPathComponent("image.png")
        try largeBinary.write(to: sourceBinFile)

        let writer = try StreamingZipWriter(url: zipURL)
        let wText = try writer.writeEntry(name: "chat-store/messages.jsonl", method: .deflate, data: largeText)
        let wBin = try writer.writeEntry(name: "media/stickers/c1/s1.png", method: .store, fromFileURL: sourceBinFile)
        let wEmptyDeflate = try writer.writeEntry(name: "chat-store/empty-deflate.jsonl", method: .deflate, data: Data())
        let wEmptyStore = try writer.writeEntry(name: "media/empty-store.bin", method: .store, data: Data())

        // Incremental async-style chunk streaming via beginEntry / appendChunk / endEntry.
        try writer.beginEntry(name: "streamed/chunks.txt", method: .deflate)
        var expectedStreamed = Data()
        for idx in 0..<12 {
            let piece = Data("chunk-\(idx)-\(String(repeating: "A", count: 8000))\n".utf8)
            expectedStreamed.append(piece)
            try writer.appendChunk(piece)
        }
        let wStreamed = try writer.endEntry()
        try writer.finish()

        XCTAssertEqual(wText.uncompressedSize, UInt64(largeText.count))
        XCTAssertLessThan(wText.compressedSize, wText.uncompressedSize / 10)
        XCTAssertEqual(wText.sha256, sha256Hex(largeText))
        XCTAssertEqual(wBin.compressedSize, wBin.uncompressedSize)
        XCTAssertEqual(wBin.sha256, sha256Hex(largeBinary))
        XCTAssertEqual(wEmptyDeflate.uncompressedSize, 0)
        XCTAssertGreaterThan(wEmptyDeflate.compressedSize, 0)
        XCTAssertEqual(wEmptyStore.compressedSize, 0)
        XCTAssertEqual(wStreamed.sha256, sha256Hex(expectedStreamed))

        let reader = try StreamingZipReader(url: zipURL)
        XCTAssertEqual(reader.entries.count, 5)

        let extractedTextURL = dir.appendingPathComponent("out-messages.jsonl")
        let eText = try XCTUnwrap(reader.entry(named: "chat-store/messages.jsonl"))
        let textSummary = try reader.extractEntry(eText, to: extractedTextURL)
        XCTAssertEqual(textSummary.sha256, wText.sha256)
        XCTAssertEqual(try Data(contentsOf: extractedTextURL), largeText)

        let eBin = try XCTUnwrap(reader.entry(named: "media/stickers/c1/s1.png"))
        let (readBin, binSha) = try reader.readEntryData(eBin, maxBytes: 512 * 1024)
        XCTAssertEqual(binSha, wBin.sha256)
        XCTAssertEqual(readBin, largeBinary)

        let eEmptyD = try XCTUnwrap(reader.entry(named: "chat-store/empty-deflate.jsonl"))
        let (emptyD, emptyDSha) = try reader.readEntryData(eEmptyD, maxBytes: 1024)
        XCTAssertTrue(emptyD.isEmpty)
        XCTAssertEqual(emptyDSha, wEmptyDeflate.sha256)

        let eEmptyS = try XCTUnwrap(reader.entry(named: "media/empty-store.bin"))
        let (emptyS, emptySSha) = try reader.readEntryData(eEmptyS, maxBytes: 1024)
        XCTAssertTrue(emptyS.isEmpty)
        XCTAssertEqual(emptySSha, wEmptyStore.sha256)

        let eStreamed = try XCTUnwrap(reader.entry(named: "streamed/chunks.txt"))
        let (readStreamed, streamedSha) = try reader.readEntryData(eStreamed, maxBytes: 512 * 1024)
        XCTAssertEqual(streamedSha, wStreamed.sha256)
        XCTAssertEqual(readStreamed, expectedStreamed)
    }

    func testZip64RoundTripForDeflateAndStore() throws {
        let dir = try makeTempDir("zip64-test")
        defer { try? FileManager.default.removeItem(at: dir) }
        let zipURL = dir.appendingPathComponent("zip64.qbackup")

        let payloadA = Data(String(repeating: "zip64-deflate-payload-", count: 5000).utf8)
        let payloadB = Data("zip64-store-payload-hello".utf8)

        let writer = try StreamingZipWriter(url: zipURL, forceZip64: true)
        let writtenA = try writer.writeEntry(name: "a/deflate.txt", method: .deflate, data: payloadA)
        let writtenB = try writer.writeEntry(name: "b/store.txt", method: .store, data: payloadB)
        try writer.finish()

        let reader = try StreamingZipReader(url: zipURL)
        XCTAssertEqual(reader.entries.count, 2)
        let entryA = try XCTUnwrap(reader.entry(named: "a/deflate.txt"))
        let entryB = try XCTUnwrap(reader.entry(named: "b/store.txt"))
        let (dataA, shaA) = try reader.readEntryData(entryA, maxBytes: 1024 * 1024)
        let (dataB, shaB) = try reader.readEntryData(entryB, maxBytes: 1024 * 1024)
        XCTAssertEqual(dataA, payloadA)
        XCTAssertEqual(shaA, writtenA.sha256)
        XCTAssertEqual(dataB, payloadB)
        XCTAssertEqual(shaB, writtenB.sha256)
    }

    func testRejectsZipSlipPathsAndSymlinks() throws {
        let dir = try makeTempDir("zip-slip")
        defer { try? FileManager.default.removeItem(at: dir) }

        let badPaths = ["../evil.txt", "/abs/path.json", "dir/../escape.json", "a\\b.txt", "a//b.txt", "", "dir/"]
        let writerURL = dir.appendingPathComponent("writer-guard.zip")
        let writer = try StreamingZipWriter(url: writerURL)
        for bad in badPaths {
            XCTAssertThrowsError(try writer.writeEntry(name: bad, method: .store, data: Data("x".utf8)))
        }

        // Synthesize malicious raw ZIPs bypassing StreamingZipWriter to verify reader-side defense.
        for badName in ["../evil.txt", "/etc/passwd", "win\\path.txt"] {
            let maliciousURL = dir.appendingPathComponent("mal-\(UUID().uuidString).zip")
            try buildRawSingleEntryZip(
                to: maliciousURL,
                entryName: badName,
                payload: Data("pwn".utf8),
                externalAttr: 0o100644 << 16
            )
            XCTAssertThrowsError(try StreamingZipReader(url: maliciousURL)) { err in
                XCTAssertEqual(err as? StreamingZipError, .invalidPath(badName))
            }
        }

        let symlinkURL = dir.appendingPathComponent("symlink.zip")
        try buildRawSingleEntryZip(
            to: symlinkURL,
            entryName: "media/link.png",
            payload: Data("/etc/passwd".utf8),
            externalAttr: 0o120777 << 16
        )
        XCTAssertThrowsError(try StreamingZipReader(url: symlinkURL)) { err in
            XCTAssertEqual(err as? StreamingZipError, .symlinkRejected("media/link.png"))
        }
    }

    func testDetectsTruncationCorruptionAndZipBombs() throws {
        let dir = try makeTempDir("zip-bomb")
        defer { try? FileManager.default.removeItem(at: dir) }

        // 1. Entry count cap & total uncompressed cap.
        let bombURL = dir.appendingPathComponent("bomb.qbackup")
        let zeros = Data(repeating: 0x41, count: 256 * 1024)
        let writer = try StreamingZipWriter(url: bombURL)
        _ = try writer.writeEntry(name: "a.bin", method: .deflate, data: zeros)
        _ = try writer.writeEntry(name: "b.bin", method: .deflate, data: zeros)
        _ = try writer.writeEntry(name: "c.bin", method: .deflate, data: zeros)
        try writer.finish()

        let tightCountLimits = StreamingZipLimits(
            maxEntryCount: 2,
            maxSingleEntryBytes: 10 * 1024 * 1024,
            maxTotalUncompressedBytes: 10 * 1024 * 1024,
            maxCentralDirectoryBytes: 1024 * 1024,
            chunkSize: 65_536
        )
        XCTAssertThrowsError(try StreamingZipReader(url: bombURL, limits: tightCountLimits))

        let tightSizeLimits = StreamingZipLimits(
            maxEntryCount: 100,
            maxSingleEntryBytes: 128 * 1024,
            maxTotalUncompressedBytes: 512 * 1024,
            maxCentralDirectoryBytes: 1024 * 1024,
            chunkSize: 65_536
        )
        XCTAssertThrowsError(try StreamingZipReader(url: bombURL, limits: tightSizeLimits))

        // 2. Real-time inflation Zip Bomb where header lies about uncompressed size (claims 64 B, inflates 256 KiB).
        let forgedURL = dir.appendingPathComponent("forged-header-bomb.zip")
        try buildRawDeflateForgedSizeZip(to: forgedURL, entryName: "bomb.txt", realPayload: zeros, claimedSize: 64)
        let forgedReader = try StreamingZipReader(url: forgedURL)
        let forgedEntry = try XCTUnwrap(forgedReader.entry(named: "bomb.txt"))
        XCTAssertThrowsError(try forgedReader.streamEntry(forgedEntry) { _ in })

        // 3. Truncated archive rejected cleanly.
        let truncatedURL = dir.appendingPathComponent("truncated.zip")
        let fullBytes = try Data(contentsOf: bombURL)
        try fullBytes.prefix(fullBytes.count / 2).write(to: truncatedURL)
        XCTAssertThrowsError(try StreamingZipReader(url: truncatedURL))

        // 4. Bit-flip CRC mismatch on STORE entry detected.
        let storeURL = dir.appendingPathComponent("crc-flip.zip")
        let sw = try StreamingZipWriter(url: storeURL)
        _ = try sw.writeEntry(name: "data.bin", method: .store, data: Data("integrity-check-payload".utf8))
        try sw.finish()
        var mutated = try Data(contentsOf: storeURL)
        let dataOffset = 30 + "data.bin".utf8.count
        mutated[dataOffset] ^= 0xFF
        try mutated.write(to: storeURL)
        let crcReader = try StreamingZipReader(url: storeURL)
        let crcEntry = try XCTUnwrap(crcReader.entry(named: "data.bin"))
        XCTAssertThrowsError(try crcReader.readEntryData(crcEntry, maxBytes: 1024))
    }

    private func buildRawSingleEntryZip(
        to url: URL,
        entryName: String,
        payload: Data,
        externalAttr: UInt32
    ) throws {
        let nameData = Data(entryName.utf8)
        let crc: UInt32 = payload.withUnsafeBytes { raw in
            guard let base = raw.bindMemory(to: Bytef.self).baseAddress else { return 0 }
            return UInt32(crc32(0, base, uInt(payload.count)))
        }
        var out = Data()
        StreamingZipBinary.appendU32(StreamingZipBinary.localFileHeaderSig, to: &out)
        StreamingZipBinary.appendU16(20, to: &out)
        StreamingZipBinary.appendU16(StreamingZipBinary.utf8Flag, to: &out)
        StreamingZipBinary.appendU16(0, to: &out)
        StreamingZipBinary.appendU16(0, to: &out)
        StreamingZipBinary.appendU16(0, to: &out)
        StreamingZipBinary.appendU32(crc, to: &out)
        StreamingZipBinary.appendU32(UInt32(payload.count), to: &out)
        StreamingZipBinary.appendU32(UInt32(payload.count), to: &out)
        StreamingZipBinary.appendU16(UInt16(nameData.count), to: &out)
        StreamingZipBinary.appendU16(0, to: &out)
        out.append(nameData)
        out.append(payload)

        let cdOffset = UInt32(out.count)
        StreamingZipBinary.appendU32(StreamingZipBinary.centralDirectorySig, to: &out)
        StreamingZipBinary.appendU16(0x0314, to: &out)
        StreamingZipBinary.appendU16(20, to: &out)
        StreamingZipBinary.appendU16(StreamingZipBinary.utf8Flag, to: &out)
        StreamingZipBinary.appendU16(0, to: &out)
        StreamingZipBinary.appendU16(0, to: &out)
        StreamingZipBinary.appendU16(0, to: &out)
        StreamingZipBinary.appendU32(crc, to: &out)
        StreamingZipBinary.appendU32(UInt32(payload.count), to: &out)
        StreamingZipBinary.appendU32(UInt32(payload.count), to: &out)
        StreamingZipBinary.appendU16(UInt16(nameData.count), to: &out)
        StreamingZipBinary.appendU16(0, to: &out)
        StreamingZipBinary.appendU16(0, to: &out)
        StreamingZipBinary.appendU16(0, to: &out)
        StreamingZipBinary.appendU16(0, to: &out)
        StreamingZipBinary.appendU32(externalAttr, to: &out)
        StreamingZipBinary.appendU32(0, to: &out)
        out.append(nameData)

        let cdSize = UInt32(out.count) - cdOffset
        StreamingZipBinary.appendU32(StreamingZipBinary.eocdSig, to: &out)
        StreamingZipBinary.appendU16(0, to: &out)
        StreamingZipBinary.appendU16(0, to: &out)
        StreamingZipBinary.appendU16(1, to: &out)
        StreamingZipBinary.appendU16(1, to: &out)
        StreamingZipBinary.appendU32(cdSize, to: &out)
        StreamingZipBinary.appendU32(cdOffset, to: &out)
        StreamingZipBinary.appendU16(0, to: &out)
        try out.write(to: url)
    }

    private func buildRawDeflateForgedSizeZip(
        to url: URL,
        entryName: String,
        realPayload: Data,
        claimedSize: UInt32
    ) throws {
        // First build a valid deflated ZIP, then overwrite the declared uncompressedSize field.
        let writer = try StreamingZipWriter(url: url)
        _ = try writer.writeEntry(name: entryName, method: .deflate, data: realPayload)
        try writer.finish()

        var bytes = try Data(contentsOf: url)
        let nameLen = entryName.utf8.count
        // Patch LFH uncompressedSize at offset 22.
        var forged = Data()
        StreamingZipBinary.appendU32(claimedSize, to: &forged)
        bytes.replaceSubrange(22..<26, with: forged)
        // Find Central Directory header and patch its uncompressedSize at cdOffset + 24.
        let cdSig: [UInt8] = [0x50, 0x4B, 0x01, 0x02]
        if let range = bytes.range(of: Data(cdSig), options: .backwards) {
            let uncompPos = range.lowerBound + 24
            bytes.replaceSubrange(uncompPos..<(uncompPos + 4), with: forged)
        }
        try bytes.write(to: url)
        XCTAssertGreaterThan(nameLen, 0)
    }
}
