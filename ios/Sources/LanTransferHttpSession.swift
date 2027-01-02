import Foundation
import Network

struct LanTransferStatusSnapshot: Sendable {
    let running: Bool
    let port: UInt16
    let urls: [String]
    let pin: String
    let expiresAtMs: Int64
    let remainingSeconds: Int
    let lockedRemainingSeconds: Int
    let lanUnavailable: Bool
    let lanWarning: String

    func toDictionary(
        inboxItems: [LanTransferInboxItem],
        kbRecords: [LanTransferKbRecord]
    ) -> [String: Any] {
        [
            "ok": true,
            "running": running,
            "port": Int(port),
            "url": urls.first ?? "",
            "urls": urls,
            "pin": pin,
            "expiresAtMs": expiresAtMs,
            "remainingSeconds": remainingSeconds,
            "lockedRemainingSeconds": lockedRemainingSeconds,
            "lanUnavailable": lanUnavailable,
            "lanWarning": lanWarning,
            "inboxItems": inboxItems.map { $0.toDictionary() },
            "kbRecords": kbRecords.map { $0.toDictionary() }
        ]
    }
}

/// Per-connection HTTP header parser, 64 KiB O(1)-memory streaming upload state,
/// upload finalization worker, and response framing helpers for `LanTransferServer`.
final class LanTransferHttpSession: @unchecked Sendable {
    struct FinalizeSpec: Sendable {
        let target: LanTransferTarget
        let cleanName: String
        let ext: String
        let folderName: String?
        let partURL: URL
        let written: UInt64
    }

    struct UploadState {
        let target: LanTransferTarget
        let cleanName: String
        let ext: String
        let folderName: String?
        let expectedLength: UInt64
        let maxBytes: UInt64
        let partURL: URL
        let handle: FileHandle
        let uploadDeadline: TimeInterval
        var written: UInt64 = 0
        var bytesSinceLastTouch: UInt64 = 0

        func makeFinalizeSpec() -> FinalizeSpec {
            FinalizeSpec(
                target: target,
                cleanName: cleanName,
                ext: ext,
                folderName: folderName,
                partURL: partURL,
                written: written
            )
        }
    }

    let id = UUID()
    let connection: NWConnection
    var headerBuffer = Data()
    var upload: UploadState?
    var closed = false
    var timeoutItem: DispatchWorkItem?

    init(connection: NWConnection) {
        self.connection = connection
    }

    func cleanupUploadTempFile() {
        guard let up = upload else { return }
        try? up.handle.close()
        try? FileManager.default.removeItem(at: up.partURL)
        upload = nil
    }

    func cancelAndCleanup() {
        closed = true
        timeoutItem?.cancel()
        timeoutItem = nil
        cleanupUploadTempFile()
        connection.cancel()
    }

    static func parseHeaders(_ lines: [String]) -> [String: String] {
        (try? LanTransferHttpGuards.parseHeadersStrict(lines)) ?? [:]
    }

    static func parseHeadersStrict(_ lines: [String]) throws -> [String: String] {
        try LanTransferHttpGuards.parseHeadersStrict(lines)
    }

    static func isSameOrigin(origin: String, host: String) -> Bool {
        guard let url = URL(string: origin),
              url.scheme?.lowercased() == "http",
              url.user == nil,
              url.password == nil,
              let originHost = url.host?.lowercased() else {
            return false
        }
        let expected = url.port.map { "\(originHost):\($0)" } ?? originHost
        return expected == host.lowercased()
    }

    static func prepareUploadState(
        headers: [String: String],
        inboxStore: LanTransferInboxStore,
        now: TimeInterval = Date().timeIntervalSince1970
    ) throws -> UploadState {
        guard headers["transfer-encoding"] == nil,
              let lenStr = headers["content-length"],
              let contentLen = UInt64(lenStr),
              contentLen > 0 else {
            throw LanTransferError(
                httpStatus: "400 Bad Request",
                code: .badRequest,
                message: "缺少有效的 Content-Length。"
            )
        }
        let spec = try LanTransferPolicy.validateUploadSpec(
            rawTarget: headers["x-upload-target"],
            rawFileName: headers["x-file-name"]
        )
        guard contentLen <= spec.maxBytes else {
            let mb = spec.maxBytes / (1024 * 1024)
            throw LanTransferError(
                httpStatus: "413 Payload Too Large",
                code: .fileTooLarge,
                message: "文件超过大小上限（最大 \(mb) MiB）。"
            )
        }
        let partURL = try inboxStore.createPartFile()
        let handle = try FileHandle(forWritingTo: partURL)
        return UploadState(
            target: spec.target,
            cleanName: spec.cleanName,
            ext: spec.ext,
            folderName: LanTransferPolicy.sanitizeKbFolderName(headers["x-kb-folder"]),
            expectedLength: contentLen,
            maxBytes: spec.maxBytes,
            partURL: partURL,
            handle: handle,
            uploadDeadline: now + LanTransferPolicy.maxUploadDurationSeconds
        )
    }

    static func finalizeUploadOffQueue(
        spec: FinalizeSpec,
        inboxStore: LanTransferInboxStore,
        kbStagingRoot: URL,
        kbImporter: LanTransferServer.KbImportHandler
    ) -> (status: String, bodyData: Data) {
        do {
            try LanTransferPolicy.validateMagicBytes(
                at: spec.partURL,
                target: spec.target,
                ext: spec.ext
            )
            if spec.target == .kb {
                try FileManager.default.createDirectory(
                    at: kbStagingRoot,
                    withIntermediateDirectories: true
                )
                let staged = kbStagingRoot.appendingPathComponent(
                    "lan_\(UUID().uuidString.lowercased()).\(spec.ext)"
                )
                try FileManager.default.moveItem(at: spec.partURL, to: staged)
                defer { try? FileManager.default.removeItem(at: staged) }
                let kbRes = try kbImporter(staged, spec.cleanName, spec.folderName)
                let folder = kbRes["folder"] as? [String: Any] ?? [:]
                let rec = inboxStore.recordKbImport(
                    folderId: (folder["folderId"] as? String) ?? "",
                    folderName: (folder["name"] as? String) ?? (spec.folderName ?? spec.cleanName),
                    filename: spec.cleanName,
                    chapterCount: (folder["chapterCount"] as? NSNumber)?.intValue ?? 0,
                    totalChars: (folder["totalChars"] as? NSNumber)?.intValue ?? 0
                )
                let body = encodeJson([
                    "ok": true,
                    "target": "kb",
                    "folder": folder,
                    "record": rec.toDictionary()
                ])
                return ("200 OK", body)
            }
            let item = try inboxStore.commitInboxItem(
                fromPart: spec.partURL,
                filename: spec.cleanName,
                ext: spec.ext,
                sizeBytes: spec.written
            )
            let body = encodeJson([
                "ok": true,
                "target": "inbox",
                "item": item.toDictionary()
            ])
            return ("200 OK", body)
        } catch let err as LanTransferError {
            try? FileManager.default.removeItem(at: spec.partURL)
            return (err.httpStatus, encodeJson(err.toPayload()))
        } catch {
            try? FileManager.default.removeItem(at: spec.partURL)
            return ("400 Bad Request", encodeJson(["ok": false, "error": error.localizedDescription]))
        }
    }

    static func buildHtmlResponse(_ htmlData: Data) -> Data {
        let head = "HTTP/1.1 200 OK\r\n"
            + "Content-Type: text/html; charset=utf-8\r\n"
            + "Content-Length: \(htmlData.count)\r\n"
            + "Cache-Control: no-store\r\n"
            + "X-Content-Type-Options: nosniff\r\n"
            + "X-Frame-Options: DENY\r\n"
            + "Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'\r\n"
            + "Connection: close\r\n\r\n"
        var out = Data(head.utf8)
        out.append(htmlData)
        return out
    }

    static func buildJsonResponse(
        status: String,
        bodyData: Data,
        extraHeaders: [String: String] = [:]
    ) -> Data {
        var head = "HTTP/1.1 \(status)\r\n"
            + "Content-Type: application/json; charset=utf-8\r\n"
            + "Content-Length: \(bodyData.count)\r\n"
            + "Cache-Control: no-store\r\n"
            + "X-Content-Type-Options: nosniff\r\n"
        for (k, v) in extraHeaders {
            head += "\(k): \(v)\r\n"
        }
        head += "Connection: close\r\n\r\n"
        var out = Data(head.utf8)
        out.append(bodyData)
        return out
    }

    static func encodeJson(_ payload: [String: Any]) -> Data {
        (try? JSONSerialization.data(withJSONObject: payload)) ?? Data("{}".utf8)
    }

    static func writeChunks(_ data: Data, to handle: FileHandle, maxCount: Int) throws {
        let limit = min(max(0, maxCount), data.count)
        let base = data.startIndex
        var offset = 0
        while offset < limit {
            let end = min(limit, offset + LanTransferPolicy.streamChunkBytes)
            try autoreleasepool {
                try handle.write(contentsOf: data[(base + offset)..<(base + end)])
            }
            offset = end
        }
    }
}
