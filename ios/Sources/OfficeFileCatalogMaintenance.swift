import Foundation

/// Corrupt-manifest quarantine, per-entry tolerant decoding, orphan cleanup,
/// and APFS-safe rename helpers for `OfficeFileCatalogStore`.
enum OfficeFileCatalogMaintenance {
    static func deleteOrphanFiles(rootDirectory: URL, manifestFileName: String) {
        let fm = FileManager.default
        guard let entries = try? fm.contentsOfDirectory(
            at: rootDirectory,
            includingPropertiesForKeys: [.isRegularFileKey],
            options: []
        ) else {
            return
        }
        for url in entries {
            guard url.lastPathComponent != manifestFileName else { continue }
            let isFile = (try? url.resourceValues(forKeys: [.isRegularFileKey]).isRegularFile) ?? false
            if isFile {
                try? fm.removeItem(at: url)
            }
        }
    }

    static func quarantineCorruptManifest(
        rootDirectory: URL,
        manifestURL: URL,
        manifestFileName: String,
        nowMs: Int64
    ) {
        let fm = FileManager.default
        guard fm.fileExists(atPath: manifestURL.path) else { return }
        let backupURL = rootDirectory.appendingPathComponent("\(manifestFileName).corrupt-\(nowMs)")
        try? fm.removeItem(at: backupURL)
        do {
            try fm.moveItem(at: manifestURL, to: backupURL)
            markExcludedFromBackup(backupURL)
        } catch {
            // Keep the original manifest intact if quarantine move fails.
        }
    }

    static func parseEntry(_ dict: [String: Any]) -> OfficeFileCatalogPolicy.Entry? {
        guard let rawId = dict["id"] as? String,
              let rawName = dict["fileName"] as? String,
              let rawExt = dict["ext"] as? String else {
            return nil
        }
        let id = rawId.trimmingCharacters(in: .whitespacesAndNewlines)
        let fileName = rawName.trimmingCharacters(in: .whitespacesAndNewlines)
        let ext = rawExt.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !id.isEmpty,
              !fileName.isEmpty,
              fileName.count <= 140,
              fileName != ".",
              !fileName.contains("/"),
              !fileName.contains("\\"),
              !fileName.contains(".."),
              OfficeFileCatalogPolicy.allowedExtensions.contains(ext) else {
            return nil
        }
        for scalar in fileName.unicodeScalars {
            if scalar.value < 0x20 || scalar.value == 0x7F {
                return nil
            }
        }
        let rawMime = (dict["mimeType"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        let sizeBytes = max(Int64(0), parseInt64(dict["sizeBytes"]))
        let createdAt = max(Int64(0), parseInt64(dict["createdAt"]))
        return OfficeFileCatalogPolicy.Entry(
            id: id,
            fileName: fileName,
            ext: ext,
            category: OfficeFileCatalogPolicy.category(forExt: ext),
            mimeType: rawMime.isEmpty ? OfficeFileCatalogPolicy.mimeType(forExt: ext) : rawMime,
            sizeBytes: sizeBytes,
            createdAt: createdAt,
            conversationId: (dict["conversationId"] as? String) ?? "",
            conversationTitle: (dict["conversationTitle"] as? String) ?? "",
            messageId: (dict["messageId"] as? String) ?? "",
            source: OfficeFileCatalogPolicy.normalizeSource((dict["source"] as? String) ?? "docgen"),
            summary: (dict["summary"] as? String) ?? ""
        )
    }

    static func decodeManifest(data: Data) -> (items: [OfficeFileCatalogPolicy.Entry], skippedInvalid: Bool)? {
        guard let json = try? JSONSerialization.jsonObject(with: data),
              let root = json as? [String: Any] else {
            return nil
        }
        guard let rawItems = root["items"] else {
            return ([], false)
        }
        guard let array = rawItems as? [Any] else {
            return nil
        }
        var kept: [OfficeFileCatalogPolicy.Entry] = []
        var skippedInvalid = false
        for element in array {
            guard let dict = element as? [String: Any], let entry = parseEntry(dict) else {
                skippedInvalid = true
                continue
            }
            kept.append(entry)
        }
        return (kept, skippedInvalid)
    }

    static func loadAndHeal(
        rootDirectory: URL,
        manifestFileName: String,
        nowMs: Int64,
        resolveChild: (String) throws -> URL,
        writeManifest: ([OfficeFileCatalogPolicy.Entry]) throws -> Void
    ) -> (items: [OfficeFileCatalogPolicy.Entry], healed: Bool) {
        let fm = FileManager.default
        let manifestURL = rootDirectory.appendingPathComponent(manifestFileName)
        guard fm.fileExists(atPath: manifestURL.path) else {
            return ([], false)
        }
        guard let data = try? Data(contentsOf: manifestURL),
              let decoded = decodeManifest(data: data) else {
            quarantineCorruptManifest(
                rootDirectory: rootDirectory,
                manifestURL: manifestURL,
                manifestFileName: manifestFileName,
                nowMs: nowMs
            )
            return ([], false)
        }
        var kept: [OfficeFileCatalogPolicy.Entry] = []
        var healed = decoded.skippedInvalid
        for item in decoded.items {
            guard let url = try? resolveChild(item.fileName), fm.fileExists(atPath: url.path) else {
                healed = true
                continue
            }
            kept.append(item)
        }
        kept.sort { $0.createdAt > $1.createdAt }
        if healed {
            try? writeManifest(kept)
        }
        return (kept, healed)
    }

    static func moveFileSafe(
        srcURL: URL,
        dstURL: URL,
        sameFileCaseInsensitive: Bool,
        resolveChild: (String) throws -> URL
    ) throws {
        let fm = FileManager.default
        if sameFileCaseInsensitive {
            let tmpURL = try resolveChild(".rename-\(UUID().uuidString.lowercased()).tmp")
            try fm.moveItem(at: srcURL, to: tmpURL)
            do {
                try fm.moveItem(at: tmpURL, to: dstURL)
            } catch {
                try? fm.moveItem(at: tmpURL, to: srcURL)
                throw error
            }
            return
        }
        try fm.moveItem(at: srcURL, to: dstURL)
    }

    static func renameEntry(
        rootDirectory: URL,
        manifestFileName: String,
        items: inout [OfficeFileCatalogPolicy.Entry],
        rawId: String,
        rawName: String,
        resolveChild: (String) throws -> URL,
        writeManifest: ([OfficeFileCatalogPolicy.Entry]) throws -> Void
    ) throws -> OfficeFileCatalogPolicy.Entry {
        let id = rawId.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !id.isEmpty else {
            throw CompanionError.message("缺少办公文件 ID。")
        }
        guard let idx = items.firstIndex(where: { $0.id == id }) else {
            throw CompanionError.message("未找到对应的办公文件。")
        }
        let existing = items[idx]
        let trimmed = rawName.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else {
            throw CompanionError.message("文件名无效或超过长度限制。")
        }
        let candidate = trimmed.contains(".") ? trimmed : "\(trimmed).\(existing.ext)"
        let validated = try OfficeFileCatalogPolicy.validateFileName(candidate)
        guard validated.ext == existing.ext else {
            throw CompanionError.message("重命名不可修改文件扩展名（当前为 .\(existing.ext)）。")
        }
        if validated.fileName == existing.fileName {
            return existing
        }
        let targetLower = validated.fileName.lowercased()
        let caseOnlyRename = existing.fileName.lowercased() == targetLower
        if targetLower == manifestFileName.lowercased()
            || items.contains(where: { $0.id != existing.id && $0.fileName.lowercased() == targetLower }) {
            throw CompanionError.message("同名文件已存在，请换一个名称。")
        }
        let fm = FileManager.default
        let srcURL = try resolveChild(existing.fileName)
        let dstURL = try resolveChild(validated.fileName)
        guard fm.fileExists(atPath: srcURL.path) else {
            throw CompanionError.message("磁盘上的办公文件已不存在。")
        }
        if !caseOnlyRename {
            if fm.fileExists(atPath: dstURL.path) {
                throw CompanionError.message("同名文件已存在，请换一个名称。")
            }
            if let disk = try? fm.contentsOfDirectory(atPath: rootDirectory.path),
               disk.contains(where: { $0.lowercased() == targetLower }) {
                throw CompanionError.message("同名文件已存在，请换一个名称。")
            }
        }
        try moveFileSafe(
            srcURL: srcURL,
            dstURL: dstURL,
            sameFileCaseInsensitive: caseOnlyRename,
            resolveChild: resolveChild
        )
        let updated = OfficeFileCatalogPolicy.Entry(
            id: existing.id,
            fileName: validated.fileName,
            ext: existing.ext,
            category: existing.category,
            mimeType: existing.mimeType,
            sizeBytes: existing.sizeBytes,
            createdAt: existing.createdAt,
            conversationId: existing.conversationId,
            conversationTitle: existing.conversationTitle,
            messageId: existing.messageId,
            source: existing.source,
            summary: existing.summary
        )
        items[idx] = updated
        do {
            try writeManifest(items)
        } catch {
            items[idx] = existing
            try? moveFileSafe(
                srcURL: dstURL,
                dstURL: srcURL,
                sameFileCaseInsensitive: caseOnlyRename,
                resolveChild: resolveChild
            )
            throw error
        }
        markExcludedFromBackup(dstURL)
        return updated
    }

    static func markExcludedFromBackup(_ url: URL) {
        var mutable = url
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try? mutable.setResourceValues(values)
    }

    private static func parseInt64(_ raw: Any?) -> Int64 {
        if let num = raw as? NSNumber {
            let val = num.doubleValue
            return val.isFinite ? Int64(val) : 0
        }
        if let str = raw as? String, let parsed = Int64(str.trimmingCharacters(in: .whitespacesAndNewlines)) {
            return parsed
        }
        return 0
    }
}
