import Foundation

/// Manifest structure validator and verified streaming extractor for `.qbackup` v2 archives.
enum QibanBackupV2Verifier {
    static func decodeAndValidateManifest(reader: StreamingZipReader) throws -> QibanBackupManifest {
        guard let manifestEntry = reader.entry(named: "manifest.json") else {
            throw QibanBackupError.invalidManifest("缺少 manifest.json。")
        }
        let (manifestData, _) = try reader.readEntryData(
            manifestEntry,
            maxBytes: QibanBackupPolicy.maxManifestBytes
        )
        let manifest: QibanBackupManifest
        do {
            manifest = try JSONDecoder().decode(QibanBackupManifest.self, from: manifestData)
        } catch {
            throw QibanBackupError.invalidManifest("manifest.json 解析失败：\(error.localizedDescription)")
        }
        guard manifest.format == QibanBackupPolicy.zipFormatID else {
            throw QibanBackupError.invalidManifest("不兼容的备份格式标识：\(manifest.format)")
        }
        guard manifest.backupVersion == QibanBackupPolicy.backupVersion else {
            throw QibanBackupError.invalidManifest("不支持的备份版本：\(manifest.backupVersion)")
        }
        guard [1, 2, 3].contains(manifest.schemaVersion) else {
            throw QibanBackupError.invalidManifest("不支持的存档架构版本：\(manifest.schemaVersion)")
        }
        for required in QibanBackupPolicy.coreRequiredEntries {
            guard manifest.entries[required] != nil, reader.entry(named: required) != nil else {
                throw QibanBackupError.invalidManifest("缺少必要核心条目：\(required)")
            }
        }
        let allowedPrefixes = ["chat-store/", "chat-state/", "media/"]
        for entry in reader.entries where entry.name != "manifest.json" {
            let allowed = entry.name == "archive-v1.json"
                || entry.name == "game-state.json"
                || entry.name == AssistantBackupCodec.entryName
                || allowedPrefixes.contains(where: { entry.name.hasPrefix($0) })
            guard allowed else {
                throw QibanBackupError.invalidManifest("包含未授权条目路径：\(entry.name)")
            }
            let lowerEntry = entry.name.lowercased()
            guard !lowerEntry.contains("memory.sqlite3"),
                  !lowerEntry.contains("kb-index.sqlite3") else {
                throw QibanBackupError.invalidManifest("禁止携带衍生记忆索引数据库：\(entry.name)")
            }
            guard manifest.entries[entry.name] != nil else {
                throw QibanBackupError.invalidManifest("ZIP 中存在未在 manifest 登记的条目：\(entry.name)")
            }
        }
        for name in manifest.entries.keys {
            guard reader.entry(named: name) != nil else {
                throw QibanBackupError.invalidManifest("manifest 登记的条目在 ZIP 中缺失：\(name)")
            }
        }
        return manifest
    }

    static func extractVerified(
        entryName: String,
        reader: StreamingZipReader,
        manifest: QibanBackupManifest,
        to destination: URL
    ) throws {
        guard let entry = reader.entry(named: entryName),
              let spec = manifest.entries[entryName] else {
            throw QibanBackupError.invalidManifest("缺少条目 \(entryName)")
        }
        let summary = try reader.extractEntry(entry, to: destination)
        guard summary.bytesRead == spec.bytes else {
            throw QibanBackupError.integrityMismatch(
                entry: entryName,
                detail: "字节长度不匹配（预期 \(spec.bytes)，实际 \(summary.bytesRead)）"
            )
        }
        guard summary.sha256.lowercased() == spec.sha256.lowercased() else {
            throw QibanBackupError.integrityMismatch(entry: entryName, detail: "SHA-256 摘要不匹配")
        }
    }
}
