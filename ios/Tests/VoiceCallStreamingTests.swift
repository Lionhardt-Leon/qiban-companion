import XCTest
import AVFoundation
@testable import QibanCompanion

private final class StreamingMockURLProtocol: URLProtocol {
    struct ResponseSpec {
        let status: Int
        let contentType: String?
        let chunks: [Data]
        let delayNanos: UInt64
    }
    static var handler: ((URLRequest) throws -> ResponseSpec)?
    private var cancelled = false

    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }

    override func startLoading() {
        do {
            var copy = request
            if copy.httpBody == nil, let stream = copy.httpBodyStream {
                stream.open()
                defer { stream.close() }
                var data = Data()
                var buffer = [UInt8](repeating: 0, count: 4096)
                while stream.hasBytesAvailable {
                    let n = stream.read(&buffer, maxLength: buffer.count)
                    if n <= 0 { break }
                    data.append(contentsOf: buffer.prefix(n))
                }
                copy.httpBody = data
            }
            let spec = try Self.handler!(copy)
            var headers: [String: String] = [:]
            if let ct = spec.contentType { headers["Content-Type"] = ct }
            let http = HTTPURLResponse(url: request.url!, statusCode: spec.status, httpVersion: "HTTP/1.1", headerFields: headers)!
            client?.urlProtocol(self, didReceive: http, cacheStoragePolicy: .notAllowed)
            if spec.delayNanos > 0 {
                DispatchQueue.global().async { [weak self] in
                    guard let self = self else { return }
                    for chunk in spec.chunks {
                        if self.cancelled { return }
                        self.client?.urlProtocol(self, didLoad: chunk)
                        Thread.sleep(forTimeInterval: Double(spec.delayNanos) / 1_000_000_000.0)
                    }
                    if !self.cancelled { self.client?.urlProtocolDidFinishLoading(self) }
                }
            } else {
                for chunk in spec.chunks {
                    if cancelled { return }
                    client?.urlProtocol(self, didLoad: chunk)
                }
                if !cancelled { client?.urlProtocolDidFinishLoading(self) }
            }
        } catch {
            client?.urlProtocol(self, didFailWithError: error)
        }
    }

    override func stopLoading() {
        cancelled = true
    }
}

@MainActor private final class DeltaCollector {
    var deltas: [String] = []
}

final class VoiceCallStreamingTests: XCTestCase {
    private func makeSession() -> URLSession {
        let cfg = URLSessionConfiguration.ephemeral
        cfg.protocolClasses = [StreamingMockURLProtocol.self]
        return URLSession(configuration: cfg)
    }

    private func baseSettings() -> APISettings {
        var s = APISettings()
        s.endpoint = "https://stream.example.invalid/v1"
        s.model = "deepseek-chat"
        var ctx = CompanionContext()
        ctx.isVoiceCall = true
        ctx.mode = "实时语音通话"
        ctx.origin = "实时语音通话"
        s.runtimeContext = ctx
        return s
    }

    func testSSEParserSkipsReasoningAndSplitThinkTags() {
        var parser = APIClient.SSEStreamParser()
        let lines = [
            ": keep-alive",
            "data: {\"choices\":[{\"delta\":{\"reasoning_content\":\"内部推理步骤\",\"content\":null}}]}",
            "data: {\"choices\":[{\"delta\":{\"reasoning\":\"更多思考\"}}]}",
            "data: {\"choices\":[{\"delta\":{\"content\":\"<thi\"}}]}",
            "data: {\"choices\":[{\"delta\":{\"content\":\"nk>隐藏分析</thi\"}}]}",
            "data: {\"choices\":[{\"delta\":{\"content\":\"nk>你好呀！3 < 5，\"}}]}",
            "data: {\"choices\":[{\"delta\":{\"content\":\"今天过得怎么样？\"}}]}",
            "data: [DONE]"
        ]
        var emitted: [String] = []
        for line in lines {
            let d = parser.consumeLine(line)
            if !d.isEmpty { emitted.append(d) }
        }
        let tail = parser.finish()
        if !tail.isEmpty { emitted.append(tail) }
        XCTAssertTrue(parser.sawSSEEvent)
        XCTAssertTrue(parser.done)
        XCTAssertEqual(emitted.joined(), "你好呀！3 < 5，今天过得怎么样？")
        XCTAssertEqual(parser.fullContent, "你好呀！3 < 5，今天过得怎么样？")
        XCTAssertFalse(parser.fullContent.contains("内部推理"))
        XCTAssertFalse(parser.fullContent.contains("隐藏分析"))
    }

    func testStreamReplyParsesSSEAndGracefullyFallsBackOnNonStreamingJSON() async throws {
        let session = makeSession()
        defer { session.invalidateAndCancel(); StreamingMockURLProtocol.handler = nil }

        // 1. Standard SSE streaming response with reasoning_content + <think> + JSON envelope
        StreamingMockURLProtocol.handler = { req in
            let body = try XCTUnwrap(JSONSerialization.jsonObject(with: try XCTUnwrap(req.httpBody)) as? [String: Any])
            XCTAssertEqual(body["stream"] as? Bool, true)
            XCTAssertEqual(req.value(forHTTPHeaderField: "Accept"), "text/event-stream")
            let sseLines = [
                "data: {\"choices\":[{\"delta\":{\"reasoning_content\":\"先想一下\"}}]}\n\n",
                "data: {\"choices\":[{\"delta\":{\"content\":\"<think>暗中思考</think>{\\\"reply\\\":\\\"欢迎回来！\"}}]}\n\n",
                "data: {\"choices\":[{\"delta\":{\"content\":\"今天辛苦啦。\\\",\\\"decision\\\":\\\"none\\\",\\\"action\\\":\\\"none\\\"}\"}}]}\n\n",
                "data: [DONE]\n\n"
            ]
            return .init(status: 200, contentType: "text/event-stream; charset=utf-8", chunks: sseLines.map { Data($0.utf8) }, delayNanos: 0)
        }
        let collector = await MainActor.run { DeltaCollector() }
        let streamed = try await APIClient.streamReply(
            settings: baseSettings(),
            key: "test-key",
            history: [Message(role: "user", content: "我回来了")],
            memories: "",
            actions: [],
            session: session
        ) { delta in
            collector.deltas.append(delta)
        }
        let receivedDeltas = await MainActor.run { collector.deltas }
        XCTAssertGreaterThanOrEqual(receivedDeltas.count, 2)
        XCTAssertEqual(streamed.reply.text, "欢迎回来！今天辛苦啦。")
        XCTAssertFalse(streamed.needsJapanese)

        // 2. Graceful fallback when relay ignores stream=true and returns application/json
        StreamingMockURLProtocol.handler = { _ in
            let json = try JSONSerialization.data(withJSONObject: [
                "choices": [["message": ["content": "<think>隐藏</think>非流式兜底回复成功！"]]]
            ])
            return .init(status: 200, contentType: "application/json", chunks: [json], delayNanos: 0)
        }
        let fallbackCollector = await MainActor.run { DeltaCollector() }
        let fallback = try await APIClient.streamReply(
            settings: baseSettings(),
            key: "test-key",
            history: [Message(role: "user", content: "测试降级")],
            memories: "",
            actions: [],
            session: session
        ) { delta in
            fallbackCollector.deltas.append(delta)
        }
        let fallbackDeltas = await MainActor.run { fallbackCollector.deltas }
        XCTAssertEqual(fallbackDeltas, ["非流式兜底回复成功！"])
        XCTAssertEqual(fallback.reply.text, "非流式兜底回复成功！")
    }

    func testStreamChunkerEagerFirstSentenceNarrationFilterAndJSONEnvelope() {
        // 1. Eager first sentence on punctuation + split narration/emotion tags
        var chunker = VoiceCallStreamChunker()
        XCTAssertTrue(chunker.push("[emo:sh").isEmpty)
        XCTAssertTrue(chunker.push("y] （轻轻").isEmpty)
        XCTAssertTrue(chunker.push("笑了一下）欢迎回来").isEmpty)
        let first = chunker.push("！今天过得怎么样？")
        XCTAssertEqual(first, ["欢迎回来！", "今天过得怎么样？"])
        XCTAssertEqual(chunker.detectedEmotion, .shy)
        XCTAssertTrue(chunker.emittedFirstSentence)

        // 2. First sentence without punctuation triggers 18-char safe breakpoint
        var noPunct = VoiceCallStreamChunker()
        let cut = noPunct.push("一二三四五六七八九十十一十二十三十四十五十六十七十八")
        XCTAssertEqual(cut.count, 1)
        XCTAssertEqual(cut[0].count, 18)
        let rest = noPunct.finish()
        XCTAssertEqual(cut[0] + rest.joined(), "一二三四五六七八九十十一十二十三十四十五十六十七十八")

        // 3. Subsequent sentence uses natural 32-48 char cadence
        var cadence = VoiceCallStreamChunker()
        XCTAssertEqual(cadence.push("你好。"), ["你好。"])
        let midShort = cadence.push("今天下午在阳台晒太阳，")
        XCTAssertTrue(midShort.isEmpty, "subsequent sentence should not break too early at 10 chars")
        let midClause = cadence.push("看到一只特别可爱的小橘猫趴在栏杆上打盹，差点忘了时间，我们晚点一起去看吧。")
        XCTAssertGreaterThanOrEqual(midClause.count, 2)
        XCTAssertTrue(midClause.allSatisfy { $0.count <= 48 })

        // 4. JSON envelope streams ONLY reply field and never leaks speech_zh/decision/action
        var jsonChunker = VoiceCallStreamChunker()
        XCTAssertTrue(jsonChunker.push("```json\n{\"re").isEmpty)
        XCTAssertTrue(jsonChunker.push("ply\":\"别一直盯着我看").isEmpty)
        let jsonFirst = jsonChunker.push("啦！不然我会害羞的。\",\"speech_zh\":\"别一直盯着我看啦！\",\"decision\":\"accept\",\"action\":\"gesture_shy\"}")
        XCTAssertEqual(jsonFirst, ["别一直盯着我看啦！", "不然我会害羞的。"])
        XCTAssertTrue(jsonChunker.finish().isEmpty)

        // 5. Japanese mode streams speech_ja and never prematurely speaks Chinese reply
        var jaChunker = VoiceCallStreamChunker(targetLanguage: "ja")
        XCTAssertTrue(jaChunker.push("{\"reply\":\"欢迎回来！\",\"speech_ja\":\"おかえり").isEmpty)
        let jaOut = jaChunker.push("なさい！\",\"decision\":\"none\"}")
        XCTAssertEqual(jaOut, ["おかえりなさい！"])
    }

    @MainActor func testStreamingSpeechAndSSETaskCancelImmediately() async throws {
        defer { try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation) }
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("qiban-stream-tts-" + UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: dir) }

        var synthesizedTexts: [String] = []
        var pending: [CheckedContinuation<Data, Error>] = []
        let speech = CompanionSpeech(
            library: VoicePackageLibrary(directory: dir),
            remoteSynthesizer: { _, _, text, _ in
                synthesizedTexts.append(text)
                return try await withCheckedThrowingContinuation { pending.append($0) }
            },
            serviceKeyReader: { _, _ in "tts-stream-key" }
        )
        var remote = ServiceEndpoint.deepSeek(.tts)
        remote.enabled = true
        remote.endpoint = "https://tts.example.invalid/v1"
        let prefs = SpeechPreferences()

        var finishedResult: Bool? = nil
        let began = speech.beginStreamingSpeak(
            messageID: UUID(),
            preferences: prefs,
            remote: remote,
            inCall: true,
            speakerphone: true,
            bluetoothOnly: false
        ) { ok in
            finishedResult = ok
        }
        XCTAssertTrue(began)
        XCTAssertTrue(speech.busy)

        // First sentence launches synthesis immediately before second sentence arrives
        speech.enqueueStreamingSentence("欢迎回来！")
        for _ in 0..<100 {
            if pending.count == 1 { break }
            try await Task.sleep(nanoseconds: 10_000_000)
        }
        XCTAssertEqual(synthesizedTexts, ["欢迎回来！"])

        // Barge-in / hang-up stop immediately cancels and stale completion cannot restart playback
        speech.stop()
        XCTAssertFalse(speech.busy)
        XCTAssertEqual(finishedResult, false)
        let wav = SpeechWAV.encode(Array(repeating: 0.05, count: 1600), rate: 16000)
        if !pending.isEmpty { pending[0].resume(returning: wav) }
        try await Task.sleep(nanoseconds: 30_000_000)
        XCTAssertFalse(speech.busy)

        // Task cancellation aborts in-flight SSE stream cleanly
        let session = makeSession()
        defer { session.invalidateAndCancel(); StreamingMockURLProtocol.handler = nil }
        StreamingMockURLProtocol.handler = { _ in
            let chunks = (0..<20).map { i in Data("data: {\"choices\":[{\"delta\":{\"content\":\"第\(i)句。\"}}]}\n\n".utf8) }
            return .init(status: 200, contentType: "text/event-stream", chunks: chunks, delayNanos: 50_000_000)
        }
        let sseTask = Task {
            try await APIClient.streamReply(
                settings: self.baseSettings(),
                key: "k",
                history: [Message(role: "user", content: "讲个长故事")],
                memories: "",
                actions: [],
                session: session
            ) { _ in }
        }
        try await Task.sleep(nanoseconds: 80_000_000)
        sseTask.cancel()
        do {
            _ = try await sseTask.value
            XCTFail("Expected CancellationError when SSE task is cancelled")
        } catch is CancellationError {
            // Expected
        } catch {
            // URLSession may surface URLError.cancelled when underlying stream task cancels
            XCTAssertEqual((error as? URLError)?.code, .cancelled)
        }
    }

    func testMoodVisionAndAuxiliaryNeverMutateStaticSystemPrefix() throws {
        let history = [Message(role: "user", content: "你现在感觉怎么样？")]
        var sCalm = baseSettings()
        sCalm.runtimeContext?.mood = "心情平静，亲近度0.25。"
        let reqCalm = try APIClient.makeRequest(settings: sCalm, key: "", history: history, memories: "静态记忆", actions: ["hello"])

        var sHappy = baseSettings()
        sHappy.runtimeContext?.mood = "非常开心，亲近度0.88，刚聊完喜欢的话题。"
        let jpeg = Data([0xFF, 0xD8, 0xFF, 0xD9])
        let camFrame = try CameraFrame(jpeg: jpeg, source: .camera)
        let reqVision = try APIClient.makeRequest(settings: sHappy, key: "", history: history, memories: "静态记忆", actions: ["hello"], image: camFrame)

        var sExt = baseSettings()
        sExt.runtimeContext?.mood = "好奇，亲近度0.60。"
        sExt.runtimeContext?.externalVision = true
        sExt.runtimeContext?.imageSources = ["后置实时镜头画面"]
        let reqExtRaw = try APIClient.makeRequest(settings: sExt, key: "", history: history, memories: "静态记忆", actions: ["hello"])
        let reqAux = try APIClient.addingAuxiliary([
            "image_observations": "桌面上有一杯冰美式咖啡",
            "web_results": [["title": "天气", "url": "https://weather.example", "summary": "晴天22度"]]
        ], to: reqExtRaw)

        func extractMessages(_ req: URLRequest) throws -> [[String: Any]] {
            let json = try XCTUnwrap(JSONSerialization.jsonObject(with: try XCTUnwrap(req.httpBody)) as? [String: Any])
            return try XCTUnwrap(json["messages"] as? [[String: Any]])
        }
        let mCalm = try extractMessages(reqCalm)
        let mVision = try extractMessages(reqVision)
        let mAux = try extractMessages(reqAux)

        let sysCalm = try XCTUnwrap(mCalm[0]["content"] as? String)
        let sysVision = try XCTUnwrap(mVision[0]["content"] as? String)
        let sysAux = try XCTUnwrap(mAux[0]["content"] as? String)

        // messages[0] MUST be 100% byte-identical across mood changes, camera frames, and external auxiliary observations!
        XCTAssertEqual(sysCalm, sysVision)
        XCTAssertEqual(sysCalm, sysAux)
        XCTAssertFalse(sysCalm.contains("亲近度0.25"))
        XCTAssertFalse(sysVision.contains("亲近度0.88"))
        XCTAssertFalse(sysAux.contains("冰美式"))

        // Volatile context MUST reside in final user turn
        let lastCalm = try XCTUnwrap(mCalm.last?["content"] as? String)
        XCTAssertTrue(lastCalm.contains("亲近度0.25"))
        let lastVisionParts = try XCTUnwrap(mVision.last?["content"] as? [[String: Any]])
        let lastVisionText = try XCTUnwrap(lastVisionParts.first?["text"] as? String)
        XCTAssertTrue(lastVisionText.contains("亲近度0.88"))
        XCTAssertTrue(lastVisionText.contains("后置镜头"))
        let lastAux = try XCTUnwrap(mAux.last?["content"] as? String)
        XCTAssertTrue(lastAux.contains("亲近度0.60"))
        XCTAssertTrue(lastAux.contains("通过独立识图服务"))
        XCTAssertTrue(lastAux.contains("桌面上有一杯冰美式咖啡"))
    }

    func testBlockAlignedHistoryTrimmingLocksPrefixAcrossEpoch() throws {
        var all: [Message] = []
        for i in 0..<65 {
            all.append(Message(role: i % 2 == 0 ? "user" : "assistant", content: "turn-\(i)"))
        }

        // Under or at baseLimit (30): keep everything from turn-0
        let at30 = APIClient.sliceCacheFriendlyHistory(Array(all.prefix(30)), baseLimit: 30, blockSize: 16)
        XCTAssertEqual(at30.count, 30)
        XCTAssertEqual(at30.first?.content, "turn-0")

        // Epoch 1 (counts 31..46): drops first 16 messages once, then locks start at turn-16 for 16 consecutive messages!
        for count in 31...46 {
            let sliced = APIClient.sliceCacheFriendlyHistory(Array(all.prefix(count)), baseLimit: 30, blockSize: 16)
            XCTAssertLessThanOrEqual(sliced.count, 30)
            XCTAssertEqual(sliced.first?.content, "turn-16", "count=\(count) must stay locked on turn-16")
            XCTAssertEqual(sliced.last?.content, "turn-\(count - 1)")
        }

        // Epoch 2 (counts 47..62): drops next block of 16, locks start at turn-32!
        for count in 47...62 {
            let sliced = APIClient.sliceCacheFriendlyHistory(Array(all.prefix(count)), baseLimit: 30, blockSize: 16)
            XCTAssertLessThanOrEqual(sliced.count, 30)
            XCTAssertEqual(sliced.first?.content, "turn-32", "count=\(count) must stay locked on turn-32")
        }

        // Orphan-assistant guard: if index 16 is assistant, deterministically starts at index 17 across the epoch
        var shifted = all
        shifted[16] = Message(role: "assistant", content: "orphan-16")
        shifted[17] = Message(role: "user", content: "user-17")
        let s31 = APIClient.sliceCacheFriendlyHistory(Array(shifted.prefix(31)), baseLimit: 30, blockSize: 16)
        let s35 = APIClient.sliceCacheFriendlyHistory(Array(shifted.prefix(35)), baseLimit: 30, blockSize: 16)
        XCTAssertEqual(s31.first?.content, "user-17")
        XCTAssertEqual(s35.first?.content, "user-17")

        // End-to-end APIClient.makeRequest verifies prefix messages[0..14] are byte-identical across turns 31 & 33
        let settings = baseSettings()
        let req31 = try APIClient.makeRequest(settings: settings, key: "", history: Array(all.prefix(31)), memories: "固定记忆", actions: [])
        let req33 = try APIClient.makeRequest(settings: settings, key: "", history: Array(all.prefix(33)), memories: "固定记忆", actions: [])
        let msgs31 = try XCTUnwrap((JSONSerialization.jsonObject(with: try XCTUnwrap(req31.httpBody)) as? [String: Any])?["messages"] as? [[String: Any]])
        let msgs33 = try XCTUnwrap((JSONSerialization.jsonObject(with: try XCTUnwrap(req33.httpBody)) as? [String: Any])?["messages"] as? [[String: Any]])
        // messages[0] + messages[1..14] (turn-16..turn-29) must be 100% identical!
        for idx in 0..<15 {
            XCTAssertEqual(msgs31[idx]["role"] as? String, msgs33[idx]["role"] as? String)
            XCTAssertEqual(msgs31[idx]["content"] as? String, msgs33[idx]["content"] as? String, "prefix index \(idx) must stay KV-Cache locked")
        }
    }
}
