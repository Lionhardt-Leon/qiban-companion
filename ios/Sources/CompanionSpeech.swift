import Foundation
import AVFoundation
import UIKit

enum SpeechWAV {
    static func encode(_ samples:[Float],rate:Int=32000,leadSilenceMs:Int=0,trailSilenceMs:Int=0)->Data {
        // Optional silent lead-in + 3ms anti-click fade-in so iOS AudioSession / Bluetooth
        // hardware wake-up NEVER clips or swallows the first syllable ("中午好" -> "午好")!
        let leadCount = max(0, rate * leadSilenceMs / 1000)
        let trailCount = max(0, rate * trailSilenceMs / 1000)
        let fadeCount = leadSilenceMs > 0 ? min(samples.count, max(1, rate * 3 / 1000)) : 0
        var pcm = [Int16](repeating: 0, count: leadCount + samples.count + trailCount)
        for i in 0..<samples.count {
            let raw = samples[i].isFinite ? samples[i] : 0
            let gain: Float = (fadeCount > 0 && i < fadeCount) ? Float(i) / Float(fadeCount) : 1.0
            pcm[leadCount + i] = Int16(max(-1, min(1, raw * gain)) * 32767).littleEndian
        }
        let bytes=pcm.withUnsafeBufferPointer{Data(buffer:$0)};var data=Data()
        func number<T:FixedWidthInteger>(_ value:T){var little=value.littleEndian;withUnsafeBytes(of:&little){data.append(contentsOf:$0)}}
        data.append(Data("RIFF".utf8));number(UInt32(36+bytes.count));data.append(Data("WAVEfmt ".utf8));number(UInt32(16));number(UInt16(1));number(UInt16(1));number(UInt32(rate));number(UInt32(rate*2));number(UInt16(2));number(UInt16(16));data.append(Data("data".utf8));number(UInt32(bytes.count));data.append(bytes);return data
    }
}

private final class SpeechEngineWorker:@unchecked Sendable {
    private let queue=DispatchQueue(label:"qiban.offline-speech",qos:.userInitiated)
    private let concurrentPoolQueue=DispatchQueue(label:"qiban.offline-speech.concurrent",qos:.userInitiated,attributes:.concurrent)
    private let poolLock=NSLock()
    private let fastConcurrencyGate=DispatchSemaphore(value:3)
    private let hqConcurrencyGate=DispatchSemaphore(value:ProcessInfo.processInfo.physicalMemory >= 7_500_000_000 ? 3 : (ProcessInfo.processInfo.physicalMemory >= 5_500_000_000 ? 2 : 1))
    private let poolGroup=DispatchGroup()
    private var activeCancellations:[UUID:SpeechCancellation]=[:]
    private var hqPool:[String:OfflineVoiceEngine]=[:]
    private var hqOrder:[String]=[]
    private var fastPool:[String:FastVoiceEngine]=[:]
    private var fastOrder:[String]=[]
    private var voiceLocks:[String:NSLock]=[:]
    private var maxHqResident:Int {
        let ram=ProcessInfo.processInfo.physicalMemory
        // With SharedBertSessionCache (1 shared 368MB BERT):
        // >=10GB (12GB+ iPhones): 5 hot characters; >=7.5GB (8GB): 3; >=5.5GB (6GB): 2; <5.5GB (4GB): 1.
        if ram >= 10_000_000_000 { return 5 }
        if ram >= 7_500_000_000 { return 3 }
        if ram >= 5_500_000_000 { return 2 }
        return 1
    }
    private let maxFastResident=4
    private func registerCancellation(_ token:SpeechCancellation) -> UUID {
        let id=UUID()
        poolLock.lock(); activeCancellations[id]=token; poolLock.unlock()
        return id
    }
    private func unregisterCancellation(_ id:UUID) {
        poolLock.lock(); activeCancellations.removeValue(forKey:id); poolLock.unlock()
    }
    func cancelAllActive() {
        poolLock.lock()
        let tokens=Array(activeCancellations.values)
        poolLock.unlock()
        for t in tokens { t.cancel() }
    }
    private func lockForVoice(_ key:String)->NSLock {
        poolLock.lock(); defer { poolLock.unlock() }
        if let existing=voiceLocks[key] { return existing }
        let created=NSLock(); voiceLocks[key]=created; return created
    }
    private func acquireFastEngine(key:String,root:URL,sharedResourcesRoot:URL?,voice:FastVoiceManifest.Voice,computeMode:VoiceComputeMode) throws -> FastVoiceEngine {
        poolLock.lock()
        if let existing=fastPool[key] {
            fastOrder.removeAll{$0==key}; fastOrder.append(key)
            poolLock.unlock()
            return existing
        }
        poolLock.unlock()
        let created=try FastVoiceEngine(root:root,voice:voice,computeMode:computeMode,sharedResourcesRoot:sharedResourcesRoot)
        poolLock.lock(); defer { poolLock.unlock() }
        fastPool[key]=created; fastOrder.removeAll{$0==key}; fastOrder.append(key)
        while fastOrder.count > maxFastResident {
            let victim=fastOrder.removeFirst(); fastPool.removeValue(forKey:victim)
        }
        return created
    }
    private func acquireHqEngine(key:String,root:URL,voice:VoiceManifest.Voice,computeMode:VoiceComputeMode,residentCache:Bool,skipChineseBert:Bool) throws -> OfflineVoiceEngine {
        poolLock.lock()
        if let existing=hqPool[key] {
            hqOrder.removeAll{$0==key}; hqOrder.append(key)
            poolLock.unlock()
            return existing
        }
        poolLock.unlock()
        let created=try OfflineVoiceEngine(root:root,voice:voice,computeMode:computeMode,residentCache:residentCache,skipChineseBert:skipChineseBert)
        poolLock.lock(); defer { poolLock.unlock() }
        hqPool[key]=created; hqOrder.removeAll{$0==key}; hqOrder.append(key)
        while hqOrder.count > maxHqResident {
            let victim=hqOrder.removeFirst()
            // Remove from pool without calling clearSessionCache() directly: any in-flight
            // synthesis keeps a strong local ref to the engine and ARC cleanly frees it upon return!
            hqPool.removeValue(forKey:victim)
        }
        return created
    }
    func prewarm(root:URL,voice:VoiceManifest.Voice,computeMode:VoiceComputeMode,residentCache:Bool,skipChineseBert:Bool) {
        queue.async {
            let key="hq:\(voice.id)|\(computeMode.rawValue)|\(residentCache)|\(skipChineseBert)"
            let vLock=self.lockForVoice(key)
            vLock.lock(); defer { vLock.unlock() }
            if let eng = try? self.acquireHqEngine(key:key,root:root,voice:voice,computeMode:computeMode,residentCache:residentCache,skipChineseBert:skipChineseBert) {
                eng.prewarm()
            }
        }
    }
    func prewarmFast(root:URL,sharedResourcesRoot:URL?,voice:FastVoiceManifest.Voice,computeMode:VoiceComputeMode) {
        queue.async {
            let key="fast:\(voice.id)|\(computeMode.rawValue)"
            let vLock=self.lockForVoice(key)
            vLock.lock(); defer { vLock.unlock() }
            _ = try? self.acquireFastEngine(key:key,root:root,sharedResourcesRoot:sharedResourcesRoot,voice:voice,computeMode:computeMode)
        }
    }
    func render(root:URL,voice:VoiceManifest.Voice,parts:[String],speed:Float,emotion:SpeechEmotion = .neutral,actingIntensity:SpeechActingIntensity = .delicate,computeMode:VoiceComputeMode,residentCache:Bool,skipChineseBert:Bool,cancellation:SpeechCancellation,gate:SpeechBackpressure,chunk:@escaping(Data,String)->Void,finish:@escaping(Error?)->Void) {
        let pause = SpeechProsodyProfile.profile(for: emotion, intensity: actingIntensity).pauseMs
        let segs = parts.map { SpeechSegment(text: $0, lang: voice.language, emotion: emotion, pauseMs: pause) }
        renderSegments(root:root,voice:voice,segments:segs,speed:speed,actingIntensity:actingIntensity,computeMode:computeMode,residentCache:residentCache,skipChineseBert:skipChineseBert,cancellation:cancellation,gate:gate,chunk:chunk,finish:finish)
    }
    func renderSegments(root:URL,voice:VoiceManifest.Voice,segments:[SpeechSegment],speed:Float,actingIntensity:SpeechActingIntensity = .delicate,computeMode:VoiceComputeMode,residentCache:Bool,skipChineseBert:Bool,cancellation:SpeechCancellation,gate:SpeechBackpressure,chunk:@escaping(Data,String)->Void,finish:@escaping(Error?)->Void) {
        let tokenID=registerCancellation(cancellation)
        poolGroup.enter()
        queue.async {
            defer { self.unregisterCancellation(tokenID); self.poolGroup.leave() }
            let key="hq:\(voice.id)|\(computeMode.rawValue)|\(residentCache)|\(skipChineseBert)"
            let vLock=self.lockForVoice(key)
            vLock.lock(); defer { vLock.unlock() }
            do {
                let renderStarted=ProcessInfo.processInfo.systemUptime
                try cancellation.check()
                // Reuse the resident LRU pool (+ SharedBertSessionCache) so switching speakers
                // in group chat has 0 ms model reload instead of destroying & rebuilding ONNX sessions!
                let engine=try self.acquireHqEngine(key:key,root:root,voice:voice,computeMode:computeMode,residentCache:residentCache,skipChineseBert:skipChineseBert)
                for (partIndex,seg) in segments.enumerated() {
                    try gate.acquire()
                    try cancellation.check()
                    let leadMs = partIndex == 0 ? 80 : 12
                    let trailMs = partIndex < segments.count - 1 ? max(0, min(1500, seg.pauseMs) - 12) : 0
                    let audio=try autoreleasepool {SpeechWAV.encode(try engine.synthesize(seg.text,speed:speed,emotion:seg.emotion,actingIntensity:actingIntensity,cancellation:cancellation),rate:32000,leadSilenceMs:leadMs,trailSilenceMs:trailMs)}
                    try cancellation.check();chunk(audio,(partIndex==0 ? String(format:"首段可播耗时 %.2fs\n",ProcessInfo.processInfo.systemUptime-renderStarted):"")+engine.diagnostics)
                }
                VoiceBreadcrumb.record(voice:voice.id,stage:"finished",state:"complete");finish(nil)
            }catch {VoiceBreadcrumb.record(voice:voice.id,stage:"finished",state:error is CancellationError ? "cancelled":"failed");finish(error)}
        }
    }
    func renderFast(root:URL,sharedResourcesRoot:URL?,voice:FastVoiceManifest.Voice,parts:[String],speed:Float,computeMode:VoiceComputeMode,cancellation:SpeechCancellation,gate:SpeechBackpressure,chunk:@escaping(Data,String)->Void,finish:@escaping(Error?)->Void) {
        let tokenID=registerCancellation(cancellation)
        poolGroup.enter()
        queue.async {
            defer { self.unregisterCancellation(tokenID); self.poolGroup.leave() }
            let key="fast:\(voice.id)|\(computeMode.rawValue)"
            let vLock=self.lockForVoice(key)
            vLock.lock(); defer { vLock.unlock() }
            do {
                let renderStarted=ProcessInfo.processInfo.systemUptime
                try cancellation.check()
                let engine=try self.acquireFastEngine(key:key,root:root,sharedResourcesRoot:sharedResourcesRoot,voice:voice,computeMode:computeMode)
                for (partIndex,text) in parts.enumerated() {
                    try gate.acquire()
                    try cancellation.check()
                    let audio=try autoreleasepool {SpeechWAV.encode(try engine.synthesize(text,speed:speed,cancellation:cancellation),rate:engine.sampleRate,leadSilenceMs:80)}
                    try cancellation.check();chunk(audio,(partIndex==0 ? String(format:"首段可播耗时 %.2fs（极速引擎）\n",ProcessInfo.processInfo.systemUptime-renderStarted):"")+engine.diagnostics)
                }
                VoiceBreadcrumb.record(voice:voice.id,stage:"finished",state:"complete");finish(nil)
            }catch {VoiceBreadcrumb.record(voice:voice.id,stage:"finished",state:error is CancellationError ? "cancelled":"failed");finish(error)}
        }
    }
    func renderFastSentence(root:URL,sharedResourcesRoot:URL?,voice:FastVoiceManifest.Voice,text:String,speed:Float,computeMode:VoiceComputeMode,cancellation:SpeechCancellation,isFirst:Bool) async throws -> (Data,String) {
        return try await withTaskCancellationHandler {
            try await withCheckedThrowingContinuation { continuation in
                let tokenID=self.registerCancellation(cancellation)
                self.poolGroup.enter()
                self.queue.async {
                    defer { self.unregisterCancellation(tokenID); self.poolGroup.leave() }
                    let key="fast:\(voice.id)|\(computeMode.rawValue)"
                    let vLock=self.lockForVoice(key)
                    vLock.lock(); defer { vLock.unlock() }
                    do {
                        let started=ProcessInfo.processInfo.systemUptime
                        try cancellation.check()
                        let engine=try self.acquireFastEngine(key:key,root:root,sharedResourcesRoot:sharedResourcesRoot,voice:voice,computeMode:computeMode)
                        try cancellation.check()
                        let audio=try autoreleasepool {SpeechWAV.encode(try engine.synthesize(text,speed:speed,cancellation:cancellation),rate:engine.sampleRate,leadSilenceMs:80)}
                        try cancellation.check()
                        let metrics=(isFirst ? String(format:"流式首句可播耗时 %.2fs（极速引擎）\n",ProcessInfo.processInfo.systemUptime-started):"")+engine.diagnostics
                        continuation.resume(returning:(audio,metrics))
                    } catch { continuation.resume(throwing:error) }
                }
            }
        } onCancel: {
            cancellation.cancel()
        }
    }
    func renderHqSentence(root:URL,voice:VoiceManifest.Voice,text:String,speed:Float,emotion:SpeechEmotion = .neutral,actingIntensity:SpeechActingIntensity = .delicate,computeMode:VoiceComputeMode,residentCache:Bool,skipChineseBert:Bool,cancellation:SpeechCancellation,isFirst:Bool) async throws -> (Data,String) {
        return try await withTaskCancellationHandler {
            try await withCheckedThrowingContinuation { continuation in
                let tokenID=self.registerCancellation(cancellation)
                self.poolGroup.enter()
                self.queue.async {
                    defer { self.unregisterCancellation(tokenID); self.poolGroup.leave() }
                    let key="hq:\(voice.id)|\(computeMode.rawValue)|\(residentCache)|\(skipChineseBert)"
                    let vLock=self.lockForVoice(key)
                    vLock.lock(); defer { vLock.unlock() }
                    do {
                        let started=ProcessInfo.processInfo.systemUptime
                        try cancellation.check()
                        let engine=try self.acquireHqEngine(key:key,root:root,voice:voice,computeMode:computeMode,residentCache:residentCache,skipChineseBert:skipChineseBert)
                        try cancellation.check()
                        let audio=try autoreleasepool {SpeechWAV.encode(try engine.synthesize(text,speed:speed,emotion:emotion,actingIntensity:actingIntensity,cancellation:cancellation),rate:32000,leadSilenceMs:80)}
                        try cancellation.check()
                        let metrics=(isFirst ? String(format:"流式首句可播耗时 %.2fs\n",ProcessInfo.processInfo.systemUptime-started):"")+engine.diagnostics
                        continuation.resume(returning:(audio,metrics))
                    } catch { continuation.resume(throwing:error) }
                }
            }
        } onCancel: {
            cancellation.cancel()
        }
    }
    func renderFastBuffer(root:URL,sharedResourcesRoot:URL?,voice:FastVoiceManifest.Voice,parts:[String],speed:Float,computeMode:VoiceComputeMode,cancellation:SpeechCancellation) async throws -> Data {
        return try await withCheckedThrowingContinuation { continuation in
            let tokenID=self.registerCancellation(cancellation)
            self.poolGroup.enter()
            concurrentPoolQueue.async {
                defer { self.unregisterCancellation(tokenID); self.poolGroup.leave() }
                self.fastConcurrencyGate.wait(); defer { self.fastConcurrencyGate.signal() }
                let key="fast:\(voice.id)|\(computeMode.rawValue)"
                let vLock=self.lockForVoice(key)
                vLock.lock(); defer { vLock.unlock() }
                do {
                    try cancellation.check()
                    let engine=try self.acquireFastEngine(key:key,root:root,sharedResourcesRoot:sharedResourcesRoot,voice:voice,computeMode:computeMode)
                    var all:[Float]=[]
                    for text in parts {
                        try cancellation.check()
                        let seg=try autoreleasepool { try engine.synthesize(text,speed:speed,cancellation:cancellation) }
                        all.append(contentsOf:seg)
                    }
                    try cancellation.check()
                    continuation.resume(returning:SpeechWAV.encode(all,rate:engine.sampleRate,leadSilenceMs:80))
                } catch { continuation.resume(throwing:error) }
            }
        }
    }
    func renderBuffer(root:URL,voice:VoiceManifest.Voice,parts:[String],speed:Float,emotion:SpeechEmotion = .neutral,actingIntensity:SpeechActingIntensity = .delicate,computeMode:VoiceComputeMode,residentCache:Bool,skipChineseBert:Bool,cancellation:SpeechCancellation) async throws -> Data {
        let pause = SpeechProsodyProfile.profile(for: emotion, intensity: actingIntensity).pauseMs
        let segs = parts.map { SpeechSegment(text: $0, lang: voice.language, emotion: emotion, pauseMs: pause) }
        return try await renderSegmentsBuffer(root:root,voice:voice,segments:segs,speed:speed,actingIntensity:actingIntensity,computeMode:computeMode,residentCache:residentCache,skipChineseBert:skipChineseBert,cancellation:cancellation)
    }
    func renderSegmentsBuffer(root:URL,voice:VoiceManifest.Voice,segments:[SpeechSegment],speed:Float,actingIntensity:SpeechActingIntensity = .delicate,computeMode:VoiceComputeMode,residentCache:Bool,skipChineseBert:Bool,cancellation:SpeechCancellation) async throws -> Data {
        return try await withCheckedThrowingContinuation { continuation in
            let tokenID=self.registerCancellation(cancellation)
            self.poolGroup.enter()
            concurrentPoolQueue.async {
                defer { self.unregisterCancellation(tokenID); self.poolGroup.leave() }
                self.hqConcurrencyGate.wait(); defer { self.hqConcurrencyGate.signal() }
                let key="hq:\(voice.id)|\(computeMode.rawValue)|\(residentCache)|\(skipChineseBert)"
                let vLock=self.lockForVoice(key)
                vLock.lock(); defer { vLock.unlock() }
                do {
                    try cancellation.check()
                    let engine=try self.acquireHqEngine(key:key,root:root,voice:voice,computeMode:computeMode,residentCache:residentCache,skipChineseBert:skipChineseBert)
                    var all:[Float]=[]
                    for (idx,seg) in segments.enumerated() {
                        try cancellation.check()
                        let pcm=try autoreleasepool { try engine.synthesize(seg.text,speed:speed,emotion:seg.emotion,actingIntensity:actingIntensity,cancellation:cancellation) }
                        all.append(contentsOf:pcm)
                        if idx < segments.count - 1 {
                            let gapSamples = max(0, min(1500, seg.pauseMs)) * 32
                            if gapSamples > 0 { all.append(contentsOf: repeatElement(Float(0), count: gapSamples)) }
                        }
                    }
                    try cancellation.check()
                    continuation.resume(returning:SpeechWAV.encode(all,rate:32000,leadSilenceMs:80))
                } catch { continuation.resume(throwing:error) }
            }
        }
    }
    func prewarmPool(fastRoot:URL,sharedResourcesRoot:URL?,fastVoices:[FastVoiceManifest.Voice],hqEntries:[(root:URL,voice:VoiceManifest.Voice)],computeMode:VoiceComputeMode,residentCache:Bool,skipChineseBert:Bool) {
        poolGroup.enter()
        concurrentPoolQueue.async {
            defer { self.poolGroup.leave() }
            for fv in fastVoices.prefix(self.maxFastResident) {
                self.fastConcurrencyGate.wait()
                let key="fast:\(fv.id)|\(computeMode.rawValue)"
                let vLock=self.lockForVoice(key)
                vLock.lock()
                _ = try? self.acquireFastEngine(key:key,root:fastRoot,sharedResourcesRoot:sharedResourcesRoot,voice:fv,computeMode:computeMode)
                vLock.unlock()
                self.fastConcurrencyGate.signal()
            }
            for entry in hqEntries.prefix(self.maxHqResident) {
                self.hqConcurrencyGate.wait()
                let hv=entry.voice
                let key="hq:\(hv.id)|\(computeMode.rawValue)|\(residentCache)|\(skipChineseBert)"
                let vLock=self.lockForVoice(key)
                vLock.lock()
                if let eng = try? self.acquireHqEngine(key:key,root:entry.root,voice:hv,computeMode:computeMode,residentCache:residentCache,skipChineseBert:skipChineseBert) {
                    eng.prewarm()
                }
                vLock.unlock()
                self.hqConcurrencyGate.signal()
            }
        }
    }
    func invalidateEmotionRefs(voiceID:String,emotion:SpeechEmotion? = nil) {
        let cleanID = VoiceEmotionRefStore.normalizeVoiceID(voiceID)
        poolLock.lock()
        let matching = hqPool.values.filter { VoiceEmotionRefStore.normalizeVoiceID($0.voice.id) == cleanID }
        poolLock.unlock()
        for engine in matching {
            engine.invalidateEmotionRefCache(emotion: emotion)
        }
    }
    func poolSnapshot() -> (hqResident:Int,hqLimit:Int,hqKeys:[String],fastResident:Int,fastLimit:Int,fastKeys:[String]) {
        poolLock.lock(); defer { poolLock.unlock() }
        return (hqPool.count, maxHqResident, Array(hqOrder), fastPool.count, maxFastResident, Array(fastOrder))
    }
    func unload() async {
        cancelAllActive()
        await withCheckedContinuation { continuation in
            poolGroup.notify(queue: queue) {
                self.poolLock.lock()
                self.hqPool.removeAll(); self.hqOrder.removeAll()
                self.fastPool.removeAll(); self.fastOrder.removeAll()
                self.poolLock.unlock()
                SharedBertSessionCache.shared.clear()
                QibanG2PLock.invalidate()
                continuation.resume()
            }
        }
    }
}

@MainActor final class CompanionSpeech:NSObject,ObservableObject,AVAudioPlayerDelegate,AVSpeechSynthesizerDelegate {
    @Published private(set) var voices:[VoiceManifest.Voice]=[]
    @Published private(set) var packageName=""
    @Published private(set) var installedPackNames:[String]=[]
    @Published private(set) var fastVoices:[FastVoiceManifest.Voice]=[]
    @Published private(set) var fastPackageName=""
    @Published private(set) var hasLegacyQwen3Data=false
    @Published private(set) var busy=false
    @Published private(set) var mouthLevel:Float=0
    @Published private(set) var playbackStarted:SpeechPlaybackStart?
    private var speakingMessageID:UUID?,startedGeneration:UUID?
    private var memoryObserver:NSObjectProtocol?
    private var interruptionObserver:NSObjectProtocol?
    private var mediaResetObserver:NSObjectProtocol?
    private var meter:Timer?
    @Published private(set) var status=""
    @Published private(set) var diagnostics="尚无本机合成记录"
    @Published private(set) var importing=false
    @Published private(set) var importProgress=0.0
    @Published private(set) var lastImportedKind=""
    @Published var error:String?
    let library:VoicePackageLibrary
    let fastLibrary:FastVoicePackageLibrary
    let emotionRefStore=VoiceEmotionRefStore()
    private let worker=SpeechEngineWorker()
    private var cancellation:SpeechCancellation?
    private var player:AVAudioPlayer?
    private var system:AVSpeechSynthesizer?
    private var systemUtterance:AVSpeechUtterance?
    private var queued:[Data]=[]
    private var gate:SpeechBackpressure?
    private var generation=UUID(),generationFinished=false
    private var volume:Float=1
    private var completion:((Bool)->Void)?
    private var remoteTask:Task<Void,Never>?
    private var remotePlayback=false
    private var playerRate:Float=1
    private var completedDuration:TimeInterval=0
    private var totalSentencesCount=0
    private var receivedChunksCount=0
    private var streamContinuation:AsyncStream<String>.Continuation?
    private var streamPreferences:SpeechPreferences?
    private var streamInCall=false
    private var streamUsesSystem=false
    private var systemUtterances:[AVSpeechUtterance]=[]
    var playbackProgress:(elapsed:TimeInterval,total:TimeInterval) {
        let cur=player?.currentTime ?? 0,curDur=player?.duration ?? 0
        let elapsed=completedDuration+cur
        let queuedDur=queued.reduce(0.0){$0+((try? AVAudioPlayer(data:$1).duration) ?? 0)}
        let known=completedDuration+curDur+queuedDur
        let estTotal=(receivedChunksCount>0 && receivedChunksCount<totalSentencesCount) ? known*Double(totalSentencesCount)/Double(receivedChunksCount) : max(known,elapsed)
        return(elapsed,estTotal)
    }
    typealias RemoteSynthesizer = @MainActor (ServiceEndpoint,String,String,Float) async throws -> Data
    private let remoteSynthesizer:RemoteSynthesizer?
    private let serviceKeyReader:ServiceClient.KeyReader
    override convenience init(){self.init(library:VoicePackageLibrary(),fastLibrary:FastVoicePackageLibrary())}
    init(library:VoicePackageLibrary,fastLibrary:FastVoicePackageLibrary=FastVoicePackageLibrary(),remoteSynthesizer:RemoteSynthesizer?=nil,serviceKeyReader:@escaping ServiceClient.KeyReader=ServiceClient.readKey){self.library=library;self.fastLibrary=fastLibrary;self.remoteSynthesizer=remoteSynthesizer;self.serviceKeyReader=serviceKeyReader;super.init();library.sweepStaleTemporaries();fastLibrary.sweepStaleTemporaries();reload();if let previous=VoiceBreadcrumb.previousStatus {diagnostics=previous}
        memoryObserver=NotificationCenter.default.addObserver(forName:UIApplication.didReceiveMemoryWarningNotification,object:nil,queue:.main){[weak self] _ in
            Task{@MainActor [weak self] in guard let self=self else{return};self.stop();self.status="系统内存紧张，已停止本机合成并释放语音资源。";await self.worker.unload()}
        }
        interruptionObserver=NotificationCenter.default.addObserver(forName:AVAudioSession.interruptionNotification,object:nil,queue:.main){[weak self] note in
            let rawType=(note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt) ?? 0
            if rawType == AVAudioSession.InterruptionType.began.rawValue {
                Task{@MainActor [weak self] in guard let self=self,self.busy else{return};self.stop();self.status="语音播放被系统中断"}
            }
        }
        mediaResetObserver=NotificationCenter.default.addObserver(forName:AVAudioSession.mediaServicesWereResetNotification,object:nil,queue:.main){[weak self] _ in
            Task{@MainActor [weak self] in guard let self=self else{return};self.stop();self.system=nil;self.status="系统音频服务已重置"}
        }
    }
    deinit{
        if let observer=memoryObserver{NotificationCenter.default.removeObserver(observer)}
        if let observer=interruptionObserver{NotificationCenter.default.removeObserver(observer)}
        if let observer=mediaResetObserver{NotificationCenter.default.removeObserver(observer)}
    }
    func reload(){
        let packs=library.allInstalledPacks()
        voices=library.allVoices()
        installedPackNames=packs.map(\.manifest.title)
        packageName=installedPackNames.joined(separator:"、")
        if let fast=try? fastLibrary.manifest(){fastVoices=fast.voices;fastPackageName=fast.title}else{fastVoices=[];fastPackageName=""}
        hasLegacyQwen3Data=VoicePackageLibrary.hasLegacyQwen3Files()
    }
    func prewarm(preferences:SpeechPreferences,inCall:Bool=false) {
        guard preferences.isEnabled,!preferences.voiceID.hasPrefix("system.") else{return}
        if let fastVoice=resolvedFastVoice(preferences:preferences,inCall:inCall) {
            worker.prewarmFast(root:fastLibrary.current,sharedResourcesRoot:library.sharedResourcesRoot(),voice:fastVoice,computeMode:preferences.acceleration)
            return
        }
        let cleanID=Self.stripVoicePrefixes(preferences.voiceID)
        if let voice=voices.first(where:{$0.id==cleanID && $0.language==preferences.language}) ?? (preferences.voiceID.hasPrefix("qwen3:") ? voices.first(where:{$0.language==preferences.language}) : nil) {
            worker.prewarm(root:library.rootForVoice(voice.id),voice:voice,computeMode:preferences.acceleration,residentCache:preferences.isResidentCacheEnabled,skipChineseBert:preferences.isSkipChineseBertEnabled)
        }
    }
    private func resolvedFastVoice(preferences:SpeechPreferences,inCall:Bool)->FastVoiceManifest.Voice? {
        let wantFast:Bool
        switch preferences.effectiveEngineMode {
        case .highQuality: wantFast = false
        case .fastLite: wantFast = true
        case .autoCallFast: wantFast = inCall
        }
        guard wantFast,!fastVoices.isEmpty else {return nil}
        if let id=preferences.fastVoiceID,let exact=fastVoices.first(where:{$0.id==id && $0.language==preferences.language}) {return exact}
        return fastVoices.first(where:{$0.language==preferences.language})
    }
    func stop() {
        guard busy || player != nil || remoteTask != nil || cancellation != nil || systemUtterance != nil || !queued.isEmpty || completion != nil || !status.isEmpty || mouthLevel != 0 || streamContinuation != nil else { return }
        let pendingCompletion=completion;completion=nil
        streamContinuation?.finish();streamContinuation=nil;streamPreferences=nil;streamInCall=false;streamUsesSystem=false;systemUtterances=[]
        remoteTask?.cancel();remoteTask=nil;remotePlayback=false;playerRate=1
        meter?.invalidate();meter=nil;mouthLevel=0;speakingMessageID=nil;startedGeneration=nil
        cancellation?.cancel();cancellation=nil;generation=UUID();gate?.cancel();gate=nil;queued=[]
        completedDuration=0;totalSentencesCount=0;receivedChunksCount=0
        player?.stop();player=nil;systemUtterance=nil;system?.stopSpeaking(at:.immediate);busy=false;status="";generationFinished=false
        pendingCompletion?(false)
    }
    func unload() async {stop();await worker.unload()}
    func poolSnapshot() -> (hqResident:Int,hqLimit:Int,hqKeys:[String],fastResident:Int,fastLimit:Int,fastKeys:[String]) { worker.poolSnapshot() }
    func invalidateEmotionRefs(voiceID:String,emotion:SpeechEmotion? = nil) {
        worker.invalidateEmotionRefs(voiceID:voiceID,emotion:emotion)
    }
    func modelRoot(for voice:VoiceManifest.Voice) -> URL {
        library.rootForVoice(voice.id).appendingPathComponent(voice.directory,isDirectory:true)
    }
    func previewEmotionRef(voice:VoiceManifest.Voice,emotion:SpeechEmotion,preferences:SpeechPreferences) {
        var previewPrefs = preferences
        previewPrefs.enabled = true
        previewPrefs.voiceID = voice.id
        previewPrefs.language = voice.language
        previewPrefs.engineMode = VoiceEngineMode.highQuality.rawValue
        let text = emotion.previewText(language: voice.language)
        let sample = voice.language == "ja"
            ? Message(role: "assistant", content: text, spokenJapanese: text, spokenChinese: text)
            : Message(role: "assistant", content: text, spokenChinese: text)
        let pause = SpeechProsodyProfile.profile(for: emotion, intensity: previewPrefs.effectiveActingIntensity).pauseMs
        let segs = [SpeechSegment(text: text, lang: voice.language, emotion: emotion, pauseMs: pause)]
        speak(sample, preferences: previewPrefs, remote: nil, inCall: false, emotion: emotion, segments: segs)
    }
    static func stripVoicePrefixes(_ raw:String) -> String {
        var s = raw.trimmingCharacters(in:.whitespacesAndNewlines)
        while s.hasPrefix("hq:") || s.hasPrefix("qwen3:") || s.hasPrefix("fast:") {
            if s.hasPrefix("hq:") { s = String(s.dropFirst(3)) }
            else if s.hasPrefix("qwen3:") { s = String(s.dropFirst(6)) }
            else if s.hasPrefix("fast:") { s = String(s.dropFirst(5)) }
        }
        return s
    }
    func cleanLegacyQwen3Data() {
        guard !importing else { return }
        stop()
        VoicePackageLibrary.removeLegacyQwen3Directory()
        reload()
        status="已清理旧版 Qwen3 语音安装目录。"
    }
    func prewarmGroupVoices(_ voiceIDs:[String],preferences:SpeechPreferences) {
        guard !importing,!voiceIDs.isEmpty else{return}
        var fList:[FastVoiceManifest.Voice]=[]
        var hList:[(root:URL,voice:VoiceManifest.Voice)]=[]
        for raw in voiceIDs {
            let clean=Self.stripVoicePrefixes(raw)
            if raw.hasPrefix("fast:"), let fv=fastVoices.first(where:{$0.id==clean}) { fList.append(fv) }
            else if let hv=voices.first(where:{$0.id==clean}) { hList.append((root:library.rootForVoice(hv.id),voice:hv)) }
            else if let fv=fastVoices.first(where:{$0.id==clean}) { fList.append(fv) }
        }
        if !fList.isEmpty || !hList.isEmpty {
            worker.prewarmPool(fastRoot:fastLibrary.current,sharedResourcesRoot:library.sharedResourcesRoot(),fastVoices:fList,hqEntries:hList,computeMode:preferences.acceleration,residentCache:preferences.isResidentCacheEnabled,skipChineseBert:preferences.isSkipChineseBertEnabled)
        }
    }
    func synthesizeOfflineWav(text:String,voiceID:String,speed:Float,language:String,preferences:SpeechPreferences,emotion:SpeechEmotion = .neutral,segments:[SpeechSegment]? = nil) async throws -> Data {
        guard !importing else {throw CompanionError.message("正在导入语音包，请稍候。")}
        let intensity = preferences.effectiveActingIntensity
        let resolvedSegments:[SpeechSegment]
        if let provided = segments, !provided.isEmpty {
            resolvedSegments = provided
        } else {
            let parsedEmo=SpokenDialogue.extractEmotion(text)
            let activeEmotion = emotion != .neutral ? emotion : parsedEmo.emotion
            let directed = SpokenDialogue.directSegments(text, language: language, emotionOverride: activeEmotion != .neutral ? activeEmotion : nil, filter: preferences.effectiveFilter)
            if !directed.isEmpty {
                resolvedSegments = directed
            } else {
                let parts=SpeechPreferences.sentences(parsedEmo.cleanText)
                let pause = SpeechProsodyProfile.profile(for: activeEmotion, intensity: intensity).pauseMs
                resolvedSegments = parts.map { SpeechSegment(text: $0, lang: language, emotion: activeEmotion, pauseMs: pause) }
            }
        }
        guard !resolvedSegments.isEmpty else {throw CompanionError.message("没有可朗读的台词。")}
        let parts = resolvedSegments.map(\.text)
        let clampedSpeed=max(0.7,min(1.3,speed.isFinite ? speed : 1.0))
        let effectiveRaw=(voiceID.isEmpty || voiceID=="auto") ? preferences.voiceID : voiceID
        let cleanID=Self.stripVoicePrefixes(effectiveRaw)
        let token=SpeechCancellation()
        let allowGPU=UIApplication.shared.applicationState == .active
        let safeComputeMode:VoiceComputeMode = allowGPU ? preferences.acceleration : .cpu
        let preferHQ = effectiveRaw.hasPrefix("hq:") || (!effectiveRaw.hasPrefix("fast:") && (preferences.effectiveEngineMode == .highQuality || voices.contains(where:{$0.id==cleanID})))
        return try await withTaskCancellationHandler {
            if preferHQ, let voice = voices.first(where:{$0.id==cleanID}) ?? voices.first(where:{$0.language==language}) ?? voices.first {
                return try await worker.renderSegmentsBuffer(root:library.rootForVoice(voice.id),voice:voice,segments:resolvedSegments,speed:clampedSpeed,actingIntensity:intensity,computeMode:safeComputeMode,residentCache:preferences.isResidentCacheEnabled,skipChineseBert:preferences.isSkipChineseBertEnabled,cancellation:token)
            }
            let preferFast=effectiveRaw.hasPrefix("fast:") || (!effectiveRaw.hasPrefix("hq:") && preferences.effectiveEngineMode != .highQuality)
            if preferFast, let fastVoice = fastVoices.first(where:{$0.id==cleanID}) ?? fastVoices.first(where:{$0.language==language}) ?? fastVoices.first {
                return try await worker.renderFastBuffer(root:fastLibrary.current,sharedResourcesRoot:library.sharedResourcesRoot(),voice:fastVoice,parts:parts,speed:clampedSpeed,computeMode:safeComputeMode,cancellation:token)
            }
            if let voice = voices.first(where:{$0.id==cleanID}) ?? voices.first(where:{$0.language==language}) ?? voices.first {
                return try await worker.renderSegmentsBuffer(root:library.rootForVoice(voice.id),voice:voice,segments:resolvedSegments,speed:clampedSpeed,actingIntensity:intensity,computeMode:safeComputeMode,residentCache:preferences.isResidentCacheEnabled,skipChineseBert:preferences.isSkipChineseBertEnabled,cancellation:token)
            }
            if let fastVoice = fastVoices.first(where:{$0.id==cleanID}) ?? fastVoices.first {
                return try await worker.renderFastBuffer(root:fastLibrary.current,sharedResourcesRoot:library.sharedResourcesRoot(),voice:fastVoice,parts:parts,speed:clampedSpeed,computeMode:safeComputeMode,cancellation:token)
            }
            throw CompanionError.message("尚未导入离线语音包，请导入 .qvoice 或配置云端 TTS。")
        } onCancel: {
            token.cancel()
        }
    }
    func importPackage(_ url:URL) {
        guard !importing else{return};stop();importing=true;importProgress=0;error=nil
        Task {
            await worker.unload()
            do {
                let library=self.library,fastLibrary=self.fastLibrary
                let importedKind:String = try await Task.detached(priority:.userInitiated) {
                    let access=url.startAccessingSecurityScopedResource();defer{if access{url.stopAccessingSecurityScopedResource()}}
                    let probe=try StoredVoiceArchive(url:url)
                    let raw=try probe.read("manifest.json",limit:512*1024)
                    let header=(try? JSONSerialization.jsonObject(with:raw)) as? [String:Any]
                    let schema=header?["schema"] as? String ?? ""
                    if schema == "qiban-qwen3-voice/1" || schema == "qiban-qwen3-tts/1" || schema.hasPrefix("qiban-qwen3") {
                        throw CompanionError.message("该实验格式已废弃，已跳过导入；请改用高保真 GPT-SoVITS 离线语音包。")
                    } else if schema == "qiban-fast-voice/1" {
                        _ = try fastLibrary.importPackage(url) {progress in Task{@MainActor in self.importProgress=progress}}
                        return "fast"
                    } else {
                        _ = try library.importPackage(url) {progress in Task{@MainActor in self.importProgress=progress}}
                        return "hq"
                    }
                }.value
                reload()
                lastImportedKind = importedKind
                switch importedKind {
                case "fast": status="极速轻量化语音包（方案B1）已导入，已保留原高保真语音包。"
                default: status="32kHz 精调高保真语音包已导入（已自动切换为 GPT-SoVITS 精调引擎，当前共存 \(installedPackNames.count) 套包）。"
                }
            }catch {self.error=error.localizedDescription}
            importing=false
        }
    }
    static func isBluetoothOrHeadphonesConnected() -> Bool {
        let outputs=AVAudioSession.sharedInstance().currentRoute.outputs
        return outputs.contains{
            [.bluetoothHFP,.bluetoothA2DP,.bluetoothLE,.headphones,.usbAudio,.carAudio].contains($0.portType)
        }
    }
    func speak(_ message:Message,preferences:SpeechPreferences,remote:ServiceEndpoint?=nil,inCall:Bool=false,speakerphone:Bool=true,bluetoothOnly:Bool=false,emotion:SpeechEmotion = .neutral,segments:[SpeechSegment]? = nil,completion:((Bool)->Void)?=nil) {
        stop();speakingMessageID=message.id;error=nil
        guard preferences.isEnabled else {completion?(true);return}
        do {
            guard !importing else {throw CompanionError.message("正在导入语音包，请稍候。")}
            try preferences.validate()
            let intensity = preferences.effectiveActingIntensity
            let resolvedSegments:[SpeechSegment]
            let text:String
            if let provided = segments, !provided.isEmpty {
                resolvedSegments = provided
                text = provided.map(\.text).joined(separator: " ")
            } else {
                text = try preferences.text(for:message,inCall:inCall)
                guard !text.isEmpty else {completion?(true);return}
                let effectiveEmotion = emotion != .neutral ? emotion : SpokenDialogue.extractEmotion(message.content).emotion
                if !inCall, preferences.language != "ja", message.resolvedSpokenChinese == nil {
                    let directed = SpokenDialogue.directSegments(message.displayContent, language: preferences.language, emotionOverride: effectiveEmotion != .neutral ? effectiveEmotion : nil, filter: preferences.effectiveFilter, strictCall: inCall)
                    if !directed.isEmpty {
                        resolvedSegments = directed
                    } else {
                        let pause = SpeechProsodyProfile.profile(for: effectiveEmotion, intensity: intensity).pauseMs
                        resolvedSegments = SpeechPreferences.sentences(text).map { SpeechSegment(text: $0, lang: preferences.language, emotion: effectiveEmotion, pauseMs: pause) }
                    }
                } else {
                    let pause = SpeechProsodyProfile.profile(for: effectiveEmotion, intensity: intensity).pauseMs
                    resolvedSegments = SpeechPreferences.sentences(text).map { SpeechSegment(text: $0, lang: preferences.language, emotion: effectiveEmotion, pauseMs: pause) }
                }
            }
            guard !resolvedSegments.isEmpty else {completion?(true);return}
            guard text.count<=6000 else{throw CompanionError.message("朗读文本过长，请分段朗读；聊天内容已保留。") }
            let sentenceList = resolvedSegments.map(\.text)
            totalSentencesCount = max(1, resolvedSegments.count)
            let audio=AVAudioSession.sharedInstance()
            if inCall {
                let opts:AVAudioSession.CategoryOptions = (speakerphone && !bluetoothOnly) ? [.defaultToSpeaker,.allowBluetooth,.allowBluetoothA2DP] : [.allowBluetooth,.allowBluetoothA2DP]
                // Keep .default mode consistent with CompanionSenses listening so Bluetooth/CoreAudio never thrashes HFP<->A2DP mid-turn!
                try audio.setCategory(.playAndRecord,mode:.default,options:opts)
                try audio.setActive(true)
                try? audio.overrideOutputAudioPort((speakerphone && !bluetoothOnly) ? .speaker : .none)
            } else {
                // .allowBluetooth is invalid with .playback (throws OSStatus -50); .playback natively routes to A2DP headphones/Bluetooth.
                try audio.setCategory(.playback,mode:.spokenAudio,options:[])
                try audio.setActive(true)
            }
            if bluetoothOnly && !Self.isBluetoothOrHeadphonesConnected() {
                status="未连接蓝牙／耳机，已拦截外放"
                completion?(true)
                return
            }
            busy=true;self.completion=completion;volume=preferences.volume
            if let remote=remote,remote.enabled {
                try remote.validate(for:.tts)
                let key=try serviceKeyReader(.tts,remote),ticket=generation
                remotePlayback=true;playerRate=remote.apiProtocol == .deepSeekTTS ? preferences.speed:1
                status="正在调用独立 TTS 接口…"
                remoteTask=Task { [weak self] in
                    guard let self=self else{return}
                    let session=ServiceClient.session();defer{session.invalidateAndCancel();if self.generation==ticket{self.remoteTask=nil}}
                    do {
                        for part in ServiceClient.speechParts(text) {
                            while !self.queued.isEmpty {try await Task.sleep(nanoseconds:50_000_000)}
                            try Task.checkCancellation();guard self.generation==ticket else{return}
                            let data:Data
                            if let synthesize=self.remoteSynthesizer {data=try await synthesize(remote,key,part,preferences.speed)}
                            else {data=try await ServiceClient.speech(remote,key:key,text:part,speed:preferences.speed,session:session)}
                            try Task.checkCancellation();guard self.generation==ticket else{return}
                            self.receivedChunksCount+=1;self.queued.append(data);self.playNext()
                        }
                        self.generationFinished=true;if self.player==nil && self.queued.isEmpty {self.finish()}
                    }catch {if self.generation==ticket,!Task.isCancelled {self.fail(error)}}
                }
                return
            }
            if preferences.voiceID.hasPrefix("system.") {
                status="系统语音正在朗读…";let utterance=AVSpeechUtterance(string:text)
                utterance.voice=AVSpeechSynthesisVoice(language:preferences.language=="ja" ? "ja-JP":"zh-CN");utterance.rate=0.48*preferences.speed;utterance.volume=preferences.volume
            if system==nil {system=AVSpeechSynthesizer();system?.delegate=self};systemUtterance=utterance;system?.speak(utterance);startMeter();return
            }
            let safeComputeMode:VoiceComputeMode = UIApplication.shared.applicationState == .active ? preferences.acceleration : .cpu
            if let fastVoice=resolvedFastVoice(preferences:preferences,inCall:inCall) {
                let token=SpeechCancellation(),ticket=generation,gate=SpeechBackpressure();self.gate=gate;cancellation=token;status="极速引擎正在合成 \(fastVoice.title)…"
                worker.renderFast(root:fastLibrary.current,sharedResourcesRoot:library.sharedResourcesRoot(),voice:fastVoice,parts:sentenceList,speed:preferences.speed,computeMode:safeComputeMode,cancellation:token,gate:gate,chunk:{[weak self] data,metrics in
                    DispatchQueue.main.async {guard let self=self,self.generation==ticket else{gate.release();return};self.diagnostics=metrics;self.receivedChunksCount+=1;self.queued.append(data);self.playNext()}
                },finish:{[weak self] failure in
                    DispatchQueue.main.async {
                        guard let self=self,self.generation==ticket else{return}
                        if let failure=failure {if !(failure is CancellationError){self.fail(failure)};return}
                        self.generationFinished=true;if self.player==nil && self.queued.isEmpty {self.finish()}
                    }
                })
                return
            }
            let cleanVoiceID=Self.stripVoicePrefixes(preferences.voiceID)
            guard let voice=voices.first(where:{$0.id==preferences.voiceID && $0.language==preferences.language}) ?? (preferences.voiceID.hasPrefix("qwen3:") ? (voices.first(where:{$0.id==cleanVoiceID}) ?? voices.first(where:{$0.language==preferences.language})) : nil) else {throw CompanionError.message("所选训练音色尚未导入，请到设置 → 离线语音导入语音包。")}
            let token=SpeechCancellation(),ticket=generation,gate=SpeechBackpressure();self.gate=gate;cancellation=token;status="正在本机合成 \(voice.title)…"
            worker.renderSegments(root:library.rootForVoice(voice.id),voice:voice,segments:resolvedSegments,speed:preferences.speed,actingIntensity:intensity,computeMode:safeComputeMode,residentCache:preferences.isResidentCacheEnabled,skipChineseBert:preferences.isSkipChineseBertEnabled,cancellation:token,gate:gate,chunk:{[weak self] data,metrics in
                DispatchQueue.main.async {guard let self=self,self.generation==ticket else{gate.release();return};self.diagnostics=metrics;self.receivedChunksCount+=1;self.queued.append(data);self.playNext()}
            },finish:{[weak self] failure in
                DispatchQueue.main.async {
                    guard let self=self,self.generation==ticket else{return}
                    if let failure=failure {if !(failure is CancellationError){self.fail(failure)};return}
                    self.generationFinished=true;if self.player==nil && self.queued.isEmpty {self.finish()}
                }
            })
        }catch {fail(error,completion:completion)}
    }
    @discardableResult
    func beginStreamingSpeak(
        messageID:UUID,
        preferences:SpeechPreferences,
        remote:ServiceEndpoint?=nil,
        remoteKeyOverride:String?=nil,
        inCall:Bool=true,
        speakerphone:Bool=true,
        bluetoothOnly:Bool=false,
        emotion:SpeechEmotion = .neutral,
        completion:((Bool)->Void)?=nil
    ) -> Bool {
        stop();speakingMessageID=messageID;error=nil
        guard preferences.isEnabled else {completion?(true);return false}
        do {
            guard !importing else {throw CompanionError.message("正在导入语音包，请稍候。")}
            try preferences.validate()
            let audio=AVAudioSession.sharedInstance()
            if inCall {
                let opts:AVAudioSession.CategoryOptions = (speakerphone && !bluetoothOnly) ? [.defaultToSpeaker,.allowBluetooth,.allowBluetoothA2DP] : [.allowBluetooth,.allowBluetoothA2DP]
                try audio.setCategory(.playAndRecord,mode:.default,options:opts)
                try audio.setActive(true)
                try? audio.overrideOutputAudioPort((speakerphone && !bluetoothOnly) ? .speaker : .none)
            } else {
                try audio.setCategory(.playback,mode:.spokenAudio,options:[])
                try audio.setActive(true)
            }
            if bluetoothOnly && !Self.isBluetoothOrHeadphonesConnected() {
                status="未连接蓝牙／耳机，已拦截外放"
                completion?(true)
                return false
            }
            let useRemote = remote?.enabled == true
            let resolvedRemoteKey: String
            if let remote = remote, useRemote {
                try remote.validate(for:.tts)
                resolvedRemoteKey = (remoteKeyOverride?.isEmpty == false) ? remoteKeyOverride! : (try serviceKeyReader(.tts,remote))
            } else {
                resolvedRemoteKey = ""
            }
            let useSystem = !useRemote && preferences.voiceID.hasPrefix("system.")
            let fastVoice = (!useRemote && !useSystem) ? resolvedFastVoice(preferences:preferences,inCall:inCall) : nil
            let hqVoice:VoiceManifest.Voice?
            if !useRemote && !useSystem && fastVoice == nil {
                let cleanVoiceID=Self.stripVoicePrefixes(preferences.voiceID)
                guard let voice=voices.first(where:{$0.id==preferences.voiceID && $0.language==preferences.language}) ?? (preferences.voiceID.hasPrefix("qwen3:") ? (voices.first(where:{$0.id==cleanVoiceID}) ?? voices.first(where:{$0.language==preferences.language})) : nil) else {
                    throw CompanionError.message("所选训练音色尚未导入，请到设置 → 离线语音导入语音包。")
                }
                hqVoice=voice
            } else {
                hqVoice=nil
            }
            busy=true;self.completion=completion;volume=preferences.volume
            streamPreferences=preferences;streamInCall=inCall;streamUsesSystem=useSystem
            totalSentencesCount=0;receivedChunksCount=0;generationFinished=false
            if useSystem {
                status="系统语音正在朗读…"
                if system==nil {system=AVSpeechSynthesizer();system?.delegate=self}
                return true
            }
            let ticket=generation
            let token=SpeechCancellation();self.cancellation=token
            let safeComputeMode:VoiceComputeMode = UIApplication.shared.applicationState == .active ? preferences.acceleration : .cpu
            var capturedContinuation:AsyncStream<String>.Continuation?
            let sentenceStream=AsyncStream<String> { capturedContinuation = $0 }
            self.streamContinuation=capturedContinuation
            if useRemote, let remote = remote {
                remotePlayback=true;playerRate=remote.apiProtocol == .deepSeekTTS ? preferences.speed:1
                status="正在流式调用独立 TTS 接口…"
            } else if let fv = fastVoice {
                status="极速引擎正在流式合成 \(fv.title)…"
            } else if let hv = hqVoice {
                status="正在本机流式合成 \(hv.title)…"
            }
            remoteTask=Task { [weak self] in
                guard let self=self else{return}
                let remoteSession:URLSession? = useRemote ? ServiceClient.session() : nil
                defer {
                    remoteSession?.invalidateAndCancel()
                    if self.generation==ticket {self.remoteTask=nil}
                }
                do {
                    var partIndex=0
                    for await rawSentence in sentenceStream {
                        try Task.checkCancellation();guard self.generation==ticket else{return}
                        let subParts = useRemote ? ServiceClient.speechParts(rawSentence) : [rawSentence]
                        for part in subParts {
                            while self.queued.count >= 2 {try await Task.sleep(nanoseconds:50_000_000)}
                            try Task.checkCancellation();guard self.generation==ticket else{return}
                            let data:Data
                            if useRemote, let remote = remote, let rSession = remoteSession {
                                if let synthesize=self.remoteSynthesizer {data=try await synthesize(remote,resolvedRemoteKey,part,preferences.speed)}
                                else {data=try await ServiceClient.speech(remote,key:resolvedRemoteKey,text:part,speed:preferences.speed,session:rSession)}
                            } else if let fv = fastVoice {
                                let (wav,metrics)=try await self.worker.renderFastSentence(root:self.fastLibrary.current,sharedResourcesRoot:self.library.sharedResourcesRoot(),voice:fv,text:part,speed:preferences.speed,computeMode:safeComputeMode,cancellation:token,isFirst:partIndex==0)
                                self.diagnostics=metrics;data=wav
                            } else if let hv = hqVoice {
                                let (wav,metrics)=try await self.worker.renderHqSentence(root:self.library.rootForVoice(hv.id),voice:hv,text:part,speed:preferences.speed,emotion:emotion,actingIntensity:preferences.effectiveActingIntensity,computeMode:safeComputeMode,residentCache:preferences.isResidentCacheEnabled,skipChineseBert:preferences.isSkipChineseBertEnabled,cancellation:token,isFirst:partIndex==0)
                                self.diagnostics=metrics;data=wav
                            } else {
                                continue
                            }
                            try Task.checkCancellation();guard self.generation==ticket else{return}
                            partIndex+=1;self.receivedChunksCount+=1;self.queued.append(data);self.playNext()
                        }
                    }
                    guard self.generation==ticket else{return}
                    self.generationFinished=true
                    if self.player==nil && self.queued.isEmpty {self.finish()}
                } catch {
                    if self.generation==ticket,!Task.isCancelled,!(error is CancellationError) {self.fail(error)}
                }
            }
            return true
        } catch {
            fail(error,completion:completion)
            return false
        }
    }

    func enqueueStreamingSentence(_ rawSentence:String) {
        guard busy, let prefs = streamPreferences else { return }
        let cleaned = SpeechPreferences.clean(rawSentence, filter: prefs.effectiveFilter, strictCall: streamInCall)
        guard SpeechPreferences.hasSpeech(cleaned) else { return }
        totalSentencesCount += 1
        if streamUsesSystem {
            let utterance=AVSpeechUtterance(string:cleaned)
            utterance.voice=AVSpeechSynthesisVoice(language:prefs.language=="ja" ? "ja-JP":"zh-CN")
            utterance.rate=0.48*prefs.speed;utterance.volume=prefs.volume
            if system==nil {system=AVSpeechSynthesizer();system?.delegate=self}
            systemUtterances.append(utterance)
            if systemUtterance==nil {systemUtterance=utterance}
            system?.speak(utterance);startMeter()
        } else {
            streamContinuation?.yield(cleaned)
        }
    }

    func finishStreamingSpeak() {
        guard busy else { return }
        if streamUsesSystem {
            generationFinished=true
            if systemUtterances.isEmpty {finish()}
        } else {
            streamContinuation?.finish()
            streamContinuation=nil
        }
    }

    private func playNext() {
        guard player==nil else{return}
        guard !queued.isEmpty else{if generationFinished{finish()};return}
        do {
            let audio=queued.removeFirst();player=try AVAudioPlayer(data:audio);player?.delegate=self;player?.volume=volume;player?.isMeteringEnabled=true;player?.enableRate=true;player?.rate=playerRate;player?.prepareToPlay()
            guard player?.play()==true else{throw CompanionError.message("无法播放生成的语音。")};markPlaybackStarted();startMeter();status=remotePlayback ? "独立 TTS 语音正在播放…":"离线语音正在播放…"
        }catch {fail(error)}
    }
    private func markPlaybackStarted(){guard startedGeneration != generation,let id=speakingMessageID else{return};startedGeneration=generation;playbackStarted=SpeechPlaybackStart(messageID:id)}
    private func startMeter(){
        guard meter==nil else{return}
        meter=Timer.scheduledTimer(withTimeInterval:0.05,repeats:true){[weak self] _ in
            Task{@MainActor in guard let self=self else{return}
                let value:Float
                if let player=self.player,player.isPlaying {player.updateMeters();value=max(0,min(1,(pow(10,player.averagePower(forChannel:0)/20)-0.015)*4))}
                else if self.systemUtterance != nil,self.system?.isSpeaking==true {value=0.2+0.3*Float(abs(sin(Date.timeIntervalSinceReferenceDate*9)))}
                else {value=0}
                if abs(value-self.mouthLevel)>0.025 || value==0 {self.mouthLevel=value}
            }
        }
    }
    private func finish(){meter?.invalidate();meter=nil;mouthLevel=0;let callback=completion;completion=nil;systemUtterance=nil;systemUtterances=[];streamContinuation?.finish();streamContinuation=nil;streamPreferences=nil;streamInCall=false;streamUsesSystem=false;busy=false;status="";cancellation=nil;callback?(true)}
    private func fail(_ failure:Error,completion fallback:((Bool)->Void)?=nil) {let callback=completion ?? fallback;stop();error=failure.localizedDescription;status="语音失败："+failure.localizedDescription;callback?(false)}
    nonisolated func audioPlayerDidFinishPlaying(_ player:AVAudioPlayer,successfully flag:Bool) {
        let finishedDur=player.duration
        Task{@MainActor in guard self.player===player else{return};self.completedDuration+=finishedDur;self.player=nil;self.gate?.release();if flag{self.playNext()}else{self.fail(CompanionError.message("音频播放被中断。"))}}
    }
    nonisolated func audioPlayerDecodeErrorDidOccur(_ player:AVAudioPlayer,error:Error?) {
        Task{@MainActor in guard self.player===player else{return};self.fail(error ?? CompanionError.message("音频解码失败。"))}
    }
    nonisolated func speechSynthesizer(_ synthesizer:AVSpeechSynthesizer,didStart utterance:AVSpeechUtterance) {Task{@MainActor in if self.systemUtterance===utterance || self.systemUtterances.contains(where:{$0===utterance}){self.markPlaybackStarted()}}}
    nonisolated func speechSynthesizer(_ synthesizer:AVSpeechSynthesizer,didFinish utterance:AVSpeechUtterance) {
        Task{@MainActor in
            if self.streamUsesSystem {
                self.systemUtterances.removeAll{$0===utterance}
                if self.systemUtterances.isEmpty && self.generationFinished {self.finish()}
            } else if self.systemUtterance===utterance {self.finish()}
        }
    }
    nonisolated func speechSynthesizer(_ synthesizer:AVSpeechSynthesizer,didCancel utterance:AVSpeechUtterance) {Task{@MainActor in if self.systemUtterance===utterance || self.systemUtterances.contains(where:{$0===utterance}){self.stop()}}}
}
