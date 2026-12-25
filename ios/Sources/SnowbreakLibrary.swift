import Foundation

struct SnowbreakLibrary: Sendable {
    static let maxPackageBytes = 1024 * 1024 * 1024 // 1 GB compressed (ready for interactive rooms)
    static let maxDecodedBytes = 1536 * 1024 * 1024 // 1.5 GB decoded
    static let supportedCharacters = [
        "Enya", "Fenny", "Katya", "Cherno", "Longyan", "Nerida", "Mia", "Clarina", "HeimdallQ"
    ]

    let directory: URL

    private static let deprecatedCleanupOnce: Void = {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent(AppIdentity.storageNamespace + "/SnowbreakLibrary", isDirectory: true)
        DispatchQueue.global(qos: .background).async {
            for deprecated in ["Augusta.snowbreak", "Qingxiao.snowbreak"] {
                try? FileManager.default.removeItem(at: dir.appendingPathComponent(deprecated))
            }
        }
    }()

    init(directory: URL? = nil) {
        self.directory = directory ?? FileManager.default
            .urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent(AppIdentity.storageNamespace + "/SnowbreakLibrary", isDirectory: true)
        _ = Self.deprecatedCleanupOnce
    }

    var current: URL { directory.appendingPathComponent("current.snowbreak") }
    var universalMotionsURL: URL { directory.appendingPathComponent("universal-motions.json") }
    var hasUniversalMotions: Bool { FileManager.default.fileExists(atPath: universalMotionsURL.path) }

    func savedFile(_ id: String) -> URL {
        let safe = Self.supportedCharacters.contains(id) ? id : "Enya"
        return directory.appendingPathComponent("\(safe).snowbreak")
    }

    var savedCharacters: [String] {
        let existing = Set((try? FileManager.default.contentsOfDirectory(atPath: directory.path)) ?? [])
        return Self.supportedCharacters.filter { existing.contains("\($0).snowbreak") }
    }

    var hasCurrent: Bool { FileManager.default.fileExists(atPath: current.path) }

    func loadUniversalMotionsObject() -> [String: Any]? {
        guard let data = try? Data(contentsOf: universalMotionsURL),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            return nil
        }
        return obj
    }

    func saveUniversalMotions(_ data: Data) throws -> [String: Any] {
        guard (16...16 * 1024 * 1024).contains(data.count),
              let incoming = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let schema = incoming["schema"] as? String,
              schema.hasPrefix("companion-upper-body-transfer/"),
              let incomingClips = incoming["clips"] as? [[String: Any]], !incomingClips.isEmpty else {
            throw CompanionError.message("请选择有效的通用动作包（.qmotion）。")
        }
        var merged = loadUniversalMotionsObject() ?? incoming
        let existingClips = (merged["clips"] as? [[String: Any]]) ?? []
        var byID: [String: [String: Any]] = [:]
        var order: [String] = []
        for clip in existingClips {
            if let id = clip["id"] as? String {
                byID[id] = clip
                if !order.contains(id) { order.append(id) }
            }
        }
        for clip in incomingClips {
            if let id = clip["id"] as? String {
                byID[id] = clip
                if !order.contains(id) { order.append(id) }
            }
        }
        merged["schema"] = incoming["schema"]
        merged["sourceCharacter"] = incoming["sourceCharacter"] ?? "UniversalMMD"
        merged["targetCharacter"] = "Universal"
        merged["stance"] = incoming["stance"] ?? "standing"
        merged["clips"] = order.compactMap { byID[$0] }
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        let encoded = try JSONSerialization.data(withJSONObject: merged)
        try encoded.write(to: universalMotionsURL, options: [.atomic, .completeFileProtection])
        return merged
    }

    func stage(_ data: Data) throws -> URL {
        guard (22...Self.maxPackageBytes).contains(data.count), data.prefix(4) == Data([0x50, 0x4b, 3, 4]) else {
            throw CompanionError.message("请选择完整的角色 .snowbreak 素材包（不超过 1 GB）。")
        }
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        let url = directory.appendingPathComponent("staged-\(UUID().uuidString).snowbreak")
        try data.write(to: url, options: [.atomic, .completeFileProtection])
        return url
    }

    /// Zero-copy file staging for large packages (up to 1 GB): verifies magic header without loading file into RAM.
    func stageFile(_ sourceURL: URL) throws -> URL {
        let size = try sourceURL.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? Int.max
        guard (22...Self.maxPackageBytes).contains(size) else {
            throw CompanionError.message("请选择完整的角色 .snowbreak 素材包（不超过 1 GB）。")
        }
        let handle = try FileHandle(forReadingFrom: sourceURL)
        defer { try? handle.close() }
        let header = (try handle.read(upToCount: 4)) ?? Data()
        guard header == Data([0x50, 0x4b, 3, 4]) else {
            throw CompanionError.message("文件不是有效的 .snowbreak ZIP 资源包。")
        }
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        let dst = directory.appendingPathComponent("staged-\(UUID().uuidString).snowbreak")
        if FileManager.default.fileExists(atPath: dst.path) {
            try? FileManager.default.removeItem(at: dst)
        }
        try FileManager.default.copyItem(at: sourceURL, to: dst)
        try? FileManager.default.setAttributes([.protectionKey: FileProtectionType.complete], ofItemAtPath: dst.path)
        return dst
    }

    private func copyReplacing(from src: URL, to dst: URL) throws {
        let tmp = dst.deletingLastPathComponent()
            .appendingPathComponent(".tmp-\(UUID().uuidString)-\(dst.lastPathComponent)")
        defer { try? FileManager.default.removeItem(at: tmp) }
        try FileManager.default.copyItem(at: src, to: tmp)
        try? FileManager.default.setAttributes([.protectionKey: FileProtectionType.complete], ofItemAtPath: tmp.path)
        if FileManager.default.fileExists(atPath: dst.path) {
            _ = try FileManager.default.replaceItemAt(dst, withItemAt: tmp)
        } else {
            try FileManager.default.moveItem(at: tmp, to: dst)
        }
    }

    func commit(_ staged: URL, characterID: String = "Enya") throws {
        guard Self.supportedCharacters.contains(characterID) else {
            throw CompanionError.message("不支持的角色标识。")
        }
        guard staged.deletingLastPathComponent().standardizedFileURL == directory.standardizedFileURL,
              staged.lastPathComponent.hasPrefix("staged-") else {
            throw CompanionError.message("角色暂存路径无效。")
        }
        try copyReplacing(from: staged, to: savedFile(characterID))
        try copyReplacing(from: staged, to: current)
        try? FileManager.default.removeItem(at: staged)
    }

    func ensureSavedCopy(for characterID: String) throws {
        guard hasCurrent, !savedCharacters.contains(characterID) else { return }
        try copyReplacing(from: current, to: savedFile(characterID))
    }
}
