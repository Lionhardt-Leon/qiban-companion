import Foundation

enum VoiceBreadcrumb {
    private static let lock = NSLock()

    private static func fileURL(in directory: URL? = nil) -> URL {
        let base = directory ?? FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
        return base.appendingPathComponent("speech-last-stage.json")
    }

    static func record(voice: String, stage: String, state: String, directory: URL? = nil) {
        let item: [String: String] = [
            "voice": String(voice.prefix(120)),
            "stage": stage,
            "state": state,
            "time": ISO8601DateFormatter().string(from: Date())
        ]
        lock.lock()
        defer { lock.unlock() }
        if let data = try? JSONSerialization.data(withJSONObject: item, options: [.sortedKeys]) {
            try? data.write(to: fileURL(in: directory), options: .atomic)
        }
    }

    static func markCancelledIfRunning(reason: String = "cancelled", directory: URL? = nil) {
        lock.lock()
        defer { lock.unlock() }
        let targetURL = fileURL(in: directory)
        guard let data = try? Data(contentsOf: targetURL),
              data.count < 4096,
              let current = (try? JSONSerialization.jsonObject(with: data)) as? [String: String],
              current["state"] == "running" else {
            return
        }
        let updated: [String: String] = [
            "voice": String((current["voice"] ?? "").prefix(120)),
            "stage": reason,
            "state": "cancelled",
            "time": ISO8601DateFormatter().string(from: Date())
        ]
        if let encoded = try? JSONSerialization.data(withJSONObject: updated, options: [.sortedKeys]) {
            try? encoded.write(to: targetURL, options: .atomic)
        }
    }

    static func latestRecord(in directory: URL?) -> [String: String]? {
        lock.lock()
        defer { lock.unlock() }
        guard let data = try? Data(contentsOf: fileURL(in: directory)), data.count < 4096 else {
            return nil
        }
        return (try? JSONSerialization.jsonObject(with: data)) as? [String: String]
    }

    static func previousStatus(in directory: URL?) -> String? {
        guard let item = latestRecord(in: directory), item["state"] == "running" else {
            return nil
        }
        return "上次本机合成未正常结束，停留阶段：" + (item["stage"] ?? "未知") + "。可先选择自动（稳定优先）后端。"
    }

    static var latestRecord: [String: String]? {
        latestRecord(in: nil)
    }

    static var previousStatus: String? {
        previousStatus(in: nil)
    }
}
