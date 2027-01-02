import Foundation

/// Pure policy, error mapping, event script encoding, and generation-fenced session state
/// for `OfficeVoiceNoteBridge` so XCTest can verify behavior deterministically without mic hardware.
enum OfficeVoiceNotePolicy {
    static let eventName = "qiban:office-voice-note"
    static let defaultLanguage = "zh-CN"

    static func normalizeLanguage(_ raw: String?) -> String {
        let cleaned = (raw ?? "")
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .replacingOccurrences(of: "_", with: "-")
        guard !cleaned.isEmpty, cleaned.count <= 32 else {
            return defaultLanguage
        }
        return cleaned
    }

    static func permissionDeniedPayload() -> [String: Any] {
        [
            "ok": false,
            "code": "not-allowed",
            "error": "未获得麦克风或语音识别权限，请在系统设置中开启。"
        ]
    }

    static func unsupportedPayload(
        _ message: String = "当前设备或系统语言暂不支持语音速记。"
    ) -> [String: Any] {
        [
            "ok": false,
            "unsupported": true,
            "code": "service-not-allowed",
            "error": message
        ]
    }

    static func mapErrorCode(domain: String, code: Int, description: String) -> String {
        if domain == "kAFAssistantErrorDomain" {
            switch code {
            case 1110: return "no-speech"
            case 1700: return "not-allowed"
            case 216, 301, 203: return "aborted"
            default: break
            }
        }
        let lower = description.lowercased()
        if lower.contains("permission") || lower.contains("denied") || lower.contains("not authorized") {
            return "not-allowed"
        }
        if lower.contains("network") || lower.contains("internet") || lower.contains("offline") {
            return "network"
        }
        if lower.contains("no speech") {
            return "no-speech"
        }
        if lower.contains("cancel") {
            return "aborted"
        }
        return "audio-capture"
    }

    static func eventDispatchScript(detail: [String: Any]) -> String? {
        guard JSONSerialization.isValidJSONObject(detail),
              let data = try? JSONSerialization.data(withJSONObject: detail),
              var json = String(data: data, encoding: .utf8) else {
            return nil
        }
        json = json
            .replacingOccurrences(of: "\u{2028}", with: "\\u2028")
            .replacingOccurrences(of: "\u{2029}", with: "\\u2029")
        return "window.dispatchEvent(new CustomEvent('\(eventName)',{detail:\(json)}));"
    }
}

struct OfficeVoiceNoteSessionState: Sendable {
    private(set) var generation: Int = 0
    private(set) var isActive: Bool = false
    private(set) var latestTranscript: String = ""

    mutating func beginPending() -> Int {
        generation &+= 1
        isActive = false
        latestTranscript = ""
        return generation
    }

    mutating func markStarted(generation ticket: Int) -> Bool {
        guard generation == ticket else { return false }
        isActive = true
        return true
    }

    mutating func recordTranscript(_ raw: String, generation ticket: Int) -> String? {
        guard generation == ticket, isActive else { return nil }
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        if !trimmed.isEmpty {
            latestTranscript = trimmed
        }
        return latestTranscript
    }

    mutating func finish(generation ticket: Int) -> (wasActive: Bool, transcript: String)? {
        guard generation == ticket else { return nil }
        let wasActive = isActive
        let transcript = latestTranscript
        isActive = false
        generation &+= 1
        return (wasActive, transcript)
    }

    mutating func forceStop() -> (wasActive: Bool, transcript: String) {
        let wasActive = isActive
        let transcript = latestTranscript
        isActive = false
        generation &+= 1
        return (wasActive, transcript)
    }
}
