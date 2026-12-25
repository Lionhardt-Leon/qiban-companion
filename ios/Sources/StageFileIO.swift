import Foundation

struct SendableJSONObject: @unchecked Sendable {
    let value: [String: Any]
}

struct SnowbreakLibrarySnapshot: Sendable, Equatable {
    let savedCharacters: [String]
    let hasCurrent: Bool
    let hasUniversalMotions: Bool
}

struct SnowbreakReadyPayload: Sendable {
    let variantIDs: [String]
    let variantLabels: [String: String]
    let companionMode: String
    let companionOutfit: String
    let sampleLabels: [String: String]
    let universalLabels: [String: String]
    let actions: [String]
    let bodyActions: [String]

    private static let allowedStandardVariants: Set<String> = [
        "standing_normal", "standing_nude", "standing_underwear", "standing_lv2",
        "interaction_normal", "interaction_nude", "interaction_underwear", "interaction_lv2"
    ]

    private static let legacySamples: [String] = [
        "head", "left", "right", "home_login", "home_invite", "home_shy",
        "home_check", "home_kiss", "home_jealous", "home_marry", "home_sigh",
        "home_stage", "home_stand", "show_02", "show_03", "show_04", "show_05",
        "sequence", "idle_01", "idle_02"
    ]

    private static let legacyLearned: [String] = [
        "yuki_hello", "yuki_Yes", "yuki_No", "yuki_Peace_hand",
        "yuki_dance_90bpm", "yuki_dance_120bpm", "yuki_f_vibe_dance_60_bpm_002"
    ]

    static func parse(body: [String: Any], identity: String) -> SnowbreakReadyPayload {
        let variants = body["variants"] as? [[String: String]] ?? []
        var vIDs: [String] = []
        var vLabels: [String: String] = [:]
        for variant in variants {
            guard let id = variant["id"] else { continue }
            let valid = identity == "HeimdallQ"
                ? id.range(of: "^standing_[a-z0-9_]{1,32}$", options: .regularExpression) != nil
                : allowedStandardVariants.contains(id)
            guard valid else { continue }
            vIDs.append(id)
            if let label = variant["label"], !label.isEmpty {
                vLabels[id] = label
            }
        }

        let companionMode: String
        let companionOutfit: String
        if let selected = body["selection"] as? [String: String] {
            companionMode = selected["mode"] ?? "standing"
            companionOutfit = selected["outfit"] ?? "normal"
        } else {
            companionMode = (body["stance"] as? String == "standing") ? "standing" : "interaction"
            companionOutfit = "normal"
        }

        let samples = body["samples"] as? [String] ?? []
        let rawLabels = body["sampleLabels"] as? [String: String] ?? [:]
        var sampleLabels: [String: String] = [:]
        for (key, value) in rawLabels {
            sampleLabels["snowbreak_" + key] = value
        }

        let rawUniversal = body["learnedLabels"] as? [String: String] ?? [:]
        var universalLabels: [String: String] = [:]
        for (key, value) in rawUniversal where key.hasPrefix("mmd_") || key.hasPrefix("ar_") {
            universalLabels["universal_" + key] = value
        }

        var actions: [String]
        if identity == "Enya" || identity == "Fenny" {
            actions = legacySamples.filter { samples.contains($0) }.map { "snowbreak_" + $0 }
            if identity == "Fenny" {
                actions += DialogueMotion.fennyScenes.map(\.id).filter {
                    samples.contains(String($0.dropFirst("snowbreak_".count)))
                }
            }
        } else {
            actions = samples.filter {
                !$0.contains("_reaction_")
                    && $0.range(of: "^[a-zA-Z0-9_-]{1,64}$", options: .regularExpression) != nil
            }.map { "snowbreak_" + $0 }
        }

        let learned = body["learned"] as? [String] ?? []
        let isStanding = (body["stance"] as? String == "standing")
        actions += legacyLearned.filter {
            learned.contains($0) && (!$0.contains("dance") || isStanding)
        }.map { "enya_" + $0 }
        for clip in learned where (clip.hasPrefix("mmd_") || clip.hasPrefix("ar_")) && !samples.contains(clip) {
            actions.append("universal_" + clip)
        }

        let bodyActions = (body["bodyActions"] as? [String] ?? []).filter {
            BodyCommand(rawValue: $0) != nil || BodyGesture.ids.contains($0)
        }

        return SnowbreakReadyPayload(
            variantIDs: vIDs,
            variantLabels: vLabels,
            companionMode: companionMode,
            companionOutfit: companionOutfit,
            sampleLabels: sampleLabels,
            universalLabels: universalLabels,
            actions: actions,
            bodyActions: bodyActions
        )
    }
}

/// Off-main-thread file I/O coordinator for 3D Snowbreak packages and 2D Portrait catalogs.
/// Every disk copy, coordinated read, package commit, cleanup, and directory scan executes
/// outside `@MainActor` with cooperative cancellation and orphan temp-file cleanup.
enum StageFileIO {
    static func snapshotSync(library: SnowbreakLibrary) -> SnowbreakLibrarySnapshot {
        let names = Set((try? FileManager.default.contentsOfDirectory(atPath: library.directory.path)) ?? [])
        let saved = SnowbreakLibrary.supportedCharacters.filter { names.contains("\($0).snowbreak") }
        return SnowbreakLibrarySnapshot(
            savedCharacters: saved,
            hasCurrent: names.contains("current.snowbreak"),
            hasUniversalMotions: names.contains("universal-motions.json")
        )
    }

    static func loadSnowbreakSnapshot(library: SnowbreakLibrary) async -> SnowbreakLibrarySnapshot {
        await Task.detached(priority: .utility) {
            snapshotSync(library: library)
        }.value
    }

    static func resolveCurrentPackageURL(library: SnowbreakLibrary) async -> URL? {
        await Task.detached(priority: .userInitiated) {
            library.hasCurrent ? library.current : nil
        }.value
    }

    static func stageExternalSnowbreakFile(_ url: URL, library: SnowbreakLibrary) async throws -> URL {
        try await Task.detached(priority: .userInitiated) {
            try Task.checkCancellation()
            let access = url.startAccessingSecurityScopedResource()
            defer {
                if access {
                    url.stopAccessingSecurityScopedResource()
                }
            }
            var coordinationError: NSError?
            var readError: Error?
            var stagedURL: URL?
            NSFileCoordinator().coordinate(readingItemAt: url, options: [], error: &coordinationError) { file in
                do {
                    try Task.checkCancellation()
                    stagedURL = try library.stageFile(file)
                } catch {
                    readError = error
                }
            }
            if let failure = coordinationError {
                if let orphan = stagedURL {
                    try? FileManager.default.removeItem(at: orphan)
                }
                throw failure
            }
            if let failure = readError {
                if let orphan = stagedURL {
                    try? FileManager.default.removeItem(at: orphan)
                }
                throw failure
            }
            guard let stagedURL else {
                throw CompanionError.message("没有读到角色包。")
            }
            if Task.isCancelled {
                try? FileManager.default.removeItem(at: stagedURL)
                throw CancellationError()
            }
            return stagedURL
        }.value
    }

    static func stageSavedCharacter(_ identity: String, library: SnowbreakLibrary) async throws -> URL? {
        try await Task.detached(priority: .userInitiated) {
            try Task.checkCancellation()
            let file = library.savedFile(identity)
            guard FileManager.default.fileExists(atPath: file.path) else {
                return nil
            }
            let stagedURL = try library.stageFile(file)
            if Task.isCancelled {
                try? FileManager.default.removeItem(at: stagedURL)
                throw CancellationError()
            }
            return stagedURL
        }.value
    }

    static func commitReadyPackage(
        staged: URL?,
        characterID: String,
        library: SnowbreakLibrary
    ) async throws -> SnowbreakLibrarySnapshot {
        try await Task.detached(priority: .userInitiated) {
            try Task.checkCancellation()
            if staged == nil {
                try library.ensureSavedCopy(for: characterID)
            }
            if let staged {
                try library.commit(staged, characterID: characterID)
            }
            return snapshotSync(library: library)
        }.value
    }

    static func importUniversalMotion(_ url: URL, library: SnowbreakLibrary) async throws -> SendableJSONObject {
        try await Task.detached(priority: .userInitiated) {
            try Task.checkCancellation()
            let access = url.startAccessingSecurityScopedResource()
            defer {
                if access {
                    url.stopAccessingSecurityScopedResource()
                }
            }
            var coordinationError: NSError?
            var readError: Error?
            var data: Data?
            NSFileCoordinator().coordinate(readingItemAt: url, options: [], error: &coordinationError) { file in
                do {
                    let size = try file.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? Int.max
                    guard size <= 16 * 1024 * 1024 else {
                        throw CompanionError.message("通用动作包超过16MB。")
                    }
                    data = try Data(contentsOf: file)
                } catch {
                    readError = error
                }
            }
            if let failure = coordinationError { throw failure }
            if let failure = readError { throw failure }
            guard let data else {
                throw CompanionError.message("没有读到通用动作包。")
            }
            try Task.checkCancellation()
            let catalog = try library.saveUniversalMotions(data)
            return SendableJSONObject(value: catalog)
        }.value
    }

    static func loadUniversalMotions(library: SnowbreakLibrary) async -> SendableJSONObject? {
        await Task.detached(priority: .utility) {
            guard let catalog = library.loadUniversalMotionsObject() else {
                return nil
            }
            return SendableJSONObject(value: catalog)
        }.value
    }

    static func removeFileInBackground(_ url: URL) {
        DispatchQueue.global(qos: .utility).async {
            try? FileManager.default.removeItem(at: url)
        }
    }

    static func loadPortraitSelections(library: PortraitLibrary) async throws -> [PortraitSelection] {
        try await Task.detached(priority: .utility) {
            try Task.checkCancellation()
            let raw = try library.catalog()["models"] as? [[String: Any]] ?? []
            return raw.compactMap { row -> PortraitSelection? in
                guard let id = row["id"] as? String, let name = row["name"] as? String else {
                    return nil
                }
                return PortraitSelection(id: id, name: name, model: row)
            }
        }.value
    }
}
