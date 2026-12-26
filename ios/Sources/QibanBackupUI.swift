import Foundation
import SwiftUI
import UIKit
import UniformTypeIdentifiers

/// Off-main backup & restore coordinator for `SettingsView`.
/// Streams `.qbackup` v2 files directly to/from temporary disk URLs so SwiftUI never loads
/// multi-megabyte backups into `@MainActor` RAM.
@MainActor
final class QibanBackupCoordinator: ObservableObject {
    @Published var busy = false
    @Published var statusNotice = ""
    @Published var errorNotice = ""
    @Published var exportItem: QibanBackupExportItem?
    @Published var pendingImportURL: URL?
    @Published var pendingImportFormat: QibanBackupDetectedFormat?
    @Published var pendingImportFilename = ""

    private var activeImportPresenter: QibanBackupImportPresenter?

    var pendingImportPrompt: String {
        let formatLabel = pendingImportFormat == .v2Zip ? "v2 ZIP" : "v1 JSON"
        let namePart = pendingImportFilename.isEmpty ? "" : "「\(pendingImportFilename)」"
        return "已识别 \(formatLabel) 备份\(namePart)。恢复将替换当前本体存档、通讯消息与状态配置（不含密钥），确认继续？"
    }

    func startExport(store: LocalStore) {
        guard !busy, store.storageReady else { return }
        busy = true
        errorNotice = ""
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
                errorNotice = "导出失败：\(error.localizedDescription)"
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

    func presentImportPicker(store: LocalStore) {
        guard !busy, !store.busy, store.storageReady else { return }
        if let existing = activeImportPresenter, existing.isPresented {
            return
        }
        activeImportPresenter = nil
        errorNotice = ""

        guard let host = QibanBackupPickerHost.topMostViewController() else {
            errorNotice = "无法打开系统文件选择器，请稍后重试。"
            return
        }
        if let dismissing = host.presentedViewController, dismissing.isBeingDismissed {
            Task { @MainActor [weak self] in
                try? await Task.sleep(nanoseconds: 350_000_000)
                self?.presentImportPicker(store: store)
            }
            return
        }

        let picker = UIDocumentPickerViewController(
            forOpeningContentTypes: QibanBackupPolicy.importableContentTypes,
            asCopy: true
        )
        picker.allowsMultipleSelection = false
        picker.shouldShowFileExtensions = true

        let presenter = QibanBackupImportPresenter { [weak self] outcome in
            guard let self else { return }
            self.activeImportPresenter = nil
            switch outcome {
            case .cancelled:
                break
            case .emptySelection:
                self.errorNotice = "系统未返回选中的备份文件，请重新选择。"
            case .picked(let url, let controller):
                self.stagePickedDocument(url, pickerController: controller, store: store)
            }
        }
        presenter.presentedPicker = picker
        picker.delegate = presenter
        picker.presentationController?.delegate = presenter
        activeImportPresenter = presenter

        host.present(picker, animated: true) { [weak self, weak picker, weak presenter] in
            Task { @MainActor in
                guard let self, let picker, let presenter else { return }
                if picker.presentingViewController == nil && self.activeImportPresenter === presenter {
                    self.activeImportPresenter = nil
                    self.errorNotice = "系统文件选择器未能弹出，请稍后重试。"
                }
            }
        }
    }

    func stagePickedDocument(
        _ pickedURL: URL,
        pickerController: UIViewController? = nil,
        store: LocalStore
    ) {
        guard !busy else { return }
        busy = true
        errorNotice = ""
        statusNotice = "正在读取并校验备份文件…"
        let stagedURL = FileManager.default.temporaryDirectory
            .appendingPathComponent("qiban-import-\(UUID().uuidString).qbackup")
        let filename = pickedURL.lastPathComponent

        let copyTask = Task.detached(priority: .userInitiated) {
            let granted = pickedURL.startAccessingSecurityScopedResource()
            defer {
                if granted {
                    pickedURL.stopAccessingSecurityScopedResource()
                }
            }
            try Self.streamCopyFile(from: pickedURL, to: stagedURL)
            return try QibanBackupPolicy.detectFormat(at: stagedURL)
        }

        Task {
            defer { busy = false }
            if let pickerController {
                await QibanBackupPickerHost.ensurePickerDismissed(pickerController)
            }
            do {
                let format = try await copyTask.value
                pendingImportURL = stagedURL
                pendingImportFormat = format
                pendingImportFilename = filename
                statusNotice = ""
            } catch {
                try? FileManager.default.removeItem(at: stagedURL)
                statusNotice = ""
                errorNotice = "备份校验失败：\(error.localizedDescription)"
            }
        }
    }

    func cancelPendingImport() {
        if let url = pendingImportURL {
            pendingImportURL = nil
            pendingImportFormat = nil
            pendingImportFilename = ""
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
        pendingImportFilename = ""
        busy = true
        errorNotice = ""
        statusNotice = "正在恢复备份…"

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
                statusNotice = "恢复成功（\(verLabel)：\(result.restoredConversations) 会话 / \(result.restoredMessages) 消息 / \(result.restoredChatStateKeys) 状态项 / \(result.restoredMediaFiles) 表情）；接口密钥需在本设备重新填写。"
                NotificationCenter.default.post(name: QibanBackupPolicy.didRestoreNotification, object: nil)
                onRestored(result)
            } catch {
                statusNotice = ""
                errorNotice = "恢复失败：\(error.localizedDescription)"
            }
        }
    }

    nonisolated private static func streamCopyFile(from source: URL, to destination: URL) throws {
        let fm = FileManager.default
        if (try? source.resourceValues(forKeys: [.isDirectoryKey]).isDirectory) == true {
            throw QibanBackupError.unsupportedFormat("所选项目是文件夹或资源包，请选择 .qbackup 或 .json 备份文件。")
        }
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
