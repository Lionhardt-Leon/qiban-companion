import Foundation
import Network

/// HTTP request routing, PIN gate enforcement, and 64 KiB streaming upload receive loop
/// for `LanTransferServer`. All methods execute on `LanTransferServer.queue`.
extension LanTransferServer {
    func receiveHeadersLocked(_ session: LanTransferHttpSession) {
        session.connection.receive(
            minimumIncompleteLength: 1,
            maximumLength: LanTransferPolicy.streamChunkBytes
        ) { [weak self, weak session] chunk, _, complete, error in
            guard let self, let session, !session.closed else { return }
            if error != nil {
                self.closeSessionLocked(session)
                return
            }
            if let chunk, !chunk.isEmpty {
                session.headerBuffer.append(chunk)
            }
            if let sep = session.headerBuffer.range(of: Data("\r\n\r\n".utf8)) {
                guard sep.lowerBound <= LanTransferPolicy.maxHeaderBytes else {
                    self.sendJSONLocked(
                        session,
                        status: "431 Request Header Fields Too Large",
                        payload: ["ok": false, "error": "请求头过大。"]
                    )
                    return
                }
                let headText = String(decoding: session.headerBuffer[..<sep.lowerBound], as: UTF8.self)
                let bodyPrefix = Data(session.headerBuffer[sep.upperBound...])
                session.headerBuffer.removeAll(keepingCapacity: false)
                self.routeRequestLocked(session, headText: headText, bodyPrefix: bodyPrefix)
                return
            }
            if session.headerBuffer.count > LanTransferPolicy.maxHeaderBytes || complete {
                self.closeSessionLocked(session)
                return
            }
            self.receiveHeadersLocked(session)
        }
    }

    private func routeRequestLocked(_ session: LanTransferHttpSession, headText: String, bodyPrefix: Data) {
        let lines = headText.components(separatedBy: "\r\n")
        let parts = (lines.first ?? "").split(separator: " ")
        guard parts.count >= 2 else {
            sendJSONLocked(session, status: "400 Bad Request", payload: ["ok": false, "error": "请求格式无效。"])
            return
        }
        let method = String(parts[0]).uppercased()
        let rawPath = String(parts[1]).split(separator: "?", maxSplits: 1).first.map(String.init) ?? "/"
        let headers: [String: String]
        do {
            headers = try LanTransferHttpSession.parseHeadersStrict(lines)
        } catch let err as LanTransferError {
            sendJSONLocked(session, status: err.httpStatus, payload: err.toPayload())
            return
        } catch {
            sendJSONLocked(session, status: "400 Bad Request", payload: ["ok": false, "error": "请求头无效。"])
            return
        }

        if let originErr = validateRequestOrigin(headers: headers) {
            sendJSONLocked(session, status: originErr.status, payload: ["ok": false, "error": originErr.message])
            return
        }
        if method == "GET" && (rawPath == "/" || rawPath == "/index.html") {
            let htmlResp = LanTransferHttpSession.buildHtmlResponse(LanTransferHtmlPage.htmlData)
            sendRawAndCloseLocked(session, response: htmlResp)
            return
        }
        if rawPath != "/api/ping" && rawPath != "/api/upload" {
            sendJSONLocked(session, status: "404 Not Found", payload: ["ok": false, "error": "接口不存在。"])
            return
        }
        if let pinErr = verifyPinLocked(headers["x-qiban-pin"]) {
            let extra = pinErr.retryAfterSeconds.map { ["Retry-After": String($0)] } ?? [:]
            sendJSONLocked(session, status: pinErr.httpStatus, payload: pinErr.toPayload(), extraHeaders: extra)
            return
        }
        if method == "GET" && rawPath == "/api/ping" {
            let now = clock()
            sendJSONLocked(session, status: "200 OK", payload: [
                "ok": true,
                "maxSizes": LanTransferPolicy.maxSizesSummary(),
                "expiresAtMs": Int64((gate?.expiresAt ?? now) * 1000.0),
                "remainingSeconds": gate?.remainingIdleSeconds(now: now) ?? 0
            ])
            return
        }
        guard method == "POST" && rawPath == "/api/upload" else {
            sendJSONLocked(session, status: "405 Method Not Allowed", payload: ["ok": false, "error": "请求方法不支持。"])
            return
        }
        do {
            session.upload = try LanTransferHttpSession.prepareUploadState(
                headers: headers,
                inboxStore: inboxStore,
                now: clock()
            )
            try appendUploadLocked(session, data: bodyPrefix)
        } catch let err as LanTransferError {
            sendJSONLocked(session, status: err.httpStatus, payload: err.toPayload())
        } catch {
            sendJSONLocked(session, status: "500 Internal Server Error", payload: ["ok": false, "error": error.localizedDescription])
        }
    }

    private func verifyPinLocked(_ provided: String?) -> LanTransferError? {
        let now = clock()
        guard var currentGate = gate else {
            return LanTransferError(httpStatus: "410 Gone", code: .sessionExpired, message: "快传服务已关闭。")
        }
        let outcome = currentGate.verify(providedPin: provided, now: now)
        gate = currentGate
        switch outcome {
        case .ok:
            return nil
        case .expired:
            stopLocked()
            return LanTransferError(httpStatus: "410 Gone", code: .sessionExpired, message: "快传会话已超过 15 分钟自动关闭。")
        case .invalid(let rem):
            return LanTransferError(
                httpStatus: "401 Unauthorized",
                code: .unauthorized,
                message: "PIN 校验失败（剩余 \(rem) 次尝试）。",
                remainingAttempts: rem
            )
        case .locked(let sec):
            return LanTransferError(
                httpStatus: "429 Too Many Requests",
                code: .pinLocked,
                message: "PIN 连续错误 5 次，已锁定 \(sec) 秒。",
                retryAfterSeconds: sec
            )
        }
    }

    private func appendUploadLocked(_ session: LanTransferHttpSession, data: Data) throws {
        guard var up = session.upload else { return }
        let now = clock()
        if now > up.uploadDeadline {
            throw LanTransferError(httpStatus: "408 Request Timeout", code: .badRequest, message: "上传超时（超过 10 分钟限制）。")
        }
        if !data.isEmpty {
            let remain = up.expectedLength >= up.written ? (up.expectedLength - up.written) : 0
            if UInt64(data.count) > remain || up.written + UInt64(data.count) > up.maxBytes {
                throw LanTransferError(httpStatus: "413 Payload Too Large", code: .fileTooLarge, message: "上传数据超出大小上限。")
            }
            try LanTransferHttpSession.writeChunks(data, to: up.handle, maxCount: data.count)
            up.written += UInt64(data.count)
            up.bytesSinceLastTouch += UInt64(data.count)
            if up.bytesSinceLastTouch >= UInt64(LanTransferPolicy.streamChunkBytes) {
                up.bytesSinceLastTouch = 0
                gate?.touch(now: now)
            }
            session.upload = up
            let stallBudget = min(30.0, max(1.0, up.uploadDeadline - now))
            resetTimeoutLocked(session, seconds: stallBudget)
        }
        if up.written >= up.expectedLength {
            finishUploadLocked(session)
            return
        }
        session.connection.receive(
            minimumIncompleteLength: 1,
            maximumLength: LanTransferPolicy.streamChunkBytes
        ) { [weak self, weak session] chunk, _, complete, error in
            guard let self, let session, !session.closed else { return }
            if error != nil {
                self.closeSessionLocked(session)
                return
            }
            do {
                if let chunk, !chunk.isEmpty {
                    try self.appendUploadLocked(session, data: chunk)
                    return
                }
                if complete {
                    self.sendJSONLocked(session, status: "400 Bad Request", payload: ["ok": false, "error": "连接提前中断，上传不完整。"])
                } else {
                    try self.appendUploadLocked(session, data: Data())
                }
            } catch let err as LanTransferError {
                self.sendJSONLocked(session, status: err.httpStatus, payload: err.toPayload())
            } catch {
                self.sendJSONLocked(session, status: "500 Internal Server Error", payload: ["ok": false, "error": error.localizedDescription])
            }
        }
    }

    private func finishUploadLocked(_ session: LanTransferHttpSession) {
        guard let up = session.upload else { return }
        session.upload = nil
        try? up.handle.close()
        session.timeoutItem?.cancel()
        session.timeoutItem = nil
        let spec = up.makeFinalizeSpec()
        let inbox = inboxStore
        let stagingRoot = kbStagingRoot
        let importer = kbImporter
        let startGen = currentGeneration
        workQueue.async { [weak self, weak session] in
            let res = LanTransferHttpSession.finalizeUploadOffQueue(
                spec: spec,
                inboxStore: inbox,
                kbStagingRoot: stagingRoot,
                kbImporter: importer
            )
            self?.queue.async {
                guard let self, let session, !session.closed else { return }
                guard self.currentGeneration == startGen else {
                    self.closeSessionLocked(session)
                    return
                }
                if res.status == "200 OK" {
                    self.gate?.touch(now: self.clock())
                }
                let raw = LanTransferHttpSession.buildJsonResponse(status: res.status, bodyData: res.bodyData)
                self.sendRawAndCloseLocked(session, response: raw)
            }
        }
    }

    private func sendJSONLocked(
        _ session: LanTransferHttpSession,
        status: String,
        payload: [String: Any],
        extraHeaders: [String: String] = [:]
    ) {
        let raw = LanTransferHttpSession.buildJsonResponse(
            status: status,
            bodyData: LanTransferHttpSession.encodeJson(payload),
            extraHeaders: extraHeaders
        )
        sendRawAndCloseLocked(session, response: raw)
    }

    private func sendRawAndCloseLocked(_ session: LanTransferHttpSession, response: Data) {
        session.cleanupUploadTempFile()
        resetTimeoutLocked(session, seconds: LanTransferPolicy.writeTimeoutSeconds)
        session.connection.send(content: response, completion: .contentProcessed { [weak self, weak session] _ in
            guard let self, let session else { return }
            self.closeSessionLocked(session)
        })
    }
}
