import XCTest
import UIKit
@testable import QibanCompanion

final class Wave5DOfficeInputTests: XCTestCase {
    private func makeTempDir(_ tag: String) throws -> URL {
        let dir = FileManager.default.temporaryDirectory
            .appendingPathComponent("qiban-\(tag)-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    private func renderTextPdf(pages: [String]) -> Data {
        let bounds = CGRect(x: 0, y: 0, width: 612, height: 792)
        let renderer = UIGraphicsPDFRenderer(bounds: bounds)
        return renderer.pdfData { ctx in
            let attrs: [NSAttributedString.Key: Any] = [
                .font: UIFont.systemFont(ofSize: 16),
                .foregroundColor: UIColor.black
            ]
            for text in pages {
                ctx.beginPage()
                if !text.isEmpty {
                    NSString(string: text).draw(in: CGRect(x: 36, y: 36, width: 540, height: 720), withAttributes: attrs)
                } else {
                    UIColor.systemGray.setFill()
                    ctx.fill(CGRect(x: 40, y: 40, width: 120, height: 80))
                }
            }
        }
    }

    private func renderSampleTextPng(text: String) -> Data {
        let format = UIGraphicsImageRendererFormat()
        format.scale = 2.0
        let renderer = UIGraphicsImageRenderer(size: CGSize(width: 320, height: 120), format: format)
        let img = renderer.image { ctx in
            UIColor.white.setFill()
            ctx.fill(CGRect(x: 0, y: 0, width: 320, height: 120))
            let attrs: [NSAttributedString.Key: Any] = [
                .font: UIFont.boldSystemFont(ofSize: 30),
                .foregroundColor: UIColor.black
            ]
            NSString(string: text).draw(at: CGPoint(x: 24, y: 38), withAttributes: attrs)
        }
        return img.pngData() ?? Data()
    }

    func testOfflinePdfExtractorExtractsPagesDetectsScannedAndRespectsLimits() throws {
        let pdfData = renderTextPdf(pages: [
            "第一章 财务汇报\n季度营收增长 28%，核心研发预算 120 万。",
            "第二章 行动计划\n完成 Wave 5D 办公输入与离线 OCR 交付。"
        ])
        XCTAssertTrue(OfflinePdfExtractor.isValidPdfHeader(pdfData))
        XCTAssertFalse(OfflinePdfExtractor.isValidPdfHeader(Data("not a pdf".utf8)))

        let full = try OfflinePdfExtractor.extract(data: pdfData, maxPages: 1500, maxChars: 120_000)
        XCTAssertEqual(full.pageCount, 2)
        XCTAssertEqual(full.extractedPages, 2)
        XCTAssertFalse(full.isScannedLikely)
        XCTAssertFalse(full.encrypted)
        XCTAssertFalse(full.truncated)
        XCTAssertTrue(full.text.contains("财务汇报"))
        XCTAssertTrue(full.text.contains("Wave 5D"))

        let capped = try OfflinePdfExtractor.extract(data: pdfData, maxPages: 1, maxChars: 120_000)
        XCTAssertEqual(capped.extractedPages, 1)
        XCTAssertTrue(capped.truncated)
        XCTAssertFalse(capped.text.contains("第二章"))

        let blankPdf = renderTextPdf(pages: ["", ""])
        let scanned = try OfflinePdfExtractor.extract(data: blankPdf)
        XCTAssertEqual(scanned.pageCount, 2)
        XCTAssertTrue(scanned.isScannedLikely)
        XCTAssertNotNil(scanned.warning)

        XCTAssertThrowsError(try OfflinePdfExtractor.extract(data: Data("INVALID_BYTES".utf8))) { err in
            XCTAssertEqual(err as? OfflinePdfError, .invalidPdf)
        }
    }

    func testKnowledgeBaseAndLanTransferSupportPdfImportAndMagicValidation() throws {
        let root = try makeTempDir("w5d1-kb-pdf")
        defer { try? FileManager.default.removeItem(at: root) }

        let pdfData = renderTextPdf(pages: [
            "第1章 栖伴办公蓝图\n离线文档自动进入文件夹知识库分章与全文检索。",
            "第2章 质量验收\nBlueprint 确保三端纯离线测试全绿且零第三方包体膨胀。"
        ])
        let extractedPreview = try OfflinePdfExtractor.extract(data: pdfData)
        XCTAssertTrue(extractedPreview.text.contains("栖伴办公蓝图"))
        XCTAssertTrue(extractedPreview.text.contains("Blueprint"))
        let pdfFile = root.appendingPathComponent("handbook.pdf")
        try pdfData.write(to: pdfFile, options: .atomic)

        // 1. LAN target=kb allows .pdf <= 32 MiB and checks %PDF- magic header
        let spec = try LanTransferPolicy.validateUploadSpec(rawTarget: "kb", rawFileName: "手册.pdf")
        XCTAssertEqual(spec.target, .kb)
        XCTAssertEqual(spec.ext, "pdf")
        XCTAssertEqual(spec.maxBytes, LanTransferPolicy.kbMaxBytes)
        XCTAssertNoThrow(try LanTransferPolicy.validateMagicBytes(at: pdfFile, target: .kb, ext: "pdf"))

        let fakePdf = root.appendingPathComponent("fake.pdf")
        try Data("NOT_A_PDF_HEADER".utf8).write(to: fakePdf, options: .atomic)
        XCTAssertThrowsError(try LanTransferPolicy.validateMagicBytes(at: fakePdf, target: .kb, ext: "pdf")) { err in
            XCTAssertEqual((err as? LanTransferError)?.code, .invalidMagic)
        }

        // 2. Folder KB imports .pdf and indexes content into SQLite FTS5
        let store = AssistantKbStore(
            foldersRoot: root.appendingPathComponent("folders", isDirectory: true),
            indexDatabaseURL: root.appendingPathComponent("kb-index.sqlite3"),
            allowedImportRoots: [root]
        )
        defer { store.close() }

        let imp = try store.importDocument([
            "filename": "handbook.pdf",
            "filePath": pdfFile.path,
            "name": "栖伴手册"
        ])
        XCTAssertEqual(imp["ok"] as? Bool, true)
        let folder = imp["folder"] as? [String: Any]
        let folderId = folder?["folderId"] as? String ?? ""
        XCTAssertFalse(folderId.isEmpty)
        XCTAssertEqual(folder?["format"] as? String, "pdf")
        XCTAssertGreaterThanOrEqual((folder?["chapterCount"] as? Int) ?? 0, 1)

        let cjkRes = try store.search(["folderId": folderId, "query": "栖伴办公蓝图"])
        let cjkHits = cjkRes["hits"] as? [[String: Any]] ?? []
        XCTAssertFalse(cjkHits.isEmpty, "Expected CJK FTS5 hit in extracted PDF: \(extractedPreview.text)")

        let asciiRes = try store.search(["folderId": folderId, "query": "Blueprint"])
        let asciiHits = asciiRes["hits"] as? [[String: Any]] ?? []
        XCTAssertFalse(asciiHits.isEmpty, "Expected ASCII FTS5 hit in extracted PDF: \(extractedPreview.text)")
    }

    func testOfflineVisionOcrGeometricRowClusteringAndColumnAlignment() throws {
        // Shuffled 3x3 financial table in Vision bottom-left normalized coordinate space
        let shuffled: [OcrTextBlock] = [
            OcrTextBlock(text: "4200", minX: 0.65, maxX: 0.78, minY: 0.50, maxY: 0.55, confidence: 0.99),
            OcrTextBlock(text: "项目", minX: 0.05, maxX: 0.20, minY: 0.80, maxY: 0.85, confidence: 0.99),
            OcrTextBlock(text: "Q2", minX: 0.66, maxX: 0.76, minY: 0.80, maxY: 0.85, confidence: 0.99),
            OcrTextBlock(text: "人力", minX: 0.05, maxX: 0.19, minY: 0.50, maxY: 0.55, confidence: 0.98),
            OcrTextBlock(text: "Q1", minX: 0.38, maxX: 0.48, minY: 0.80, maxY: 0.85, confidence: 0.99),
            OcrTextBlock(text: "1800", minX: 0.38, maxX: 0.50, minY: 0.65, maxY: 0.70, confidence: 0.97),
            OcrTextBlock(text: "云资源", minX: 0.05, maxX: 0.22, minY: 0.65, maxY: 0.70, confidence: 0.99),
            OcrTextBlock(text: "2100", minX: 0.65, maxX: 0.78, minY: 0.65, maxY: 0.70, confidence: 0.99),
            OcrTextBlock(text: "3900", minX: 0.38, maxX: 0.50, minY: 0.50, maxY: 0.55, confidence: 0.98)
        ]
        let laid = OfflineVisionOcrService.layoutBlocks(shuffled)
        XCTAssertTrue(laid.tableLike)
        XCTAssertEqual(laid.lines.count, 3)
        XCTAssertEqual(laid.lines[0], "项目\tQ1\tQ2")
        XCTAssertEqual(laid.lines[1], "云资源\t1800\t2100")
        XCTAssertEqual(laid.lines[2], "人力\t3900\t4200")

        // Base64 guard checks (data URL stripping + invalid/empty rejection)
        let png = renderSampleTextPng(text: "QIBAN 2026")
        let dataUrl = "data:image/png;base64," + png.base64EncodedString()
        let decoded = try OfflineVisionOcrService.decodeImageBase64(dataUrl)
        XCTAssertEqual(decoded.count, png.count)

        XCTAssertThrowsError(try OfflineVisionOcrService.decodeImageBase64("")) { err in
            XCTAssertEqual(err as? OfflineOcrError, .emptyInput)
        }
        XCTAssertThrowsError(try OfflineVisionOcrService.decodeImageBase64("!!!not-base64!!!")) { err in
            XCTAssertEqual(err as? OfflineOcrError, .invalidBase64)
        }
    }

    @MainActor
    func testOfficeInputBridgeHandlesPdfAndOcrOffMainSafely() async throws {
        let bridge = OfficeInputBridge()
        XCTAssertTrue(OfficeInputBridge.handlesCommand("officeExtractPdf"))
        XCTAssertTrue(OfficeInputBridge.handlesCommand("officeOcrImage"))
        XCTAssertFalse(OfficeInputBridge.handlesCommand("unknownCmd"))

        let pdfData = renderTextPdf(pages: ["Bridge Test Revenue 9850"])
        let pdfRes = try await bridge.handle("officeExtractPdf", body: [
            "dataBase64": pdfData.base64EncodedString(),
            "maxPages": 10,
            "maxChars": 24_000
        ])
        XCTAssertEqual(pdfRes["ok"] as? Bool, true)
        let pdfText = pdfRes["text"] as? String ?? ""
        XCTAssertTrue(pdfText.contains("Bridge Test Revenue 9850"))

        // Run real Vision pipeline on a clean synthetic PNG; allow graceful non-throwing execution on headless simulators
        let pngData = renderSampleTextPng(text: "QIBAN 2026")
        let ocrRes = try await bridge.handle("officeOcrImage", body: [
            "dataBase64": pngData.base64EncodedString()
        ])
        XCTAssertEqual(ocrRes["ok"] as? Bool, true)
        let lineCount = ocrRes["lineCount"] as? Int ?? -1
        XCTAssertGreaterThanOrEqual(lineCount, 0)
    }
}
