import Foundation

/// Pure validation, MIME/category mapping, and payload decoding policy for `OfficeFileCatalogStore`.
enum OfficeFileCatalogPolicy {
    static let directoryName = "QibanOfficeFiles"
    static let manifestFileName = "manifest.json"
    static let maxFileBytes = 32 * 1024 * 1024
    static let maxInlineTextBytes = 2 * 1024 * 1024

    static let allowedExtensions: Set<String> = [
        "docx", "xlsx", "zip", "txt", "md", "csv", "json", "pdf", "png"
    ]
    static let textExtensions: Set<String> = ["txt", "md", "csv", "json"]

    struct Entry: Codable, Equatable, Sendable {
        let id: String
        let fileName: String
        let ext: String
        let category: String
        let mimeType: String
        let sizeBytes: Int64
        let createdAt: Int64
        let conversationId: String
        let conversationTitle: String
        let messageId: String
        let source: String
        let summary: String

        func toDictionary() -> [String: Any] {
            [
                "id": id,
                "fileName": fileName,
                "ext": ext,
                "category": category,
                "mimeType": mimeType,
                "sizeBytes": sizeBytes,
                "createdAt": createdAt,
                "conversationId": conversationId,
                "conversationTitle": conversationTitle,
                "messageId": messageId,
                "source": source,
                "summary": summary
            ]
        }
    }

    static func category(forExt ext: String) -> String {
        switch ext.lowercased() {
        case "docx": return "word"
        case "xlsx": return "excel"
        case "zip": return "zip"
        case "txt", "md": return "text"
        default: return "chart"
        }
    }

    static func mimeType(forExt ext: String) -> String {
        switch ext.lowercased() {
        case "docx": return "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        case "xlsx": return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        case "zip": return "application/zip"
        case "txt": return "text/plain;charset=utf-8"
        case "md": return "text/markdown;charset=utf-8"
        case "csv": return "text/csv;charset=utf-8"
        case "json": return "application/json;charset=utf-8"
        case "pdf": return "application/pdf"
        case "png": return "image/png"
        default: return "application/octet-stream"
        }
    }

    static func validateFileName(_ raw: String) throws -> (fileName: String, stem: String, ext: String) {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty, trimmed.count <= 140 else {
            throw CompanionError.message("文件名无效或超过长度限制。")
        }
        guard !trimmed.contains("/"), !trimmed.contains("\\"), !trimmed.contains("..") else {
            throw CompanionError.message("文件名包含非法路径穿越字符。")
        }
        for scalar in trimmed.unicodeScalars {
            if scalar.value < 0x20 || scalar.value == 0x7F {
                throw CompanionError.message("文件名包含非法控制字符。")
            }
        }
        guard trimmed != ".", trimmed != ".." else {
            throw CompanionError.message("文件名无效。")
        }
        guard let dot = trimmed.lastIndex(of: "."), dot > trimmed.startIndex else {
            throw CompanionError.message("文件缺少受支持的扩展名。")
        }
        let stem = String(trimmed[..<dot]).trimmingCharacters(in: .whitespacesAndNewlines)
        let ext = String(trimmed[trimmed.index(after: dot)...]).lowercased()
        guard !stem.isEmpty, allowedExtensions.contains(ext) else {
            throw CompanionError.message("不支持的办公文件格式：.\(ext)")
        }
        return ("\(stem).\(ext)", stem, ext)
    }

    static func decodePayload(base64: String?, text: String?) throws -> Data {
        if let rawB64 = base64, !rawB64.isEmpty {
            let clean: String
            if rawB64.hasPrefix("data:"), let comma = rawB64.firstIndex(of: ",") {
                clean = String(rawB64[rawB64.index(after: comma)...])
            } else {
                clean = rawB64
            }
            guard clean.utf8.count <= (maxFileBytes * 4 / 3 + 32),
                  let decoded = Data(base64Encoded: clean, options: [.ignoreUnknownCharacters]),
                  decoded.count <= maxFileBytes else {
                throw CompanionError.message("文件内容无效或超过 32 MiB 硬顶限制。")
            }
            return decoded
        }
        if let rawText = text {
            let data = Data(rawText.utf8)
            guard data.count <= maxFileBytes else {
                throw CompanionError.message("文本内容超过 32 MiB 硬顶限制。")
            }
            return data
        }
        throw CompanionError.message("文件内容为空。")
    }

    static func normalizeSource(_ raw: String) -> String {
        let clean = raw.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        return ["docgen", "chart", "manual"].contains(clean) ? clean : "docgen"
    }
}
