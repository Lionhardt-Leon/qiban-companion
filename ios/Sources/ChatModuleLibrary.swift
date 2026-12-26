import Foundation
import CryptoKit

enum ChatShellConfig {
    static func builtInSiteURL(bundle: Bundle = .main) -> URL? {
        guard let dir = bundle.url(forResource: "chat-shell", withExtension: nil),
              FileManager.default.fileExists(atPath: dir.appendingPathComponent("index.html").path) else {
            return nil
        }
        return dir
    }
    static func resolveSiteRoot(bundle: Bundle = .main) -> URL? {
        builtInSiteURL(bundle: bundle)
    }
}

struct ChatModuleLibrary: Sendable {
    let directory:URL
    struct CapacityError: LocalizedError {
        var errorDescription: String? { "通讯记录超过容量，请先导出恢复副本。" }
    }
    private static let stateLock = NSLock()
    private let stateLimit: Int

    init(directory: URL? = nil, stateLimit: Int = 128 * 1024 * 1024) {
        self.stateLimit = stateLimit
        self.directory = directory ?? FileManager.default.urls(for:.applicationSupportDirectory,in:.userDomainMask)[0]
            .appendingPathComponent(AppIdentity.storageNamespace).appendingPathComponent("ChatModule",isDirectory:true)
    }
    var stateDirectory:URL {directory.appendingPathComponent("state",isDirectory:true)}
    private struct StateRecord: Codable { let key: String; let value: String }

    static func withStateLock<T>(_ body: () throws -> T) rethrows -> T {
        stateLock.lock()
        defer { stateLock.unlock() }
        return try body()
    }

    static func stateRecordFilename(forKey key: String) -> String {
        SHA256.hash(data: Data(key.utf8)).map { String(format: "%02x", $0) }.joined() + ".json"
    }

    func stateRecordURL(forKey key: String) -> URL {
        stateDirectory.appendingPathComponent(Self.stateRecordFilename(forKey: key))
    }

    /// Read a single raw key value from `ChatModule/state` under `stateLock` without scanning other keys.
    /// Does not modify or delete any file on disk.
    func readRawValue(forKey key: String) throws -> String? {
        Self.stateLock.lock()
        defer { Self.stateLock.unlock() }
        let file = stateRecordURL(forKey: key)
        guard FileManager.default.fileExists(atPath: file.path) else { return nil }
        guard let size = try file.resourceValues(forKeys: [.fileSizeKey]).fileSize,
              size <= 6 * 64 * 1024 * 1024 + 4096 else {
            throw CapacityError()
        }
        let data = try Data(contentsOf: file, options: .mappedIfSafe)
        let record = try JSONDecoder().decode(StateRecord.self, from: data)
        guard record.key == key else { return nil }
        return record.value
    }

    private func filesAndBytes() throws -> (files: [URL], bytes: Int, sizesByName: [String: Int]) {
        let fm = FileManager.default
        let rawEntries: [URL]
        do {
            rawEntries = try fm.contentsOfDirectory(at: stateDirectory, includingPropertiesForKeys: [.fileSizeKey])
        } catch let err as NSError
            where err.domain == NSCocoaErrorDomain
                && (err.code == NSFileReadNoSuchFileError || err.code == NSFileNoSuchFileError) {
            return ([], 0, [:])
        }
        let files = rawEntries.filter { $0.pathExtension == "json" }
        var bytes = 0
        var sizesByName: [String: Int] = [:]
        sizesByName.reserveCapacity(files.count)
        for file in files {
            let size = try file.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0
            sizesByName[file.lastPathComponent] = size
            bytes += size
        }
        return (files, bytes, sizesByName)
    }
    private func readDefaultBaseLocked(existingNames: Set<String>? = nil) -> String {
        var settingsMap: [String: String] = [:]
        for key in ["fritia_settings", "fritia-settings"] {
            let name = SHA256.hash(data: Data(key.utf8)).map { String(format: "%02x", $0) }.joined() + ".json"
            if let existingNames, !existingNames.contains(name) { continue }
            let file = stateDirectory.appendingPathComponent(name)
            guard let data = try? Data(contentsOf: file, options: .mappedIfSafe),
                  let rec = try? JSONDecoder().decode(StateRecord.self, from: data) else { continue }
            settingsMap[rec.key] = rec.value
        }
        return ChatModuleVault.resolveDefaultBase(from: settingsMap)
    }
    private func protectedRecord(_ file: URL, defaultBase: String = "", store: ((String, Data) throws -> Void)? = nil) throws -> (StateRecord, Data?) {
        // Older writers limited the unescaped UTF-8 value. JSON escapes can use six bytes.
        guard let size = try file.resourceValues(forKeys:[.fileSizeKey]).fileSize,
              size <= 6 * 64 * 1024 * 1024 + 4096 else { throw CapacityError() }
        let record = try JSONDecoder().decode(StateRecord.self,from:Data(contentsOf:file,options:.mappedIfSafe))
        let value = try ChatModuleVault.protect(record.value,key:record.key,defaultBase:defaultBase,store:store)
        guard value != record.value else { return (record,nil) }
        let safe = StateRecord(key:record.key,value:value)
        return (safe,try JSONEncoder().encode(safe))
    }
    func state(vaultStore: ((String, Data) throws -> Void)? = nil) throws -> [String:String] {
        Self.stateLock.lock()
        defer { Self.stateLock.unlock() }
        let (files, bytes, sizesByName) = try filesAndBytes()
        guard bytes <= stateLimit else { throw CapacityError() }
        let defaultBase = readDefaultBaseLocked(existingNames: Set(sizesByName.keys))
        var total = bytes
        var result: [String: String] = [:]
        for file in files {
            let (record, updated) = try protectedRecord(file, defaultBase: defaultBase, store: vaultStore)
            if let updated {
                let previous = sizesByName[file.lastPathComponent] ?? 0
                total += updated.count - previous
                guard total <= stateLimit else { throw CapacityError() }
                try updated.write(to: file, options: [.atomic, .completeFileProtection])
            }
            result[record.key] = record.value
        }
        return result
    }
    @discardableResult func persist(key:String,value:String?) throws -> String? {
        guard (key.hasPrefix("fritia_") || key.hasPrefix("fritia-")), key.count<=200,
              (value?.utf8.count ?? 0)<=64*1024*1024 else { throw CapacityError() }
        let name=SHA256.hash(data:Data(key.utf8)).map{String(format:"%02x",$0)}.joined()+".json"
        let file = stateDirectory.appendingPathComponent(name)
        let defaultBase:String = {
            guard key == "fritia_qiban_group_pool_v1" else { return "" }
            Self.stateLock.lock(); defer { Self.stateLock.unlock() }
            return readDefaultBaseLocked()
        }()
        let safeValue = try value.map { try ChatModuleVault.protect($0,key:key,defaultBase:defaultBase) }
        let encoded = try safeValue.map { try JSONEncoder().encode(StateRecord(key:key,value:$0)) }
        Self.stateLock.lock(); defer { Self.stateLock.unlock() }
        let fm = FileManager.default
        if let encoded {
            let (_, total, sizesByName) = try filesAndBytes()
            let old = sizesByName[name] ?? 0
            guard total - old + encoded.count <= stateLimit || (total > stateLimit && encoded.count < old)
                else { throw CapacityError() }
            try fm.createDirectory(at: stateDirectory, withIntermediateDirectories: true)
            try encoded.write(to: file, options: [.atomic, .completeFileProtection])
        } else {
            do {
                try fm.removeItem(at: file)
            } catch let err as NSError
                where err.domain == NSCocoaErrorDomain
                    && (err.code == NSFileNoSuchFileError || err.code == NSFileReadNoSuchFileError) {
                // Already absent on disk; nothing to remove.
            }
        }
        return safeValue
    }

    // Recovery does not load the whole workspace and leaves the source directory intact.
    func exportStateRecords(to output: URL) throws {
        Self.stateLock.lock(); defer { Self.stateLock.unlock() }
        try FileManager.default.createDirectory(at:output,withIntermediateDirectories:true)
        let (files, _, sizesByName) = try filesAndBytes()
        let defaultBase = readDefaultBaseLocked(existingNames: Set(sizesByName.keys))
        for file in files {
            try autoreleasepool {
                let (record,safe) = try protectedRecord(file,defaultBase:defaultBase)
                guard !ChatModuleVault.isExcludedFromExport(record.key) else { return }
                let target = output.appendingPathComponent(file.lastPathComponent)
                if let safe { try safe.write(to:target,options:[.atomic,.completeFileProtection]) }
                else { try FileManager.default.copyItem(at:file,to:target) }
            }
        }
    }
    /// Lightweight metadata audit of ChatModule/state without exposing values.
    func auditStateSummary() -> (totalBytes: Int, keyCount: Int, keySizes: [(key: String, bytes: Int)], plaintextLeakKeys: [String]) {
        Self.stateLock.lock(); defer { Self.stateLock.unlock() }
        guard let (files, total, _) = try? filesAndBytes() else { return (0, 0, [], []) }
        var sizes: [(key: String, bytes: Int)] = []
        var leaked: [String] = []
        for file in files {
            autoreleasepool {
                let fileSize = (try? file.resourceValues(forKeys:[.fileSizeKey]).fileSize) ?? 0
                guard fileSize <= 6 * 64 * 1024 * 1024 + 4096,
                      let data = try? Data(contentsOf: file, options: .mappedIfSafe),
                      let rec = try? JSONDecoder().decode(StateRecord.self, from: data) else { return }
                sizes.append((rec.key, rec.value.utf8.count))
                if ChatModuleVault.protectedKeys.contains(rec.key),
                   ChatModuleVault.hasPlaintextSecret(rec.value, key: rec.key) {
                    leaked.append(rec.key)
                }
            }
        }
        sizes.sort { $0.bytes > $1.bytes }
        return (total, sizes.count, sizes, leaked.sorted())
    }
}
