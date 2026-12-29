import Foundation

/// Safe staging-root allowlist and temp-file cleanup for `api/assistant-kb/import` `filePath`.
/// Prevents arbitrary sandbox or filesystem reads via symlinks or path traversal.
enum AssistantKbImportGuard {
    static let stagingDirName = "qiban-kb-import"

    static var defaultStagingRoot: URL {
        FileManager.default.temporaryDirectory
            .resolvingSymlinksInPath()
            .standardizedFileURL
            .appendingPathComponent(stagingDirName, isDirectory: true)
    }

    static func normalizeRoots(_ roots: [URL]) -> [URL] {
        roots.map { $0.resolvingSymlinksInPath().standardizedFileURL }
    }

    static func requireAllowedFile(_ path: String, allowedRoots: [URL], maxBytes: UInt64) throws -> URL {
        guard !path.isEmpty, !path.contains("\0") else {
            throw AssistantKbError.blocked(.pathTraversal, "unsafe filePath")
        }
        let raw = URL(fileURLWithPath: path)
        if (try? raw.resourceValues(forKeys: [.isSymbolicLinkKey]).isSymbolicLink) == true {
            throw AssistantKbError.blocked(.pathTraversal, "symlink filePath rejected")
        }
        let resolved = raw.resolvingSymlinksInPath().standardizedFileURL
        let allowed = allowedRoots.contains { root in
            let norm = root.resolvingSymlinksInPath().standardizedFileURL
            let prefix = norm.path.hasSuffix("/") ? norm.path : norm.path + "/"
            return resolved.path.hasPrefix(prefix)
        }
        guard allowed else {
            throw AssistantKbError.blocked(.pathTraversal, "filePath outside allowed staging directory")
        }
        var isDir: ObjCBool = false
        guard FileManager.default.fileExists(atPath: resolved.path, isDirectory: &isDir), !isDir.boolValue else {
            throw AssistantKbError.notFound("source file not found")
        }
        let size = (try? resolved.resourceValues(forKeys: [.fileSizeKey]).fileSize).map(UInt64.init) ?? 0
        if size > maxBytes {
            throw AssistantKbError.blocked(.zipBomb, "source file exceeds size limit")
        }
        return resolved
    }

    static func cleanupIfStaged(_ url: URL?) {
        guard let url else { return }
        let resolved = url.resolvingSymlinksInPath().standardizedFileURL
        let stagePrefix = defaultStagingRoot.path + "/"
        if resolved.path.hasPrefix(stagePrefix) {
            try? FileManager.default.removeItem(at: resolved)
        }
    }
}
