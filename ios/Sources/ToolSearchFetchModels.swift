import Foundation

struct ToolRequestParseError: Error, LocalizedError, Sendable {
    let message: String
    var errorDescription: String? { message }
}

struct ToolImageCandidate: Sendable {
    let id: String
    let url: String
    let thumbnailUrl: String
    let title: String
    let sourceUrl: String
    let width: Int
    let height: Int

    func toDictionary() -> [String: Any] {
        [
            "id": id,
            "url": url,
            "thumbnailUrl": thumbnailUrl,
            "title": title,
            "sourceUrl": sourceUrl,
            "width": width,
            "height": height
        ]
    }
}

struct ToolSearchHit: Sendable {
    let title: String
    let url: String
    let summary: String
    let siteName: String
    let rerankScore: Double
    let authority: Int
    let query: String

    func toDictionary() -> [String: Any] {
        [
            "title": title,
            "url": url,
            "summary": summary,
            "siteName": siteName,
            "rerankScore": rerankScore,
            "authority": authority,
            "query": query
        ]
    }
}

struct ToolImageHit: Sendable {
    let url: String
    let thumbnailUrl: String
    let title: String
    let sourceUrl: String
    let width: Int
    let height: Int
    let rerankScore: Double
    let authority: Int
}

struct ToolSearchRequestSpec: Sendable {
    let mode: String
    let queries: [String]
    let imageUrl: String
    let count: Int
    let maxConcurrency: Int
    let minRerankScore: Double
    let minAuthority: Int
    let lane: ToolLane
    let sessionId: String?
    let overseas: Bool?
}

struct ToolFetchRequestSpec: Sendable {
    let urls: [String]
    let maxChars: Int
    let maxConcurrency: Int
    let lane: ToolLane
    let sessionId: String?
}

struct ToolFetchItem: Sendable {
    let index: Int
    let url: String
    let ok: Bool
    let blocked: Bool
    let error: String?
    let title: String
    let markdown: String
    let charCount: Int
    let truncated: Bool
    let siteName: String
    let publishedAt: String
    let slotId: String?
    let images: [ToolImageCandidate]

    func toDictionary() -> [String: Any] {
        if !ok {
            var dict: [String: Any] = [
                "url": url,
                "ok": false,
                "blocked": blocked,
                "error": error ?? "fetch failed"
            ]
            if let slotId {
                dict["slotId"] = slotId
            }
            return dict
        }
        var dict: [String: Any] = [
            "url": url,
            "ok": true,
            "blocked": false,
            "title": title,
            "markdown": markdown,
            "charCount": charCount,
            "truncated": truncated,
            "siteName": siteName,
            "publishedAt": publishedAt
        ]
        if let slotId {
            dict["slotId"] = slotId
        }
        if !images.isEmpty {
            dict["images"] = images.map { $0.toDictionary() }
        }
        return dict
    }
}

/// Thread-safe bounded short-ID (`img_1`, `img_2`…) image candidate table for anti-410 caching.
final class ToolImageCandidateRegistry: @unchecked Sendable {
    private let lock = NSLock()
    private let maxCandidates: Int
    private var nextSeq: Int = 1
    private var byId: [String: ToolImageCandidate] = [:]
    private var idByUrl: [String: String] = [:]
    private var order: [String] = []

    init(maxCandidates: Int = 512) {
        self.maxCandidates = max(16, maxCandidates)
    }

    private func withLock<T>(_ body: () -> T) -> T {
        lock.lock()
        defer { lock.unlock() }
        return body()
    }

    func resolve(id: String) -> ToolImageCandidate? {
        withLock { byId[id] }
    }

    func register(_ hit: ToolImageHit) -> String {
        withLock {
            if let existing = idByUrl[hit.url] {
                return existing
            }
            let id = "img_\(nextSeq)"
            nextSeq += 1
            let candidate = ToolImageCandidate(
                id: id,
                url: hit.url,
                thumbnailUrl: hit.thumbnailUrl,
                title: hit.title,
                sourceUrl: hit.sourceUrl,
                width: hit.width,
                height: hit.height
            )
            byId[id] = candidate
            idByUrl[hit.url] = id
            order.append(id)
            while order.count > maxCandidates {
                let oldest = order.removeFirst()
                if let removed = byId.removeValue(forKey: oldest) {
                    idByUrl.removeValue(forKey: removed.url)
                }
            }
            return id
        }
    }
}
