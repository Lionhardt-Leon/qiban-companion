import Foundation
import AVFoundation
import UIKit

enum SpeechWAV {
    static func encode(_ samples:[Float],rate:Int=32000,leadSilenceMs:Int=0)->Data {
        // Optional silent lead-in + 3ms anti-click fade-in so iOS AudioSession / Bluetooth
        // hardware wake-up NEVER clips or swallows the first syllable ("中午好" -> "午好")!
        let leadCount = max(0, rate * leadSilenceMs / 1000)
        let fadeCount = leadSilenceMs > 0 ? min(samples.count, max(1, rate * 3 / 1000)) : 0
        var pcm = [Int16](repeating: 0, count: leadCount + samples.count)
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
    private let qwen3Queue=DispatchQueue(label:"qiban.offline-speech.qwen3",qos:.userInitiated)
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
        // >=7.5GB (8GB/12GB+ iPhones): 3 hot characters; 5.5-7.5GB (6GB): 2; <5.5GB (4GB): 1.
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
    func synchronizeQwen3ForBackground() {
        cancelAllActive()
        qwen3Queue.sync {
            self.qwen3Engine?.synchronizeForBackground()
        }
    }
    private func releaseHqForQwen3() {
        poolLock.lock()
        hqPool.removeAll(); hqOrder.removeAll()
        fastPool.removeAll(); fastOrder.removeAll()
        poolLock.unlock()
        SharedBertSessionCache.shared.clear()
    }
    private func releaseQwen3ForHq() {
        qwen3Queue.async {
            self.qwen3Engine?.unload()
            self.qwen3Engine = nil
        }
    }
    private var qwen3Engine:Qwen3VoiceEngine?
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
    func prewarmQwen3(modelRoot:URL,voices:[Qwen3VoiceManifest.Voice],packRoot:URL,customRoot:URL) {
        releaseHqForQwen3()
        qwen3Queue.async {
            if self.qwen3Engine?.modelRoot != modelRoot {
                self.qwen3Engine?.unload()
                self.qwen3Engine = Qwen3VoiceEngine(modelRoot:modelRoot)
            }
            self.qwen3Engine?.prewarm(voices:voices,packRoot:packRoot,customRoot:customRoot)
        }
    }
    func renderQwen3(modelRoot:URL,voice:Qwen3VoiceManifest.Voice,packRoot:URL,customRoot:URL,parts:[String],speed:Float,cancellation:SpeechCancellation,gate:SpeechBackpressure,chunk:@escaping(Data,String)->Void,finish:@escaping(Error?)->Void) {
        releaseHqForQwen3()
        let tokenID=registerCancellation(cancellation)
        poolGroup.enter()
        qwen3Queue.async {
            defer { self.unregisterCancellation(tokenID); self.poolGroup.leave() }
            do {
                let renderStarted=ProcessInfo.processInfo.systemUptime
                try cancellation.check()
                if self.qwen3Engine?.modelRoot != modelRoot {
                    self.qwen3Engine?.unload()
                    self.qwen3Engine = Qwen3VoiceEngine(modelRoot:modelRoot)
                }
                guard let engine=self.qwen3Engine else {throw CompanionError.message("Qwen3-0.6B 离线引擎未就绪。")}
                for (partIndex,text) in parts.enumerated() {
                    try gate.acquire()
                    try cancellation.check()
                    let samples=try autoreleasepool { try engine.synthesize(text:text,voice:voice,packRoot:packRoot,customRoot:customRoot,speed:speed,cancellation:cancellation) }
                    let audio=SpeechWAV.encode(samples,rate:24000,leadSilenceMs:80)
                    try cancellation.check()
                    chunk(audio,(partIndex==0 ? String(format:"首段可播耗时 %.2fs（Qwen3-0.6B）\n",ProcessInfo.processInfo.systemUptime-renderStarted):"")+engine.diagnostics)
                }
                VoiceBreadcrumb.record(voice:"qwen3:"+voice.id,stage:"finished",state:"complete");finish(nil)
            } catch {
                VoiceBreadcrumb.record(voice:"qwen3:"+voice.id,stage:"finished",state:error is CancellationError ? "cancelled":"failed");finish(error)
            }
        }
    }
    func renderQwen3Buffer(modelRoot:URL,voice:Qwen3VoiceManifest.Voice,packRoot:URL,customRoot:URL,parts:[String],speed:Float,cancellation:SpeechCancellation) async throws -> Data {
        releaseHqForQwen3()
        return try await withCheckedThrowingContinuation { continuation in
            let tokenID=self.registerCancellation(cancellation)
            self.poolGroup.enter()
            qwen3Queue.async {
                defer { self.unregisterCancellation(tokenID); self.poolGroup.leave() }
                do {
                    try cancellation.check()
                    if self.qwen3Engine?.modelRoot != modelRoot {
                        self.qwen3Engine?.unload()
                        self.qwen3Engine = Qwen3VoiceEngine(modelRoot:modelRoot)
                    }
                    guard let engine=self.qwen3Engine else {throw CompanionError.message("Qwen3-0.6B 离线引擎未就绪。")}
                    var all:[Float]=[]
                    for text in parts {
                        try cancellation.check()
                        let seg=try autoreleasepool { try engine.synthesize(text:text,voice:voice,packRoot:packRoot,customRoot:customRoot,speed:speed,cancellation:cancellation) }
                        all.append(contentsOf:seg)
                    }
                    try cancellation.check()
                    continuation.resume(returning:SpeechWAV.encode(all,rate:24000,leadSilenceMs:80))
                } catch { continuation.resume(throwing:error) }
            }
        }
    }
    func render(root:URL,voice:VoiceManifest.Voice,parts:[String],speed:Float,computeMode:VoiceComputeMode,residentCache:Bool,skipChineseBert:Bool,cancellation:SpeechCancellation,gate:SpeechBackpressure,chunk:@escaping(Data,String)->Void,finish:@escaping(Error?)->Void) {
        releaseQwen3ForHq()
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
                for (partIndex,text) in parts.enumerated() {
                    try gate.acquire()
                    try cancellation.check()
                    let audio=try autoreleasepool {SpeechWAV.encode(try engine.synthesize(text,speed:speed,cancellation:cancellation),rate:32000,leadSilenceMs:80)}
                    try cancellation.check();chunk(audio,(partIndex==0 ? String(format:"首段可播耗时 %.2fs\n",ProcessInfo.processInfo.systemUptime-renderStarted):"")+engine.diagnostics)
                }
                VoiceBreadcrumb.record(voice:voice.id,stage:"finished",state:"complete");finish(nil)
            }catch {VoiceBreadcrumb.record(voice:voice.id,stage:"finished",state:error is CancellationError ? "cancelled":"failed");finish(error)}
        }
    }
    func renderFast(root:URL,sharedResourcesRoot:URL?,voice:FastVoiceManifest.Voice,parts:[String],speed:Float,computeMode:VoiceComputeMode,cancellation:SpeechCancellation,gate:SpeechBackpressure,chunk:@escaping(Data,String)->Void,finish:@escaping(Error?)->Void) {
        releaseQwen3ForHq()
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
    func renderFastBuffer(root:URL,sharedResourcesRoot:URL?,voice:FastVoiceManifest.Voice,parts:[String],speed:Float,computeMode:VoiceComputeMode,cancellation:SpeechCancellation) async throws -> Data {
        releaseQwen3ForHq()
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
    func renderBuffer(root:URL,voice:VoiceManifest.Voice,parts:[String],speed:Float,computeMode:VoiceComputeMode,residentCache:Bool,skipChineseBert:Bool,cancellation:SpeechCancellation) async throws -> Data {
        releaseQwen3ForHq()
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
                    for text in parts {
                        try cancellation.check()
                        let seg=try autoreleasepool { try engine.synthesize(text,speed:speed,cancellation:cancellation) }
                        all.append(contentsOf:seg)
                    }
                    try cancellation.check()
                    continuation.resume(returning:SpeechWAV.encode(all,rate:32000,leadSilenceMs:80))
                } catch { continuation.resume(throwing:error) }
            }
        }
    }
    func prewarmPool(fastRoot:URL,sharedResourcesRoot:URL?,fastVoices:[FastVoiceManifest.Voice],hqEntries:[(root:URL,voice:VoiceManifest.Voice)],computeMode:VoiceComputeMode,residentCache:Bool,skipChineseBert:Bool) {
        releaseQwen3ForHq()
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
                self.qwen3Queue.async {
                    self.qwen3Engine?.unload(); self.qwen3Engine=nil
                    continuation.resume()
                }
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
    @Published private(set) var qwen3Voices:[Qwen3VoiceManifest.Voice]=[]
    @Published private(set) var qwen3PackageName=""
    @Published private(set) var busy=false
    @Published private(set) var mouthLevel:Float=0
    @Published private(set) var playbackStarted:SpeechPlaybackStart?
    private var speakingMessageID:UUID?,startedGeneration:UUID?
    private var memoryObserver:NSObjectProtocol?
    private var interruptionObserver:NSObjectProtocol?
    private var mediaResetObserver:NSObjectProtocol?
    private var backgroundObserver:NSObjectProtocol?
    private var meter:Timer?
    @Published private(set) var status=""
    @Published private(set) var diagnostics="尚无本机合成记录"
    @Published private(set) var importing=false
    @Published private(set) var importProgress=0.0
    @Published private(set) var lastImportedKind=""
    @Published var error:String?
    let library:VoicePackageLibrary
    let fastLibrary:FastVoicePackageLibrary
    let qwen3Library:Qwen3VoiceLibrary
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
    typealias RemoteSynthesizer = @MainActor (ServiceEndpoint,String,String,Float) async throws -> Data
    private let remoteSynthesizer:RemoteSynthesizer?
    private let serviceKeyReader:ServiceClient.KeyReader
    override convenience init(){self.init(library:VoicePackageLibrary(),fastLibrary:FastVoicePackageLibrary(),qwen3Library:Qwen3VoiceLibrary())}
    init(library:VoicePackageLibrary,fastLibrary:FastVoicePackageLibrary=FastVoicePackageLibrary(),qwen3Library:Qwen3VoiceLibrary=Qwen3VoiceLibrary(),remoteSynthesizer:RemoteSynthesizer?=nil,serviceKeyReader:@escaping ServiceClient.KeyReader=ServiceClient.readKey){self.library=library;self.fastLibrary=fastLibrary;self.qwen3Library=qwen3Library;self.remoteSynthesizer=remoteSynthesizer;self.serviceKeyReader=serviceKeyReader;super.init();library.sweepStaleTemporaries();fastLibrary.sweepStaleTemporaries();qwen3Library.sweepStaleTemporaries();reload();if let previous=VoiceBreadcrumb.previousStatus {diagnostics=previous}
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
        backgroundObserver=NotificationCenter.default.addObserver(forName:UIApplication.didEnterBackgroundNotification,object:nil,queue:.main){[weak self] _ in
            guard let self=self else{return}
            // iOS forbids Metal GPU command submission in background; sync & drain Qwen3 MLX safely!
            let bgTask=UIApplication.shared.beginBackgroundTask(withName:"qiban.qwen3.bgSync"){}
            DispatchQueue.global(qos:.userInitiated).async {
                self.worker.synchronizeQwen3ForBackground()
                DispatchQueue.main.async {
                    if bgTask != .invalid { UIApplication.shared.endBackgroundTask(bgTask) }
                }
            }
        }
    }
    deinit{
        if let observer=memoryObserver{NotificationCenter.default.removeObserver(observer)}
        if let observer=interruptionObserver{NotificationCenter.default.removeObserver(observer)}
        if let observer=mediaResetObserver{NotificationCenter.default.removeObserver(observer)}
        if let observer=backgroundObserver{NotificationCenter.default.removeObserver(observer)}
    }
    func reload(){
        let packs=library.allInstalledPacks()
        voices=library.allVoices()
        installedPackNames=packs.map(\.manifest.title)
        packageName=installedPackNames.joined(separator:"、")
        if let fast=try? fastLibrary.manifest(){fastVoices=fast.voices;fastPackageName=fast.title}else{fastVoices=[];fastPackageName=""}
        if let q3=try? qwen3Library.manifest(){qwen3PackageName=q3.title;qwen3Voices=qwen3Library.allVoices()}else{qwen3PackageName="";qwen3Voices=[]}
    }
    func prewarm(preferences:SpeechPreferences,inCall:Bool=false) {
        guard preferences.isEnabled,!preferences.voiceID.hasPrefix("system.") else{return}
        if let q3Voice=resolvedQwen3Voice(preferences:preferences),let modelRoot=try? qwen3Library.modelRoot() {
            worker.prewarmQwen3(modelRoot:modelRoot,voices:[q3Voice],packRoot:qwen3Library.current,customRoot:qwen3Library.customDirectory)
            return
        }
        if let fastVoice=resolvedFastVoice(preferences:preferences,inCall:inCall) {
            worker.prewarmFast(root:fastLibrary.current,sharedResourcesRoot:library.sharedResourcesRoot(),voice:fastVoice,computeMode:preferences.acceleration)
            return
        }
        if let voice=voices.first(where:{$0.id==preferences.voiceID && $0.language==preferences.language}) {
            worker.prewarm(root:library.rootForVoice(voice.id),voice:voice,computeMode:preferences.acceleration,residentCache:preferences.isResidentCacheEnabled,skipChineseBert:preferences.isSkipChineseBertEnabled)
        }
    }
    private func resolvedQwen3Voice(preferences:SpeechPreferences)->Qwen3VoiceManifest.Voice? {
        guard !qwen3Voices.isEmpty,Qwen3VoiceEngine.isSupportedOnDevice else {return nil}
        // Never submit Metal GPU work while backgrounded/locked (triggers kIOGPUCommandBufferCallbackErrorBackgroundExecutionNotPermitted SIGABRT).
        if UIApplication.shared.applicationState != .active { return nil }
        // CRITICAL: Never hijack a selected fine-tuned GPT-SoVITS voice back to Qwen3!
        // Only run Qwen3 when the user explicitly chose a `qwen3:` voice (or has NO matching GPT-SoVITS voice while in .qwen3MLX mode).
        if !preferences.voiceID.hasPrefix("qwen3:") {
            if voices.contains(where:{$0.id==preferences.voiceID}) { return nil }
            guard preferences.effectiveEngineMode == .qwen3MLX else { return nil }
        }
        let rawID = preferences.voiceID.hasPrefix("qwen3:") ? String(preferences.voiceID.dropFirst(6)) : (preferences.qwen3VoiceID ?? "")
        if !rawID.isEmpty, let exact = qwen3Voices.first(where:{$0.id==rawID}) {return exact}
        return qwen3Voices.first(where:{$0.language==preferences.language}) ?? qwen3Voices.first
    }
    private func resolvedFastVoice(preferences:SpeechPreferences,inCall:Bool)->FastVoiceManifest.Voice? {
        let wantFast:Bool
        switch preferences.effectiveEngineMode {
        case .qwen3MLX: wantFast = false
        case .highQuality: wantFast = false
        case .fastLite: wantFast = true
        case .autoCallFast: wantFast = inCall
        }
        guard wantFast,!fastVoices.isEmpty else {return nil}
        if let id=preferences.fastVoiceID,let exact=fastVoices.first(where:{$0.id==id && $0.language==preferences.language}) {return exact}
        return fastVoices.first(where:{$0.language==preferences.language})
    }
    func stop() {
        let pendingCompletion=completion;completion=nil
        remoteTask?.cancel();remoteTask=nil;remotePlayback=false;playerRate=1
        meter?.invalidate();meter=nil;mouthLevel=0;speakingMessageID=nil;startedGeneration=nil
        cancellation?.cancel();cancellation=nil;generation=UUID();gate?.cancel();gate=nil;queued=[]
        player?.stop();player=nil;systemUtterance=nil;system?.stopSpeaking(at:.immediate);busy=false;status="";generationFinished=false
        pendingCompletion?(false)
    }
    func unload() async {stop();await worker.unload()}
    static func stripVoicePrefixes(_ raw:String) -> String {
        var s = raw.trimmingCharacters(in:.whitespacesAndNewlines)
        while s.hasPrefix("hq:") || s.hasPrefix("qwen3:") || s.hasPrefix("fast:") {
            if s.hasPrefix("hq:") { s = String(s.dropFirst(3)) }
            else if s.hasPrefix("qwen3:") { s = String(s.dropFirst(6)) }
            else if s.hasPrefix("fast:") { s = String(s.dropFirst(5)) }
        }
        return s
    }
    func removeQwen3Package() {
        guard !importing else { return }
        importing = true; importProgress = 0; error = nil
        Task {
            defer { importing = false }
            stop()
            await worker.unload()
            qwen3Library.removeAll()
            reload()
            status="已卸载 Qwen3 语音包，释放本机存储与显存。"
        }
    }
    func prewarmGroupVoices(_ voiceIDs:[String],preferences:SpeechPreferences) {
        guard !importing,!voiceIDs.isEmpty else{return}
        var qList:[Qwen3VoiceManifest.Voice]=[]
        var fList:[FastVoiceManifest.Voice]=[]
        var hList:[(root:URL,voice:VoiceManifest.Voice)]=[]
        for raw in voiceIDs {
            let clean=Self.stripVoicePrefixes(raw)
            if raw.hasPrefix("qwen3:"), let qv=qwen3Voices.first(where:{$0.id==clean}) { qList.append(qv) }
            else if raw.hasPrefix("fast:"), let fv=fastVoices.first(where:{$0.id==clean}) { fList.append(fv) }
            else if raw.hasPrefix("hq:"), let hv=voices.first(where:{$0.id==clean}) { hList.append((root:library.rootForVoice(hv.id),voice:hv)) }
            else if let hv=voices.first(where:{$0.id==clean}) { hList.append((root:library.rootForVoice(hv.id),voice:hv)) }
            else if let qv=qwen3Voices.first(where:{$0.id==clean}) { qList.append(qv) }
            else if let fv=fastVoices.first(where:{$0.id==clean}) { fList.append(fv) }
        }
        if !qList.isEmpty, let modelRoot=try? qwen3Library.modelRoot() {
            worker.prewarmQwen3(modelRoot:modelRoot,voices:qList,packRoot:qwen3Library.current,customRoot:qwen3Library.customDirectory)
        }
        if !fList.isEmpty || !hList.isEmpty {
            worker.prewarmPool(fastRoot:fastLibrary.current,sharedResourcesRoot:library.sharedResourcesRoot(),fastVoices:fList,hqEntries:hList,computeMode:preferences.acceleration,residentCache:preferences.isResidentCacheEnabled,skipChineseBert:preferences.isSkipChineseBertEnabled)
        }
    }
    func synthesizeOfflineWav(text:String,voiceID:String,speed:Float,language:String,preferences:SpeechPreferences) async throws -> Data {
        guard !importing else {throw CompanionError.message("正在导入语音包，请稍候。")}
        let parts=SpeechPreferences.sentences(text)
        guard !parts.isEmpty else {throw CompanionError.message("没有可朗读的台词。")}
        let clampedSpeed=max(0.7,min(1.3,speed.isFinite ? speed : 1.0))
        let effectiveRaw=(voiceID.isEmpty || voiceID=="auto") ? preferences.voiceID : voiceID
        let cleanID=Self.stripVoicePrefixes(effectiveRaw)
        let token=SpeechCancellation()
        let allowGPU=UIApplication.shared.applicationState == .active
        let safeComputeMode:VoiceComputeMode = allowGPU ? preferences.acceleration : .cpu
        let preferHQ = effectiveRaw.hasPrefix("hq:") || (!effectiveRaw.hasPrefix("qwen3:") && !effectiveRaw.hasPrefix("fast:") && (preferences.effectiveEngineMode != .qwen3MLX || voices.contains(where:{$0.id==cleanID})))
        return try await withTaskCancellationHandler {
            if preferHQ, let voice = voices.first(where:{$0.id==cleanID}) ?? voices.first(where:{$0.language==language}) ?? voices.first {
                return try await worker.renderBuffer(root:library.rootForVoice(voice.id),voice:voice,parts:parts,speed:clampedSpeed,computeMode:safeComputeMode,residentCache:preferences.isResidentCacheEnabled,skipChineseBert:preferences.isSkipChineseBertEnabled,cancellation:token)
            }
            let preferQwen3 = allowGPU && (effectiveRaw.hasPrefix("qwen3:") || (!effectiveRaw.hasPrefix("fast:") && !effectiveRaw.hasPrefix("hq:") && preferences.effectiveEngineMode == .qwen3MLX)) && !qwen3Voices.isEmpty && Qwen3VoiceEngine.isSupportedOnDevice
            if preferQwen3, let qVoice = qwen3Voices.first(where:{$0.id==cleanID}) ?? qwen3Voices.first(where:{$0.language==language}) ?? qwen3Voices.first, let modelRoot=try? qwen3Library.modelRoot() {
                return try await worker.renderQwen3Buffer(modelRoot:modelRoot,voice:qVoice,packRoot:qwen3Library.current,customRoot:qwen3Library.customDirectory,parts:parts,speed:clampedSpeed,cancellation:token)
            }
            let preferFast=effectiveRaw.hasPrefix("fast:") || (!effectiveRaw.hasPrefix("hq:") && preferences.effectiveEngineMode != .highQuality)
            if preferFast, let fastVoice = fastVoices.first(where:{$0.id==cleanID}) ?? fastVoices.first(where:{$0.language==language}) ?? fastVoices.first {
                return try await worker.renderFastBuffer(root:fastLibrary.current,sharedResourcesRoot:library.sharedResourcesRoot(),voice:fastVoice,parts:parts,speed:clampedSpeed,computeMode:safeComputeMode,cancellation:token)
            }
            if let voice = voices.first(where:{$0.id==cleanID}) ?? voices.first(where:{$0.language==language}) ?? voices.first {
                return try await worker.renderBuffer(root:library.rootForVoice(voice.id),voice:voice,parts:parts,speed:clampedSpeed,computeMode:safeComputeMode,residentCache:preferences.isResidentCacheEnabled,skipChineseBert:preferences.isSkipChineseBertEnabled,cancellation:token)
            }
            if let fastVoice = fastVoices.first(where:{$0.id==cleanID}) ?? fastVoices.first {
                return try await worker.renderFastBuffer(root:fastLibrary.current,sharedResourcesRoot:library.sharedResourcesRoot(),voice:fastVoice,parts:parts,speed:clampedSpeed,computeMode:safeComputeMode,cancellation:token)
            }
            throw CompanionError.message("尚未导入离线语音包，请导入 .qvoice 或配置云端 TTS。")
        } onCancel: {
            token.cancel()
        }
    }
    func importCustomQwen3Voice(name:String,audioURL:URL) {
        guard !importing else {return}
        error=nil
        do {
            let access=audioURL.startAccessingSecurityScopedResource(); defer { if access { audioURL.stopAccessingSecurityScopedResource() } }
            let added=try qwen3Library.addCustomVoice(name:name,sourceAudioURL:audioURL)
            reload()
            status="已添加自定义克隆音色：\(added.title)（下次朗读自动提取声纹）。"
        } catch {
            self.error=error.localizedDescription
        }
    }
    func removeCustomQwen3Voice(id:String) {
        qwen3Library.removeCustomVoice(id:id)
        reload()
        status="已移除自定义克隆音色。"
    }
    func importPackage(_ url:URL) {
        guard !importing else{return};stop();importing=true;importProgress=0;error=nil
        Task {
            await worker.unload()
            do {
                let library=self.library,fastLibrary=self.fastLibrary,qwen3Library=self.qwen3Library
                let importedKind:String = try await Task.detached(priority:.userInitiated) {
                    let access=url.startAccessingSecurityScopedResource();defer{if access{url.stopAccessingSecurityScopedResource()}}
                    let probe=try StoredVoiceArchive(url:url)
                    let raw=try probe.read("manifest.json",limit:512*1024)
                    let header=(try? JSONSerialization.jsonObject(with:raw)) as? [String:Any]
                    let schema=header?["schema"] as? String ?? ""
                    if schema == "qiban-qwen3-tts/1" {
                        _ = try qwen3Library.importPackage(url) {progress in Task{@MainActor in self.importProgress=progress}}
                        return "qwen3"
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
                case "qwen3": status="Qwen3-0.6B 语音包已导入（共 \(qwen3Voices.count) 个声线，实验性）。"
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
    func speak(_ message:Message,preferences:SpeechPreferences,remote:ServiceEndpoint?=nil,inCall:Bool=false,speakerphone:Bool=true,bluetoothOnly:Bool=false,completion:((Bool)->Void)?=nil) {
        stop();speakingMessageID=message.id;error=nil
        guard preferences.isEnabled else {completion?(true);return}
        do {
            guard !importing else {throw CompanionError.message("正在导入语音包，请稍候。")}
            try preferences.validate();let text=try preferences.text(for:message,inCall:inCall)
            guard !text.isEmpty else {completion?(true);return};guard text.count<=6000 else{throw CompanionError.message("朗读文本过长，请分段朗读；聊天内容已保留。") }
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
                            self.queued.append(data);self.playNext()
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
            if let q3Voice=resolvedQwen3Voice(preferences:preferences),let modelRoot=try? qwen3Library.modelRoot() {
                playerRate = max(0.7, min(1.3, preferences.speed))
                let token=SpeechCancellation(),ticket=generation,gate=SpeechBackpressure();self.gate=gate;cancellation=token;status="Qwen3-0.6B 正在合成 \(q3Voice.title)…"
                worker.renderQwen3(modelRoot:modelRoot,voice:q3Voice,packRoot:qwen3Library.current,customRoot:qwen3Library.customDirectory,parts:SpeechPreferences.sentences(text),speed:preferences.speed,cancellation:token,gate:gate,chunk:{[weak self] data,metrics in
                    DispatchQueue.main.async {guard let self=self,self.generation==ticket else{gate.release();return};self.diagnostics=metrics;self.queued.append(data);self.playNext()}
                },finish:{[weak self] failure in
                    DispatchQueue.main.async {
                        guard let self=self,self.generation==ticket else{return}
                        if let failure=failure {if !(failure is CancellationError){self.fail(failure)};return}
                        self.generationFinished=true;if self.player==nil && self.queued.isEmpty {self.finish()}
                    }
                })
                return
            }
            let safeComputeMode:VoiceComputeMode = UIApplication.shared.applicationState == .active ? preferences.acceleration : .cpu
            if let fastVoice=resolvedFastVoice(preferences:preferences,inCall:inCall) {
                let token=SpeechCancellation(),ticket=generation,gate=SpeechBackpressure();self.gate=gate;cancellation=token;status="极速引擎正在合成 \(fastVoice.title)…"
                worker.renderFast(root:fastLibrary.current,sharedResourcesRoot:library.sharedResourcesRoot(),voice:fastVoice,parts:SpeechPreferences.sentences(text),speed:preferences.speed,computeMode:safeComputeMode,cancellation:token,gate:gate,chunk:{[weak self] data,metrics in
                    DispatchQueue.main.async {guard let self=self,self.generation==ticket else{gate.release();return};self.diagnostics=metrics;self.queued.append(data);self.playNext()}
                },finish:{[weak self] failure in
                    DispatchQueue.main.async {
                        guard let self=self,self.generation==ticket else{return}
                        if let failure=failure {if !(failure is CancellationError){self.fail(failure)};return}
                        self.generationFinished=true;if self.player==nil && self.queued.isEmpty {self.finish()}
                    }
                })
                return
            }
            guard let voice=voices.first(where:{$0.id==preferences.voiceID && $0.language==preferences.language}) ?? (preferences.voiceID.hasPrefix("qwen3:") ? voices.first(where:{$0.language==preferences.language}) : nil) else {throw CompanionError.message("所选训练音色尚未导入，请到设置 → 离线语音导入语音包。")}
            let token=SpeechCancellation(),ticket=generation,gate=SpeechBackpressure();self.gate=gate;cancellation=token;status="正在本机合成 \(voice.title)…"
            worker.render(root:library.rootForVoice(voice.id),voice:voice,parts:SpeechPreferences.sentences(text),speed:preferences.speed,computeMode:safeComputeMode,residentCache:preferences.isResidentCacheEnabled,skipChineseBert:preferences.isSkipChineseBertEnabled,cancellation:token,gate:gate,chunk:{[weak self] data,metrics in
                DispatchQueue.main.async {guard let self=self,self.generation==ticket else{gate.release();return};self.diagnostics=metrics;self.queued.append(data);self.playNext()}
            },finish:{[weak self] failure in
                DispatchQueue.main.async {
                    guard let self=self,self.generation==ticket else{return}
                    if let failure=failure {if !(failure is CancellationError){self.fail(failure)};return}
                    self.generationFinished=true;if self.player==nil && self.queued.isEmpty {self.finish()}
                }
            })
        }catch {fail(error,completion:completion)}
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
    private func finish(){meter?.invalidate();meter=nil;mouthLevel=0;let callback=completion;completion=nil;systemUtterance=nil;busy=false;status="";cancellation=nil;callback?(true)}
    private func fail(_ failure:Error,completion fallback:((Bool)->Void)?=nil) {let callback=completion ?? fallback;stop();error=failure.localizedDescription;status="语音失败："+failure.localizedDescription;callback?(false)}
    nonisolated func audioPlayerDidFinishPlaying(_ player:AVAudioPlayer,successfully flag:Bool) {
        Task{@MainActor in guard self.player===player else{return};self.player=nil;self.gate?.release();if flag{self.playNext()}else{self.fail(CompanionError.message("音频播放被中断。"))}}
    }
    nonisolated func audioPlayerDecodeErrorDidOccur(_ player:AVAudioPlayer,error:Error?) {
        Task{@MainActor in guard self.player===player else{return};self.fail(error ?? CompanionError.message("音频解码失败。"))}
    }
    nonisolated func speechSynthesizer(_ synthesizer:AVSpeechSynthesizer,didStart utterance:AVSpeechUtterance) {Task{@MainActor in if self.systemUtterance===utterance{self.markPlaybackStarted()}}}
    nonisolated func speechSynthesizer(_ synthesizer:AVSpeechSynthesizer,didFinish utterance:AVSpeechUtterance) {Task{@MainActor in if self.systemUtterance===utterance{self.finish()}}}
    nonisolated func speechSynthesizer(_ synthesizer:AVSpeechSynthesizer,didCancel utterance:AVSpeechUtterance) {Task{@MainActor in if self.systemUtterance===utterance{self.stop()}}}
}
