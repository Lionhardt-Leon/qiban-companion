import XCTest
import AVFoundation
import CryptoKit
import zlib
import OnnxRuntimeBindings
@testable import QibanCompanion

final class SpeechTests:XCTestCase {
    @MainActor func testSpeechPreferencesPersistAcrossResetAndReload() throws {
        let directory=FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString);defer{try? FileManager.default.removeItem(at:directory)}
        let store=LocalStore(directory:directory)
        var preferences=SpeechPreferences();preferences.autoPlay=true;preferences.voiceID="enya.ja";preferences.language="ja"
        try store.saveSpeech(preferences);try store.restartConversation()
        XCTAssertEqual(store.archive.settings.speech,preferences)
        XCTAssertEqual(LocalStore(directory:directory).archive.settings.speech,preferences)
    }
    func testOnDeviceRuntimeExecutesSyntheticGraph() throws {
        let url=FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString+".onnx");defer{try? FileManager.default.removeItem(at:url)}
        try XCTUnwrap(Data(base64Encoded:"CAk6TgoOCgF4CgF5EgF6IgNBZGQSCXN5bnRoZXRpY1oPCgF4EgoKCAgBEgQKAggCWg8KAXkSCgoICAESBAoCCAJiDwoBehIKCggIARIECgIIAkIECgAQFA==")).write(to:url)
        let env=try ORTEnv(loggingLevel:.warning),options=try ORTSessionOptions()
        let session=try ORTSession(env:env,modelPath:url.path,sessionOptions:options)
        func tensor(_ samples:[Float]) throws -> ORTValue {try samples.withUnsafeBufferPointer{try ORTValue(tensorData:NSMutableData(data:Data(buffer:$0)),elementType:.float,shape:[2])}}
        let output=try session.run(withInputs:["x":tensor([1,2]),"y":tensor([3,4])],outputNames:Set(["z"]),runOptions:nil)
        let bytes=try XCTUnwrap(output["z"]).tensorData() as Data
        let values=bytes.withUnsafeBytes{[$0.loadUnaligned(as:Float.self),$0.loadUnaligned(fromByteOffset:4,as:Float.self)]}
        XCTAssertEqual(values,[4,6])
    }
    func testJapaneseDialogueKeepsTranslationAndSpokenTextSeparate() throws {
        let reply=try DialogueMotion.parse(#"{"reply":"欢迎回来。","speech_ja":"おかえりなさい。","decision":"accept","action":"hello"}"#,actions:["hello"])
        XCTAssertEqual(reply.text,"欢迎回来。");XCTAssertEqual(reply.action,"hello")
        let message=Message(role:"assistant",content:reply.text,spokenJapanese:reply.spokenJapanese)
        var preferences=SpeechPreferences();preferences.language="ja"
        XCTAssertEqual(try preferences.text(for:message),"おかえりなさい。")
        XCTAssertThrowsError(try preferences.text(for:Message(role:"assistant",content:"只有中文")))
        let restored=try JSONDecoder().decode(Message.self,from:JSONEncoder().encode(message))
        XCTAssertEqual(restored.spokenJapanese,message.spokenJapanese)
        preferences.language="zh";XCTAssertEqual(try preferences.text(for:restored),"欢迎回来。")
    }
    func testJapanesePromptIsOptInAndPreferencesSurviveBackup() throws {
        var settings=APISettings()
        XCTAssertFalse(try PersonaPrompt.compose(settings:settings,memories:"",actions:[],hasImage:false).contains("【日配与中文显示】"))
        var context=CompanionContext();context.speechLanguage="ja";settings.runtimeContext=context
        XCTAssertTrue(try PersonaPrompt.compose(settings:settings,memories:"",actions:[],hasImage:false).contains("speech_ja"))
        var preferences=SpeechPreferences();preferences.voiceID="enya.ja";preferences.language="ja";preferences.autoPlay=true;settings.speech=preferences
        XCTAssertEqual(try JSONDecoder().decode(APISettings.self,from:JSONEncoder().encode(settings)).speech,preferences)
        XCTAssertNil(try JSONDecoder().decode(APISettings.self,from:Data(#"{"endpoint":"","model":"","persona":"保留","temperature":0.7}"#.utf8)).speech)
        preferences.speed = .nan;XCTAssertThrowsError(try preferences.validate())
    }
    func testSpeechStripsNarrationAndBoundsSentenceLength() {
        XCTAssertEqual(SpeechPreferences.clean("（挥手）**你好。** (smile)"),"你好。")
        let parts=SpeechPreferences.sentences(String(repeating:"好",count:150))
        XCTAssertEqual(parts.joined(),String(repeating:"好",count:150));XCTAssertTrue(parts.allSatisfy{$0.count<=48})
    }
    func testNestedNarrationAndPunctuationNeverBecomeEmptyPhonemeRequests() throws {
        XCTAssertEqual(SpeechPreferences.clean("（她想（别着急），轻轻挥手）**你好。** (smiles (softly))"),"你好。")
        XCTAssertEqual(SpeechPreferences.clean("（她笑了一下）……！？"),"")
        XCTAssertEqual(SpeechPreferences.sentences("……！？\n你好。\n！！"),["你好。"])
        XCTAssertTrue(SpeechPreferences.sentences("……"+String(repeating:"。",count:70)).isEmpty)
        XCTAssertEqual(SpeechPreferences.clean("ふふ……おかえり。"),"ふふ……おかえり。")
        var preferences=SpeechPreferences();preferences.language="ja"
        XCTAssertEqual(try preferences.text(for:Message(role:"assistant",content:"（轻轻点头）……")),"")
    }

    func testSymbolFilterControlsNarrationAndStrictCallMode() throws {
        var filter = SpeechSymbolFilter()
        XCTAssertEqual(SpeechPreferences.clean("（我微微一笑）你好啊*轻轻挥手*【系统提示】", filter: filter), "你好啊")
        XCTAssertEqual(SpokenDialogue.dialogue("（我轻声叹气）其实我一直都在。", filter: filter), "其实我一直都在。")
        filter.skipDoubleAsterisks = true
        XCTAssertEqual(SpeechPreferences.clean("你好啊**轻轻挥手**", filter: filter), "你好啊")
        filter.skipDoubleAsterisks = false
        filter.skipParentheses = false
        filter.skipAsterisks = false
        filter.skipBoldBrackets = false
        XCTAssertEqual(SpeechPreferences.clean("（轻轻点头）你好啊*哈哈*【真好】", filter: filter), "轻轻点头你好啊哈哈真好")
        XCTAssertEqual(SpeechPreferences.clean("（轻轻点头）你好啊*哈哈*【真好】", filter: filter, strictCall: true), "你好啊")
        filter.skipParentheses = true
        filter.customPairs = "「」,{}"
        XCTAssertEqual(SpeechPreferences.clean("「旁白」{动作}听得到吗？", filter: filter), "听得到吗？")
        var prefs = SpeechPreferences()
        prefs.symbolFilter = filter
        XCTAssertEqual(try prefs.text(for: Message(role: "assistant", content: "（微笑）你好「旁白」"), inCall: false), "你好")
        var keepAll = SpeechPreferences()
        keepAll.symbolFilter = SpeechSymbolFilter(skipParentheses: false, skipAsterisks: false, skipDoubleAsterisks: false, skipBoldBrackets: false, skipSquareBrackets: false, skipAngleBrackets: false, customPairs: "")
        XCTAssertEqual(try keepAll.text(for: Message(role: "assistant", content: "（轻笑）你好吗？"), inCall: true), "你好吗？")
        var callSettings = APISettings()
        var lib = PersonaLibrary.migrating("温柔的姐姐")
        lib.cards[0].name = "宫宵月"
        lib.modelBindings["native"] = lib.cards[0].id
        callSettings.personas = lib
        callSettings.runtimeContext = CompanionContext(modelKey: "native", modelName: "宫宵月", mode: "实时语音通话", origin: "实时语音通话", isVoiceCall: true)
        let callPrompt = try PersonaPrompt.compose(settings: callSettings, memories: "", actions: [], hasImage: false)
        XCTAssertTrue(callPrompt.contains("宫宵月"))
        XCTAssertTrue(callPrompt.contains("实时语音通话模式"))

        let digest = SHA256.hash(data: Data()).map { String(format: "%02x", $0) }.joined()
        let fastManifest = FastVoiceManifest(
            schema: "qiban-fast-voice/1",
            id: "fenny-fast-v1",
            title: "芬妮极速语音",
            voices: [.init(id: "fenny.fast.zh", title: "芬妮极速（中文）", language: "zh", directory: "voices/zh")],
            files: [
                "voices/zh/fast_config.json": .init(bytes: 64, sha256: digest),
                "voices/zh/model.onnx": .init(bytes: 1024, sha256: digest)
            ]
        )
        XCTAssertNoThrow(try fastManifest.validate())
        var dualPrefs = SpeechPreferences()
        dualPrefs.engineMode = VoiceEngineMode.autoCallFast.rawValue
        dualPrefs.fastVoiceID = "fenny.fast.zh"
        dualPrefs.residentCache = true
        dualPrefs.skipChineseBert = false
        XCTAssertNoThrow(try dualPrefs.validate())
        XCTAssertEqual(dualPrefs.effectiveEngineMode, .autoCallFast)
        let eagerParts = SpeechPreferences.sentences("欢迎回来指挥官，今天过得怎么样？我一直在这里等你。")
        XCTAssertTrue((eagerParts.first?.count ?? 99) <= 18)
        let rec = DailyInteractionRecord(dateKey: "2026-11-26", cardKey: "enya", characterName: "恩雅", callCount: 1, callSeconds: 3180, touchCount: 4, touchBreakdown: ["摸头": 4], homeMessageCount: 5, chatMessageCount: 3)
        XCTAssertEqual(rec.callMinutes, 53)
        XCTAssertTrue(rec.summaryLine.contains("53 分钟"))
        XCTAssertTrue(rec.summaryLine.contains("摸头4次"))
    }

    func testLegacyBilingualEnvelopeCanBeDisplayedAndReadWithoutEditingArchive() throws {
        let json = #"{"reply":"欢迎回来。","speech_ja":"おかえりなさい。","decision":"accept","action":"hello"}"#
        let content="欢迎回来。\n\n"+json
        let message=Message(role:"assistant",content:content)
        var preferences=SpeechPreferences();preferences.language="ja"
        XCTAssertEqual(message.displayContent,"欢迎回来。");XCTAssertEqual(try preferences.text(for:message),"おかえりなさい。")
        preferences.language="zh";XCTAssertEqual(try preferences.text(for:message),"欢迎回来。")
        XCTAssertEqual(message.content,content)
        XCTAssertEqual(Message(role:"user",content:content).displayContent,content)
        var settings=APISettings();settings.endpoint="https://example.invalid";settings.model="fixture"
        let request=try APIClient.makeRequest(settings:settings,key:"",history:[message,Message(role:"user",content:"你好")],memories:"",actions:[])
        let body=try XCTUnwrap(JSONSerialization.jsonObject(with:request.httpBody!) as? [String:Any])
        let turns=try XCTUnwrap(body["messages"] as? [[String:String]])
        XCTAssertEqual(turns[1]["content"],"欢迎回来。")
        let restored=try JSONDecoder().decode(Message.self,from:JSONEncoder().encode(message))
        XCTAssertEqual(restored.content,content);XCTAssertEqual(restored.resolvedSpokenJapanese,"おかえりなさい。")
    }
    func testManifestRejectsTraversalAndIncompleteVoices() throws {
        let digest=SHA256.hash(data:Data()).map{String(format:"%02x",$0)}.joined()
        var files:[String:VoiceManifest.File]=[:]
        let names=["config.json","conditioning.json","reference_bert.bin","prompt_semantic.bin","refer_spec.bin","gpt_encoder.onnx","gpt_step.onnx","sovits.onnx"]
        for language in ["zh","ja"] {for name in names {files["voices/\(language)/\(name)"] = .init(bytes:0,sha256:digest)}}
        for name in ["shared/bert.onnx","shared/tokenizer.json","resources/empty.dict"] {files[name] = .init(bytes:0,sha256:digest)}
        let voices=["zh","ja"].map{VoiceManifest.Voice(id:"enya."+$0,title:$0,language:$0,directory:"voices/"+$0)}
        func manifest(_ records:[String:VoiceManifest.File])->VoiceManifest {VoiceManifest(schema:"qiban-offline-voice/1",id:"test",title:"test",frontendRevision:"384a2f995c48ef1903373ac8814569a8925779ba",voices:voices,files:records)}
        XCTAssertNoThrow(try manifest(files).validate())
        files["../outside"] = .init(bytes:0,sha256:digest);XCTAssertThrowsError(try manifest(files).validate());files.removeValue(forKey:"../outside")
        files.removeValue(forKey:"voices/ja/sovits.onnx");XCTAssertThrowsError(try manifest(files).validate())
        for path in ["/tmp/file","a/../b","a\\b","a//b","a:thing"] {XCTAssertFalse(VoiceManifest.safePath(path))}
    }
    func testCancellationAndWAVHeader() throws {
        let token=SpeechCancellation();XCTAssertNoThrow(try token.check());token.cancel();XCTAssertThrowsError(try token.check())
        let wav=SpeechWAV.encode([0,0.5,-0.5]);XCTAssertEqual(String(data:wav.prefix(4),encoding:.ascii),"RIFF");XCTAssertEqual(wav.count,50)
    }
    private func zip(_ files:[String:Data])->Data {
        var data=Data(),central=Data()
        func number<T:FixedWidthInteger>(_ value:T,_ output:inout Data){var n=value.littleEndian;withUnsafeBytes(of:&n){output.append(contentsOf:$0)}}
        for (path,body) in files.sorted(by:{$0.key<$1.key}) {
            let name=Data(path.utf8),offset=UInt32(data.count)
            let crc=body.withUnsafeBytes{UInt32(crc32(0,$0.bindMemory(to:Bytef.self).baseAddress,uInt(body.count)))}
            number(UInt32(0x04034b50),&data);number(UInt16(20),&data);number(UInt16(0),&data);number(UInt16(0),&data);number(UInt32(0),&data);number(crc,&data);number(UInt32(body.count),&data);number(UInt32(body.count),&data);number(UInt16(name.count),&data);number(UInt16(0),&data);data.append(name);data.append(body)
            number(UInt32(0x02014b50),&central);number(UInt16(20),&central);number(UInt16(20),&central);number(UInt16(0),&central);number(UInt16(0),&central);number(UInt32(0),&central);number(crc,&central);number(UInt32(body.count),&central);number(UInt32(body.count),&central);number(UInt16(name.count),&central)
            for _ in 0..<4 {number(UInt16(0),&central)};number(UInt32(0),&central);number(offset,&central);central.append(name)
        }
        let start=UInt32(data.count);data.append(central);number(UInt32(0x06054b50),&data);number(UInt16(0),&data);number(UInt16(0),&data);number(UInt16(files.count),&data);number(UInt16(files.count),&data);number(UInt32(central.count),&data);number(start,&data);number(UInt16(0),&data);return data
    }
    func testStreamImportRejectsBadCRCAndRetainsPreviousPackageOnHashFailure() throws {
        let root=FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at:root,withIntermediateDirectories:true);defer{try? FileManager.default.removeItem(at:root)}
        let url=root.appendingPathComponent("voice.qvoice"),library=VoicePackageLibrary(directory:root.appendingPathComponent("library"))
        var payload:[String:Data]=[:]
        for language in ["zh","ja"] {for name in ["config.json","conditioning.json","reference_bert.bin","prompt_semantic.bin","refer_spec.bin","gpt_encoder.onnx","gpt_step.onnx","sovits.onnx"] {payload["voices/\(language)/\(name)"]=Data("synthetic".utf8)}}
        payload["shared/bert.onnx"]=Data("fake".utf8);payload["shared/tokenizer.json"]=Data("{}".utf8);payload["resources/empty.dict"]=Data()
        let files=payload.mapValues{VoiceManifest.File(bytes:Int64($0.count),sha256:SHA256.hash(data:$0).map{String(format:"%02x",$0)}.joined())}
        let voices=["zh","ja"].map{VoiceManifest.Voice(id:"test."+$0,title:$0,language:$0,directory:"voices/"+$0)}
        let manifest=VoiceManifest(schema:"qiban-offline-voice/1",id:"fixture",title:"Fixture",frontendRevision:"384a2f995c48ef1903373ac8814569a8925779ba",voices:voices,files:files)
        payload["manifest.json"]=try JSONEncoder().encode(manifest);try zip(payload).write(to:url)
        XCTAssertEqual(try library.importPackage(url).id,"fixture")
        payload["voices/zh/sovits.onnx"]=Data("corrupted".utf8);try zip(payload).write(to:url)
        XCTAssertThrowsError(try library.importPackage(url));XCTAssertEqual(try library.manifest().id,"fixture")
        XCTAssertEqual(try Data(contentsOf:library.rootForVoice("test.zh").appendingPathComponent("voices/zh/sovits.onnx")),Data("synthetic".utf8))
        var corrupt=zip(["test":Data("data".utf8)]);corrupt[34] ^= 1;try corrupt.write(to:url)
        let reader=try StoredVoiceArchive(url:url);XCTAssertThrowsError(try reader.read("test",limit:10))
        try zip(["../outside":Data()]).write(to:url);XCTAssertThrowsError(try StoredVoiceArchive(url:url))
    }
    func testLegacyQwen3PreferencesAndDirectoryFallbackGracefully() throws {
        let legacyJSON = Data(#"{"voiceID":"qwen3:enya.zh","language":"zh","autoPlay":true,"speed":1,"volume":1,"engineMode":"qwen3MLX","qwen3VoiceID":"enya.zh"}"#.utf8)
        let decoded = try JSONDecoder().decode(SpeechPreferences.self, from: legacyJSON)
        XCTAssertNoThrow(try decoded.validate())
        XCTAssertEqual(decoded.effectiveEngineMode, .highQuality)
        let decodedMode = try JSONDecoder().decode(VoiceEngineMode.self, from: Data(#""qwen3MLX""#.utf8))
        XCTAssertEqual(decodedMode, .highQuality)
        let fakeLegacyDir = FileManager.default.temporaryDirectory.appendingPathComponent("qwen3-legacy-" + UUID().uuidString, isDirectory: true)
        try FileManager.default.createDirectory(at: fakeLegacyDir, withIntermediateDirectories: true)
        XCTAssertTrue(VoicePackageLibrary.hasLegacyQwen3Files(at: fakeLegacyDir))
        VoicePackageLibrary.removeLegacyQwen3Directory(at: fakeLegacyDir)
        XCTAssertFalse(VoicePackageLibrary.hasLegacyQwen3Files(at: fakeLegacyDir))
    }
    @MainActor func testEmotionTagParsingFallbackStageWhitelistAndBargeInTruncation() throws {
        // 1. SpokenDialogue single emotion parser + DialogueMotion & Message display stripping
        let p1 = SpokenDialogue.extractEmotion("[emo:happy] 欢迎回来！")
        XCTAssertEqual(p1.emotion, .happy); XCTAssertEqual(p1.cleanText, "欢迎回来！")
        let p2 = SpokenDialogue.extractEmotion("没有标签的正常回复")
        XCTAssertEqual(p2.emotion, .neutral); XCTAssertEqual(p2.cleanText, "没有标签的正常回复")
        let p3 = SpokenDialogue.extractEmotion("[ EMO : Tease ] 才不是呢 [emo:unknown]")
        XCTAssertEqual(p3.emotion, .tease); XCTAssertEqual(p3.cleanText, "才不是呢")
        let parsedJSON = try DialogueMotion.parse(#"{"reply":"[emo:shy] 别一直盯着我看啦。","speech_zh":"[emo:shy] 别一直盯着我看啦。","decision":"none","action":"none"}"#, actions: [])
        XCTAssertEqual(parsedJSON.emotion, .shy); XCTAssertEqual(parsedJSON.text, "别一直盯着我看啦。"); XCTAssertEqual(parsedJSON.spokenChinese, "别一直盯着我看啦。")
        XCTAssertEqual(Message(role: "assistant", content: "[emo:angry] 哼！").displayContent, "哼！")
        XCTAssertEqual(SpokenDialogue.explicit("[emo:sad] 有点想你了。"), "有点想你了。")
        XCTAssertTrue(try PersonaPrompt.compose(settings: APISettings(), memories: "", actions: [], hasImage: false).contains("[emo:"))

        // 2. Missing emotion reference fallback + optional refs/{emotion}.wav+.txt discovery + STFT
        let tmp = FileManager.default.temporaryDirectory.appendingPathComponent("emo-ref-" + UUID().uuidString, isDirectory: true)
        try FileManager.default.createDirectory(at: tmp.appendingPathComponent("refs"), withIntermediateDirectories: true); defer { try? FileManager.default.removeItem(at: tmp) }
        XCTAssertNil(OfflineVoiceEngine.resolveEmotionRefURLs(modelRoot: tmp, emotion: .happy))
        let wavURL = tmp.appendingPathComponent("refs/happy.wav"), txtURL = tmp.appendingPathComponent("refs/happy.txt")
        try SpeechWAV.encode([Float](repeating: 0.1, count: 4096), rate: 32000).write(to: wavURL)
        XCTAssertNil(OfflineVoiceEngine.resolveEmotionRefURLs(modelRoot: tmp, emotion: .happy)) // missing .txt falls back
        try "好开心呀！".write(to: txtURL, atomically: true, encoding: .utf8)
        XCTAssertNotNil(OfflineVoiceEngine.resolveEmotionRefURLs(modelRoot: tmp, emotion: .happy))
        let specShape = try OfflineVoiceEngine.wavSpectrogram(wavURL).tensorTypeAndShapeInfo().shape.map(\.intValue)
        XCTAssertEqual(Array(specShape.prefix(2)), [1, 1025]); XCTAssertGreaterThanOrEqual(specShape[2], 5)

        // 3. 3D & 2D stage capability whitelist mapping (silently ignores unsupported)
        XCTAssertEqual(SnowbreakStage.resolveEmotionAction(.shy, available: ["gesture_shy"]), "gesture_shy")
        XCTAssertNil(SnowbreakStage.resolveEmotionAction(.angry, available: ["gesture_nod"]))
        XCTAssertEqual(PortraitStage.resolveEmotionExpression(.happy, available: ["sp_girl011_kaixin"]), "sp_girl011_kaixin")
        XCTAssertNil(PortraitStage.resolveEmotionExpression(.tease, available: ["sp_girl011_stand"]))

        // 4. Barge-in truncation math & LocalStore conversation history write-back
        XCTAssertEqual(VoiceCallManager.truncateSpoken("一二三四五六七八九十", elapsed: 2.0, total: 4.0), "一二三四五[被打断]")
        XCTAssertEqual(VoiceCallManager.truncateSpoken("一二三四五六七八九十", elapsed: 0.0, total: 4.0), "[被打断]")
        XCTAssertNil(VoiceCallManager.truncateSpoken("一二三四五六七八九十", elapsed: 3.96, total: 4.0))
        let storeDir = tmp.appendingPathComponent("store"); let store = LocalStore(directory: storeDir)
        let uMsg = Message(role: "user", content: "讲个长故事"), aMsg = Message(role: "assistant", content: "一二三四五六七八九十")
        store.appendVoiceCallTurn(cardID: nil, user: uMsg, assistant: aMsg)
        store.updateVoiceCallMessage(cardID: nil, messageID: aMsg.id, content: "一二三四五[被打断]")
        XCTAssertEqual(store.archive.messages.last?.content, "一二三四五[被打断]")
    }

    func testPhase7A2EmotionRefStoreFallbackBranchABAndResampling() throws {
        let tmp = FileManager.default.temporaryDirectory.appendingPathComponent("phase7a2-" + UUID().uuidString, isDirectory: true)
        let userRoot = tmp.appendingPathComponent("OfflineVoiceEmotionRefs", isDirectory: true)
        let modelRoot = tmp.appendingPathComponent("pack/voices/zh", isDirectory: true)
        try FileManager.default.createDirectory(at: modelRoot.appendingPathComponent("refs"), withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: tmp) }

        let refStore = VoiceEmotionRefStore(root: userRoot)
        let voiceID = "enya.zh"

        // Helper: create mono 16kHz sine WAV to verify automatic resampling to 32kHz mono 16-bit PCM
        func makeSineWav(rate: Int, seconds: Double, freq: Double = 1000) -> Data {
            let n = Int(Double(rate) * seconds)
            var samples = [Float](repeating: 0, count: n)
            for i in 0..<n { samples[i] = Float(0.35 * sin(2.0 * Double.pi * freq * Double(i) / Double(rate))) }
            return SpeechWAV.encode(samples, rate: rate)
        }

        // 1. Storage isolation & 16kHz -> 32kHz resampling + duration validation
        let srcWav = tmp.appendingPathComponent("input16k.wav")
        try makeSineWav(rate: 16000, seconds: 2.5).write(to: srcWav)
        let imported = try refStore.importAudio(from: srcWav, voiceID: voiceID, modelRoot: modelRoot, emotion: .shy)
        XCTAssertEqual(imported.durationSeconds, 2.5, accuracy: 0.15)
        XCTAssertNil(imported.durationWarning)
        XCTAssertEqual(imported.status.badge, .acoustic)
        let storedWav = refStore.slotDirectory(voiceID: voiceID, emotion: .shy).appendingPathComponent("ref.wav")
        XCTAssertTrue(storedWav.path.hasPrefix(userRoot.path))
        let storedFile = try AVAudioFile(forReading: storedWav)
        XCTAssertEqual(storedFile.fileFormat.sampleRate, 32000, accuracy: 1.0)
        XCTAssertEqual(storedFile.fileFormat.channelCount, 1)

        // Short duration warning (1.0s < 2.0s) & too-short rejection (0.1s < 0.3s)
        let warnWav = tmp.appendingPathComponent("warn1s.wav")
        try makeSineWav(rate: 32000, seconds: 1.0).write(to: warnWav)
        let warnRes = try refStore.importAudio(from: warnWav, voiceID: voiceID, modelRoot: modelRoot, emotion: .tease)
        XCTAssertNotNil(warnRes.durationWarning)
        let tooShort = tmp.appendingPathComponent("short01s.wav")
        try makeSineWav(rate: 32000, seconds: 0.1).write(to: tooShort)
        XCTAssertThrowsError(try refStore.importAudio(from: tooShort, voiceID: voiceID, modelRoot: modelRoot, emotion: .happy))

        // 2. Branch A vs Branch B anti-misalignment check:
        // Adding ref.txt WITHOUT prompt_semantic.bin MUST stay .acoustic (never mix new phones/bert with defaultRef.prompt!)
        _ = try refStore.saveReferenceText("唔，别这样看我啦。", voiceID: voiceID, modelRoot: modelRoot, emotion: .shy)
        let branchB = try XCTUnwrap(refStore.resolve(voiceID: voiceID, modelRoot: modelRoot, emotion: .shy))
        XCTAssertEqual(branchB.mode, .acoustic)
        XCTAssertEqual(OfflineVoiceEngine.selectRefBranch(hasWav: true, hasNonEmptyText: true, promptSemanticByteCount: nil), .acoustic)

        // Invalid prompt_semantic.bin sizes rejected (7, 10, 4008 bytes)
        for badLen in [7, 10, 4008] {
            let badBin = tmp.appendingPathComponent("bad-\(badLen).bin")
            try Data(repeating: 1, count: badLen).write(to: badBin)
            XCTAssertThrowsError(try refStore.importPromptSemantic(from: badBin, voiceID: voiceID, modelRoot: modelRoot, emotion: .shy))
        }
        // Valid 64-byte prompt_semantic.bin + ref.txt + ref.wav -> upgrades to Branch A (.full)
        let goodBin = tmp.appendingPathComponent("good.prompt_semantic.bin")
        try Data(repeating: 0, count: 64).write(to: goodBin)
        let fullStatus = try refStore.importPromptSemantic(from: goodBin, voiceID: voiceID, modelRoot: modelRoot, emotion: .shy)
        XCTAssertEqual(fullStatus.badge, .full)
        let branchA = try XCTUnwrap(refStore.resolve(voiceID: voiceID, modelRoot: modelRoot, emotion: .shy))
        XCTAssertEqual(branchA.mode, .full)
        XCTAssertEqual(OfflineVoiceEngine.selectRefBranch(hasWav: true, hasNonEmptyText: true, promptSemanticByteCount: 64), .full)

        // 3. 3-level fallback & close-kin degradation: intimate -> shy -> soft -> neutral
        let bundledSoft = modelRoot.appendingPathComponent("refs/soft.wav")
        try makeSineWav(rate: 32000, seconds: 2.0).write(to: bundledSoft)
        // User shy exists, intimate unconfigured -> intimate degrades to user shy (ahead of bundled soft)
        let intFromShy = try XCTUnwrap(refStore.resolve(voiceID: voiceID, modelRoot: modelRoot, emotion: .intimate))
        XCTAssertEqual(intFromShy.source, .user)
        XCTAssertEqual(intFromShy.resolvedEmotion, .shy)
        // Delete user shy -> both shy and intimate now degrade to bundled soft!
        _ = try refStore.deleteSlot(voiceID: voiceID, modelRoot: modelRoot, emotion: .shy)
        let intFromSoft = try XCTUnwrap(refStore.resolve(voiceID: voiceID, modelRoot: modelRoot, emotion: .intimate))
        XCTAssertEqual(intFromSoft.source, .bundled)
        XCTAssertEqual(intFromSoft.resolvedEmotion, .soft)
        XCTAssertEqual(refStore.status(voiceID: voiceID, modelRoot: modelRoot, emotion: .soft).badge, .bundled)
        // Non-kin emotions (happy/angry/sad) degrade directly to nil (defaultRef)
        XCTAssertNil(refStore.resolve(voiceID: voiceID, modelRoot: modelRoot, emotion: .happy))
        XCTAssertNil(refStore.resolve(voiceID: voiceID, modelRoot: modelRoot, emotion: .angry))
        XCTAssertNil(refStore.resolve(voiceID: voiceID, modelRoot: modelRoot, emotion: .sad))

        // 4. STFT on converted 32kHz ref.wav produces [1, 1025, frames]
        let specShape = try OfflineVoiceEngine.wavSpectrogram(bundledSoft).tensorTypeAndShapeInfo().shape.map(\.intValue)
        XCTAssertEqual(Array(specShape.prefix(2)), [1, 1025])
        XCTAssertGreaterThanOrEqual(specShape[2], 95)
    }
}
