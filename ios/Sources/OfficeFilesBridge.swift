import Foundation
import UIKit

/// MainActor bridge dispatching `officeFiles*` commands off-main to `OfficeFileCatalogStore`
/// and presenting `UIActivityViewController` on MainActor for `officeFilesShare`.
@MainActor
final class OfficeFilesBridge {
    private static let supportedCommands: Set<String> = [
        "officeFilesSave",
        "officeFilesList",
        "officeFilesRead",
        "officeFilesRename",
        "officeFilesShare",
        "officeFilesDelete",
        "officeFilesClear"
    ]

    let store: OfficeFileCatalogStore

    init(store: OfficeFileCatalogStore = OfficeFileCatalogStore()) {
        self.store = store
    }

    static func handlesCommand(_ command: String) -> Bool {
        supportedCommands.contains(command)
    }

    func handle(
        _ command: String,
        body: [String: Any],
        presenter: UIViewController?
    ) async throws -> [String: Any] {
        let catalog = self.store
        switch command {
        case "officeFilesSave":
            let fileName = (body["fileName"] as? String) ?? (body["filename"] as? String) ?? ""
            let base64 = body["base64"] as? String
            let text = body["text"] as? String
            let mimeType = body["mimeType"] as? String
            let conversationId = body["conversationId"] as? String ?? ""
            let conversationTitle = body["conversationTitle"] as? String ?? ""
            let messageId = body["messageId"] as? String ?? ""
            let source = body["source"] as? String ?? "docgen"
            let summary = body["summary"] as? String ?? ""
            let saved = try await Task.detached(priority: .userInitiated) {
                try catalog.saveFile(
                    fileName: fileName,
                    base64: base64,
                    text: text,
                    mimeType: mimeType,
                    conversationId: conversationId,
                    conversationTitle: conversationTitle,
                    messageId: messageId,
                    source: source,
                    summary: summary
                )
            }.value
            return [
                "ok": true,
                "item": saved.entry.toDictionary(),
                "totalCount": saved.totalCount,
                "totalBytes": saved.totalBytes
            ]

        case "officeFilesList":
            let category = body["category"] as? String
            let query = body["query"] as? String
            let snap = try await Task.detached(priority: .userInitiated) {
                try catalog.listFiles(category: category, query: query)
            }.value
            return [
                "ok": true,
                "items": snap.items.map { $0.toDictionary() },
                "totalCount": snap.totalCount,
                "totalBytes": snap.totalBytes
            ]

        case "officeFilesRead":
            let id = body["id"] as? String ?? ""
            let read = try await Task.detached(priority: .userInitiated) {
                try catalog.readFile(id: id)
            }.value
            var out: [String: Any] = [
                "ok": true,
                "item": read.item.toDictionary(),
                "mimeType": read.item.mimeType,
                "base64": read.data.base64EncodedString()
            ]
            if let text = read.text {
                out["text"] = text
            }
            return out

        case "officeFilesRename":
            return try await handleRename(body)

        case "officeFilesShare":
            let id = body["id"] as? String ?? ""
            let resolved = try await Task.detached(priority: .userInitiated) {
                try catalog.resolveFileForShare(id: id)
            }.value
            guard let presenter else {
                throw CompanionError.message("当前页面无法弹出系统分享面板。")
            }
            let activity = UIActivityViewController(
                activityItems: [resolved.fileURL],
                applicationActivities: nil
            )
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
                "item": resolved.entry.toDictionary()
            ]

        case "officeFilesDelete":
            let id = body["id"] as? String ?? ""
            let res = try await Task.detached(priority: .userInitiated) {
                try catalog.deleteFile(id: id)
            }.value
            return [
                "ok": true,
                "deleted": res.deleted,
                "id": id,
                "totalCount": res.totalCount,
                "totalBytes": res.totalBytes
            ]

        case "officeFilesClear":
            let cleared = try await Task.detached(priority: .userInitiated) {
                try catalog.clearAll()
            }.value
            return [
                "ok": true,
                "cleared": cleared,
                "totalCount": 0,
                "totalBytes": 0
            ]

        default:
            throw CompanionError.message("不支持的办公文件目录指令。")
        }
    }

    private func handleRename(_ body: [String: Any]) async throws -> [String: Any] {
        let catalog = self.store
        let id = body["id"] as? String ?? ""
        let fileName = (body["fileName"] as? String)
            ?? (body["newFileName"] as? String)
            ?? (body["filename"] as? String)
            ?? ""
        let entry = try await Task.detached(priority: .userInitiated) {
            try catalog.rename(id: id, newFileName: fileName)
        }.value
        return [
            "ok": true,
            "entry": entry.toDictionary(),
            "item": entry.toDictionary()
        ]
    }
}
