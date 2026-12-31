import Foundation
import SQLite3

/// Sort modes for `/api/assistant-kb/search` (`relevance`, `chapter_asc`, `chapter_desc`).
enum AssistantKbSearchSort: String, Equatable, Sendable {
    case relevance = "relevance"
    case chapterAsc = "chapter_asc"
    case chapterDesc = "chapter_desc"

    static func parse(_ raw: String?) -> AssistantKbSearchSort {
        let norm = (raw ?? "").trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        switch norm {
        case "chapter_asc":
            return .chapterAsc
        case "chapter_desc":
            return .chapterDesc
        default:
            return .relevance
        }
    }
}

/// Extracted query-sorting and path-aware read-window policy for `AssistantKbStore`,
/// keeping `AssistantKbStore.swift` well under the 350-line hard limit.
enum AssistantKbQuerySupport {
    static let summaryMdMinDefaultReadLimit = 6_000
    static let summaryMdDefaultReadLimit = 12_000
    static let summaryMdMinMaxReadLimit = 12_000

    static func isSummaryOrArchiveMarkdown(_ relPath: String) -> Bool {
        let lower = relPath.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard lower.hasSuffix(".md") else { return false }
        return relPath.hasPrefix(AssistantKbLimits.dirIndex + "/")
            || relPath.hasPrefix(AssistantKbLimits.dirArchive + "/")
    }

    static func resolveReadLimit(path relPath: String, requested: Int?) -> Int {
        let isSummaryMd = isSummaryOrArchiveMarkdown(relPath)
        let defaultLimit = isSummaryMd
            ? max(summaryMdDefaultReadLimit, AssistantKbLimits.defaultReadLimit)
            : AssistantKbLimits.defaultReadLimit
        let maxLimit = isSummaryMd
            ? max(summaryMdMinMaxReadLimit, AssistantKbLimits.maxReadLimit)
            : AssistantKbLimits.maxReadLimit
        let target = requested ?? defaultLimit
        return max(1, min(maxLimit, target))
    }

    static func isOriginalChapterPath(_ path: String) -> Bool {
        path.hasPrefix(AssistantKbLimits.dirChapters + "/")
    }

    static func sortHits(
        _ scored: [(hit: AssistantKbSearchHit, score: Double)],
        sort: AssistantKbSearchSort,
        limit: Int
    ) -> [AssistantKbSearchHit] {
        let ordered = scored.sorted { a, b in
            switch sort {
            case .relevance:
                if a.score != b.score {
                    return a.score > b.score
                }
                if a.hit.chapterIndex != b.hit.chapterIndex {
                    return a.hit.chapterIndex < b.hit.chapterIndex
                }
                return a.hit.matchOffset < b.hit.matchOffset

            case .chapterAsc:
                let aOrig = isOriginalChapterPath(a.hit.path)
                let bOrig = isOriginalChapterPath(b.hit.path)
                if aOrig != bOrig {
                    return aOrig && !bOrig
                }
                if a.hit.chapterIndex != b.hit.chapterIndex {
                    return a.hit.chapterIndex < b.hit.chapterIndex
                }
                if a.hit.path != b.hit.path {
                    return a.hit.path.localizedStandardCompare(b.hit.path) == .orderedAscending
                }
                return a.hit.matchOffset < b.hit.matchOffset

            case .chapterDesc:
                let aOrig = isOriginalChapterPath(a.hit.path)
                let bOrig = isOriginalChapterPath(b.hit.path)
                if aOrig != bOrig {
                    return aOrig && !bOrig
                }
                if a.hit.chapterIndex != b.hit.chapterIndex {
                    return a.hit.chapterIndex > b.hit.chapterIndex
                }
                if a.hit.path != b.hit.path {
                    return a.hit.path.localizedStandardCompare(b.hit.path) == .orderedDescending
                }
                return a.hit.matchOffset < b.hit.matchOffset
            }
        }
        return Array(ordered.prefix(max(1, limit)).map(\.hit))
    }

    static func sqlOrderClause(for sort: AssistantKbSearchSort) -> String {
        switch sort {
        case .relevance:
            return "ORDER BY bm25(kb_chapters_fts) LIMIT 120;"
        case .chapterAsc:
            return "ORDER BY d.chapter_index ASC, d.path ASC LIMIT 240;"
        case .chapterDesc:
            return "ORDER BY d.chapter_index DESC, d.path DESC LIMIT 240;"
        }
    }
}

extension AssistantKbStore {
    func searchQueryLocked(_ req: [String: Any]) throws -> [String: Any] {
        let t0 = DispatchTime.now().uptimeNanoseconds
        let folderId = try AssistantKbPathGuard.validateFolderId(req["folderId"] as? String)
        let query = ((req["query"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard !query.isEmpty else {
            throw AssistantKbError.badRequest("missing query")
        }
        let dir = try requireFolderDirLocked(folderId)
        let meta = try requireMetaLocked(folderDir: dir)
        let from = (req["chapterFrom"] as? NSNumber)?.intValue
        let to = (req["chapterTo"] as? NSNumber)?.intValue
        let lim = max(
            1,
            min(
                AssistantKbLimits.maxSearchLimit,
                (req["limit"] as? NSNumber)?.intValue ?? AssistantKbLimits.defaultSearchLimit
            )
        )
        let sort = AssistantKbSearchSort.parse(req["sort"] as? String)
        let tokens = Self.extractSearchTokens(query)
        if meta.chapterCount > 0 && countIndexedFolderLocked(folderId: folderId) == 0 {
            rebuildFolderIndexLocked(dir: dir, folderId: folderId)
        }
        let hits = tokens.isEmpty
            ? []
            : searchFtsSortedLocked(
                folderId: folderId,
                tokens: tokens,
                chapterFrom: from,
                chapterTo: to,
                limit: lim,
                sort: sort
            )
        let elapsedMs = (Double(DispatchTime.now().uptimeNanoseconds - t0) / 10_000.0).rounded() / 100.0
        return [
            "ok": true,
            "folderId": folderId,
            "engine": "fts5",
            "sort": sort.rawValue,
            "elapsedMs": elapsedMs,
            "totalChapters": meta.chapterCount,
            "hits": hits.map { $0.toDictionary() }
        ]
    }

    func searchFtsSortedLocked(
        folderId: String,
        tokens: [String],
        chapterFrom: Int?,
        chapterTo: Int?,
        limit: Int,
        sort: AssistantKbSearchSort
    ) -> [AssistantKbSearchHit] {
        if sort == .relevance {
            return searchFtsLocked(
                folderId: folderId,
                tokens: tokens,
                chapterFrom: chapterFrom,
                chapterTo: chapterTo,
                limit: limit
            )
        }
        let matchExpr = Self.buildFts5MatchExpr(tokens)
        guard !matchExpr.isEmpty, let handle = openDatabaseLocked() else { return [] }
        let sql = "SELECT d.chapter_index, d.path, d.title, d.content, bm25(kb_chapters_fts) "
            + "FROM kb_chapters_fts JOIN kb_chapters d ON d.doc_id = kb_chapters_fts.rowid "
            + "WHERE kb_chapters_fts MATCH ?1 AND d.folder_id = ?2 "
            + "AND d.chapter_index >= ?3 AND d.chapter_index <= ?4 "
            + AssistantKbQuerySupport.sqlOrderClause(for: sort)
        var stmt: OpaquePointer?
        guard sqlite3_prepare_v2(handle, sql, -1, &stmt, nil) == SQLITE_OK else { return [] }
        defer { sqlite3_finalize(stmt) }
        Self.bindText(stmt, 1, matchExpr)
        Self.bindText(stmt, 2, folderId)
        sqlite3_bind_int(stmt, 3, chapterFrom.map { Int32(clamping: $0) } ?? Int32.min)
        sqlite3_bind_int(stmt, 4, chapterTo.map { Int32(clamping: $0) } ?? Int32.max)
        var scored: [(hit: AssistantKbSearchHit, score: Double)] = []
        while sqlite3_step(stmt) == SQLITE_ROW {
            let content = Self.colText(stmt, 3)
            let lower = content.lowercased()
            let matched = tokens.filter { lower.contains($0) }.count
            guard matched > 0 else { continue }
            let rawBm25 = max(0.0, -sqlite3_column_double(stmt, 4))
            let sc = 0.7 * (Double(matched) / Double(max(1, tokens.count)))
                + 0.3 * min(1.0, max(0.05, rawBm25) / 4.0)
            let (snippet, offset) = Self.buildSnippetAndOffset(content: content, tokens: tokens)
            let hit = AssistantKbSearchHit(
                chapterIndex: Int(sqlite3_column_int(stmt, 0)),
                matchOffset: offset,
                path: Self.colText(stmt, 1),
                title: Self.colText(stmt, 2),
                snippet: snippet,
                score: (sc * 10_000.0).rounded() / 10_000.0
            )
            scored.append((hit, sc))
        }
        return AssistantKbQuerySupport.sortHits(scored, sort: sort, limit: limit)
    }
}
