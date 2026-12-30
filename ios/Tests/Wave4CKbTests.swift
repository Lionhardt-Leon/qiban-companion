import Foundation
import XCTest
import zlib
@testable import QibanCompanion

final class Wave4CKbTests: XCTestCase {
    private static let nowMs: Int64 = 1_767_000_000_000

    private final class MutableClock: @unchecked Sendable {
        private let lock = NSLock()
        private var current: Int64
        init(_ initial: Int64) { self.current = initial }
        func now() -> Int64 {
            lock.lock()
            defer { lock.unlock() }
            return current
        }
        func advance(_ delta: Int64) {
            lock.lock()
            current += delta
            lock.unlock()
        }
    }

    private func makeTempDir(_ prefix: String) throws -> URL {
        let dir = FileManager.default.temporaryDirectory
            .appendingPathComponent("\(prefix)-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    private func encodeJSON(_ obj: [String: Any]) throws -> Data {
        try JSONSerialization.data(withJSONObject: obj, options: [.sortedKeys])
    }

    private func decodeJSON(_ data: Data) throws -> [String: Any] {
        try XCTUnwrap(JSONSerialization.jsonObject(with: data) as? [String: Any])
    }

    private func buildRawZip(
        to url: URL,
        entries: [(name: String, payload: Data, deflate: Bool, extAttr: UInt32)]
    ) throws {
        var out = Data()
        var cd = Data()
        for item in entries {
            let nameData = Data(item.name.utf8)
            let crc: UInt32 = item.payload.withUnsafeBytes { raw in
                guard let base = raw.bindMemory(to: Bytef.self).baseAddress else { return 0 }
                return UInt32(crc32(0, base, uInt(item.payload.count)))
            }
            let body: Data = item.deflate ? try rawDeflate(item.payload) : item.payload
            let method: UInt16 = item.deflate ? 8 : 0
            let localOff = UInt32(out.count)
            StreamingZipBinary.appendU32(StreamingZipBinary.localFileHeaderSig, to: &out)
            StreamingZipBinary.appendU16(20, to: &out)
            StreamingZipBinary.appendU16(StreamingZipBinary.utf8Flag, to: &out)
            StreamingZipBinary.appendU16(method, to: &out)
            StreamingZipBinary.appendU16(0, to: &out)
            StreamingZipBinary.appendU16(0, to: &out)
            StreamingZipBinary.appendU32(crc, to: &out)
            StreamingZipBinary.appendU32(UInt32(body.count), to: &out)
            StreamingZipBinary.appendU32(UInt32(item.payload.count), to: &out)
            StreamingZipBinary.appendU16(UInt16(nameData.count), to: &out)
            StreamingZipBinary.appendU16(0, to: &out)
            out.append(nameData)
            out.append(body)

            StreamingZipBinary.appendU32(StreamingZipBinary.centralDirectorySig, to: &cd)
            StreamingZipBinary.appendU16(0x0314, to: &cd)
            StreamingZipBinary.appendU16(20, to: &cd)
            StreamingZipBinary.appendU16(StreamingZipBinary.utf8Flag, to: &cd)
            StreamingZipBinary.appendU16(method, to: &cd)
            StreamingZipBinary.appendU16(0, to: &cd)
            StreamingZipBinary.appendU16(0, to: &cd)
            StreamingZipBinary.appendU32(crc, to: &cd)
            StreamingZipBinary.appendU32(UInt32(body.count), to: &cd)
            StreamingZipBinary.appendU32(UInt32(item.payload.count), to: &cd)
            StreamingZipBinary.appendU16(UInt16(nameData.count), to: &cd)
            StreamingZipBinary.appendU16(0, to: &cd)
            StreamingZipBinary.appendU16(0, to: &cd)
            StreamingZipBinary.appendU16(0, to: &cd)
            StreamingZipBinary.appendU16(0, to: &cd)
            StreamingZipBinary.appendU32(item.extAttr, to: &cd)
            StreamingZipBinary.appendU32(localOff, to: &cd)
            cd.append(nameData)
        }
        let cdOff = UInt32(out.count)
        out.append(cd)
        StreamingZipBinary.appendU32(StreamingZipBinary.eocdSig, to: &out)
        StreamingZipBinary.appendU16(0, to: &out)
        StreamingZipBinary.appendU16(0, to: &out)
        StreamingZipBinary.appendU16(UInt16(entries.count), to: &out)
        StreamingZipBinary.appendU16(UInt16(entries.count), to: &out)
        StreamingZipBinary.appendU32(UInt32(cd.count), to: &out)
        StreamingZipBinary.appendU32(cdOff, to: &out)
        StreamingZipBinary.appendU16(0, to: &out)
        try out.write(to: url)
    }

    private func rawDeflate(_ input: Data) throws -> Data {
        var stream = z_stream()
        let rc = deflateInit2_(&stream, Z_DEFAULT_COMPRESSION, Z_DEFLATED, -MAX_WBITS, 8, Z_DEFAULT_STRATEGY,
                               ZLIB_VERSION, Int32(MemoryLayout<z_stream>.size))
        XCTAssertEqual(rc, Z_OK)
        defer { deflateEnd(&stream) }
        var out = Data()
        var buf = [UInt8](repeating: 0, count: 16_384)
        input.withUnsafeBytes { raw in
            stream.next_in = UnsafeMutablePointer(mutating: raw.bindMemory(to: Bytef.self).baseAddress)
            stream.avail_in = uInt(input.count)
            while true {
                let produced: Int = buf.withUnsafeMutableBufferPointer { dst in
                    stream.next_out = dst.baseAddress
                    stream.avail_out = uInt(dst.count)
                    let st = deflate(&stream, Z_FINISH)
                    let count = dst.count - Int(stream.avail_out)
                    if st == Z_STREAM_END { return -count - 1 }
                    return count
                }
                if produced < 0 {
                    let count = -produced - 1
                    if count > 0 { out.append(buf, count: count) }
                    break
                }
                if produced > 0 { out.append(buf, count: produced) }
            }
        }
        return out
    }

    func testMillionCharSplitEncodingAndDocxExtraction() throws {
        var novel = ""
        novel.reserveCapacity(1_100_000)
        let para = "林渊站在古城墙上，远方云海翻涌，手中长剑发出微弱清鸣，心中暗自思量着接下来的每一步棋局。\n"
        for ch in 1...250 {
            novel += "第\(ch)章 苍穹剑影\(ch)\n"
            for _ in 0..<92 { novel += para }
            novel += "\n"
        }
        XCTAssertGreaterThanOrEqual(novel.count, 1_000_000)
        let t0 = DispatchTime.now().uptimeNanoseconds
        let chapters = AssistantKbSplitter.splitText(novel, fallbackTitle: "苍穹剑影")
        let elapsedMs = Double(DispatchTime.now().uptimeNanoseconds - t0) / 1_000_000.0
        XCTAssertEqual(chapters.count, 250)
        #if DEBUG
        let splitBudgetMs = 2_000.0
        #else
        let splitBudgetMs = 300.0
        #endif
        XCTAssertLessThan(elapsedMs, splitBudgetMs)

        let sample = "第一章 烟雨江南\n柳絮随风。"
        let utf8Bom = Data([0xEF, 0xBB, 0xBF]) + Data(sample.utf8)
        XCTAssertEqual(AssistantKbTextDecoder.decodeTextData(utf8Bom), sample)
        let gbEnc = String.Encoding(rawValue: CFStringConvertEncodingToNSStringEncoding(
            CFStringEncoding(CFStringEncodings.GB_18030_2000.rawValue)
        ))
        let gbData = try XCTUnwrap(sample.data(using: gbEnc))
        XCTAssertEqual(AssistantKbTextDecoder.decodeTextData(gbData), sample)

        let xml = "<w:document><w:body><w:p><w:t>契约 &amp; 试炼</w:t></w:p>"
            + "<w:p><w:t>&lt;禁地&gt;&#x2605;</w:t><w:tab/><w:br/><w:t>续行</w:t></w:p></w:body></w:document>"
        let plain = AssistantKbTextDecoder.extractDocxXmlToText(xml)
        XCTAssertTrue(plain.contains("契约 & 试炼\n"))
        XCTAssertTrue(plain.contains("<禁地>★\t\n续行"))
    }

    func testZipSecurityGuardsAndNestedDocxUnpack() throws {
        let dir = try makeTempDir("w4c-ios-sec")
        defer { try? FileManager.default.removeItem(at: dir) }
        let store = AssistantKbStore(
            foldersRoot: dir.appendingPathComponent("folders", isDirectory: true),
            indexDatabaseURL: dir.appendingPathComponent("kb-index.sqlite3"),
            allowedImportRoots: [dir],
            nowMs: { Self.nowMs }
        )
        defer { store.close() }

        let outsideDir = try makeTempDir("w4c-ios-outside")
        defer { try? FileManager.default.removeItem(at: outsideDir) }
        let outsideFile = outsideDir.appendingPathComponent("secret.txt")
        try Data("top-secret".utf8).write(to: outsideFile)
        XCTAssertThrowsError(try store.importDocument(["filename": "secret.txt", "filePath": outsideFile.path])) { err in
            XCTAssertEqual((err as? AssistantKbError)?.code, .pathTraversal)
        }

        let slipURL = dir.appendingPathComponent("slip.zip")
        try buildRawZip(to: slipURL, entries: [("../evil.txt", Data("x".utf8), false, 0)])
        XCTAssertThrowsError(try store.importDocument(["filename": "slip.zip", "filePath": slipURL.path])) { err in
            XCTAssertEqual((err as? AssistantKbError)?.code, .zipSlip)
        }

        let symURL = dir.appendingPathComponent("sym.zip")
        try buildRawZip(to: symURL, entries: [("link.txt", Data("/etc/passwd".utf8), false, UInt32(0o120777) << 16)])
        XCTAssertThrowsError(try store.importDocument(["filename": "sym.zip", "filePath": symURL.path])) { err in
            XCTAssertEqual((err as? AssistantKbError)?.code, .symlinkRejected)
        }

        let bombURL = dir.appendingPathComponent("bomb.zip")
        try buildRawZip(to: bombURL, entries: [("bomb.txt", Data(repeating: 0x41, count: 1_500_000), true, 0)])
        XCTAssertThrowsError(try store.importDocument(["filename": "bomb.zip", "filePath": bombURL.path])) { err in
            XCTAssertEqual((err as? AssistantKbError)?.code, .zipBomb)
        }

        let manyURL = dir.appendingPathComponent("many.zip")
        let manyEntries = (0..<1_005).map { i in ("f\(i).txt", Data("a".utf8), false, UInt32(0)) }
        try buildRawZip(to: manyURL, entries: manyEntries)
        XCTAssertThrowsError(try store.importDocument(["filename": "many.zip", "filePath": manyURL.path])) { err in
            XCTAssertEqual((err as? AssistantKbError)?.code, .tooManyFiles)
        }

        let nestedDocx = dir.appendingPathComponent("part2.docx")
        let docxXml = "<w:document><w:body><w:p><w:t>Chapter 2 Dawn</w:t></w:p><w:p><w:t>黎明破晓。</w:t></w:p></w:body></w:document>"
        try buildRawZip(to: nestedDocx, entries: [
            ("word/", Data(), false, 0),
            ("word/document.xml", Data(docxXml.utf8), true, 0)
        ])
        let bundleURL = dir.appendingPathComponent("bundle.zip")
        try buildRawZip(to: bundleURL, entries: [
            ("novel/", Data(), false, 0),
            ("__MACOSX/._a.txt", Data("junk".utf8), false, 0),
            ("novel/part2.docx", try Data(contentsOf: nestedDocx), true, 0),
            ("novel/part1.txt", Data("第一章 启程\n出发。".utf8), true, 0)
        ])
        let imp = try store.importDocument(["filename": "bundle.zip", "filePath": bundleURL.path])
        let chapters = try XCTUnwrap(imp["chapters"] as? [[String: Any]])
        XCTAssertEqual(chapters.count, 2)
        XCTAssertEqual(chapters[0]["title"] as? String, "第一章 启程")
        XCTAssertEqual(chapters[1]["title"] as? String, "Chapter 2 Dawn")
    }

    func testLoopbackSevenRoutesFts5IsolationRebuildAndDelete() async throws {
        let dir = try makeTempDir("w4c-ios-http")
        defer { try? FileManager.default.removeItem(at: dir) }
        let clock = MutableClock(Self.nowMs)
        let dbURL = dir.appendingPathComponent("QibanKbIndex/kb-index.sqlite3")
        let store = AssistantKbStore(
            foldersRoot: dir.appendingPathComponent("KnowledgeFolders", isDirectory: true),
            indexDatabaseURL: dbURL,
            nowMs: { clock.now() }
        )
        defer { store.close() }
        let bridge = AssistantKbBridge(store: store)
        let composed = AssistantKbBridge.composePostHandlers(
            existing: { rel, _ in ("200 OK", Data("{\"pass\":\"\(rel)\"}".utf8)) },
            kbBridge: bridge
        )

        let pass = await composed("api/memory/search", Data("{}".utf8))
        let passTuple = try XCTUnwrap(pass)
        XCTAssertEqual(try decodeJSON(passTuple.1)["pass"] as? String, "api/memory/search")

        let novel = "第一章 霜雪\n林墨在青云山巅找到青铜残片。\n\n第二章 幽冥\n林墨携青铜残片深入秘境。"
        let impA = await composed("api/assistant-kb/import", try encodeJSON([
            "name": "青云剑录", "filename": "qingyun.txt", "text": novel
        ]))
        let impAJSON = try decodeJSON(try XCTUnwrap(impA).1)
        let folderA = try XCTUnwrap((impAJSON["folder"] as? [String: Any])?["folderId"] as? String)

        let impB = await composed("api/assistant-kb/import", try encodeJSON([
            "name": "异界卷", "filename": "other.md", "text": "# 第一节\n另一本也有青铜残片。"
        ]))
        let impBJSON = try decodeJSON(try XCTUnwrap(impB).1)
        let folderB = try XCTUnwrap((impBJSON["folder"] as? [String: Any])?["folderId"] as? String)
        XCTAssertNotEqual(folderA, folderB)

        let listResp = await composed("api/assistant-kb/list", Data("{}".utf8))
        let listJSON = try decodeJSON(try XCTUnwrap(listResp).1)
        XCTAssertEqual((listJSON["folders"] as? [[String: Any]])?.count, 2)

        let readResp = await composed("api/assistant-kb/read-range", try encodeJSON([
            "folderId": folderA, "chapterIndex": 2, "offset": 0, "limit": 8
        ]))
        let readJSON = try decodeJSON(try XCTUnwrap(readResp).1)
        XCTAssertEqual(readJSON["chapterIndex"] as? Int, 2)
        XCTAssertEqual(readJSON["hasMore"] as? Bool, true)

        let badRead = await composed("api/assistant-kb/read-range", try encodeJSON([
            "folderId": folderA, "path": "../\(folderB)/meta.json"
        ]))
        let badReadTuple = try XCTUnwrap(badRead)
        XCTAssertEqual(badReadTuple.0, "400 Bad Request")
        XCTAssertEqual(try decodeJSON(badReadTuple.1)["code"] as? String, "PATH_TRAVERSAL")

        let treeResp = await composed("api/assistant-kb/tree", try encodeJSON(["folderId": folderA]))
        let treeJSON = try decodeJSON(try XCTUnwrap(treeResp).1)
        let chPath = try XCTUnwrap(((treeJSON["groups"] as? [String: Any])?["chapters"] as? [[String: Any]])?.first?["path"] as? String)

        let roResp = await composed("api/assistant-kb/write-file", try encodeJSON([
            "folderId": folderA, "path": chPath, "content": "forbidden"
        ]))
        let roTuple = try XCTUnwrap(roResp)
        XCTAssertEqual(roTuple.0, "400 Bad Request")
        XCTAssertEqual(try decodeJSON(roTuple.1)["code"] as? String, "READ_ONLY_PATH")

        clock.advance(2_000)
        _ = await composed("api/assistant-kb/write-file", try encodeJSON([
            "folderId": folderA, "path": "索引/.progress.json",
            "content": "{\"done\":2,\"total\":2,\"status\":\"completed\"}"
        ]))
        _ = await composed("api/assistant-kb/write-file", try encodeJSON([
            "folderId": folderA, "path": "索引/分卷与分章梗概.md", "content": "# 梗概\n青云主线"
        ]))
        _ = await composed("api/assistant-kb/write-file", try encodeJSON([
            "folderId": folderA, "path": "档案/人物图谱与伏笔时间线.md", "content": "- 林墨"
        ]))
        let tree2 = await composed("api/assistant-kb/tree", try encodeJSON(["folderId": folderA]))
        let folderMeta = try XCTUnwrap(try decodeJSON(try XCTUnwrap(tree2).1)["folder"] as? [String: Any])
        XCTAssertEqual(folderMeta["summaryStatus"] as? String, "completed")
        XCTAssertEqual(folderMeta["hasOverview"] as? Bool, true)
        XCTAssertEqual(folderMeta["hasCharacters"] as? Bool, true)

        // Corrupt sidecar sqlite file and verify automatic rebuild on search!
        store.close()
        try Data("corrupt-sqlite-header".utf8).write(to: dbURL, options: .atomic)
        let store2 = AssistantKbStore(
            foldersRoot: dir.appendingPathComponent("KnowledgeFolders", isDirectory: true),
            indexDatabaseURL: dbURL,
            nowMs: { clock.now() }
        )
        defer { store2.close() }
        let bridge2 = AssistantKbBridge(store: store2)
        let searchResp = await bridge2.handlePost(
            relative: "api/assistant-kb/search",
            reqBody: try encodeJSON(["folderId": folderA, "query": "青铜残片", "chapterFrom": 2, "chapterTo": 2])
        )
        let searchJSON = try decodeJSON(try XCTUnwrap(searchResp).1)
        let hits = try XCTUnwrap(searchJSON["hits"] as? [[String: Any]])
        XCTAssertEqual(hits.count, 1)
        XCTAssertEqual(hits.first?["chapterIndex"] as? Int, 2)
        XCTAssertTrue((hits.first?["snippet"] as? String)?.contains("**") == true)

        let delResp = await bridge2.handlePost(
            relative: "api/assistant-kb/delete",
            reqBody: try encodeJSON(["folderId": folderA])
        )
        let delJSON = try decodeJSON(try XCTUnwrap(delResp).1)
        XCTAssertEqual(delJSON["deleted"] as? Bool, true)
    }
}
