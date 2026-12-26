import Foundation

/// Legacy `fritia_next_chat_store` fallback serializer and native `CharacterStickerLibrary` media
/// packer for `QibanBackupExporter`. Guarantees identical `.qbackup` v2 structure even on devices
/// that have not yet created `chat-store.sqlite3`.
enum QibanBackupExportSections {
    struct ChatStoreExportCounts: Sendable {
        let source: String
        let characters: Int
        let conversations: Int
        let conversationBuckets: Int
        let messages: Int
    }

    static func writeLegacyFallbackChatStore(
        rawJSON: String,
        writer: StreamingZipWriter,
        record: (StreamingZipWrittenEntry) -> Void
    ) throws -> ChatStoreExportCounts {
        let root = try ChatMessageStoreMigrator.parseSourceRoot(Data(rawJSON.utf8))
        let storeVer = ChatMessageStoreCodec.extractInt(root["version"]) ?? 1
        let activeId = root["activeConversationId"] as? String ?? ""
        let storeUpdatedAt = ChatMessageStoreCodec.extractInt64(root["updatedAt"]) ?? 0
        var extraRoot: [String: Any] = [:]
        for (k, v) in root where !ChatMessageStoreCodec.rootKnownKeys.contains(k) {
            extraRoot[k] = v
        }
        let extraRootJSON = try ChatMessageStoreCodec.encodeJSONObject(extraRoot)

        let rawChars = (root["characters"] as? [Any] ?? []).compactMap { $0 as? [String: Any] }
        var charOrder: [String] = []
        var seenChars = Set<String>()
        try writer.beginEntry(name: "chat-store/characters.jsonl", method: .deflate)
        for (idx, ch) in rawChars.enumerated() {
            let rawId = (ch["id"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            var keyId = rawId.isEmpty ? "__idx_\(idx)" : rawId
            if !seenChars.insert(keyId).inserted {
                keyId = "\(keyId)#dup\(idx)"
                seenChars.insert(keyId)
            }
            charOrder.append(keyId)
            var line = try JSONSerialization.data(withJSONObject: ch, options: [.sortedKeys])
            line.append(0x0A)
            try writer.appendChunk(line)
        }
        record(try writer.endEntry())

        let metaObj: [String: Any] = [
            "schema_version": ChatMessageStore.schemaVersion,
            "store_version": storeVer,
            "active_conversation_id": activeId,
            "store_updated_at": storeUpdatedAt,
            "extra_root_json": extraRootJSON,
            "character_order": charOrder
        ]
        let metaData = try JSONSerialization.data(withJSONObject: metaObj, options: [.sortedKeys])
        record(try writer.writeEntry(name: "chat-store/meta.json", method: .deflate, data: metaData))

        let rawMessagesMap = (root["messages"] as? [String: Any] ?? [:]).compactMapValues { $0 as? [Any] }
        let rawConvs = (root["conversations"] as? [Any] ?? []).compactMap { $0 as? [String: Any] }
        var listedIds = Set<String>()
        var listedCount = 0
        var bucketCount = 0
        try writer.beginEntry(name: "chat-store/conversations.jsonl", method: .deflate)
        for (idx, conv) in rawConvs.enumerated() {
            let cid = (conv["id"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            guard !cid.isEmpty, cid.count <= 120 else { continue }
            listedIds.insert(cid)
            listedCount += 1
            bucketCount += 1
            let row = ChatStoreBackupConversationRow(
                convId: cid,
                inList: true,
                hasMessagesBucket: rawMessagesMap[cid] != nil,
                sortOrder: idx,
                metaJSON: try ChatMessageStoreCodec.encodeJSONObject(conv)
            )
            try writer.appendChunk(try row.toJSONLineData())
        }
        let nowMs = Int64(Date().timeIntervalSince1970 * 1000.0)
        for (offset, orphanId) in rawMessagesMap.keys.filter({ !listedIds.contains($0) }).sorted().enumerated() {
            bucketCount += 1
            let stub: [String: Any] = [
                "id": orphanId, "type": "private", "mode": "companion",
                "title": "", "createdAt": nowMs, "updatedAt": nowMs
            ]
            let row = ChatStoreBackupConversationRow(
                convId: orphanId,
                inList: false,
                hasMessagesBucket: true,
                sortOrder: listedCount + offset,
                metaJSON: try ChatMessageStoreCodec.encodeJSONObject(stub)
            )
            try writer.appendChunk(try row.toJSONLineData())
        }
        record(try writer.endEntry())

        var totalMessages = 0
        try writer.beginEntry(name: "chat-store/messages.jsonl", method: .deflate)
        for cid in rawMessagesMap.keys.sorted() {
            let list = rawMessagesMap[cid] ?? []
            var seenMsgIds = Set<String>()
            for (idx, elem) in list.enumerated() {
                guard let msg = elem as? [String: Any] else { continue }
                let seq = Int64(idx + 1)
                let rawId = (msg["id"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                var dbMsgId = rawId.isEmpty ? "legacy_seq_\(seq)" : rawId
                if !seenMsgIds.insert(dbMsgId).inserted {
                    dbMsgId = "\(dbMsgId)#dup\(seq)"
                    seenMsgIds.insert(dbMsgId)
                }
                let role = (msg["role"] as? String).flatMap { $0.isEmpty ? nil : String($0.prefix(32)) } ?? "user"
                let createdAt = ChatMessageStoreCodec.extractInt64(msg["createdAt"]) ?? 0
                let row = ChatStoreBackupMessageRow(
                    convId: cid,
                    msgId: dbMsgId,
                    seq: seq,
                    role: role,
                    createdAt: createdAt,
                    payloadJSON: try ChatMessageStoreCodec.encodeJSONObject(msg)
                )
                try writer.appendChunk(try row.toJSONLineData())
                totalMessages += 1
            }
        }
        record(try writer.endEntry())

        return ChatStoreExportCounts(
            source: "legacy_json_fallback",
            characters: charOrder.count,
            conversations: listedCount,
            conversationBuckets: bucketCount,
            messages: totalMessages
        )
    }

    static func writeStickerMediaEntries(
        writer: StreamingZipWriter,
        stickerLibrary: CharacterStickerLibrary,
        record: (StreamingZipWrittenEntry) -> Void
    ) throws -> Int {
        let fm = FileManager.default
        let root = stickerLibrary.directory
        guard let cardDirs = try? fm.contentsOfDirectory(
            at: root,
            includingPropertiesForKeys: [.isDirectoryKey],
            options: [.skipsHiddenFiles]
        ) else {
            return 0
        }
        var count = 0
        for dirURL in cardDirs.sorted(by: { $0.lastPathComponent < $1.lastPathComponent }) {
            let isDir = (try? dirURL.resourceValues(forKeys: [.isDirectoryKey]).isDirectory) ?? false
            let cardDirName = dirURL.lastPathComponent
            guard isDir, StreamingZipPathValidator.isSafeEntryPath("media/stickers/\(cardDirName)/manifest.json") else {
                continue
            }
            guard let files = try? fm.contentsOfDirectory(
                at: dirURL,
                includingPropertiesForKeys: [.isRegularFileKey, .fileSizeKey],
                options: [.skipsHiddenFiles]
            ) else { continue }
            for fileURL in files.sorted(by: { $0.lastPathComponent < $1.lastPathComponent }) {
                let vals = try? fileURL.resourceValues(forKeys: [.isRegularFileKey, .fileSizeKey])
                guard vals?.isRegularFile == true else { continue }
                let fileName = fileURL.lastPathComponent
                let ext = fileURL.pathExtension.lowercased()
                let isManifest = fileName == "manifest.json"
                let isImage = CharacterStickerLibrary.imageMimes[ext] != nil
                guard isManifest || isImage else { continue }
                let entryPath = "media/stickers/\(cardDirName)/\(fileName)"
                guard StreamingZipPathValidator.isSafeEntryPath(entryPath) else { continue }
                // Pre-compressed sticker images use STORE (0) for zero re-compression CPU waste.
                let method: StreamingZipCompressionMethod = isImage ? .store : .deflate
                let written = try writer.writeEntry(name: entryPath, method: method, fromFileURL: fileURL)
                record(written)
                count += 1
            }
        }
        return count
    }
}
