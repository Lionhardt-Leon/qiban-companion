import Foundation

enum AssistantKbLimits {
    static let routePrefix = "api/assistant-kb/"
    static let dirChapters = "原著分章"
    static let dirIndex = "索引"
    static let dirArchive = "档案"
    static let metaFile = "meta.json"
    static let catalogPath = "索引/目录清单.json"
    static let progressPath = "索引/.progress.json"
    static let overviewPath = "索引/分卷与分章梗概.md"
    static let charactersPath = "档案/人物图谱与伏笔时间线.md"
    static let maxSingleFileBytes: UInt64 = 33_554_432
    static let maxTotalUncompressedBytes: UInt64 = 134_217_728
    static let maxFileCount = 1_000
    static let ratioMinUncompressedBytes: UInt64 = 1_048_576
    static let maxCompressionRatio: UInt64 = 100
    static let streamChunkSize = 65_536
    static let defaultReadLimit = 8_000
    static let maxReadLimit = 32_000
    static let defaultSearchLimit = 8
    static let maxSearchLimit = 20
    static let textExtensions: Set<String> = ["txt", "md", "csv", "json", "docx", "pdf"]
    static let summaryStatuses: Set<String> = ["idle", "running", "paused", "completed", "partial"]
}

enum AssistantKbErrorCode: String, Equatable, Sendable {
    case zipSlip = "ZIP_SLIP", zipBomb = "ZIP_BOMB", symlinkRejected = "SYMLINK_REJECTED"
    case tooManyFiles = "TOO_MANY_FILES", unsupportedFormat = "UNSUPPORTED_FORMAT"
    case pathTraversal = "PATH_TRAVERSAL", readOnlyPath = "READ_ONLY_PATH"
    case notFound = "NOT_FOUND", badRequest = "BAD_REQUEST", ioError = "IO_ERROR"
}

struct AssistantKbError: Error, LocalizedError, Equatable, Sendable {
    let httpStatus, message: String
    let blocked: Bool
    let code: AssistantKbErrorCode
    var errorDescription: String? { message }

    static func blocked(_ code: AssistantKbErrorCode, _ msg: String) -> Self {
        Self(httpStatus: "400 Bad Request", message: msg, blocked: true, code: code)
    }
    static func badRequest(_ msg: String) -> Self {
        Self(httpStatus: "400 Bad Request", message: msg, blocked: false, code: .badRequest)
    }
    static func notFound(_ msg: String) -> Self {
        Self(httpStatus: "404 Not Found", message: msg, blocked: false, code: .notFound)
    }

    func toDictionary() -> [String: Any] {
        var dict: [String: Any] = ["ok": false, "error": message]
        if blocked {
            dict["blocked"] = true
            dict["code"] = code.rawValue
        }
        return dict
    }
}

struct AssistantKbChapterMeta: Equatable, Sendable {
    let index, charCount, offsetStart, offsetEnd: Int
    let title, path: String

    func toDictionary() -> [String: Any] {
        ["index": index, "title": title, "path": path, "charCount": charCount,
         "offsetStart": offsetStart, "offsetEnd": offsetEnd]
    }

    static func fromDictionary(_ d: [String: Any]) -> Self {
        Self(
            index: (d["index"] as? NSNumber)?.intValue ?? 0,
            charCount: (d["charCount"] as? NSNumber)?.intValue ?? 0,
            offsetStart: (d["offsetStart"] as? NSNumber)?.intValue ?? 0,
            offsetEnd: (d["offsetEnd"] as? NSNumber)?.intValue ?? 0,
            title: (d["title"] as? String) ?? "",
            path: (d["path"] as? String) ?? ""
        )
    }
}

struct AssistantKbIndexedChapter: Equatable, Sendable {
    let chapterIndex, charCount: Int
    let path, title, content: String
}

struct AssistantKbFolderSummary: Equatable, Sendable {
    let folderId, name, sourceFilename, format, summaryStatus: String
    let totalChars, chapterCount, indexedChapters, summaryDone, summaryTotal: Int
    let createdAtMs, updatedAtMs: Int64
    let hasOverview, hasCharacters: Bool

    func toDictionary() -> [String: Any] {
        [
            "folderId": folderId, "name": name, "sourceFilename": sourceFilename, "format": format,
            "totalChars": totalChars, "chapterCount": chapterCount, "createdAtMs": createdAtMs,
            "updatedAtMs": updatedAtMs, "indexedChapters": indexedChapters, "summaryDone": summaryDone,
            "summaryTotal": summaryTotal, "summaryStatus": summaryStatus,
            "hasOverview": hasOverview, "hasCharacters": hasCharacters
        ]
    }

    static func fromDictionary(_ d: [String: Any]) -> Self {
        let intOf: (String) -> Int = { (d[$0] as? NSNumber)?.intValue ?? 0 }
        let strOf: (String, String) -> String = { (d[$0] as? String) ?? $1 }
        let rawSt = strOf("summaryStatus", "idle")
        return Self(
            folderId: strOf("folderId", ""), name: strOf("name", ""),
            sourceFilename: strOf("sourceFilename", ""), format: strOf("format", "txt"),
            summaryStatus: AssistantKbLimits.summaryStatuses.contains(rawSt) ? rawSt : "idle",
            totalChars: intOf("totalChars"), chapterCount: intOf("chapterCount"),
            indexedChapters: intOf("indexedChapters"), summaryDone: intOf("summaryDone"),
            summaryTotal: intOf("summaryTotal"),
            createdAtMs: (d["createdAtMs"] as? NSNumber)?.int64Value ?? 0,
            updatedAtMs: (d["updatedAtMs"] as? NSNumber)?.int64Value ?? 0,
            hasOverview: (d["hasOverview"] as? Bool) ?? false,
            hasCharacters: (d["hasCharacters"] as? Bool) ?? false
        )
    }

    func syncedAfterWrite(path: String, content: String, nowMs: Int64) -> Self {
        var done = summaryDone
        var total = summaryTotal
        var status = summaryStatus
        var overview = hasOverview
        var chars = hasCharacters
        if path == AssistantKbLimits.progressPath, let obj = AssistantKbJSON.decodeObject(Data(content.utf8)) {
            if let v = (obj["done"] as? NSNumber)?.intValue ?? (obj["summaryDone"] as? NSNumber)?.intValue ?? (obj["completedCount"] as? NSNumber)?.intValue {
                done = v
            } else if let arr = obj["completed"] as? [Any] {
                done = arr.count
            } else if let map = obj["chapters"] as? [String: Any] {
                done = map.count
            }
            if let t = (obj["total"] as? NSNumber)?.intValue ?? (obj["summaryTotal"] as? NSNumber)?.intValue { total = t }
            let raw = (obj["status"] as? String) ?? (obj["summaryStatus"] as? String)
            if let raw, AssistantKbLimits.summaryStatuses.contains(raw) { status = raw }
            else if total > 0 && done >= total { status = "completed" }
            else if done > 0 { status = "partial" }
        } else if path == AssistantKbLimits.overviewPath {
            overview = !content.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        } else if path == AssistantKbLimits.charactersPath {
            chars = !content.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        }
        return Self(
            folderId: folderId, name: name, sourceFilename: sourceFilename, format: format,
            summaryStatus: status, totalChars: totalChars, chapterCount: chapterCount,
            indexedChapters: indexedChapters, summaryDone: done, summaryTotal: total,
            createdAtMs: createdAtMs, updatedAtMs: nowMs, hasOverview: overview, hasCharacters: chars
        )
    }
}

struct AssistantKbTreeEntry: Equatable, Sendable {
    let name, path, group: String
    let sizeBytes, updatedAtMs: Int64
    let charCount: Int
    let chapterIndex: Int?
    let title: String?

    func toDictionary() -> [String: Any] {
        var dict: [String: Any] = [
            "name": name, "path": path, "group": group,
            "sizeBytes": sizeBytes, "charCount": charCount, "updatedAtMs": updatedAtMs
        ]
        if let chapterIndex { dict["chapterIndex"] = chapterIndex }
        if let title, !title.isEmpty { dict["title"] = title }
        return dict
    }
}

struct AssistantKbSearchHit: Equatable, Sendable {
    let chapterIndex, matchOffset: Int
    let path, title, snippet: String
    let score: Double

    func toDictionary() -> [String: Any] {
        ["chapterIndex": chapterIndex, "path": path, "title": title,
         "snippet": snippet, "score": score, "matchOffset": matchOffset]
    }
}

enum AssistantKbPathGuard {
    static func validateFolderId(_ raw: String?) throws -> String {
        let id = (raw ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard !id.isEmpty else { throw AssistantKbError.badRequest("missing folderId") }
        guard id.count <= 80, id.unicodeScalars.allSatisfy({ sc in
            let v = sc.value
            return (v >= 97 && v <= 122) || (v >= 65 && v <= 90) || (v >= 48 && v <= 57) || v == 95 || v == 45
        }) else {
            throw AssistantKbError.blocked(.pathTraversal, "unsafe folderId: \(id)")
        }
        return id
    }

    static func validateRelativePath(_ raw: String?, forWrite: Bool) throws -> String {
        guard let raw, !raw.isEmpty else { throw AssistantKbError.badRequest("missing path") }
        if raw.utf8.count > 512 || raw.hasPrefix("/") || raw.hasSuffix("/")
            || raw.contains("\\") || raw.contains("\0") || raw.contains(":") {
            throw AssistantKbError.blocked(.pathTraversal, "unsafe path: \(raw)")
        }
        for seg in raw.split(separator: "/", omittingEmptySubsequences: false) {
            if seg.isEmpty || seg == "." || seg == ".." {
                throw AssistantKbError.blocked(.pathTraversal, "path traversal blocked: \(raw)")
            }
        }
        if forWrite {
            if !raw.hasPrefix(AssistantKbLimits.dirIndex + "/") && !raw.hasPrefix(AssistantKbLimits.dirArchive + "/") {
                throw AssistantKbError.blocked(.readOnlyPath, "read-only path: \(raw)")
            }
            return raw
        }
        let ok = raw == AssistantKbLimits.metaFile || raw.hasPrefix(AssistantKbLimits.dirChapters + "/")
            || raw.hasPrefix(AssistantKbLimits.dirIndex + "/") || raw.hasPrefix(AssistantKbLimits.dirArchive + "/")
        guard ok else { throw AssistantKbError.blocked(.pathTraversal, "disallowed read path: \(raw)") }
        return raw
    }

    static func resolveInside(folderRoot: URL, relativePath: String) throws -> URL {
        let root = folderRoot.resolvingSymlinksInPath().standardizedFileURL
        let prefix = root.path.hasSuffix("/") ? root.path : root.path + "/"
        var target = root
        for seg in relativePath.split(separator: "/") { target.appendPathComponent(String(seg), isDirectory: false) }
        let resolved = target.standardizedFileURL
        guard resolved.path.hasPrefix(prefix) else {
            throw AssistantKbError.blocked(.pathTraversal, "escaped folder root: \(relativePath)")
        }
        return resolved
    }

    static func fileExtension(_ filename: String) -> String {
        ((filename as NSString).lastPathComponent as NSString).pathExtension.lowercased()
    }
    static func stripExtension(_ filename: String) -> String {
        let stem = (((filename as NSString).lastPathComponent as NSString).deletingPathExtension).trimmingCharacters(in: .whitespacesAndNewlines)
        return stem.isEmpty ? "未命名资料" : stem
    }
    static func safeChapterFilename(index: Int, title: String) -> String {
        let forbidden: Set<UnicodeScalar> = ["/", "\\", ":", "*", "?", "\"", "<", ">", "|"]
        var out = ""
        var count = 0
        for sc in title.trimmingCharacters(in: .whitespacesAndNewlines).unicodeScalars where count < 32 {
            if sc.value < 0x20 || forbidden.contains(sc) { continue }
            if CharacterSet.whitespacesAndNewlines.contains(sc) {
                if !out.isEmpty && !out.hasSuffix("_") {
                    out.append("_")
                    count += 1
                }
                continue
            }
            out.unicodeScalars.append(sc)
            count += 1
        }
        let safe = out.trimmingCharacters(in: CharacterSet(charactersIn: "_"))
        return String(format: "%04d_%@.txt", index, safe.isEmpty ? "第\(index)章" : safe)
    }
    static func charCount(_ text: String) -> Int { text.unicodeScalars.count }
}

enum AssistantKbTextDecoder {
    private static let gb18030: String.Encoding = {
        let cf = CFStringEncoding(CFStringEncodings.GB_18030_2000.rawValue)
        return String.Encoding(rawValue: CFStringConvertEncodingToNSStringEncoding(cf))
    }()

    static func decodeTextData(_ data: Data) -> String {
        if data.isEmpty { return "" }
        let head = Array(data.prefix(3))
        if head.count >= 3 && head[0] == 0xEF && head[1] == 0xBB && head[2] == 0xBF { return String(decoding: data.dropFirst(3), as: UTF8.self) }
        if head.count >= 2 && head[0] == 0xFF && head[1] == 0xFE, let s = String(data: data.dropFirst(2), encoding: .utf16LittleEndian) { return s }
        if head.count >= 2 && head[0] == 0xFE && head[1] == 0xFF, let s = String(data: data.dropFirst(2), encoding: .utf16BigEndian) { return s }
        if let utf8 = String(data: data, encoding: .utf8) { return utf8 }
        if let gb = String(data: data, encoding: gb18030) { return gb }
        return String(decoding: data, as: UTF8.self)
    }

    static func extractDocxXmlToText(_ xml: String) -> String {
        guard !xml.isEmpty else { return "" }
        let u = Array(xml.utf16)
        var out = ""
        out.reserveCapacity(max(64, u.count / 3))
        var i = 0
        while i < u.count {
            if u[i] == 60 {
                var c = i + 1
                while c < u.count && u[c] != 62 { c += 1 }
                if c >= u.count { break }
                let tag = String(decoding: u[(i + 1)..<c], as: UTF16.self).trimmingCharacters(in: .whitespacesAndNewlines)
                if tag == "/w:p" || tag == "/w:tr" || matchesTag(tag, "w:br") || matchesTag(tag, "w:cr") { out.append("\n") }
                else if tag == "/w:tc" || matchesTag(tag, "w:tab") { out.append("\t") }
                i = c + 1
            } else if u[i] == 38 {
                var s = i + 1
                let cap = min(u.count, i + 13)
                while s < cap && u[s] != 59 { s += 1 }
                if s < cap && u[s] == 59, let d = decodeEntity(String(decoding: u[(i + 1)..<s], as: UTF16.self)) {
                    out.append(d)
                    i = s + 1
                } else {
                    out.append("&")
                    i += 1
                }
            } else {
                var next = i + 1
                while next < u.count && u[next] != 60 && u[next] != 38 { next += 1 }
                out.append(String(decoding: u[i..<next], as: UTF16.self))
                i = next
            }
        }
        return out.replacingOccurrences(of: "\r\n", with: "\n")
            .replacingOccurrences(of: "\r", with: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private static func matchesTag(_ tag: String, _ token: String) -> Bool {
        guard tag.hasPrefix(token) else { return false }
        if tag.count == token.count { return true }
        let ch = tag[tag.index(tag.startIndex, offsetBy: token.count)]
        return ch == "/" || ch.isWhitespace
    }
    static func decodeEntity(_ raw: String) -> String? {
        if raw == "amp" { return "&" }
        if raw == "lt" { return "<" }
        if raw == "gt" { return ">" }
        if raw == "quot" { return "\"" }
        if raw == "apos" { return "'" }
        if raw.hasPrefix("#x") || raw.hasPrefix("#X") { return UInt32(raw.dropFirst(2), radix: 16).flatMap(UnicodeScalar.init).map(String.init) }
        if raw.hasPrefix("#") { return UInt32(raw.dropFirst(1), radix: 10).flatMap(UnicodeScalar.init).map(String.init) }
        return nil
    }
}

enum AssistantKbJSON {
    static func encode(_ obj: [String: Any]) -> Data {
        (try? JSONSerialization.data(withJSONObject: obj, options: [.sortedKeys])) ?? Data("{}".utf8)
    }
    static func decodeObject(_ data: Data) -> [String: Any]? {
        data.isEmpty ? [:] : (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
    }
}
