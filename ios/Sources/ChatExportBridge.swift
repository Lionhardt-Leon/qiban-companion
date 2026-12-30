import Foundation
import UIKit

/// Thin native share/export bridge (`exportFile`) writing validated files into
/// `Library/Caches/QibanExports/` (`isExcludedFromBackup = true`) and presenting
/// `UIActivityViewController`. Used by Wave 4A chart PNG/CSV export and Wave 4B `.docx/.xlsx`.
enum ChatExportBridge {
    static let exportDirName = "QibanExports"
    static let maxExportBytes = 32 * 1024 * 1024
    static let maxRetainedFiles = 20

    struct PreparedExport: Sendable {
        let filename: String
        let mimeType: String
        let fileURL: URL
        let bytes: Int
    }

    static func sanitizeFilename(_ raw: String) -> String? {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty, trimmed.count <= 140 else { return nil }
        guard !trimmed.contains("/"), !trimmed.contains("\\"), !trimmed.contains("..") else {
            return nil
        }
        for scalar in trimmed.unicodeScalars {
            if scalar.value < 0x20 || scalar.value == 0x7F {
                return nil
            }
        }
        guard trimmed != ".", trimmed != ".." else { return nil }
        return trimmed
    }

    static func decodePayload(base64: String?, text: String?) throws -> Data {
        if let rawB64 = base64, !rawB64.isEmpty {
            let clean: String
            if let comma = rawB64.firstIndex(of: ","), rawB64.hasPrefix("data:") {
                clean = String(rawB64[rawB64.index(after: comma)...])
            } else {
                clean = rawB64
            }
            guard clean.utf8.count <= (maxExportBytes * 4 / 3 + 16),
                  let decoded = Data(base64Encoded: clean, options: [.ignoreUnknownCharacters]),
                  decoded.count <= maxExportBytes else {
                throw CompanionError.message("导出文件 Base64 内容无效或超过 32MB 限制。")
            }
            return decoded
        }
        if let rawText = text {
            let data = Data(rawText.utf8)
            guard data.count <= maxExportBytes else {
                throw CompanionError.message("导出文本超过 32MB 限制。")
            }
            return data
        }
        throw CompanionError.message("导出内容为空。")
    }

    static func writeExportFile(
        filename rawName: String,
        mimeType rawMime: String,
        base64: String?,
        text: String?,
        directory: URL? = nil
    ) throws -> PreparedExport {
        guard let safeName = sanitizeFilename(rawName) else {
            throw CompanionError.message("导出文件名无效或包含非法路径字符。")
        }
        let data = try decodePayload(base64: base64, text: text)
        let baseDir: URL
        if let directory {
            baseDir = directory
        } else {
            let caches = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
            baseDir = caches.appendingPathComponent(exportDirName, isDirectory: true)
        }
        try FileManager.default.createDirectory(at: baseDir, withIntermediateDirectories: true)
        markExcludedFromBackup(baseDir)
        pruneStaleExports(in: baseDir)

        let targetURL = baseDir.appendingPathComponent(safeName)
        let resolvedTarget = targetURL.resolvingSymlinksInPath().standardizedFileURL
        let resolvedBase = baseDir.resolvingSymlinksInPath().standardizedFileURL
        guard resolvedTarget.path.hasPrefix(resolvedBase.path + "/") else {
            throw CompanionError.message("导出文件路径越界。")
        }
        try data.write(to: targetURL, options: [.atomic, .completeFileProtection])
        markExcludedFromBackup(targetURL)
        let cleanMime = rawMime.trimmingCharacters(in: .whitespacesAndNewlines)
        return PreparedExport(
            filename: safeName,
            mimeType: cleanMime.isEmpty ? "application/octet-stream" : cleanMime,
            fileURL: targetURL,
            bytes: data.count
        )
    }

    @MainActor
    static func handleCommand(_ body: [String: Any], presenter: UIViewController?) async throws -> [String: Any] {
        let filename = body["filename"] as? String ?? ""
        let mimeType = body["mimeType"] as? String ?? "application/octet-stream"
        let base64 = body["base64"] as? String
        let text = body["text"] as? String
        let prepared = try await Task.detached(priority: .userInitiated) {
            try writeExportFile(filename: filename, mimeType: mimeType, base64: base64, text: text)
        }.value

        guard let presenter else {
            throw CompanionError.message("当前页面无法弹出系统分享面板。")
        }
        let activity = UIActivityViewController(activityItems: [prepared.fileURL], applicationActivities: nil)
        if let popover = activity.popoverPresentationController {
            popover.sourceView = presenter.view
            let bounds = presenter.view.bounds
            popover.sourceRect = CGRect(x: bounds.midX, y: bounds.maxY - 48, width: 1, height: 1)
            popover.permittedArrowDirections = []
        }
        presenter.present(activity, animated: true)
        return [
            "ok": true,
            "shared": true,
            "filename": prepared.filename,
            "mimeType": prepared.mimeType,
            "bytes": prepared.bytes
        ]
    }

    private static func markExcludedFromBackup(_ url: URL) {
        var mutableURL = url
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try? mutableURL.setResourceValues(values)
    }

    private static func pruneStaleExports(in dir: URL) {
        guard let urls = try? FileManager.default.contentsOfDirectory(
            at: dir,
            includingPropertiesForKeys: [.contentModificationDateKey],
            options: [.skipsHiddenFiles]
        ), urls.count >= maxRetainedFiles else {
            return
        }
        let sorted = urls.sorted { a, b in
            let da = (try? a.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast
            let db = (try? b.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast
            return da < db
        }
        for old in sorted.prefix(max(0, sorted.count - maxRetainedFiles + 1)) {
            try? FileManager.default.removeItem(at: old)
        }
    }
}
