import CoreFoundation
import CryptoKit
import Foundation

enum ChatMessageStoreError: Error, LocalizedError, Sendable {
    case storeClosed
    case databaseUnavailable
    case invalidJSON(String)
    case invalidPayload(String)
    case sqliteFailure(String)
    case migrationVerificationFailed(String)

    var errorDescription: String? {
        switch self {
        case .storeClosed:
            return "Chat message store is closed."
        case .databaseUnavailable:
            return "Chat message SQLite database is unavailable."
        case .invalidJSON(let detail):
            return "Invalid JSON payload: \(detail)"
        case .invalidPayload(let detail):
            return "Invalid chat store payload: \(detail)"
        case .sqliteFailure(let detail):
            return "SQLite operation failed: \(detail)"
        case .migrationVerificationFailed(let detail):
            return "Chat store migration verification failed: \(detail)"
        }
    }
}

struct ChatMessageStoreBytes: Equatable, Sendable {
    let dbBytes: Int
    let walBytes: Int
    let shmBytes: Int

    var totalBytes: Int { dbBytes + walBytes + shmBytes }
}

struct ChatMessageStoreMetrics: Equatable, Sendable {
    let exists: Bool
    let schemaVersion: Int
    let dbBytes: Int
    let walBytes: Int
    let shmBytes: Int
    let conversationCount: Int
    let messageCount: Int
    let characterCount: Int
    let migrated: Bool
    let sqliteAuthoritative: Bool
    let migratedAt: String?
    let migratedFromJsonSha256: String?
    let lastCheckpoint: WalCheckpointResult?

    func toDictionary() -> [String: Any] {
        let total = dbBytes + walBytes + shmBytes
        let ratio = dbBytes > 0 ? CoreDiagnostics.round2(Double(walBytes) / Double(dbBytes)) : 0.0
        var dict: [String: Any] = [
            "supported": true,
            "exists": exists,
            "schemaVersion": schemaVersion,
            "dbBytes": dbBytes,
            "walBytes": walBytes,
            "shmBytes": shmBytes,
            "totalBytes": total,
            "walToDbRatio": ratio,
            "conversationCount": conversationCount,
            "messageCount": messageCount,
            "characterCount": characterCount,
            "migrated": migrated,
            "sqliteAuthoritative": sqliteAuthoritative
        ]
        if let migratedAt, !migratedAt.isEmpty {
            dict["migratedAt"] = migratedAt
        }
        if let sha = migratedFromJsonSha256, !sha.isEmpty {
            dict["migratedFromJsonSha256"] = sha
        }
        if let ckpt = lastCheckpoint {
            dict["lastCheckpoint"] = ckpt.toDictionary()
        }
        return dict
    }
}

struct ChatConversationIndexRow: Equatable, Sendable {
    let convId: String
    let type: String
    let mode: String
    let title: String
    let unread: Int
    let pinned: Bool
    let messageCount: Int
    let lastMessageAt: Int64
    let lastSeq: Int64
    let summaryUpToId: String
    let summaryUpdatedAt: Int64
    let updatedAt: Int64

    func toDictionary() -> [String: Any] {
        [
            "convId": convId,
            "type": type,
            "mode": mode,
            "title": title,
            "unread": unread,
            "pinned": pinned,
            "messageCount": messageCount,
            "lastMessageAt": lastMessageAt,
            "lastSeq": lastSeq,
            "summaryUpToId": summaryUpToId,
            "summaryUpdatedAt": summaryUpdatedAt,
            "updatedAt": updatedAt
        ]
    }
}

struct ChatMessageUpsertResult: Equatable, Sendable {
    let convId: String
    let upserted: Int
    let inserted: Int
    let updated: Int
    let messageCount: Int
    let lastSeq: Int64
    let seqs: [String: Int64]

    func toDictionary() -> [String: Any] {
        [
            "ok": true,
            "convId": convId,
            "upserted": upserted,
            "inserted": inserted,
            "updated": updated,
            "messageCount": messageCount,
            "lastSeq": lastSeq,
            "seqs": seqs
        ]
    }
}

struct ChatMessageDeleteResult: Equatable, Sendable {
    let convId: String
    let deleted: Int
    let cleared: Bool
    let conversationDeleted: Bool
    let messageCount: Int

    func toDictionary() -> [String: Any] {
        [
            "ok": true,
            "convId": convId,
            "deleted": deleted,
            "cleared": cleared,
            "conversationDeleted": conversationDeleted,
            "messageCount": messageCount
        ]
    }
}

struct ChatMessageMetaPatchResult: Equatable, Sendable {
    let conversationCount: Int
    let characterCount: Int
    let activeConversationId: String
    let updatedAt: Int64

    func toDictionary() -> [String: Any] {
        [
            "ok": true,
            "conversationCount": conversationCount,
            "characterCount": characterCount,
            "activeConversationId": activeConversationId,
            "updatedAt": updatedAt
        ]
    }
}

enum ChatMessageMigrationStatus: String, Equatable, Sendable {
    case migrated
    case alreadyMigrated = "already_migrated"
    case noSource = "no_source"
}

struct ChatMessageMigrationResult: Equatable, Sendable {
    let status: ChatMessageMigrationStatus
    let sourceFound: Bool
    let sourceBytes: Int
    let sourceSha256: String
    let conversationCount: Int
    let messageCount: Int
    let characterCount: Int
    let roundTripVerified: Bool

    func toDictionary() -> [String: Any] {
        [
            "ok": true,
            "status": status.rawValue,
            "sourceFound": sourceFound,
            "sourceBytes": sourceBytes,
            "sourceSha256": sourceSha256,
            "conversationCount": conversationCount,
            "messageCount": messageCount,
            "characterCount": characterCount,
            "roundTripVerified": roundTripVerified
        ]
    }
}

struct ChatLegacyMemoryAuditResult: Equatable, Sendable {
    let exists: Bool
    let bytes: Int
    let legacyEntryCount: Int
    let coveredInStructuredCount: Int
    let uncoveredEntryCount: Int
    let unifiedIndexEntryCount: Int
    let safeToCleanup: Bool
    let reason: String

    func toDictionary() -> [String: Any] {
        [
            "exists": exists,
            "bytes": bytes,
            "legacyEntryCount": legacyEntryCount,
            "coveredInStructuredCount": coveredInStructuredCount,
            "uncoveredEntryCount": uncoveredEntryCount,
            "unifiedIndexEntryCount": unifiedIndexEntryCount,
            "safeToCleanup": safeToCleanup,
            "reason": reason
        ]
    }
}

struct ChatLegacyMemoryCleanupResult: Equatable, Sendable {
    let deleted: Bool
    let dryRun: Bool
    let audit: ChatLegacyMemoryAuditResult
    let reason: String
}

/// Strict Foundation/JSON codec helpers shared across ChatMessageStore, Migrator, and Loopback.
enum ChatMessageStoreCodec {
    static let rootKnownKeys: Set<String> = [
        "version", "characters", "conversations", "messages", "activeConversationId", "updatedAt"
    ]

    static func sha256Hex(_ data: Data) -> String {
        SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
    }

    static func isCFBoolean(_ number: NSNumber) -> Bool {
        CFGetTypeID(number) == CFBooleanGetTypeID()
    }

    static func extractBool(_ raw: Any?) -> Bool? {
        guard let raw, !(raw is NSNull) else { return nil }
        if type(of: raw) == Bool.self, let b = raw as? Bool {
            return b
        }
        if let num = raw as? NSNumber, isCFBoolean(num) {
            return num.boolValue
        }
        return nil
    }

    static func extractInt64(_ raw: Any?) -> Int64? {
        guard let raw, !(raw is NSNull), type(of: raw) != Bool.self else { return nil }
        if let i = raw as? Int64 { return i }
        if let i = raw as? Int { return Int64(i) }
        if let num = raw as? NSNumber, !isCFBoolean(num) {
            let dbl = num.doubleValue
            guard dbl.isFinite else { return nil }
            return Int64(dbl.rounded())
        }
        if let s = raw as? String, let parsed = Double(s.trimmingCharacters(in: .whitespacesAndNewlines)), parsed.isFinite {
            return Int64(parsed.rounded())
        }
        return nil
    }

    static func extractInt(_ raw: Any?) -> Int? {
        extractInt64(raw).map { Int(clamping: $0) }
    }

    static func encodeJSONObject(_ obj: Any) throws -> String {
        guard JSONSerialization.isValidJSONObject(obj) else {
            throw ChatMessageStoreError.invalidJSON("object is not valid JSON")
        }
        let data = try JSONSerialization.data(withJSONObject: obj, options: [.sortedKeys])
        return String(decoding: data, as: UTF8.self)
    }

    static func encodeJSONScalarString(_ value: String) -> String {
        if let data = try? JSONSerialization.data(withJSONObject: [value], options: []),
           let arrText = String(data: data, encoding: .utf8),
           arrText.count >= 2 {
            return String(arrText.dropFirst().dropLast())
        }
        return "\"\""
    }

    static func decodeJSONScalarString(_ raw: String) -> String? {
        let wrapped = "[\(raw)]"
        guard let arr = (try? JSONSerialization.jsonObject(with: Data(wrapped.utf8))) as? [Any],
              let first = arr.first as? String else {
            return nil
        }
        return first
    }

    static func decodeJSONObject(_ text: String) -> [String: Any]? {
        (try? JSONSerialization.jsonObject(with: Data(text.utf8))) as? [String: Any]
    }

    static func decodeJSONArray(_ text: String) -> [Any]? {
        (try? JSONSerialization.jsonObject(with: Data(text.utf8))) as? [Any]
    }

    /// Strict deep JSON value equality that never conflates `Bool(false/true)` with `Int(0/1)`.
    static func jsonValuesEqual(_ lhs: Any, _ rhs: Any) -> Bool {
        if lhs is NSNull && rhs is NSNull { return true }
        if let lb = extractBool(lhs) {
            guard let rb = extractBool(rhs) else { return false }
            return lb == rb
        }
        if extractBool(rhs) != nil { return false }
        if let ls = lhs as? String, let rs = rhs as? String { return ls == rs }
        if let ln = lhs as? NSNumber, let rn = rhs as? NSNumber,
           !isCFBoolean(ln), !isCFBoolean(rn) {
            return abs(ln.doubleValue - rn.doubleValue) <= 1e-9
        }
        if let la = lhs as? [Any], let ra = rhs as? [Any] {
            guard la.count == ra.count else { return false }
            for i in 0..<la.count {
                if !jsonValuesEqual(la[i], ra[i]) { return false }
            }
            return true
        }
        if let ld = lhs as? [String: Any], let rd = rhs as? [String: Any] {
            guard ld.count == rd.count else { return false }
            for (k, lv) in ld {
                guard let rv = rd[k], jsonValuesEqual(lv, rv) else { return false }
            }
            return true
        }
        return false
    }
}
