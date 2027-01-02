import Foundation

private final class StreamingBridgeSerialSignal: @unchecked Sendable {
    private let lock = NSLock()
    private var opened = false
    private var waiters: [CheckedContinuation<Void, Never>] = []

    private func registerWaiter(_ continuation: CheckedContinuation<Void, Never>) -> Bool {
        lock.withLock {
            if opened {
                return true
            }
            waiters.append(continuation)
            return false
        }
    }

    private func drainWaitersIfNeeded() -> [CheckedContinuation<Void, Never>]? {
        lock.withLock {
            guard !opened else {
                return nil
            }
            opened = true
            let pending = waiters
            waiters.removeAll()
            return pending
        }
    }

    func wait() async {
        await withCheckedContinuation { continuation in
            if registerWaiter(continuation) {
                continuation.resume()
            }
        }
    }

    func signal() {
        guard let pending = drainWaitersIfNeeded() else {
            return
        }
        for waiter in pending {
            waiter.resume()
        }
    }
}

/// Thin WKScriptMessage command handler for the frozen `qiban-stream-tts/1` bridge protocol.
/// Serializes bridge mutations and `stopIfInitialized` so teardown never races with start commands.
@MainActor
final class StreamingTtsBridgeHandler {
    private let speech: CompanionSpeech
    private let preferencesProvider: @MainActor @Sendable () -> SpeechPreferences
    private let emitEvent: @MainActor @Sendable ([String: Any]) async -> Void
    private var pipeline: StreamingTtsPipeline?
    private var opEpoch: UInt64 = 0
    private var tailTask: Task<Void, Never>?

    init(
        speech: CompanionSpeech,
        preferencesProvider: @escaping @MainActor @Sendable () -> SpeechPreferences,
        emitEvent: @escaping @MainActor @Sendable ([String: Any]) async -> Void
    ) {
        self.speech = speech
        self.preferencesProvider = preferencesProvider
        self.emitEvent = emitEvent
    }

    static func handlesCommand(_ command: String) -> Bool {
        StreamingTtsCommandName(rawValue: command) != nil
    }

    private func activePipeline() -> StreamingTtsPipeline {
        if let existing = pipeline {
            return existing
        }
        let emitFn = emitEvent
        let created = speech.makeStreamingPipeline(
            preferencesProvider: preferencesProvider,
            onEvent: { event in
                Task { @MainActor in
                    let payload = event.toBridgeDictionary()
                    await emitFn(payload)
                }
            }
        )
        pipeline = created
        return created
    }

    private func runSerialized<T>(_ work: @MainActor () async -> T) async -> T {
        let prev = tailTask
        let done = StreamingBridgeSerialSignal()
        tailTask = Task { await done.wait() }
        defer { done.signal() }
        if let prev { _ = await prev.value }
        return await work()
    }

    func stopIfInitialized(reason: StreamingTtsInterruptReason = .explicitStop) {
        opEpoch &+= 1
        guard let existing = pipeline else { return }
        let prev = tailTask
        tailTask = Task {
            if let prev { _ = await prev.value }
            _ = await existing.bargeIn(reason: reason)
        }
    }

    private func parseTurnOptions(_ body: [String: Any], prefs: SpeechPreferences, defaultPriority: String) -> (
        turnId: String, speakerId: String, priority: StreamingTtsPriority, language: String,
        speed: Float, emotion: SpeechEmotion, intensity: SpeechActingIntensity, bluetoothOnly: Bool?
    ) {
        let turnId = (body["turnId"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? UUID().uuidString
        let speakerId = (body["speakerId"] as? String) ?? (body["voiceID"] as? String) ?? ""
        let priority = StreamingTtsPriority.parse((body["priority"] as? String) ?? defaultPriority)
        let lang = (body["language"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? prefs.language
        let rawSpeed = Float((body["speed"] as? NSNumber)?.doubleValue ?? Double(prefs.speed))
        let speed = max(0.7, min(1.3, rawSpeed.isFinite ? rawSpeed : 1.0))
        let emotion = SpeechEmotion.parse(body["emotion"] as? String)
        let intensity = SpeechActingIntensity.parse(body["actingIntensity"] as? String) ?? prefs.effectiveActingIntensity
        let bluetoothOnly = body["bluetoothOnly"] as? Bool
        return (turnId, speakerId, priority, lang, speed, emotion, intensity, bluetoothOnly)
    }

    func handle(_ command: String, body: [String: Any]) async throws -> [String: Any] {
        guard let cmd = StreamingTtsCommandName(rawValue: command) else {
            throw CompanionError.message("不支持的流式语音命令。")
        }
        let prefs = preferencesProvider()
        let pipe = activePipeline()
        let requestEpoch = opEpoch
        switch cmd {
        case .streamStart:
            let opt = parseTurnOptions(body, prefs: prefs, defaultPriority: "userReply")
            let interruptExisting = body["interruptExisting"] as? Bool ?? false
            return await runSerialized {
                guard opEpoch == requestEpoch else {
                    let epoch = await pipe.currentEpoch()
                    return ["ok": true, "cancelled": true, "schema": StreamingTtsContract.schema, "turnId": opt.turnId, "generationEpoch": Int(epoch)]
                }
                speech.stopLegacyForExternalStream()
                let epoch = await pipe.streamStart(
                    turnId: opt.turnId, speakerId: opt.speakerId, priority: opt.priority,
                    language: opt.language, speed: opt.speed, emotion: opt.emotion,
                    actingIntensity: opt.intensity, interruptExisting: interruptExisting,
                    bluetoothOnly: opt.bluetoothOnly
                )
                return ["ok": true, "schema": StreamingTtsContract.schema, "turnId": opt.turnId, "generationEpoch": Int(epoch)]
            }

        case .streamAppend:
            let turnId = body["turnId"] as? String ?? ""
            let delta = (body["textDelta"] as? String) ?? (body["text"] as? String) ?? ""
            return await runSerialized {
                await pipe.streamAppend(turnId: turnId, textDelta: delta)
                return ["ok": true, "turnId": turnId]
            }

        case .streamFinish:
            let turnId = body["turnId"] as? String ?? ""
            return await runSerialized {
                await pipe.streamFinish(turnId: turnId)
                return ["ok": true, "turnId": turnId]
            }

        case .streamCancel:
            let turnId = body["turnId"] as? String ?? ""
            let reason = StreamingTtsInterruptReason.parse(body["reason"] as? String)
            return await runSerialized {
                let cancelMs = await pipe.streamCancel(turnId: turnId, reason: reason)
                return ["ok": true, "turnId": turnId, "cancelMs": CoreDiagnostics.round1(cancelMs)]
            }

        case .bargeIn:
            let reason = StreamingTtsInterruptReason.parse(body["reason"] as? String)
            return await runSerialized {
                let res = await pipe.bargeInWithStatus(reason: reason)
                let hadLegacy = speech.cancelLegacyVoiceWork(reason: reason.rawValue)
                return [
                    "ok": true,
                    "idle": res.idle && !hadLegacy,
                    "cancelMs": CoreDiagnostics.round1(res.cancelMs),
                    "generationEpoch": Int(res.generationEpoch)
                ]
            }

        case .enqueueSpeakerTurn:
            let opt = parseTurnOptions(body, prefs: prefs, defaultPriority: "groupTurn")
            let text = body["text"] as? String ?? ""
            return await runSerialized {
                guard opEpoch == requestEpoch else {
                    let epoch = await pipe.currentEpoch()
                    return ["ok": true, "cancelled": true, "turnId": opt.turnId, "generationEpoch": Int(epoch)]
                }
                speech.stopLegacyForExternalStream()
                let epoch = await pipe.enqueueSpeakerTurn(
                    turnId: opt.turnId, speakerId: opt.speakerId, text: text, priority: opt.priority,
                    language: opt.language, speed: opt.speed, emotion: opt.emotion,
                    actingIntensity: opt.intensity, bluetoothOnly: opt.bluetoothOnly
                )
                return ["ok": true, "turnId": opt.turnId, "generationEpoch": Int(epoch)]
            }
        }
    }
}
