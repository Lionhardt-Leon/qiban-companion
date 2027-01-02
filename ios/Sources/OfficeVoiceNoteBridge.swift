import AVFoundation
import Foundation
import Speech

private final class VoiceNoteSessionEpochBox: @unchecked Sendable {
    private let lock = NSLock()
    private var epoch: UInt64 = 0

    func bump() -> UInt64 {
        lock.lock()
        epoch &+= 1
        let next = epoch
        lock.unlock()
        return next
    }

    func current() -> UInt64 {
        lock.lock()
        let val = epoch
        lock.unlock()
        return val
    }
}

/// MainActor native bridge providing `officeVoiceNoteStart` / `officeVoiceNoteStop`
/// via Apple `AVAudioEngine` + `SFSpeechRecognizer`, streaming JSON-safe `CustomEvent`
/// updates (`qiban:office-voice-note`) into `WKWebView`.
@MainActor
final class OfficeVoiceNoteBridge {
    nonisolated private static let supportedCommands: Set<String> = [
        "officeVoiceNoteStart",
        "officeVoiceNoteStop"
    ]

    private var state = OfficeVoiceNoteSessionState()
    private var engine: AVAudioEngine?
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var speechTask: SFSpeechRecognitionTask?
    private var recognizer: SFSpeechRecognizer?
    private var tapInstalled = false
    private var audioSessionActivated = false
    private var emitScript: (@MainActor @Sendable (String) -> Void)?
    private let epochBox = VoiceNoteSessionEpochBox()

    nonisolated static func handlesCommand(_ command: String) -> Bool {
        supportedCommands.contains(command)
    }

    func handle(
        _ command: String,
        body: [String: Any],
        suspended: Bool,
        emitScript: @escaping @MainActor @Sendable (String) -> Void
    ) async throws -> [String: Any] {
        self.emitScript = emitScript
        switch command {
        case "officeVoiceNoteStart":
            guard !suspended else {
                return ["ok": false, "code": "aborted", "error": "App 已挂起，无法开启语音速记。"]
            }
            let lang = OfficeVoiceNotePolicy.normalizeLanguage(body["lang"] as? String)
            return await start(language: lang)
        case "officeVoiceNoteStop":
            return stop(emitEnd: true)
        default:
            throw CompanionError.message("不支持的语音速记指令：\(command)")
        }
    }

    func stopIfActive() {
        guard state.isActive || engine != nil || speechTask != nil || audioSessionActivated else {
            _ = state.forceStop()
            return
        }
        _ = stop(emitEnd: true)
    }

    private func start(language: String) async -> [String: Any] {
        teardownAudio(restorePlayback: true)
        let ticket = state.beginPending()

        let micGranted = await requestMicPermission()
        guard state.generation == ticket else {
            return ["ok": false, "code": "aborted", "error": "语音速记已取消。"]
        }
        guard micGranted else {
            teardownAudio(restorePlayback: true)
            _ = state.forceStop()
            return OfficeVoiceNotePolicy.permissionDeniedPayload()
        }

        let speechStatus = await withCheckedContinuation { (cont: CheckedContinuation<SFSpeechRecognizerAuthorizationStatus, Never>) in
            SFSpeechRecognizer.requestAuthorization { status in
                cont.resume(returning: status)
            }
        }
        guard state.generation == ticket else {
            return ["ok": false, "code": "aborted", "error": "语音速记已取消。"]
        }
        guard speechStatus == .authorized else {
            teardownAudio(restorePlayback: true)
            _ = state.forceStop()
            return OfficeVoiceNotePolicy.permissionDeniedPayload()
        }

        guard let nextRecognizer = SFSpeechRecognizer(locale: Locale(identifier: language)) else {
            teardownAudio(restorePlayback: true)
            _ = state.forceStop()
            return OfficeVoiceNotePolicy.unsupportedPayload("当前系统不支持语种 \(language) 的语音识别。")
        }
        var useOnDevice = false
        if !nextRecognizer.isAvailable {
            guard nextRecognizer.supportsOnDeviceRecognition else {
                teardownAudio(restorePlayback: true)
                _ = state.forceStop()
                return OfficeVoiceNotePolicy.unsupportedPayload("语音识别服务暂不可用，请检查网络或稍后重试。")
            }
            useOnDevice = true
        }

        do {
            _ = epochBox.bump()
            let session = AVAudioSession.sharedInstance()
            audioSessionActivated = true
            try session.setCategory(
                .playAndRecord,
                mode: .measurement,
                options: [.defaultToSpeaker, .allowBluetooth, .allowBluetoothA2DP]
            )
            try session.setActive(true)

            let nextEngine = AVAudioEngine()
            let inputNode = nextEngine.inputNode
            let format = inputNode.outputFormat(forBus: 0)
            guard format.sampleRate > 0, format.channelCount > 0 else {
                throw CompanionError.message("当前设备麦克风暂不可用。")
            }
            let recognition = SFSpeechAudioBufferRecognitionRequest()
            recognition.shouldReportPartialResults = true
            recognition.requiresOnDeviceRecognition = useOnDevice
            recognition.taskHint = .dictation
            if #available(iOS 16.0, *) {
                recognition.addsPunctuation = true
            }

            Self.installAudioTap(on: inputNode, format: format, request: recognition)
            tapInstalled = true
            engine = nextEngine
            request = recognition
            recognizer = nextRecognizer
            _ = state.markStarted(generation: ticket)

            nextEngine.prepare()
            try nextEngine.start()

            speechTask = Self.startRecognitionTask(
                recognizer: nextRecognizer,
                request: recognition,
                bridge: self,
                ticket: ticket
            )
            return ["ok": true, "lang": language, "onDevice": useOnDevice]
        } catch {
            teardownAudio(restorePlayback: true)
            _ = state.forceStop()
            return [
                "ok": false,
                "code": "audio-capture",
                "error": error.localizedDescription
            ]
        }
    }

    /// Runs outside `@MainActor` so CoreAudio's realtime tap thread never triggers SE-0423 assertions.
    nonisolated private static func installAudioTap(
        on inputNode: AVAudioInputNode,
        format: AVAudioFormat,
        request: SFSpeechAudioBufferRecognitionRequest
    ) {
        inputNode.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in
            request.append(buffer)
        }
    }

    /// Runs outside `@MainActor` so Speech framework callbacks safely hop back via `Task { @MainActor }`.
    nonisolated private static func startRecognitionTask(
        recognizer: SFSpeechRecognizer,
        request: SFSpeechAudioBufferRecognitionRequest,
        bridge: OfficeVoiceNoteBridge,
        ticket: Int
    ) -> SFSpeechRecognitionTask {
        recognizer.recognitionTask(with: request) { [weak bridge] result, error in
            let text = result?.bestTranscription.formattedString
            let isFinal = result?.isFinal ?? false
            let errCode: String?
            let errMessage: String?
            if let error {
                let ns = error as NSError
                errCode = OfficeVoiceNotePolicy.mapErrorCode(
                    domain: ns.domain,
                    code: ns.code,
                    description: ns.localizedDescription
                )
                errMessage = ns.localizedDescription
            } else {
                errCode = nil
                errMessage = nil
            }
            Task { @MainActor [weak bridge] in
                bridge?.handleCallback(
                    ticket: ticket,
                    text: text,
                    isFinal: isFinal,
                    errCode: errCode,
                    errMessage: errMessage
                )
            }
        }
    }

    private func handleCallback(
        ticket: Int,
        text: String?,
        isFinal: Bool,
        errCode: String?,
        errMessage: String?
    ) {
        guard state.generation == ticket else { return }
        if let text, let updated = state.recordTranscript(text, generation: ticket), !updated.isEmpty {
            dispatchEvent(["type": isFinal ? "final" : "partial", "text": updated])
        }
        if isFinal {
            let finalText = state.finish(generation: ticket)?.transcript ?? ""
            teardownAudio(restorePlayback: true)
            dispatchEvent(["type": "end", "text": finalText])
            return
        }
        if let errCode, let errMessage {
            let finalText = state.finish(generation: ticket)?.transcript ?? ""
            teardownAudio(restorePlayback: true)
            dispatchEvent(["type": "error", "code": errCode, "error": errMessage])
            dispatchEvent(["type": "end", "text": finalText])
        }
    }

    private func stop(emitEnd: Bool) -> [String: Any] {
        let finished = state.forceStop()
        teardownAudio(restorePlayback: finished.wasActive || audioSessionActivated)
        if emitEnd && finished.wasActive {
            dispatchEvent(["type": "end", "text": finished.transcript])
        }
        return ["ok": true, "transcript": finished.transcript]
    }

    private func teardownAudio(restorePlayback: Bool) {
        request?.endAudio()
        if tapInstalled {
            engine?.inputNode.removeTap(onBus: 0)
            tapInstalled = false
        }
        engine?.stop()
        engine = nil
        speechTask?.cancel()
        speechTask = nil
        request = nil
        recognizer = nil
        if restorePlayback && audioSessionActivated {
            audioSessionActivated = false
            let session = AVAudioSession.sharedInstance()
            try? session.setCategory(.playback, mode: .spokenAudio, options: [])
            try? session.overrideOutputAudioPort(.none)
            let box = epochBox
            let epoch = box.bump()
            DispatchQueue.global(qos: .utility).async {
                guard box.current() == epoch else { return }
                try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
            }
        }
    }

    private func dispatchEvent(_ detail: [String: Any]) {
        guard let script = OfficeVoiceNotePolicy.eventDispatchScript(detail: detail) else { return }
        emitScript?(script)
    }

    private func requestMicPermission() async -> Bool {
        if #available(iOS 17.0, *) {
            return await AVAudioApplication.requestRecordPermission()
        }
        return await withCheckedContinuation { cont in
            AVAudioSession.sharedInstance().requestRecordPermission { cont.resume(returning: $0) }
        }
    }
}
