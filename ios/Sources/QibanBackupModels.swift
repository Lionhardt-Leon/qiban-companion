import Foundation
import UniformTypeIdentifiers

enum QibanBackupError: Error, LocalizedError, Equatable, Sendable {
    case busy
    case storageNotReady
    case unsupportedFormat(String)
    case invalidManifest(String)
    case integrityMismatch(entry: String, detail: String)
    case invalidArchive(String)
    case ioFailure(String)

    var errorDescription: String? {
        switch self {
        case .busy:
            return "请先停止当前回复再执行备份或恢复。"
        case .storageNotReady:
            return "本地存储未就绪，已取消操作以保护原数据。"
        case .unsupportedFormat(let detail):
            return "不支持的备份文件格式：\(detail)"
        case .invalidManifest(let detail):
            return "备份索引无效：\(detail)"
        case .integrityMismatch(let entry, let detail):
            return "备份完整性校验失败（\(entry)）：\(detail)"
        case .invalidArchive(let detail):
            return "备份内容无效，原数据未改变：\(detail)"
        case .ioFailure(let detail):
            return "备份文件读写失败：\(detail)"
        }
    }
}

enum QibanBackupDetectedFormat: String, Equatable, Sendable {
    case v2Zip = "v2_zip"
    case v1Json = "v1_json"
}

struct QibanBackupManifestCounts: Codable, Equatable, Sendable {
    let characters: Int
    let conversations: Int
    let conversationBuckets: Int
    let messages: Int
    let chatStateKeys: Int
    let mediaFiles: Int
}

struct QibanBackupMediaCoverage: Codable, Equatable, Sendable {
    let nativeStickers: Bool
    let indexedDbMediaStore: String
    let reservedPrefix: String
}

struct QibanBackupManifestEntry: Codable, Equatable, Sendable {
    let bytes: UInt64
    let sha256: String
    let compression: String
    let stateKey: String?

    init(bytes: UInt64, sha256: String, compression: String, stateKey: String? = nil) {
        self.bytes = bytes
        self.sha256 = sha256
        self.compression = compression
        self.stateKey = stateKey
    }
}

/// Frozen cross-platform `.qbackup` v2 manifest (`manifest.json`).
struct QibanBackupManifest: Codable, Equatable, Sendable {
    let format: String
    let backupVersion: Int
    let schemaVersion: Int
    let createdAt: String
    let platform: String
    let appVersion: String
    let chatStoreSource: String
    let excludedVaultKeys: [String]
    let excludedAuxiliaryKeys: [String]
    let counts: QibanBackupManifestCounts
    let mediaCoverage: QibanBackupMediaCoverage
    let entries: [String: QibanBackupManifestEntry]
}

struct QibanBackupExportResult: Equatable, Sendable {
    let fileURL: URL
    let fileBytes: UInt64
    let manifest: QibanBackupManifest
}

struct QibanBackupRestoreResult: Equatable, Sendable {
    let detectedFormat: QibanBackupDetectedFormat
    let backupVersion: Int
    let chatStoreRestored: Bool
    let restoredConversations: Int
    let restoredMessages: Int
    let restoredChatStateKeys: Int
    let restoredMediaFiles: Int
}

/// Shared constants, format sniffer, and single-source-of-truth 9-key Vault filter for `.qbackup`.
enum QibanBackupPolicy {
    static let zipFormatID = "qiban-qbackup-zip"
    static let backupVersion = 2
    static let schemaVersion = 3
    static let androidV1Schema = "qiban-mobile-backup/1"
    static let maxManifestBytes = 8 * 1024 * 1024
    static let maxJsonLineBytes = 16 * 1024 * 1024
    static let maxV1BackupBytes = LocalStore.backupByteLimit
    static let exportMessageBatchSize = 200

    static let coreRequiredEntries: [String] = [
        "archive-v1.json",
        "chat-store/meta.json",
        "chat-store/characters.jsonl",
        "chat-store/conversations.jsonl",
        "chat-store/messages.jsonl"
    ]

    static var qbackupUTType: UTType {
        UTType(filenameExtension: "qbackup") ?? .data
    }

    static var importableContentTypes: [UTType] {
        [.item]
    }

    static let didRestoreNotification = Notification.Name("QibanBackupDidRestore")

    static func defaultExportFilename(appVersion: String = currentAppVersion(), date: Date = Date()) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyyMMdd-HHmmss"
        let cleanVer = appVersion.isEmpty ? "local" : appVersion.replacingOccurrences(of: "/", with: "_")
        return "Qiban-\(cleanVer)-\(f.string(from: date)).qbackup"
    }

    static func currentAppVersion() -> String {
        Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "0.49.0"
    }

    /// Synchronous nonisolated probe so `async` backup stages can report main-thread status without Swift 6 warnings.
    static func currentIsMainThread() -> Bool {
        Thread.isMainThread
    }

    /// Reuses `ChatModuleVault.protectedKeys` (identical source of truth used by `CoreDiagnostics`).
    static var excludedVaultKeysSorted: [String] {
        ChatModuleVault.protectedKeys.sorted()
    }

    static var excludedAuxiliaryKeysSorted: [String] {
        [ChatMessageStoreMigrator.chatStoreKey, "fritia_qiban_native_archive"].sorted()
    }

    static func isExcludedVaultKey(_ key: String) -> Bool {
        ChatModuleVault.protectedKeys.contains(key)
    }

    /// v2 `chat-state/` excludes all 9 Vault keys, `exportExcludedKeys`, and redundant `fritia_next_chat_store`.
    static func isExcludedFromV2ChatState(_ key: String) -> Bool {
        ChatModuleVault.protectedKeys.contains(key)
            || ChatModuleVault.exportExcludedKeys.contains(key)
            || key == ChatMessageStoreMigrator.chatStoreKey
    }

    /// v1 `chatStorage` excludes all 9 Vault keys and `exportExcludedKeys` while retaining `fritia_next_chat_store`
    /// so `ChatMessageStoreMigrator.migrateAsync(force: true)` can import it cleanly.
    static func isExcludedFromV1ChatStorage(_ key: String) -> Bool {
        ChatModuleVault.protectedKeys.contains(key)
            || ChatModuleVault.exportExcludedKeys.contains(key)
    }

    /// Magic-byte format sniffer: `PK\x03\x04` -> `.v2Zip`; optional UTF-8 BOM/whitespace + `{` -> `.v1Json`.
    static func detectFormat(at fileURL: URL) throws -> QibanBackupDetectedFormat {
        let handle = try FileHandle(forReadingFrom: fileURL)
        defer { try? handle.close() }
        let prefix = try handle.read(upToCount: 64) ?? Data()
        guard !prefix.isEmpty else {
            throw QibanBackupError.unsupportedFormat("备份文件为空。")
        }
        let bytes = Array(prefix)
        if bytes.count >= 4, bytes[0] == 0x50, bytes[1] == 0x4B, bytes[2] == 0x03, bytes[3] == 0x04 {
            return .v2Zip
        }
        var index = 0
        if bytes.count >= 3, bytes[0] == 0xEF, bytes[1] == 0xBB, bytes[2] == 0xBF {
            index = 3
        }
        while index < bytes.count {
            let b = bytes[index]
            if b == 0x20 || b == 0x09 || b == 0x0A || b == 0x0D {
                index += 1
                continue
            }
            if b == 0x7B { // '{'
                return .v1Json
            }
            break
        }
        throw QibanBackupError.unsupportedFormat("无法识别备份文件头（仅支持 .qbackup v2 ZIP 或 v1 JSON）。")
    }
}

/// Constant-memory 64 KiB line reader for JSONL streaming import.
enum QibanBackupLineReader {
    static func forEachLine(
        in fileURL: URL,
        chunkSize: Int = StreamingZipLimits.defaultChunkSize,
        maxLineBytes: Int = QibanBackupPolicy.maxJsonLineBytes,
        body: (Int, Data) throws -> Void
    ) throws {
        let handle = try FileHandle(forReadingFrom: fileURL)
        defer { try? handle.close() }
        var carry = Data()
        var lineIndex = 0

        func emitLine(_ raw: Data) throws {
            var line = raw
            if line.last == 0x0D {
                line.removeLast()
            }
            guard !line.isEmpty else { return }
            try body(lineIndex, line)
            lineIndex += 1
        }

        while true {
            let chunk: Data? = try autoreleasepool {
                try handle.read(upToCount: max(4_096, chunkSize))
            }
            guard let chunk, !chunk.isEmpty else { break }
            var searchStart = chunk.startIndex
            while searchStart < chunk.endIndex {
                if let nl = chunk[searchStart..<chunk.endIndex].firstIndex(of: 0x0A) {
                    let pieceLen = chunk.distance(from: searchStart, to: nl)
                    guard carry.count + pieceLen <= maxLineBytes else {
                        throw QibanBackupError.invalidArchive("JSONL 单行超过 \(maxLineBytes) 字节上限。")
                    }
                    carry.append(chunk[searchStart..<nl])
                    try emitLine(carry)
                    carry.removeAll(keepingCapacity: true)
                    searchStart = chunk.index(after: nl)
                } else {
                    let tailLen = chunk.distance(from: searchStart, to: chunk.endIndex)
                    guard carry.count + tailLen <= maxLineBytes else {
                        throw QibanBackupError.invalidArchive("JSONL 单行超过 \(maxLineBytes) 字节上限。")
                    }
                    carry.append(chunk[searchStart..<chunk.endIndex])
                    break
                }
            }
        }
        if !carry.isEmpty {
            try emitLine(carry)
        }
    }
}

/// Sendable wrapper for moving a validated `LocalArchive` across actor isolation boundaries.
struct QibanBackupArchiveBox: @unchecked Sendable {
    let archive: LocalArchive
}

/// Injectable storage endpoints for backup export & restore (production defaults or isolated test sandboxes).
struct QibanBackupEnvironment: Sendable {
    let chatLibrary: ChatModuleLibrary
    let chatStore: ChatMessageStore
    let stickerLibrary: CharacterStickerLibrary
    let memoryIndex: UnifiedMemoryIndex?
    let assistantMemoryStore: AssistantMemoryStore?
    let assistantTaskStore: AssistantTaskStore?
    let cardGameLibrary: CardGameLibrary?
    let appVersion: String

    init(
        chatLibrary: ChatModuleLibrary = ChatModuleLibrary(),
        chatStore: ChatMessageStore = .shared,
        stickerLibrary: CharacterStickerLibrary = CharacterStickerLibrary(),
        memoryIndex: UnifiedMemoryIndex? = .shared,
        assistantMemoryStore: AssistantMemoryStore? = nil,
        assistantTaskStore: AssistantTaskStore? = nil,
        cardGameLibrary: CardGameLibrary? = nil,
        appVersion: String = QibanBackupPolicy.currentAppVersion()
    ) {
        self.chatLibrary = chatLibrary
        self.chatStore = chatStore
        self.stickerLibrary = stickerLibrary
        self.memoryIndex = memoryIndex
        self.assistantMemoryStore = assistantMemoryStore
        self.assistantTaskStore = assistantTaskStore
        self.cardGameLibrary = cardGameLibrary
        self.appVersion = appVersion
    }
}
