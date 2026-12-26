import Foundation
import SwiftUI
import UIKit

/// Identifies a temporary exported `.qbackup` file presented via system document picker.
struct QibanBackupExportItem: Identifiable {
    let id = UUID()
    let url: URL
}

/// Off-main backup & restore coordinator for `SettingsView`.
/// Streams `.qbackup` v2 files directly to/from temporary disk URLs so SwiftUI never loads
/// multi-megabyte backups into `@MainActor` RAM.
@MainActor
final class QibanBackupCoordinator: ObservableObject {
    @Published var busy = false
    @Published var statusNotice = ""
    @Published var exportItem: QibanBackupExportItem?
    @Published var pendingImportURL: URL?
    @Published var pendingImportFormat: QibanBackupDetectedFormat?

    func startExport(store: LocalStore) {
        guard !busy, store.storageReady else { return }
        busy = true
        statusNotice = "正在后台流式打包 .qbackup v2 备份…"
        let tempDir = FileManager.default.temporaryDirectory
            .appendingPathComponent("qiban-backup-export-\(UUID().uuidString)", isDirectory: true)
        let filename = QibanBackupPolicy.defaultExportFilename()
        let targetURL = tempDir.appendingPathComponent(filename)

        Task {
            defer { busy = false }
            do {
                let result = try await QibanBackupExporter.exportAsync(store: store, to: targetURL)
                statusNotice = "已生成备份（\(result.manifest.counts.conversations) 会话 / \(result.manifest.counts.messages) 消息 / \(result.manifest.counts.chatStateKeys) 状态项），不含任何密钥。"
                exportItem = QibanBackupExportItem(url: result.fileURL)
            } catch {
                try? FileManager.default.removeItem(at: tempDir)
                statusNotice = ""
                store.error = error.localizedDescription
            }
        }
    }

    func finishExport() {
        if let item = exportItem {
            let folder = item.url.deletingLastPathComponent()
            exportItem = nil
            Task.detached(priority: .utility) {
                try? FileManager.default.removeItem(at: folder)
            }
        }
    }

    func stagePickedImport(_ result: Result<URL, Error>, store: LocalStore) {
        guard !busy else { return }
        let pickedURL: URL
        do {
            pickedURL = try result.get()
        } catch {
            store.error = error.localizedDescription
            return
        }
        busy = true
        statusNotice = "正在校验备份文件头…"
        let stagedURL = FileManager.default.temporaryDirectory
            .appendingPathComponent("qiban-import-\(UUID().uuidString).qbackup")

        Task {
            defer { busy = false }
            do {
                let format = try await Task.detached(priority: .userInitiated) {
                    let granted = pickedURL.startAccessingSecurityScopedResource()
                    defer { if granted { pickedURL.stopAccessingSecurityScopedResource() } }
                    try Self.streamCopyFile(from: pickedURL, to: stagedURL)
                    return try QibanBackupPolicy.detectFormat(at: stagedURL)
                }.value
                pendingImportURL = stagedURL
                pendingImportFormat = format
                statusNotice = ""
            } catch {
                try? FileManager.default.removeItem(at: stagedURL)
                statusNotice = ""
                store.error = error.localizedDescription
            }
        }
    }

    func cancelPendingImport() {
        if let url = pendingImportURL {
            pendingImportURL = nil
            pendingImportFormat = nil
            Task.detached(priority: .utility) {
                try? FileManager.default.removeItem(at: url)
            }
        }
    }

    func confirmRestore(
        store: LocalStore,
        onRestored: @escaping @MainActor (QibanBackupRestoreResult) -> Void
    ) {
        guard !busy, let stagedURL = pendingImportURL else { return }
        pendingImportURL = nil
        pendingImportFormat = nil
        busy = true
        statusNotice = "正在后台安全校验并恢复备份…"

        Task {
            defer {
                busy = false
                Task.detached(priority: .utility) {
                    try? FileManager.default.removeItem(at: stagedURL)
                }
            }
            do {
                let result = try await QibanBackupRestorer.restoreAsync(from: stagedURL, store: store)
                let verLabel = result.detectedFormat == .v2Zip ? "v2 ZIP" : "v1 JSON"
                statusNotice = "已恢复 \(verLabel) 备份（\(result.restoredConversations) 会话 / \(result.restoredMessages) 消息）；接口密钥需在本设备重新填写。"
                onRestored(result)
            } catch {
                statusNotice = ""
                store.error = error.localizedDescription
            }
        }
    }

    nonisolated private static func streamCopyFile(from source: URL, to destination: URL) throws {
        let fm = FileManager.default
        if fm.fileExists(atPath: destination.path) {
            try fm.removeItem(at: destination)
        }
        guard fm.createFile(
            atPath: destination.path,
            contents: nil,
            attributes: [.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication]
        ) else {
            throw QibanBackupError.ioFailure("无法创建临时导入文件。")
        }
        let reader = try FileHandle(forReadingFrom: source)
        let writer = try FileHandle(forWritingTo: destination)
        defer {
            try? reader.close()
            try? writer.close()
        }
        var copied: UInt64 = 0
        let hardMax = StreamingZipLimits.default.maxTotalUncompressedBytes
        while true {
            let chunk: Data? = try autoreleasepool {
                try reader.read(upToCount: StreamingZipLimits.defaultChunkSize)
            }
            guard let chunk, !chunk.isEmpty else { break }
            copied += UInt64(chunk.count)
            guard copied <= hardMax else {
                throw QibanBackupError.invalidArchive("导入备份文件超过安全大小上限。")
            }
            try writer.write(contentsOf: chunk)
        }
    }
}

/// Zero-copy document exporter sheet backed by a file URL on disk.
struct QibanBackupExportPicker: UIViewControllerRepresentable {
    let url: URL
    let onFinish: () -> Void

    func makeCoordinator() -> Coordinator {
        Coordinator(onFinish)
    }

    func makeUIViewController(context: Context) -> UIDocumentPickerViewController {
        let picker = UIDocumentPickerViewController(forExporting: [url], asCopy: true)
        picker.delegate = context.coordinator
        return picker
    }

    func updateUIViewController(_ uiViewController: UIDocumentPickerViewController, context: Context) {}

    final class Coordinator: NSObject, UIDocumentPickerDelegate {
        let onFinish: () -> Void
        init(_ onFinish: @escaping () -> Void) { self.onFinish = onFinish }
        func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) { onFinish() }
        func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) { onFinish() }
    }
}
