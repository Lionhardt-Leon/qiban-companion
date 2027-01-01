import Foundation
import PDFKit

/// Result of offline PDF text extraction via system `PDFKit`.
struct OfflinePdfExtractionResult: Equatable, Sendable {
    let text: String
    let pageCount: Int
    let extractedPages: Int
    let charCount: Int
    let isScannedLikely: Bool
    let encrypted: Bool
    let truncated: Bool
    let warning: String?

    func toDictionary() -> [String: Any] {
        var out: [String: Any] = [
            "ok": true,
            "text": text,
            "pageCount": pageCount,
            "extractedPages": extractedPages,
            "charCount": charCount,
            "isScannedLikely": isScannedLikely,
            "encrypted": encrypted,
            "truncated": truncated
        ]
        if let warning, !warning.isEmpty {
            out["warning"] = warning
        }
        return out
    }
}

enum OfflinePdfError: Error, LocalizedError, Equatable, Sendable {
    case emptyInput
    case invalidBase64
    case fileTooLarge
    case invalidPdf
    case encryptedPdf

    var errorDescription: String? {
        switch self {
        case .emptyInput:
            return "PDF 内容为空。"
        case .invalidBase64:
            return "PDF Base64 数据格式无效。"
        case .fileTooLarge:
            return "PDF 文件超过 32 MiB 大小上限。"
        case .invalidPdf:
            return "无法解析该 PDF 文件，请确认文件未损坏。"
        case .encryptedPdf:
            return "该 PDF 受密码保护，暂无法离线提取文本。"
        }
    }
}

/// Zero-bloat, off-main-thread offline PDF text extractor powered by Apple's native `PDFKit`.
/// Enforces 32 MiB size ceiling, 1,500-page ceiling, encrypted/scanned PDF detection, and
/// per-page `autoreleasepool` bounds to avoid memory spikes on large books.
enum OfflinePdfExtractor {
    static let maxBytes = 32 * 1024 * 1024
    static let maxBase64Bytes = 44_739_310
    static let maxPagesLimit = 1_500
    static let defaultChatMaxChars = 120_000
    static let defaultKbMaxChars = 4_000_000
    static let scannedWarning = "该 PDF 可能为纯扫描图片或无文字层，建议使用 iOS 本地 OCR 识图或直接发送页面截图。"

    static func isValidPdfHeader(_ data: Data) -> Bool {
        guard data.count >= 5 else { return false }
        let scanLen = min(data.count, 1024)
        let prefix = Array(data.prefix(scanLen))
        let magic: [UInt8] = [0x25, 0x50, 0x44, 0x46, 0x2D] // "%PDF-"
        guard prefix.count >= magic.count else { return false }
        for i in 0...(prefix.count - magic.count) {
            if prefix[i] == magic[0]
                && prefix[i + 1] == magic[1]
                && prefix[i + 2] == magic[2]
                && prefix[i + 3] == magic[3]
                && prefix[i + 4] == magic[4] {
                return true
            }
        }
        return false
    }

    static func decodeBase64Guarded(_ rawBase64: String) throws -> Data {
        let stripped: String
        if let comma = rawBase64.firstIndex(of: ","),
           rawBase64[..<comma].lowercased().contains("base64") {
            stripped = String(rawBase64[rawBase64.index(after: comma)...])
        } else {
            stripped = rawBase64
        }
        guard !stripped.isEmpty else {
            throw OfflinePdfError.emptyInput
        }
        guard stripped.utf8.count <= maxBase64Bytes else {
            throw OfflinePdfError.fileTooLarge
        }
        guard let decoded = Data(base64Encoded: stripped, options: .ignoreUnknownCharacters) else {
            throw OfflinePdfError.invalidBase64
        }
        guard !decoded.isEmpty else {
            throw OfflinePdfError.emptyInput
        }
        guard decoded.count <= maxBytes else {
            throw OfflinePdfError.fileTooLarge
        }
        return decoded
    }

    static func extract(
        data: Data,
        maxPages: Int = maxPagesLimit,
        maxChars: Int = defaultChatMaxChars,
        includePageMarkers: Bool = true
    ) throws -> OfflinePdfExtractionResult {
        guard !data.isEmpty else {
            throw OfflinePdfError.emptyInput
        }
        guard data.count <= maxBytes else {
            throw OfflinePdfError.fileTooLarge
        }
        guard let doc = PDFDocument(data: data) else {
            throw OfflinePdfError.invalidPdf
        }
        if doc.isLocked && !doc.unlock(withPassword: "") {
            throw OfflinePdfError.encryptedPdf
        }

        let pageLimit = max(1, min(maxPagesLimit, maxPages))
        let charLimit = max(500, min(defaultKbMaxChars, maxChars))
        let totalPages = doc.pageCount
        var output = ""
        var extractedPages = 0
        var truncated = totalPages > pageLimit

        for idx in 0..<min(totalPages, pageLimit) {
            var pageText = ""
            autoreleasepool {
                let raw = doc.page(at: idx)?.string ?? ""
                pageText = raw
                    .replacingOccurrences(of: "\r\n", with: "\n")
                    .replacingOccurrences(of: "\r", with: "\n")
                    .trimmingCharacters(in: .whitespacesAndNewlines)
            }
            extractedPages += 1
            guard !pageText.isEmpty else { continue }

            let header = (includePageMarkers && totalPages > 1) ? "--- 第 \(idx + 1) 页 ---\n" : ""
            let block = header + pageText
            let sep = output.isEmpty ? "" : "\n\n"
            if output.count + sep.count + block.count > charLimit {
                let remain = max(0, charLimit - output.count - sep.count)
                if remain > 0 {
                    output += sep + String(block.prefix(remain))
                }
                truncated = true
                break
            }
            output += sep + block
        }

        let cleaned = output.trimmingCharacters(in: .whitespacesAndNewlines)
        let isScannedLikely = totalPages > 0 && (cleaned.isEmpty || (totalPages >= 3 && cleaned.count < 12))
        let warning = isScannedLikely ? scannedWarning : nil
        return OfflinePdfExtractionResult(
            text: cleaned,
            pageCount: totalPages,
            extractedPages: extractedPages,
            charCount: cleaned.count,
            isScannedLikely: isScannedLikely,
            encrypted: false,
            truncated: truncated,
            warning: warning
        )
    }

    static func extract(
        fileURL: URL,
        maxPages: Int = maxPagesLimit,
        maxChars: Int = defaultKbMaxChars,
        includePageMarkers: Bool = true
    ) throws -> OfflinePdfExtractionResult {
        let attrs = try? FileManager.default.attributesOfItem(atPath: fileURL.path)
        let fileSize = (attrs?[.size] as? NSNumber)?.intValue ?? 0
        if fileSize > maxBytes {
            throw OfflinePdfError.fileTooLarge
        }
        let data = try Data(contentsOf: fileURL)
        return try extract(
            data: data,
            maxPages: maxPages,
            maxChars: maxChars,
            includePageMarkers: includePageMarkers
        )
    }

    static func extractForKnowledgeBase(data: Data) throws -> String {
        do {
            let res = try extract(
                data: data,
                maxPages: maxPagesLimit,
                maxChars: defaultKbMaxChars,
                includePageMarkers: true
            )
            if res.text.isEmpty {
                throw AssistantKbError.blocked(.unsupportedFormat, scannedWarning)
            }
            return res.text
        } catch let err as AssistantKbError {
            throw err
        } catch let err as OfflinePdfError {
            if err == .fileTooLarge {
                throw AssistantKbError.blocked(.zipBomb, err.localizedDescription)
            }
            throw AssistantKbError.blocked(.unsupportedFormat, err.localizedDescription)
        }
    }

    static func extractForKnowledgeBase(
        fileURL: URL?,
        b64: String?,
        inlineText: String?
    ) throws -> String {
        if let inlineText, !inlineText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            return inlineText
        }
        if let fileURL {
            let size = (try? fileURL.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
            if size > maxBytes {
                throw AssistantKbError.blocked(.zipBomb, OfflinePdfError.fileTooLarge.localizedDescription)
            }
            let data = try Data(contentsOf: fileURL)
            return try extractForKnowledgeBase(data: data)
        }
        if let b64, !b64.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            do {
                let data = try decodeBase64Guarded(b64)
                return try extractForKnowledgeBase(data: data)
            } catch let err as OfflinePdfError {
                throw AssistantKbError.blocked(
                    err == .fileTooLarge ? .zipBomb : .unsupportedFormat,
                    err.localizedDescription
                )
            }
        }
        throw AssistantKbError.badRequest("missing contentBase64, text, or filePath")
    }
}
