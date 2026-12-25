import Foundation
import Accelerate
import AVFoundation
import OnnxRuntimeBindings
import QibanG2P

final class SpeechCancellation:@unchecked Sendable {
    private let lock=NSLock();private var stopped=false
    var isCancelled:Bool {lock.lock();defer{lock.unlock()};return stopped}
    func cancel(){lock.lock();stopped=true;lock.unlock()}
    func check() throws {if isCancelled {throw CancellationError()}}
}

struct VoiceConditioning:Codable {
    let referencePhones:[Int64]
    let referenceText:String
    let referenceBertShape:[Int]
    let promptShape:[Int]
    let spectrogramShape:[Int]
    let sampleRate:Int
    let semanticRate:Int
    let cacheLimit:Int
    func validate() throws {
        guard !referencePhones.isEmpty,referencePhones.count<=500,referencePhones.allSatisfy({(0..<732).contains($0)}),
              referenceBertShape==[1024,referencePhones.count],promptShape.count==2,promptShape[0]==1,(1...500).contains(promptShape[1]),
              spectrogramShape.count==3,spectrogramShape[0]==1,spectrogramShape[1]==1025,(1...1500).contains(spectrogramShape[2]),sampleRate==32000,semanticRate==25,cacheLimit==768 else {throw CompanionError.message("语音参考特征不兼容。")}
    }
}

struct VoicePhones:Decodable {
    var ids:[Int64]?
    var word2ph:[Int]?
    var text:String?
    var error:String?
}

final class VoiceWordPiece {
    private let vocabulary:[String:Int64]
    init(url:URL) throws {
        guard (try url.resourceValues(forKeys:[.fileSizeKey]).fileSize ?? Int.max)<4*1024*1024,
              let json=try JSONSerialization.jsonObject(with:Data(contentsOf:url)) as? [String:Any],let model=json["model"] as? [String:Any],let vocab=model["vocab"] as? [String:Any] else {throw CompanionError.message("语音分词字典无效。")}
        vocabulary=vocab.compactMapValues{($0 as? NSNumber)?.int64Value}
        guard vocabulary["[CLS]"] != nil,vocabulary["[SEP]"] != nil,vocabulary["[UNK]"] != nil else {throw CompanionError.message("语音分词特殊符号缺失。")}
    }
    // Character offsets preserve alignment between BERT tokens and G2P word2ph.
    func encode(_ text:String)->(ids:[Int64],characterTokens:[Int]) {
        let chars=Array(text.unicodeScalars);var ids=[vocabulary["[CLS]"]!],mapping=Array(repeating:0,count:chars.count),index=0
        func letter(_ c:Unicode.Scalar)->Bool {(65...90).contains(c.value)||(97...122).contains(c.value)||(48...57).contains(c.value)}
        while index<chars.count {
            if CharacterSet.whitespacesAndNewlines.contains(chars[index]) {index+=1;continue}
            var end=index+1
            if letter(chars[index]) {while end<chars.count,letter(chars[end]) {end+=1}}
            let word=String(String.UnicodeScalarView(chars[index..<end])).lowercased();let letters=Array(word);var start=0,parts:[(Int64,Int,Int)]=[]
            while start<letters.count {
                var stop=letters.count;var found:(Int64,Int,Int)?
                while stop>start {
                    let token=(start>0 ? "##":"")+String(letters[start..<stop])
                    if let id=vocabulary[token] {found=(id,start,stop);break};stop-=1
                }
                guard let value=found else {parts=[(vocabulary["[UNK]"]!,0,letters.count)];break}
                parts.append(value);start=value.2
            }
            for part in parts {
                let tokenIndex=ids.count;ids.append(part.0)
                for offset in part.1..<part.2 where index+offset<end {mapping[index+offset]=tokenIndex}
            }
            index=end
        }
        ids.append(vocabulary["[SEP]"]!);return(ids,mapping)
    }
}

// Process-wide singleton ORTEnv (ONNX Runtime requires one OrtEnv per process).
enum SharedORTEnv {
    private static let lock = NSLock()
    private static var instance: ORTEnv?
    static func shared() throws -> ORTEnv {
        lock.lock(); defer { lock.unlock() }
        if let existing = instance { return existing }
        let created = try ORTEnv(loggingLevel: .warning)
        instance = created
        return created
    }
}

// Global lock guarding the lightweight (~1ms) C G2P frontend so multiple
// OfflineVoiceEngine / FastVoiceEngine instances can safely coexist across packs.
enum QibanG2PLock {
    static let lock = NSLock()
    private static var lastResources = ""
    private static var lastConfig = ""

    static func ensureInitializedLocked(resources: String, config: String) -> Bool {
        if lastResources == resources && lastConfig == config { return true }
        let ok = resources.withCString { r in config.withCString { c in qiban_g2p_initialize(r, c) } }
        if ok == 1 {
            lastResources = resources
            lastConfig = config
            return true
        }
        return false
    }

    static func invalidate() {
        lock.lock()
        lastResources = ""
        lastConfig = ""
        lock.unlock()
    }
}

/// Process-wide shared BERT session cache: all GPT-SoVITS characters (恩雅/芬妮/凯茜娅/琴诺)
/// share ONE identical 368MB chinese-roberta BERT session instead of duplicating 368MB per speaker!
final class SharedBertSessionCache: @unchecked Sendable {
    static let shared = SharedBertSessionCache()
    private let lock = NSLock()
    private var cacheKey: String?
    private var session: AcceleratedVoiceSession?

    func run<T>(
        env: ORTEnv,
        model: URL,
        mode: VoiceComputeMode,
        cacheDir: URL,
        allowResident: Bool,
        operation: (AcceleratedVoiceSession) throws -> T
    ) throws -> (result: T, summary: String, reused: Bool) {
        let size = (try? model.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
        let key = "\(size)-\(mode.rawValue)"
        lock.lock()
        defer { lock.unlock() }
        let active: AcceleratedVoiceSession
        let reused: Bool
        if allowResident, cacheKey == key, let existing = session {
            existing.resetMetrics()
            active = existing
            reused = true
        } else {
            let old = session
            session = nil
            cacheKey = nil
            autoreleasepool {
                old?.clearSessionCache()
            }
            let created = try AcceleratedVoiceSession(env: env, model: model, module: "bert", mode: mode, cache: cacheDir)
            if allowResident {
                session = created
                cacheKey = key
            }
            active = created
            reused = false
        }
        let value = try operation(active)
        return (value, active.summary, reused)
    }

    var isResident: Bool {
        lock.lock()
        defer { lock.unlock() }
        return session != nil
    }

    func clear() {
        lock.lock()
        let old = session
        session = nil
        cacheKey = nil
        lock.unlock()
        autoreleasepool {
            old?.clearSessionCache()
        }
    }
}

// Multiple instances can run concurrently inside SpeechEngineWorker's LRU pool.
final class OfflineVoiceEngine {
    static var frontendSafetyRevision:Int {Int(qiban_g2p_safety_revision())}
    let voice:VoiceManifest.Voice
    let computeMode:VoiceComputeMode
    let residentCache:Bool
    let skipChineseBert:Bool
    private(set) var diagnostics=""
    private let env:ORTEnv
    private let packRoot:URL,modelRoot:URL,cacheRoot:URL
    private let resourcesPath:String,configPath:String
    private let sessionLock=NSLock()
    private var cachedSessions:[String:AcceleratedVoiceSession]=[:]
    private var stageMetrics:[String]=[]
    private var lastRunBackend="CPU"
    private var lastRunFallback=false
    struct RefFeature {
        let phones:[Int64]
        let bert:[Float]
        let prompt:ORTValue
        let spectrogram:ORTValue
        let mode:EmotionRefMode
        let sourceTag:String
    }
    private let tokenizer:VoiceWordPiece?
    private let condition:VoiceConditioning
    private let defaultRef:RefFeature
    private let emotionRefStore:VoiceEmotionRefStore
    private var refFeatureCache:[String:RefFeature]=[:]
    private let vocabularySize=732
    init(root:URL,voice:VoiceManifest.Voice,computeMode:VoiceComputeMode = .automatic,residentCache:Bool = true,skipChineseBert:Bool = false,emotionRefStore:VoiceEmotionRefStore = VoiceEmotionRefStore()) throws {
        guard Self.frontendSafetyRevision >= 3 else {throw CompanionError.message("本机文字前端版本过旧，请更新 App。语音包可以保留。")}
        self.voice=voice;self.computeMode=computeMode;self.residentCache=residentCache;self.skipChineseBert=skipChineseBert;self.emotionRefStore=emotionRefStore
        self.packRoot=root
        let path=root.appendingPathComponent(voice.directory);modelRoot=path
        guard (try path.appendingPathComponent("conditioning.json").resourceValues(forKeys:[.fileSizeKey]).fileSize ?? Int.max)<=128*1024 else{throw CompanionError.message("语音参考索引过大。")};let data=try Data(contentsOf:path.appendingPathComponent("conditioning.json"));guard data.count<=128*1024 else {throw CompanionError.message("语音参考索引过大。")}
        condition=try JSONDecoder().decode(VoiceConditioning.self,from:data);try condition.validate()
        let baseBert=try Self.floats(Self.feature(path.appendingPathComponent("reference_bert.bin"),bytes:1024*condition.referencePhones.count*4))
        let basePrompt=try Self.tensor(Self.feature(path.appendingPathComponent("prompt_semantic.bin"),bytes:condition.promptShape[1]*8),.int64,condition.promptShape)
        let baseSpec=try Self.tensor(Self.feature(path.appendingPathComponent("refer_spec.bin"),bytes:1025*condition.spectrogramShape[2]*4),.float,condition.spectrogramShape)
        defaultRef=RefFeature(phones:condition.referencePhones,bert:baseBert,prompt:basePrompt,spectrogram:baseSpec,mode:.full,sourceTag:"default")
        refFeatureCache[Self.refCacheKey(voiceID:voice.id,emotion:.neutral)]=defaultRef
        let resPath=root.appendingPathComponent("resources").path,cfgPath=path.appendingPathComponent("config.json").path
        resourcesPath=resPath;configPath=cfgPath
        let g2pOK: Bool = {
            QibanG2PLock.lock.lock(); defer { QibanG2PLock.lock.unlock() }
            return QibanG2PLock.ensureInitializedLocked(resources: resPath, config: cfgPath)
        }()
        guard g2pOK else {throw CompanionError.message("中／日语音字典未就绪，请重新导入完整语音包。")}
        env=try SharedORTEnv.shared()
        cacheRoot=try AcceleratedVoiceSession.cacheDirectory(root:root)
        if voice.language=="zh" {tokenizer=try VoiceWordPiece(url:root.appendingPathComponent("shared/tokenizer.json"))}else{tokenizer=nil}
    }
    private func canCacheModule(_ module:String)->Bool {
        guard residentCache else {return false}
        let ram=ProcessInfo.processInfo.physicalMemory
        if module == "bert" {return ram >= 5_000_000_000}
        return ram >= 3_500_000_000
    }
    private func modelURL(for module:String)->URL {
        module=="bert" ? packRoot.appendingPathComponent("shared/bert.onnx")
            : modelRoot.appendingPathComponent(module=="encoder" ? "gpt_encoder.onnx" : module=="step" ? "gpt_step.onnx" : "sovits.onnx")
    }
    private var cacheNamespace:String {
        let cleaned=voice.id.map{($0.isLetter || $0.isNumber || $0=="-" || $0=="_") ? $0 : "_"}
        return cleaned.isEmpty ? voice.language : String(cleaned)
    }
    func clearSessionCache() {
        sessionLock.lock()
        let oldSessions = Array(cachedSessions.values)
        cachedSessions.removeAll()
        refFeatureCache.removeAll()
        sessionLock.unlock()
        autoreleasepool {
            for cached in oldSessions {
                cached.clearSessionCache()
            }
        }
    }

    deinit {
        clearSessionCache()
    }
    func prewarm() {
        guard residentCache else {return}
        for module in ["encoder","step","sovits"] where canCacheModule(module) {
            sessionLock.lock()
            let already = cachedSessions[module] != nil
            sessionLock.unlock()
            guard !already else { continue }
            if let s = try? AcceleratedVoiceSession(env:env,model:modelURL(for:module),module:module,mode:computeMode,cache:cacheRoot.appendingPathComponent(cacheNamespace+"-"+module)) {
                sessionLock.lock()
                if cachedSessions[module] == nil { cachedSessions[module] = s }
                sessionLock.unlock()
            }
        }
    }
    private func stage<T>(_ module:String,cancellation:SpeechCancellation,_ operation:(AcceleratedVoiceSession)throws->T)throws->T {
        try autoreleasepool {
            try cancellation.check()
            if module == "bert" {
                VoiceBreadcrumb.record(voice:voice.id,stage:"bert-run",state:"running")
                let sharedResult = try SharedBertSessionCache.shared.run(
                    env: env,
                    model: modelURL(for: "bert"),
                    mode: computeMode,
                    cacheDir: cacheRoot.appendingPathComponent("shared-bert"),
                    allowResident: canCacheModule("bert"),
                    operation: operation
                )
                stageMetrics.append("bert（" + (sharedResult.reused ? "共享常驻" : "共享加载") + "）：" + sharedResult.summary)
                return sharedResult.result
            }
            let session:AcceleratedVoiceSession
            let reused:Bool
            let existing:AcceleratedVoiceSession? = {
                guard canCacheModule(module) else { return nil }
                sessionLock.lock(); defer { sessionLock.unlock() }
                return cachedSessions[module]
            }()
            if let existing = existing {
                existing.resetMetrics();session=existing;reused=true
            } else {
                VoiceBreadcrumb.record(voice:voice.id,stage:module+"-load",state:"running")
                session=try AcceleratedVoiceSession(env:env,model:modelURL(for:module),module:module,mode:computeMode,cache:cacheRoot.appendingPathComponent(cacheNamespace+"-"+module))
                if canCacheModule(module) {
                    sessionLock.lock()
                    cachedSessions[module]=session
                    sessionLock.unlock()
                }
                reused=false
            }
            defer{
                lastRunBackend=session.backend
                if session.fallback { lastRunFallback=true }
                stageMetrics.append(module+"（"+(reused ? "常驻":"加载")+"）："+session.summary)
            }
            try cancellation.check();VoiceBreadcrumb.record(voice:voice.id,stage:module+"-run",state:"running");return try operation(session)
        }
    }
    private static func feature(_ url:URL,bytes:Int) throws -> Data {
        guard bytes>0,bytes<=16*1024*1024,(try url.resourceValues(forKeys:[.fileSizeKey]).fileSize)==bytes else {throw CompanionError.message("语音参考特征长度错误。")};return try Data(contentsOf:url)
    }
    private static func tensor(_ data:Data,_ type:ORTTensorElementDataType,_ shape:[Int]) throws -> ORTValue {
        try ORTValue(tensorData:NSMutableData(data:data),elementType:type,shape:shape.map{NSNumber(value:$0)})
    }
    private static func tensor(_ array:[Int64],_ shape:[Int]) throws -> ORTValue {try array.withUnsafeBufferPointer{try tensor(Data(buffer:$0),.int64,shape)}}
    private static func tensor(_ array:[Float],_ shape:[Int]) throws -> ORTValue {try array.withUnsafeBufferPointer{try tensor(Data(buffer:$0),.float,shape)}}
    private static func floats(_ data:Data) throws -> [Float] {
        guard data.count%4==0 else {throw CompanionError.message("语音浮点特征无效。")}
        return data.withUnsafeBytes{bytes in stride(from:0,to:bytes.count,by:4).map{bytes.loadUnaligned(fromByteOffset:$0,as:Float.self)}}
    }
    private static func integers(_ value:ORTValue) throws -> [Int64] {
        let data=try value.tensorData() as Data;guard data.count%8==0 else {throw CompanionError.message("语音语义输出类型无效。")}
        return data.withUnsafeBytes{bytes in stride(from:0,to:bytes.count,by:8).map{bytes.loadUnaligned(fromByteOffset:$0,as:Int64.self)}}
    }
    private func run(_ session:AcceleratedVoiceSession,_ inputs:[String:ORTValue],_ outputs:[String]) throws -> [String:ORTValue] {
        try session.run(inputs,outputs)
    }
    private func phones(_ text:String,cancellation:SpeechCancellation) throws -> (ids:[Int64],features:[Float]) {
        try cancellation.check();VoiceBreadcrumb.record(voice:voice.id,stage:"g2p-text",state:"running")
        let data:Data = try {
            QibanG2PLock.lock.lock(); defer { QibanG2PLock.lock.unlock() }
            guard QibanG2PLock.ensureInitializedLocked(resources: resourcesPath, config: configPath) else {
                throw CompanionError.message("中／日语音字典未就绪，请重新导入完整语音包。")
            }
            return try text.withCString {textPointer in try voice.language.withCString {languagePointer -> Data in
                guard let result=qiban_g2p_process(textPointer,languagePointer) else {throw CompanionError.message("文字转音素失败。")};defer{qiban_g2p_free(result)};return Data(String(cString:result).utf8)
            }}
        }()
        let parsed=try JSONDecoder().decode(VoicePhones.self,from:data)
        try cancellation.check()
        if let error=parsed.error {
            let detail:[String:String]=["Invalid Mandarin tone":"中文词典的声调格式无效。","Unsupported Mandarin syllable":"中文台词含有未支持的读音。","No valid phonemes":"台词中没有可朗读的文字。","Text front end is not ready":"本机文字前端尚未就绪。","Text exceeds limit":"台词超过本机转换上限。"]
            throw CompanionError.message((detail[error] ?? "文字转音素失败。")+"请重试；若固定试听句也失败，请保留语音包并更新 App。")
        }
        guard let ids=parsed.ids,!ids.isEmpty,ids.count<=400,ids.allSatisfy({$0>=0 && $0<Int64(vocabularySize)}),let normalized=parsed.text else {throw CompanionError.message("本机音素结果为空或超出范围，请重试。")}
        guard voice.language=="zh",!skipChineseBert,let tokenizer=tokenizer else {return(ids,Array(repeating:0,count:1024*ids.count))}
        let encoded=tokenizer.encode(normalized),count=encoded.ids.count
        guard count<=512,let counts=parsed.word2ph,counts.count==encoded.characterTokens.count,counts.allSatisfy({(0...12).contains($0)}),counts.reduce(0,+)==ids.count else {throw CompanionError.message("文字与音素无法对齐，请换一种表述。")}
        return try stage("bert",cancellation:cancellation) {bert in
        let output=try run(bert,["input_ids":Self.tensor(encoded.ids,[1,count]),"attention_mask":Self.tensor(Array(repeating:Int64(1),count:count),[1,count]),"token_type_ids":Self.tensor(Array(repeating:Int64(0),count:count),[1,count])],["hidden_states"])
        guard let hidden=output["hidden_states"] else {throw CompanionError.message("文字语义模型没有输出。")}
        let values=try Self.floats(hidden.tensorData() as Data);guard values.count==count*1024 else {throw CompanionError.message("文字语义特征维度不兼容。")}
        var result=Array(repeating:Float(0),count:1024*ids.count);var position=0
        for (character,repeats) in counts.enumerated() {
            let token=encoded.characterTokens[character]
            for channel in 0..<1024 {for offset in 0..<repeats {result[channel*ids.count+position+offset]=values[token*1024+channel]}}
            position+=repeats
        }
        return(ids,result)
        }
    }
    private struct Seed {let k:Data,kShape:[Int],v:Data,vShape:[Int],x:[Int64],y:[Int64],first:Int64}
    private final class DecoderState {var k:ORTValue,v:ORTValue;let x:ORTValue,y:ORTValue;init(k:ORTValue,v:ORTValue,x:ORTValue,y:ORTValue){self.k=k;self.v=v;self.x=x;self.y=y}}
    private static func ownedFloat(_ value:ORTValue)throws->(Data,[Int]) {let copy=try VoiceTensorSnapshot(value);return(copy.data,copy.shape)}
    private static func state(_ seed:inout Seed?)throws->DecoderState {
        guard let initial=seed else{throw CompanionError.message("语义缓存未就绪。")};defer{seed=nil}
        return try DecoderState(k:tensor(initial.k,.float,initial.kShape),v:tensor(initial.v,.float,initial.vShape),x:tensor(initial.x,[1]),y:tensor(initial.y,[1]))
    }
    static func refCacheKey(voiceID:String,emotion:SpeechEmotion)->String {
        "\(voiceID):\(emotion.rawValue)"
    }
    func invalidateEmotionRefCache(emotion:SpeechEmotion? = nil) {
        sessionLock.lock()
        defer { sessionLock.unlock() }
        if let emotion = emotion {
            for target in SpeechEmotion.nonNeutralCases where target == emotion || target.fallbackChain.contains(emotion) {
                refFeatureCache.removeValue(forKey: Self.refCacheKey(voiceID: voice.id, emotion: target))
            }
        } else {
            for target in SpeechEmotion.nonNeutralCases {
                refFeatureCache.removeValue(forKey: Self.refCacheKey(voiceID: voice.id, emotion: target))
            }
        }
    }
    static func resolveEmotionRefURLs(modelRoot:URL,emotion:SpeechEmotion)->(wav:URL,txt:URL)? {
        guard emotion != .neutral else{return nil}
        let dir=modelRoot.appendingPathComponent("refs",isDirectory:true)
        let wav=dir.appendingPathComponent(emotion.rawValue+".wav"),txt=dir.appendingPathComponent(emotion.rawValue+".txt")
        return FileManager.default.fileExists(atPath:wav.path) && FileManager.default.fileExists(atPath:txt.path) ? (wav,txt) : nil
    }
    /// Branch A vs Branch B anti-misalignment decision:
    /// - Branch A (.full): ref.wav + ref.txt + valid prompt_semantic.bin (8..4000 bytes, %8==0) all present.
    /// - Branch B (.acoustic): ref.wav present, but prompt_semantic.bin or ref.txt missing/invalid ->
    ///   NEVER mix new phones/bert with defaultRef.prompt; keep gpt_encoder aligned on defaultRef.
    static func selectRefBranch(hasWav:Bool,hasNonEmptyText:Bool,promptSemanticByteCount:Int?)->EmotionRefMode? {
        guard hasWav else { return nil }
        if hasNonEmptyText, let bytes = promptSemanticByteCount, bytes >= VoiceEmotionRefStore.minPromptBytes, bytes <= VoiceEmotionRefStore.maxPromptBytes, bytes % 8 == 0 {
            return .full
        }
        return .acoustic
    }
    private func refFeature(for emotion:SpeechEmotion,cancellation:SpeechCancellation)->RefFeature {
        let key = Self.refCacheKey(voiceID: voice.id, emotion: emotion)
        sessionLock.lock()
        if let hit = refFeatureCache[key] {
            sessionLock.unlock()
            return hit
        }
        sessionLock.unlock()
        let built = buildRefFeature(for: emotion, cancellation: cancellation)
        sessionLock.lock()
        refFeatureCache[key] = built
        sessionLock.unlock()
        return built
    }
    private func buildRefFeature(for emotion:SpeechEmotion,cancellation:SpeechCancellation)->RefFeature {
        guard emotion != .neutral,
              let resolved = emotionRefStore.resolve(voiceID: voice.id, modelRoot: modelRoot, emotion: emotion),
              let spec = try? Self.wavSpectrogram(resolved.wavURL) else {
            return defaultRef
        }
        // Branch A (Full Mode): requires valid ref.wav + ref.txt + prompt_semantic.bin all aligned together.
        if resolved.mode == .full,
           let txtURL = resolved.txtURL,
           let promptURL = resolved.promptURL,
           let rawTxt = VoiceEmotionRefStore.readOptionalText(txtURL),
           let promptData = try? Data(contentsOf: promptURL),
           VoiceEmotionRefStore.isValidPromptSemanticData(promptData),
           let pTensor = try? Self.tensor(promptData, .int64, [1, promptData.count / 8]),
           let parsed = try? phones(rawTxt, cancellation: cancellation) {
            return RefFeature(
                phones: parsed.ids,
                bert: parsed.features,
                prompt: pTensor,
                spectrogram: spec,
                mode: .full,
                sourceTag: "full:\(resolved.source.rawValue)/\(resolved.resolvedEmotion.rawValue)"
            )
        }
        // Branch B (Acoustic-Only Safe Mode): keep gpt_encoder strictly aligned on defaultRef.(phones, bert, prompt)
        // and feed only the emotion refer_spec into sovits.onnx so phonemes and prompt semantics NEVER misalign.
        return RefFeature(
            phones: defaultRef.phones,
            bert: defaultRef.bert,
            prompt: defaultRef.prompt,
            spectrogram: spec,
            mode: .acoustic,
            sourceTag: "acoustic:\(resolved.source.rawValue)/\(resolved.resolvedEmotion.rawValue)"
        )
    }
    static func wavSpectrogram(_ url:URL) throws -> ORTValue {
        let file=try AVAudioFile(forReading:url)
        guard let fmt=AVAudioFormat(commonFormat:.pcmFormatFloat32,sampleRate:32000,channels:1,interleaved:false),
              let conv=AVAudioConverter(from:file.processingFormat,to:fmt),
              let outBuf=AVAudioPCMBuffer(pcmFormat:fmt,frameCapacity:AVAudioFrameCount(min(480_000,max(2048,Int(Double(file.length)*32000.0/max(1,file.processingFormat.sampleRate))+1024)))) else {throw CompanionError.message("参考音频格式不支持。")}
        var done=false,err:NSError?
        _ = conv.convert(to:outBuf,error:&err) { count,status in
            guard !done,let inBuf=AVAudioPCMBuffer(pcmFormat:file.processingFormat,frameCapacity:min(count,32768)) else {status.pointee = .endOfStream;return nil}
            if (try? file.read(into:inBuf)) != nil,inBuf.frameLength>0 {status.pointee = .haveData;return inBuf}
            done=true;status.pointee = .endOfStream;return nil
        }
        let count=Int(outBuf.frameLength);guard count>=640,let ptr=outBuf.floatChannelData?[0] else {throw CompanionError.message("参考音频过短。")}
        let nFFT=2048,hop=640,half=1024,pad=704;var padded=[Float](repeating:0,count:count+pad*2);for i in 0..<count {padded[pad+i]=ptr[i]}
        let frames=min(1500,max(1,(padded.count-nFFT)/hop+1))
        var win=[Float](repeating:0,count:nFFT);vDSP_hann_window(&win,vDSP_Length(nFFT),Int32(vDSP_HANN_DENORM))
        guard let setup=vDSP_create_fftsetup(vDSP_Length(11),FFTRadix(kFFTRadix2)) else {throw CompanionError.message("FFT 初始化失败。")}
        defer {vDSP_destroy_fftsetup(setup)}
        var real=[Float](repeating:0,count:half),imag=[Float](repeating:0,count:half),frame=[Float](repeating:0,count:nFFT),spec=[Float](repeating:0,count:1025*frames)
        padded.withUnsafeBufferPointer { pBuf in
            for f in 0..<frames {
                vDSP_vmul(pBuf.baseAddress!.advanced(by:f*hop),1,win,1,&frame,1,vDSP_Length(nFFT))
                for k in 0..<half {real[k]=frame[k*2];imag[k]=frame[k*2+1]}
                real.withUnsafeMutableBufferPointer { r in imag.withUnsafeMutableBufferPointer { i in var s=DSPSplitComplex(realp:r.baseAddress!,imagp:i.baseAddress!);vDSP_fft_zrip(setup,&s,1,vDSP_Length(11),FFTDirection(FFT_FORWARD)) } }
                let dc=0.5*real[0],nyq=0.5*imag[0];spec[f]=sqrt(dc*dc+1e-6);spec[1024*frames+f]=sqrt(nyq*nyq+1e-6)
                for k in 1..<half {let re=0.5*real[k],im=0.5*imag[k];spec[k*frames+f]=sqrt(re*re+im*im+1e-6)}
            }
        }
        return try tensor(spec,[1,1025,frames])
    }
    func synthesize(_ text:String,speed:Float,emotion:SpeechEmotion = .neutral,actingIntensity:SpeechActingIntensity = .delicate,cancellation:SpeechCancellation) throws -> [Float] {
        let started=ProcessInfo.processInfo.systemUptime;stageMetrics=[];lastRunBackend="CPU";lastRunFallback=false
        let prosody=SpeechProsodyProfile.profile(for:emotion,intensity:actingIntensity)
        try cancellation.check();let ref=refFeature(for:emotion,cancellation:cancellation)
        let target=try phones(text,cancellation:cancellation);try cancellation.check()
        let referenceCount=ref.phones.count,n=target.ids.count,allCount=referenceCount+n
        var seed:Seed?=try stage("encoder",cancellation:cancellation) {encoder in
            var feature:[Float]=[];feature.reserveCapacity(1024*allCount)
            for channel in 0..<1024 {feature.append(contentsOf:ref.bert[channel*referenceCount..<(channel+1)*referenceCount]);feature.append(contentsOf:target.features[channel*n..<(channel+1)*n])}
            let out=try run(encoder,["phoneme_ids":Self.tensor(ref.phones+target.ids,[1,allCount]),"prompts":ref.prompt,"bert_feature":Self.tensor(feature,[1,1024,allCount])],["topk_values","topk_indices","k_cache","v_cache","x_len","y_len"])
            guard let k=out["k_cache"],let v=out["v_cache"],let x=out["x_len"],let y=out["y_len"] else{throw CompanionError.message("语义生成器输出不完整。")}
            let ownedK=try Self.ownedFloat(k),ownedV=try Self.ownedFloat(v)
            return try Seed(k:ownedK.0,kShape:ownedK.1,v:ownedV.0,vShape:ownedV.1,x:Self.integers(x),y:Self.integers(y),first:sample(out,history:[],allowEnd:false,prosody:prosody))
        }
        guard let xCount=seed?.x.first,let yCount=seed?.y.first,seed?.x.count==1,seed?.y.count==1,(0...768).contains(xCount),(0...768).contains(yCount) else{throw CompanionError.message("语义长度输出无效。")}
        let maxSteps=min(375,condition.cacheLimit-Int(xCount+yCount)-2)
        guard maxSteps>=25 else{throw CompanionError.message("这句台词过长，请拆成短句。")}
        let first=seed!.first
        let tokens:[Int64]=try stage("step",cancellation:cancellation) {step in
            let state=try Self.state(&seed);var tokens:[Int64]=[],current=first,ended=false
            for index in 0..<maxSteps {
                try cancellation.check()
                if current==1024{ended=true;break};tokens.append(current)
                // Release each NSDictionary/ORTValue generation before the next.
                try autoreleasepool {
                    let next=try run(step,["samples":Self.tensor([current],[1,1]),"k_cache":state.k,"v_cache":state.v,"idx":Self.tensor([Int64(index)],[1]),"x_len":state.x,"y_len":state.y],["topk_values","topk_indices","k_cache_new","v_cache_new"])
                    guard let k=next["k_cache_new"],let v=next["v_cache_new"] else{throw CompanionError.message("语义缓存输出不完整。")}
                    state.k=k;state.v=v;current=try sample(next,history:tokens,allowEnd:tokens.count>=5,prosody:prosody)
                }
            }
            if current==1024{ended=true}
            guard ended,tokens.count>=5 else{throw CompanionError.message("这一句的语音生成未正常结束，请缩短后重试。")};return tokens
        }
        let baseSpeed = speed.isFinite ? speed : 1.0
        let clampedSpeed = max(0.7, min(1.3, baseSpeed * prosody.speedMultiplier))
        var samples:[Float]=try stage("sovits",cancellation:cancellation) {vocoder in
            let pcm=try run(vocoder,["pred_semantic":Self.tensor(tokens,[1,1,tokens.count]),"text_seq":Self.tensor(target.ids,[1,n]),"refer_spec":ref.spectrogram,"speed":Self.tensor([clampedSpeed],[1])],["audio"])
            guard let value=pcm["audio"] else{throw CompanionError.message("声码器没有输出声音。")}
            let audio=try Self.floats(value.tensorData() as Data)
            guard !audio.isEmpty,audio.count<=32000*20,audio.allSatisfy(\.isFinite),audio.contains(where:{abs($0)>0.0001}) else{throw CompanionError.message("生成的音频无效。")};return audio
        }
        if abs(prosody.gainDb) > 0.01 {
            let gain = Float(pow(10.0, Double(prosody.gainDb) / 20.0))
            for i in 0..<samples.count { samples[i] = max(-1.0, min(1.0, samples[i] * gain)) }
        }
        try cancellation.check();let elapsed=ProcessInfo.processInfo.systemUptime-started,duration=Double(samples.count)/32000
        let modeDesc=(residentCache ? "方案A 常驻多线程加速" : "分阶段省内存模式") + (voice.language=="zh" && skipChineseBert ? " · 已跳过BERT" : "")
        diagnostics="\(modeDesc)\n本段合成 "+String(format:"%.2fs / 音频 %.2fs · RTF %.2f",elapsed,duration,elapsed/max(duration,0.001))+" · \(emotion.rawValue) [\(ref.sourceTag)] "+String(format:"%.2fx",clampedSpeed)+"\n"+stageMetrics.joined(separator:"\n")
        CoreDiagnostics.shared.recordTtsSynthesis(engine:"hq",voiceID:voice.id,backend:lastRunBackend,fallback:lastRunFallback,elapsedMs:elapsed*1000,audioSec:duration,ok:true)
        return samples
    }
    private func sample(_ output:[String:ORTValue],history:[Int64],allowEnd:Bool,prosody:SpeechProsodyProfile) throws -> Int64 {
        guard let rawValues=output["topk_values"],let rawIDs=output["topk_indices"] else {throw CompanionError.message("语义采样输出缺失。")}
        let values=try Self.floats(rawValues.tensorData() as Data),ids=try Self.integers(rawIDs)
        guard values.count==ids.count,!ids.isEmpty,ids.count<=1025 else {throw CompanionError.message("语义采样维度错误。")}
        let rep = max(Float(1.0), prosody.repetitionPenalty)
        let temp = max(Float(0.05), prosody.temperature)
        let topK = max(1, prosody.topK)
        let topP = Double(max(Float(0.1), min(Float(1.0), prosody.topP)))
        let previous=Set(history)
        let choices=Array(zip(ids,values).filter{(0...1024).contains($0.0) && (allowEnd || $0.0 != 1024) && $0.1.isFinite}.map {id,value -> (Int64,Float) in
            let adjusted=previous.contains(id) ? (value<0 ? value*rep : value/rep) : value
            return (id, adjusted / temp)
        }.sorted{$0.1>$1.1}.prefix(topK))
        guard let maximum=choices.first?.1 else {throw CompanionError.message("语义采样没有有效候选。")}
        let rawWeights=choices.map{Double(exp($0.1-maximum))}
        let totalRaw=max(rawWeights.reduce(0,+), Double.leastNonzeroMagnitude)
        var keptCount = choices.count
        if topP < 1.0 {
            var cumulative = 0.0
            for idx in 0..<rawWeights.count {
                cumulative += rawWeights[idx] / totalRaw
                if cumulative >= topP { keptCount = idx + 1; break }
            }
        }
        let keptChoices = choices[0..<keptCount]
        let keptWeights = rawWeights[0..<keptCount]
        let keptTotal = max(keptWeights.reduce(0,+), Double.leastNonzeroMagnitude)
        var draw = Double.random(in: 0..<keptTotal)
        for (choice, weight) in zip(keptChoices, keptWeights) { draw -= weight; if draw <= 0 { return choice.0 } }
        return keptChoices.last!.0
    }
}
