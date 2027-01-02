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

    /// Resolves `relativePath` strictly inside `folderRoot`, rejecting live or dangling symlinks
    /// along every path segment and verifying the canonical target/ancestor remains inside `folderRoot`.
    static func resolveInsideSafe(folderRoot: URL, relativePath: String) throws -> URL {
        let root = folderRoot.resolvingSymlinksInPath().standardizedFileURL
        let prefix = root.path.hasSuffix("/") ? root.path : root.path + "/"
        let fm = FileManager.default
        var target = root
        for seg in relativePath.split(separator: "/") {
            target.appendPathComponent(String(seg), isDirectory: false)
            if isSymbolicLink(at: target, fm: fm) {
                throw AssistantKbError.blocked(.symlinkRejected, "symlink blocked: \(relativePath)")
            }
            if fm.fileExists(atPath: target.path) {
                let realTarget = target.resolvingSymlinksInPath().standardizedFileURL
                guard realTarget.path.hasPrefix(prefix) else {
                    throw AssistantKbError.blocked(.symlinkRejected, "symlink escaped folder root: \(relativePath)")
                }
            }
        }
        var ancestor = target.deletingLastPathComponent()
        while !fm.fileExists(atPath: ancestor.path) && ancestor.path.count > root.path.count {
            ancestor.deleteLastPathComponent()
        }
        let realAncestor = ancestor.resolvingSymlinksInPath().standardizedFileURL
        guard realAncestor.path == root.path || realAncestor.path.hasPrefix(prefix) else {
            throw AssistantKbError.blocked(.symlinkRejected, "ancestor symlink escaped folder root: \(relativePath)")
        }
        let resolved = target.resolvingSymlinksInPath().standardizedFileURL
        guard resolved.path.hasPrefix(prefix) else {
            throw AssistantKbError.blocked(.pathTraversal, "escaped folder root: \(relativePath)")
        }
        return resolved
    }

    private static func isSymbolicLink(at url: URL, fm: FileManager) -> Bool {
        if let attrs = try? fm.attributesOfItem(atPath: url.path),
           (attrs[.type] as? FileAttributeType) == .typeSymbolicLink {
            return true
        }
        return (try? url.resourceValues(forKeys: [.isSymbolicLinkKey]).isSymbolicLink) == true
    }
}
