import CryptoKit
import Foundation
import Security

enum LanTransferTarget: String, Equatable, Sendable {
    case kb
    case inbox
}

enum LanTransferErrorCode: String, Equatable, Sendable {
    case unauthorized = "UNAUTHORIZED"
    case pinLocked = "PIN_LOCKED"
    case sessionExpired = "SESSION_EXPIRED"
    case invalidTarget = "INVALID_TARGET"
    case pathTraversal = "PATH_TRAVERSAL"
    case unsupportedExtension = "UNSUPPORTED_EXTENSION"
    case fileTooLarge = "FILE_TOO_LARGE"
    case invalidMagic = "INVALID_MAGIC"
    case badRequest = "BAD_REQUEST"
    case lanUnavailable = "LAN_UNAVAILABLE"
    case notFound = "NOT_FOUND"
    case importFailed = "IMPORT_FAILED"
}

struct LanTransferError: Error, LocalizedError, Equatable, Sendable {
    let httpStatus: String
    let code: LanTransferErrorCode
    let message: String
    let retryAfterSeconds: Int?
    let remainingAttempts: Int?

    var errorDescription: String? { message }

    init(
        httpStatus: String,
        code: LanTransferErrorCode,
        message: String,
        retryAfterSeconds: Int? = nil,
        remainingAttempts: Int? = nil
    ) {
        self.httpStatus = httpStatus
        self.code = code
        self.message = message
        self.retryAfterSeconds = retryAfterSeconds
        self.remainingAttempts = remainingAttempts
    }

    func toPayload() -> [String: Any] {
        var out: [String: Any] = [
            "ok": false,
            "code": code.rawValue,
            "error": message
        ]
        if let retryAfterSeconds {
            out["locked"] = true
            out["lockedRemainingSeconds"] = retryAfterSeconds
        }
        if let remainingAttempts {
            out["remainingAttempts"] = remainingAttempts
        }
        return out
    }
}

enum LanTransferPinOutcome: Equatable, Sendable {
    case ok
    case expired
    case invalid(remainingAttempts: Int)
    case locked(remainingSeconds: Int)
}

/// Pure, deterministic PIN & 15-minute idle expiration state machine.
struct LanTransferPinGate: Sendable {
    private(set) var pin: String
    private(set) var failedAttempts: Int = 0
    private(set) var lockedUntil: TimeInterval?
    private(set) var expiresAt: TimeInterval

    init(pin: String, now: TimeInterval) {
        self.pin = pin
        self.expiresAt = now + LanTransferPolicy.idleTimeoutSeconds
    }

    func remainingIdleSeconds(now: TimeInterval) -> Int {
        max(0, Int(ceil(expiresAt - now)))
    }

    func lockedRemainingSeconds(now: TimeInterval) -> Int {
        guard let lockedUntil, lockedUntil > now else { return 0 }
        return max(1, Int(ceil(lockedUntil - now)))
    }

    func isExpired(now: TimeInterval) -> Bool {
        now >= expiresAt
    }

    mutating func touch(now: TimeInterval) {
        expiresAt = now + LanTransferPolicy.idleTimeoutSeconds
    }

    mutating func rotatePin(newPin: String, now: TimeInterval) {
        pin = newPin
        failedAttempts = 0
        lockedUntil = nil
        expiresAt = now + LanTransferPolicy.idleTimeoutSeconds
    }

    mutating func verify(providedPin: String?, now: TimeInterval) -> LanTransferPinOutcome {
        if now >= expiresAt {
            return .expired
        }
        if let lockedUntil {
            if now < lockedUntil {
                return .locked(remainingSeconds: max(1, Int(ceil(lockedUntil - now))))
            }
            self.lockedUntil = nil
            self.failedAttempts = 0
        }
        let candidate = (providedPin ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        if !candidate.isEmpty && LanTransferPolicy.constantTimeEquals(candidate, pin) {
            failedAttempts = 0
            lockedUntil = nil
            expiresAt = now + LanTransferPolicy.idleTimeoutSeconds
            return .ok
        }
        failedAttempts += 1
        if failedAttempts >= LanTransferPolicy.maxFailedPinAttempts {
            failedAttempts = 0
            let lockSec = LanTransferPolicy.pinLockoutSeconds
            lockedUntil = now + lockSec
            return .locked(remainingSeconds: Int(lockSec))
        }
        return .invalid(remainingAttempts: max(0, LanTransferPolicy.maxFailedPinAttempts - failedAttempts))
    }
}

/// Core security contract: limits, CSPRNG PIN generation, constant-time compare,
/// upload allowlist/path-traversal guards, and magic-byte validation.
enum LanTransferPolicy {
    static let preferredPorts: [UInt16] = Array(49188...49198)
    static let idleTimeoutSeconds: TimeInterval = 15 * 60
    static let maxUploadDurationSeconds: TimeInterval = 10 * 60
    static let writeTimeoutSeconds: TimeInterval = 15.0
    static let maxFailedPinAttempts = 5
    static let pinLockoutSeconds: TimeInterval = 60
    static let streamChunkBytes = 65_536
    static let maxHeaderBytes = 16_384
    static let orphanPartMaxAgeSeconds: TimeInterval = 24 * 60 * 60
    static let kbMaxBytes: UInt64 = 32 * 1024 * 1024
    static let inboxBackupMaxBytes: UInt64 = 64 * 1024 * 1024
    static let inboxPackMaxBytes: UInt64 = 512 * 1024 * 1024

    static let kbAllowedExtensions: Set<String> = ["txt", "md", "docx", "zip", "pdf"]
    static let inboxAllowedExtensions: Set<String> = [
        "qbackup", "qchat", "qvoice", "snowbreak", "qstage", "qmotion", "qcards"
    ]

    static func generatePin() -> String {
        let bound: UInt32 = 1_000_000
        let limit = UInt32.max - (UInt32.max % bound)
        var raw: UInt32 = 0
        while true {
            let status = SecRandomCopyBytes(kSecRandomDefault, MemoryLayout<UInt32>.size, &raw)
            if status == errSecSuccess && raw < limit {
                return String(format: "%06u", raw % bound)
            }
            if status != errSecSuccess {
                return String(format: "%06u", UInt32.random(in: 0..<bound))
            }
        }
    }

    static func constantTimeEquals(_ lhs: String, _ rhs: String) -> Bool {
        let a = Array(SHA256.hash(data: Data(lhs.utf8)))
        let b = Array(SHA256.hash(data: Data(rhs.utf8)))
        guard a.count == b.count else { return false }
        var diff: UInt8 = 0
        for idx in 0..<a.count {
            diff |= a[idx] ^ b[idx]
        }
        return diff == 0
    }

    static func maxSizesSummary() -> [String: Any] {
        ["kbBytes": kbMaxBytes, "backupBytes": inboxBackupMaxBytes, "packBytes": inboxPackMaxBytes]
    }

    static func validateUploadSpec(
        rawTarget: String?,
        rawFileName: String?
    ) throws -> (target: LanTransferTarget, cleanName: String, ext: String, maxBytes: UInt64) {
        let key = (rawTarget ?? "").trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard let target = LanTransferTarget(rawValue: key) else {
            throw LanTransferError(httpStatus: "400 Bad Request", code: .invalidTarget, message: "无效的上传目标（仅支持 kb 或 inbox）。")
        }
        let (cleanName, ext) = try sanitizeFilename(rawFileName ?? "")
        let maxBytes = try maxAllowedBytes(target: target, ext: ext)
        return (target, cleanName, ext, maxBytes)
    }

    static func sanitizeFilename(_ rawHeader: String) throws -> (cleanName: String, ext: String) {
        let trimmed = rawHeader.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else {
            throw LanTransferError(httpStatus: "400 Bad Request", code: .badRequest, message: "缺少文件名。")
        }
        let decoded = trimmed.removingPercentEncoding ?? trimmed
        if decoded.contains("\0") || decoded.contains("/") || decoded.contains("\\") || decoded.contains("..") || decoded.contains(":") {
            throw LanTransferError(httpStatus: "400 Bad Request", code: .pathTraversal, message: "文件名包含非法路径分隔符或穿越片段，已拦截。")
        }
        let forbidden: Set<UnicodeScalar> = ["\"", "<", ">", "|", "*", "?"]
        var cleaned = ""
        for scalar in decoded.unicodeScalars {
            if scalar.value < 0x20 || scalar.value == 0x7F || forbidden.contains(scalar)
                || LanTransferHttpGuards.isBidiControlScalar(scalar) {
                continue
            }
            cleaned.unicodeScalars.append(scalar)
        }
        cleaned = cleaned.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !cleaned.isEmpty, cleaned != ".", cleaned != "..", !cleaned.contains(".."), cleaned.utf8.count <= 180 else {
            throw LanTransferError(httpStatus: "400 Bad Request", code: .pathTraversal, message: "文件名无效或过长。")
        }
        let ext = (cleaned as NSString).pathExtension.lowercased()
        guard !ext.isEmpty else {
            throw LanTransferError(httpStatus: "400 Bad Request", code: .unsupportedExtension, message: "文件缺少扩展名。")
        }
        return (cleaned, ext)
    }

    static func sanitizeKbFolderName(_ rawHeader: String?) -> String? {
        guard let rawHeader else { return nil }
        let decoded = (rawHeader.removingPercentEncoding ?? rawHeader).trimmingCharacters(in: .whitespacesAndNewlines)
        guard !decoded.isEmpty else { return nil }
        let forbidden: Set<UnicodeScalar> = ["/", "\\", ":", "*", "?", "\"", "<", ">", "|"]
        var out = ""
        for scalar in decoded.unicodeScalars where out.count < 60 {
            if scalar.value < 0x20 || scalar.value == 0x7F || forbidden.contains(scalar)
                || LanTransferHttpGuards.isBidiControlScalar(scalar) {
                continue
            }
            out.unicodeScalars.append(scalar)
        }
        let clean = out.trimmingCharacters(in: .whitespacesAndNewlines)
        return clean.isEmpty ? nil : clean
    }

    static func maxAllowedBytes(target: LanTransferTarget, ext: String) throws -> UInt64 {
        let lower = ext.lowercased()
        switch target {
        case .kb:
            guard kbAllowedExtensions.contains(lower) else {
                throw LanTransferError(httpStatus: "400 Bad Request", code: .unsupportedExtension, message: "知识库仅支持 .txt / .md / .docx / .zip / .pdf 文件。")
            }
            return kbMaxBytes
        case .inbox:
            guard inboxAllowedExtensions.contains(lower) else {
                throw LanTransferError(httpStatus: "400 Bad Request", code: .unsupportedExtension, message: "收件箱不支持 .\((lower.isEmpty ? "未知" : lower)) 格式文件。")
            }
            return (lower == "qbackup" || lower == "qchat") ? inboxBackupMaxBytes : inboxPackMaxBytes
        }
    }

    static func validateMagicBytes(at fileURL: URL, target: LanTransferTarget, ext: String) throws {
        let handle = try FileHandle(forReadingFrom: fileURL)
        defer { try? handle.close() }
        let prefix = try handle.read(upToCount: 4096) ?? Data()
        guard !prefix.isEmpty else {
            throw LanTransferError(httpStatus: "400 Bad Request", code: .invalidMagic, message: "上传文件为空。")
        }
        let bytes = Array(prefix)
        let isZip = bytes.count >= 4 && bytes[0] == 0x50 && bytes[1] == 0x4B && bytes[2] == 0x03 && bytes[3] == 0x04
        let isJson = startsWithJsonObjectBrace(bytes)
        let lower = ext.lowercased()
        switch lower {
        case "zip", "docx", "qchat", "qvoice", "snowbreak", "qstage", "qcards":
            guard isZip else {
                throw LanTransferError(httpStatus: "400 Bad Request", code: .invalidMagic, message: ".\(lower) 文件魔数校验失败（需有效 ZIP 头）。")
            }
        case "qbackup":
            guard isZip || isJson else {
                throw LanTransferError(httpStatus: "400 Bad Request", code: .invalidMagic, message: ".qbackup 文件魔数校验失败（需 v2 ZIP 或 v1 JSON 头）。")
            }
        case "qmotion":
            guard isJson else {
                throw LanTransferError(httpStatus: "400 Bad Request", code: .invalidMagic, message: ".qmotion 文件魔数校验失败（需有效 JSON 对象）。")
            }
        case "txt", "md":
            guard target == .kb, !bytes.contains(0x00) else {
                throw LanTransferError(httpStatus: "400 Bad Request", code: .invalidMagic, message: "文本文件包含非法二进制字节，已拒绝。")
            }
        case "pdf":
            guard target == .kb, OfflinePdfExtractor.isValidPdfHeader(prefix) else {
                throw LanTransferError(httpStatus: "400 Bad Request", code: .invalidMagic, message: ".pdf 文件魔数校验失败（需有效 %PDF- 头）。")
            }
        default:
            throw LanTransferError(httpStatus: "400 Bad Request", code: .unsupportedExtension, message: "不支持的文件扩展名。")
        }
    }

    static func kindMeta(for ext: String) -> (kind: String, label: String) {
        switch ext.lowercased() {
        case "qbackup": return ("backup", "完整备份包")
        case "qvoice": return ("voice", "离线语音包")
        case "snowbreak": return ("model", "3D 角色包")
        case "qstage": return ("portrait", "2D 动态立绘")
        case "qmotion": return ("motion", "3D 通用动作包")
        case "qcards": return ("cards", "牌桌视听包")
        case "qchat": return ("chat", "旧版通讯包")
        default: return ("unknown", "未知文件")
        }
    }

    private static func startsWithJsonObjectBrace(_ bytes: [UInt8]) -> Bool {
        var idx = 0
        if bytes.count >= 3 && bytes[0] == 0xEF && bytes[1] == 0xBB && bytes[2] == 0xBF {
            idx = 3
        }
        while idx < bytes.count {
            let b = bytes[idx]
            if b == 0x20 || b == 0x09 || b == 0x0A || b == 0x0D {
                idx += 1
                continue
            }
            return b == 0x7B
        }
        return false
    }
}
