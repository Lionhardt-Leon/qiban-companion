import Foundation

private struct SendableArchiveBox: @unchecked Sendable {
    let value: LocalArchive
}

/// Off-main-thread scanner and snapshot builder for `chatBootstrap` and sticker manifests.
/// Replaces per-item `FileManager.fileExists` loops with single-pass `contentsOfDirectory`
/// `Set<String>` lookups so bootstrap never triggers a main-thread `stat()` storm.
enum ChatBootstrapScanner {
    /// Filters sticker items using a single directory enumeration instead of calling
    /// `FileManager.fileExists(atPath:)` once per item.
    static func filterExistingStickerItems(
        _ items: [CharacterStickerItem],
        in directory: URL,
        fileManager: FileManager = .default
    ) -> [CharacterStickerItem] {
        guard !items.isEmpty else { return [] }
        guard let names = try? fileManager.contentsOfDirectory(atPath: directory.path) else {
            return []
        }
        let existingFiles = Set(names)
        return items.filter { item in
            CharacterStickerLibrary.safeFileName(item.file) && existingFiles.contains(item.file)
        }
    }

    /// Scans all character sticker folders in a single root pass + one pass per existing folder.
    /// Cards without a sticker directory skip `manifest.json` reads completely.
    static func scanStickerSnapshots(
        cardIDs: [UUID],
        stickerLibrary: CharacterStickerLibrary,
        fileManager: FileManager = .default
    ) -> [UUID: [String: Any]] {
        let rootFolders = Set((try? fileManager.contentsOfDirectory(atPath: stickerLibrary.directory.path)) ?? [])
        var snapshots: [UUID: [String: Any]] = [:]
        snapshots.reserveCapacity(cardIDs.count)

        for cardID in cardIDs {
            let folderName = cardID.uuidString
            guard rootFolders.contains(folderName) else {
                snapshots[cardID] = ["enabled": true, "items": [[String: Any]]()]
                continue
            }
            let pack = loadStickerPackSinglePass(
                for: cardID,
                stickerLibrary: stickerLibrary,
                fileManager: fileManager
            )
            snapshots[cardID] = formatStickerWebSnapshot(pack: pack, cardID: cardID)
        }
        return snapshots
    }

    static func loadStickerPackSinglePass(
        for cardID: UUID,
        stickerLibrary: CharacterStickerLibrary,
        fileManager: FileManager = .default
    ) -> CharacterStickerPack {
        let dir = stickerLibrary.folder(for: cardID)
        let manifestURL = dir.appendingPathComponent("manifest.json")
        guard let data = try? Data(contentsOf: manifestURL),
              var pack = try? JSONDecoder().decode(CharacterStickerPack.self, from: data) else {
            return CharacterStickerPack()
        }
        pack.items = filterExistingStickerItems(pack.items, in: dir, fileManager: fileManager)
        return pack
    }

    static func formatStickerWebSnapshot(
        pack: CharacterStickerPack,
        cardID: UUID
    ) -> [String: Any] {
        let items: [[String: Any]] = pack.items.map { item in
            [
                "id": item.id,
                "label": item.label,
                "name": item.originalName,
                "mime": item.mime,
                "size": item.size,
                "tags": item.tags,
                "details": item.details,
                "background": item.background,
                "usage": item.usage,
                "analyzed": item.analyzed,
                "url": "qiban-stickers/\(cardID.uuidString)/\(item.file)"
            ]
        }
        return ["enabled": pack.enabled, "items": items]
    }

    static func buildContactSnapshot(
        card: PersonaCard,
        archive: LocalArchive,
        stickers: [String: Any]
    ) -> [String: Any] {
        var settings = archive.settings
        guard var library = settings.personas else {
            return [:]
        }
        library.defaultCardID = card.id
        library.modelBindings["native"] = card.id
        // The communications module adds examples and scenario as separate prompt sections.
        if let index = library.cards.firstIndex(where: { $0.id == card.id }) {
            library.cards[index].examples = ""
            library.cards[index].scenario = ""
        }
        settings.personas = library
        let rendered = (try? PersonaPrompt.character(settings: settings, context: CompanionContext()))
            ?? card.description
        let session = chatSession(card.id, archive: archive)
        let sessions = (archive.conversationSessions ?? [])
            .filter { $0.personaKey == card.id.uuidString }
            .map { meta -> [String: Any] in
                let contents = archive.sessionContents(meta.id)
                let latestDate = max(meta.updatedAt, contents.messages.last?.createdAt ?? meta.updatedAt)
                return [
                    "id": meta.id,
                    "title": meta.title,
                    "createdAt": meta.createdAt.timeIntervalSince1970 * 1000,
                    "updatedAt": latestDate.timeIntervalSince1970 * 1000,
                    "active": archive.activeSessionIDs?[card.id.uuidString] == meta.id,
                    "externalID": meta.externalID as Any? ?? NSNull(),
                    "memories": contents.memories
                ]
            }
        return [
            "id": archive.chatContactOrigins?[card.id.uuidString] ?? "qiban_" + card.id.uuidString,
            "qibanId": card.id.uuidString,
            "name": card.name,
            "description": card.title,
            "prompt": rendered,
            "examples": card.examples,
            "scenario": card.scenario,
            "source": "qiban",
            "tags": ["App人设"],
            "stickers": stickers,
            "memories": session.memories,
            "resetToken": archive.chatResetTokens?[card.id.uuidString] ?? "0",
            "sessions": sessions
        ]
    }

    static func buildContactSnapshots(
        archive: LocalArchive,
        stickerLibrary: CharacterStickerLibrary,
        fileManager: FileManager = .default
    ) -> [[String: Any]] {
        guard let library = archive.settings.personas else { return [] }
        let stickerSnapshots = scanStickerSnapshots(
            cardIDs: library.cards.map(\.id),
            stickerLibrary: stickerLibrary,
            fileManager: fileManager
        )
        return library.cards.map { card in
            let stickers = stickerSnapshots[card.id] ?? ["enabled": true, "items": [[String: Any]]()]
            return buildContactSnapshot(card: card, archive: archive, stickers: stickers)
        }
    }

    static func buildBootstrapPayloadAsync(
        archive: LocalArchive,
        currentCardID: UUID?,
        stickerLibrary: CharacterStickerLibrary,
        onBackgroundWork: (@Sendable () -> Void)? = nil,
        assemble: @escaping @Sendable (LocalArchive, UUID?, [[String: Any]]) -> [String: Any]
    ) async -> SendableJSONObject {
        let archiveBox = SendableArchiveBox(value: archive)
        return await Task.detached(priority: .userInitiated) {
            onBackgroundWork?()
            let snapshot = archiveBox.value
            let contacts = buildContactSnapshots(archive: snapshot, stickerLibrary: stickerLibrary)
            return SendableJSONObject(value: assemble(snapshot, currentCardID, contacts))
        }.value
    }

    private static func chatSession(_ id: UUID, archive: LocalArchive) -> PersonaConversation {
        if archive.personaSessionKey == id.uuidString {
            return PersonaConversation(
                messages: archive.messages,
                memories: archive.memories,
                diary: archive.diary
            )
        }
        return archive.personaConversations?[id.uuidString] ?? PersonaConversation()
    }
}
