import Foundation

enum SpeechEmotion: String, CaseIterable, Codable, Equatable, Sendable, Identifiable {
    case neutral, happy, shy, angry, sad, tease, soft, intimate

    var id: String { rawValue }

    static let nonNeutralCases: [SpeechEmotion] = [.soft, .shy, .intimate, .tease, .happy, .angry, .sad]

    var title: String {
        switch self {
        case .neutral: return "自然中性"
        case .soft: return "轻柔耳语"
        case .shy: return "害羞支吾"
        case .intimate: return "亲密轻喘"
        case .tease: return "轻笑调侃"
        case .happy: return "欣喜明快"
        case .angry: return "嗔怒威严"
        case .sad: return "委屈低落"
        }
    }

    var fallbackChain: [SpeechEmotion] {
        switch self {
        case .intimate: return [.intimate, .shy, .soft]
        case .shy: return [.shy, .soft]
        case .soft: return [.soft]
        case .tease: return [.tease]
        case .happy: return [.happy]
        case .angry: return [.angry]
        case .sad: return [.sad]
        case .neutral: return []
        }
    }

    func previewText(language: String) -> String {
        if language == "ja" {
            switch self {
            case .soft: return "大丈夫、私がそばにいるから、ゆっくり休んで。"
            case .shy: return "あっ、そんなに見つめられたら、恥ずかしいよ。"
            case .intimate: return "んっ……もう少しだけ、近くにいて。"
            case .tease: return "ふふ、そんなに慌てちゃって、可愛いね。"
            case .happy: return "わあ、やっと会えた！今日もいい一日にしようね。"
            case .angry: return "もう、勝手なことしないでって言ったでしょ。"
            case .sad: return "なんだか少し寂しくなっちゃった……傍にいて。"
            case .neutral: return "こんにちは。今日は何を話しましょうか。"
            }
        }
        switch self {
        case .soft: return "别担心，我就在这里轻声陪着你，慢慢放松吧。"
        case .shy: return "唔……你别这样一直盯着我看啦，怪不好意思的。"
        case .intimate: return "嗯……再靠近一点好不好，我想听你说话。"
        case .tease: return "哼哼，怎么一下子脸就红了，真拿你没办法。"
        case .happy: return "太好了，终于见到你啦！今天也一起开开心心的吧。"
        case .angry: return "哼，不是说好不许乱来的吗，真是让人不省心。"
        case .sad: return "总觉得心里空落落的……你能多陪我一会儿吗。"
        case .neutral: return "下午好，我在这里陪着你。"
        }
    }

    static func parse(_ raw: String?) -> SpeechEmotion {
        let key = (raw ?? "").trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        if let exact = SpeechEmotion(rawValue: key) { return exact }
        switch key {
        case "teasing", "playful", "smirk": return .tease
        case "whisper", "gentle", "warm", "calm": return .soft
        case "breathy", "breath", "sensual", "tender": return .intimate
        case "blush", "bashful", "flustered": return .shy
        case "mad", "stern": return .angry
        case "sorrow", "lonely", "cry": return .sad
        case "joy", "cheerful", "excited": return .happy
        default: return .neutral
        }
    }
}

enum SpeechActingIntensity: String, CaseIterable, Codable, Equatable, Sendable, Identifiable {
    case subtle, delicate, expressive

    var id: String { rawValue }

    var title: String {
        switch self {
        case .subtle: return "克制"
        case .delicate: return "细腻"
        case .expressive: return "戏剧"
        }
    }

    var scale: Float {
        switch self {
        case .subtle: return 0.50
        case .delicate: return 1.00
        case .expressive: return 1.25
        }
    }

    static func parse(_ raw: String?) -> SpeechActingIntensity? {
        guard let raw = raw else { return nil }
        return SpeechActingIntensity(rawValue: raw.trimmingCharacters(in: .whitespacesAndNewlines).lowercased())
    }
}

struct SpeechSegment: Equatable, Sendable {
    let text: String
    let lang: String
    let emotion: SpeechEmotion
    let pauseMs: Int
}

struct SpeechProsodyProfile: Equatable, Sendable {
    let speedMultiplier: Float
    let temperature: Float
    let topK: Int
    let topP: Float
    let repetitionPenalty: Float
    let pauseMs: Int
    let gainDb: Float

    private static func baseProfile(for emotion: SpeechEmotion) -> SpeechProsodyProfile {
        switch emotion {
        case .neutral:  return .init(speedMultiplier: 1.00, temperature: 0.80, topK: 15, topP: 0.90, repetitionPenalty: 1.35, pauseMs: 120, gainDb: 0.0)
        case .soft:     return .init(speedMultiplier: 0.90, temperature: 0.74, topK: 12, topP: 0.86, repetitionPenalty: 1.32, pauseMs: 180, gainDb: -1.5)
        case .shy:      return .init(speedMultiplier: 0.88, temperature: 0.84, topK: 15, topP: 0.90, repetitionPenalty: 1.32, pauseMs: 220, gainDb: -0.8)
        case .intimate: return .init(speedMultiplier: 0.83, temperature: 0.86, topK: 14, topP: 0.88, repetitionPenalty: 1.28, pauseMs: 260, gainDb: -1.8)
        case .tease:    return .init(speedMultiplier: 1.04, temperature: 0.88, topK: 18, topP: 0.92, repetitionPenalty: 1.35, pauseMs: 110, gainDb: 0.0)
        case .happy:    return .init(speedMultiplier: 1.05, temperature: 0.86, topK: 16, topP: 0.92, repetitionPenalty: 1.35, pauseMs: 110, gainDb: 0.5)
        case .angry:    return .init(speedMultiplier: 0.96, temperature: 0.78, topK: 14, topP: 0.88, repetitionPenalty: 1.38, pauseMs: 140, gainDb: 0.8)
        case .sad:      return .init(speedMultiplier: 0.86, temperature: 0.72, topK: 12, topP: 0.85, repetitionPenalty: 1.34, pauseMs: 240, gainDb: -1.0)
        }
    }

    static func profile(for emotion: SpeechEmotion, intensity: SpeechActingIntensity = .delicate) -> SpeechProsodyProfile {
        let base = baseProfile(for: emotion)
        if intensity == .delicate || emotion == .neutral { return base }
        let s = intensity.scale
        let speed = max(0.78, min(1.15, 1.00 + (base.speedMultiplier - 1.00) * s))
        let temp = max(0.65, min(1.00, 0.80 + (base.temperature - 0.80) * s))
        let topK = max(8, min(24, Int(round(15.0 + Float(base.topK - 15) * s))))
        let topP = max(0.80, min(0.96, 0.90 + (base.topP - 0.90) * s))
        let rep = max(1.15, min(1.50, 1.35 + (base.repetitionPenalty - 1.35) * s))
        let pause = max(80, min(360, Int(round(120.0 + Float(base.pauseMs - 120) * s))))
        let gain = max(-3.0, min(1.5, base.gainDb * s))
        return .init(speedMultiplier: speed, temperature: temp, topK: topK, topP: topP, repetitionPenalty: rep, pauseMs: pause, gainDb: gain)
    }
}

enum AssistantAction: Equatable, Sendable {
    case remind(title: String, dateString: String)
    case event(title: String, dateString: String, durationMinutes: Int)
    case log(category: String, detail: String)
}

struct SpeechSymbolFilter:Codable,Equatable {
    var skipParentheses = true      // () / （）
    var skipAsterisks = true        // *...*
    var skipDoubleAsterisks = false // **...** (Markdown bold by default; toggle on if used for narration)
    var skipBoldBrackets = true     // 【...】
    var skipSquareBrackets = true   // [...]
    var skipAngleBrackets = false   // 《...》 / <...>
    var customPairs = ""            // space/comma separated pairs, e.g. "~~ {} 「」"
    static let defaultCall = SpeechSymbolFilter(skipParentheses:true,skipAsterisks:true,skipDoubleAsterisks:false,skipBoldBrackets:true,skipSquareBrackets:true,skipAngleBrackets:false,customPairs:"")
}

/// Display prose and spoken dialogue are different inputs. New replies supply
/// speech_zh explicitly; this parser is the conservative fallback for old text.
enum SpokenDialogue {
    static let instruction = "【朗读台词】reply 可保留角色的人设风格、动作描写和心理活动；另给 speech_zh 字符串，只写角色实际说出口的中文台词，不含动作、外貌、心理独白、说话方式说明或技术字段。纯动作／纯心理回复填空字符串，不能把旁白改成台词。即使选择日配，也保留 speech_zh，speech_ja 只翻译这些实际台词。例：reply=（她轻轻挥手，心里很高兴）“欢迎回来。”，speech_zh=欢迎回来。显示正文与台词语义必须一致，不新增对白。"
    static let textInstruction = "【朗读格式】只把角色真正说出口的台词写在中文引号“”或日文「」中；动作、外貌、心理独白及说话方式写在（圆括号）内，不给心理活动加对白引号。纯动作／心理时不编造台词。聊天显示保留完整正文，朗读只取实际台词。"
    private static let mental = ["心想","心里想","心中想","心里说","内心","心理","暗想","默想","腹诽","thought to herself","thought to himself","thinking to herself","thinking to himself"]
    private static let stageWords = ["微微","轻轻","缓缓","轻声","柔声","低声","脸颊","眼睛","眼神","眼眸","肩膀","指尖","双唇","唇角","嘴角","抬手","抬起","低头","转身","转过","垂下","偏过","侧过","看着","望着","笑着","笑了","说道","说着","回答道","问道","心想","心里","内心","默默","呼吸","脸红","害羞地","smile","blush","whisper","looks at","turns","nods"]
    private static let speechTags = ["台词：","台词:","对白：","对白:","对话：","对话:","说：","说:","答：","答:","speech:"]
    private static let emotionRegex = try? NSRegularExpression(pattern:#"(?i)\[\s*emo\s*:\s*([a-z]+)\s*\]"#)
    private static let actionRegex = try? NSRegularExpression(pattern:#"(?i)\[\s*act\s*:\s*(remind|event|log)\s*\|([^\[\]\r\n]*)\]"#)

    static func extractTags(_ input:String)->(cleanText:String,emotion:SpeechEmotion,actions:[AssistantAction]) {
        var text=input, found:SpeechEmotion = .neutral, actions:[AssistantAction]=[]
        if let regex=emotionRegex {
            let range=NSRange(text.startIndex...,in:text)
            if let first=regex.firstMatch(in:text,range:range),let cap=Range(first.range(at:1),in:text) {
                found=SpeechEmotion.parse(String(text[cap]))
            }
            text=regex.stringByReplacingMatches(in:text,range:range,withTemplate:"")
        }
        if let regex=actionRegex {
            let range=NSRange(text.startIndex...,in:text)
            for match in regex.matches(in:text,range:range) {
                guard let kindR=Range(match.range(at:1),in:text),let bodyR=Range(match.range(at:2),in:text) else{continue}
                let kind=text[kindR].lowercased(), parts=text[bodyR].split(separator:"|",omittingEmptySubsequences:false).map{$0.trimmingCharacters(in:.whitespacesAndNewlines)}
                if kind=="remind",parts.count>=2,!parts[0].isEmpty,!parts[1].isEmpty {
                    actions.append(.remind(title:String(parts[0].prefix(120)),dateString:String(parts[1].prefix(40))))
                } else if kind=="event",parts.count>=2,!parts[0].isEmpty,!parts[1].isEmpty {
                    let mins=parts.count>=3 ? max(5,min(720,Int(parts[2]) ?? 60)):60
                    actions.append(.event(title:String(parts[0].prefix(120)),dateString:String(parts[1].prefix(40)),durationMinutes:mins))
                } else if kind=="log",parts.count>=2,!parts[0].isEmpty {
                    let detail=parts.dropFirst().joined(separator:"|").trimmingCharacters(in:.whitespacesAndNewlines)
                    if !detail.isEmpty {actions.append(.log(category:String(parts[0].prefix(32)),detail:String(detail.prefix(240))))}
                }
            }
            text=regex.stringByReplacingMatches(in:text,range:range,withTemplate:"")
        }
        return(text.trimmingCharacters(in:.whitespacesAndNewlines),found,actions)
    }

    static func extractEmotion(_ input:String)->(cleanText:String,emotion:SpeechEmotion) {
        let parsed=extractTags(input); return(parsed.cleanText,parsed.emotion)
    }

    static func explicit(_ input:String)->String {finish(withoutStages(prepare(input,stageEmphasis:false)))}
    static func explicit(_ input:String,filter:SpeechSymbolFilter,strictCall:Bool=false)->String {
        finish(applySymbolFilter(prepare(input,stageEmphasis:false),filter:filter,strictCall:strictCall))
    }
    static func dialogue(_ input:String,filter:SpeechSymbolFilter,strictCall:Bool=false)->String {
        let filtered=applySymbolFilter(prepare(input,stageEmphasis:false),filter:filter,strictCall:strictCall)
        let quotes=quoted(filtered)
        guard !quotes.isEmpty else{return finish(remainder(filtered))}
        var outside="",cursor=filtered.startIndex
        for quote in quotes {outside+=filtered[cursor..<quote.start];cursor=quote.end};outside+=filtered[cursor...]
        let wrapped=outside.trimmingCharacters(in:.whitespacesAndNewlines.union(.punctuationCharacters)).isEmpty
        guard wrapped || narration(outside) || quotes.contains(where:{isMental($0.before)}) else{return finish(remainder(filtered))}
        var pieces:[String]=[],previous=filtered.startIndex
        for quote in quotes {
            let prose=remainder(String(filtered[previous..<quote.start]))
            if hasWords(prose){pieces.append(prose)}
            if !isMental(quote.before) {let line=explicit(quote.text,filter:filter,strictCall:strictCall);if hasWords(line){pieces.append(line)}}
            previous=quote.end
        }
        let tail=remainder(String(filtered[previous...]));if hasWords(tail){pieces.append(tail)}
        return finish(pieces.joined(separator:"\n"))
    }
    private static func applySymbolFilter(_ input:String,filter:SpeechSymbolFilter,strictCall:Bool)->String {
        var value=input
        let skipParen=strictCall || filter.skipParentheses
        let skipStar=strictCall || filter.skipAsterisks
        let skipDoubleStar=filter.skipDoubleAsterisks
        let skipBold=strictCall || filter.skipBoldBrackets
        let skipSquare=strictCall || filter.skipSquareBrackets
        let skipAngle=filter.skipAngleBrackets
        // 1. Asterisks (**...** optional, *...* stage directions)
        if skipDoubleStar {
            value=value.replacingOccurrences(of:#"(?s)\*\*[^*\n]{1,300}\*\*"#,with:"",options:.regularExpression)
        }
        if skipStar {
            value=value.replacingOccurrences(of:#"(?s)(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)"#,with:"",options:.regularExpression)
        }
        // 2. Bracketed pairs
        var closing:[Character:Character]=[:]
        if skipParen {closing["（"]="）";closing["("]=")"}
        if skipBold {closing["【"]="】"}
        if skipSquare {closing["["]="]"}
        if skipAngle {closing["《"]="》";closing["<"]=">"}
        if !closing.isEmpty {
            value=stripBracketPairs(value,closing:closing)
        }
        // 3. Unwrap brackets that user opted to READ aloud (strip punctuation marks only, keep inner text)
        var unwrap=""
        if !skipParen {unwrap+="()（）"}
        if !skipBold {unwrap+="【】"}
        if !skipSquare {unwrap+="[]"}
        if !unwrap.isEmpty {
            value=value.filter{!unwrap.contains($0)}
        }
        // 4. Custom pairs (e.g. "~~ {} 「」 //")
        let tokens=filter.customPairs.components(separatedBy:CharacterSet.whitespacesAndNewlines.union(CharacterSet(charactersIn:",，;；"))).filter{!$0.isEmpty}
        for token in tokens.prefix(12) {
            let open:String,close:String
            if token.contains("|") {
                let parts=token.split(separator:"|",maxSplits:1).map(String.init)
                guard parts.count==2,!parts[0].isEmpty,!parts[1].isEmpty else{continue}
                open=parts[0];close=parts[1]
            } else {
                let chars=Array(token)
                if chars.count==2 {open=String(chars[0]);close=String(chars[1])}
                else if chars.count==4 {open=String(chars[0...1]);close=String(chars[2...3])}
                else if chars.count==1 {open=token;close=token}
                else {continue}
            }
            let pattern="(?s)"+NSRegularExpression.escapedPattern(for:open)+".*?"+NSRegularExpression.escapedPattern(for:close)
            value=value.replacingOccurrences(of:pattern,with:"",options:.regularExpression)
        }
        return value
    }
    private static func matchesClosing(_ item:Character,_ expected:Character)->Bool {
        if item == expected { return true }
        // LLMs frequently emit mismatched full-width/half-width parentheses: "（微笑)" or "(微笑）".
        if (expected == "）" && item == ")") || (expected == ")" && item == "）") { return true }
        return false
    }
    private static func stripBracketPairs(_ text:String,closing:[Character:Character])->String {
        var result="",index=text.startIndex
        while index<text.endIndex {
            let c=text[index]
            guard let end=closing[c] else{result.append(c);index=text.index(after:index);continue}
            var stack=[end],scan=text.index(after:index)
            while scan<text.endIndex {
                let item=text[scan]
                if let close=closing[item]{stack.append(close);if stack.count>32{return result}}
                else if let top=stack.last,matchesClosing(item,top) {stack.removeLast();if stack.isEmpty{break}}
                scan=text.index(after:scan)
            }
            guard scan<text.endIndex else{break}
            index=text.index(after:scan)
        }
        return result
    }
    static func dialogue(_ input:String)->String {
        let text=withoutStages(prepare(input)),quotes=quoted(text)
        guard !quotes.isEmpty else{return finish(remainder(text))}
        var outside="",cursor=text.startIndex
        for quote in quotes {outside+=text[cursor..<quote.start];cursor=quote.end};outside+=text[cursor...]
        // An inline quoted word is still part of the spoken sentence:
        // 你叫我“宝贝”，我听见了。 Do not reduce it to just 宝贝.
        let wrapped=outside.trimmingCharacters(in:.whitespacesAndNewlines.union(.punctuationCharacters)).isEmpty
        guard wrapped || narration(outside) || quotes.contains(where:{isMental($0.before)}) else{return finish(remainder(text))}
        var pieces:[String]=[],previous=text.startIndex
        for quote in quotes {
            let prose=remainder(String(text[previous..<quote.start]))
            if hasWords(prose){pieces.append(prose)}
            if !isMental(quote.before) {let line=explicit(quote.text);if hasWords(line){pieces.append(line)}}
            previous=quote.end
        }
        let tail=remainder(String(text[previous...]));if hasWords(tail){pieces.append(tail)}
        return finish(pieces.joined(separator:"\n"))
    }
    private static func prepare(_ input:String,stageEmphasis:Bool=true)->String {
        var value=extractEmotion(input).cleanText
        var patterns=[#"```[\s\S]*?```"#,#"(?is)<(think|analysis|reasoning|state)\b[^>]*>[\s\S]*?(?:</\1>|$)"#,#"(?s)\[状态\][\s\S]*?(?:\[/状态\]|$)"#,#"(?s)【状态】[\s\S]*?(?:【/状态】|$)"#,#"https?://\S+"#]
        if stageEmphasis {patterns.append(#"(?s)(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)"#)}
        for pattern in patterns {
            value=value.replacingOccurrences(of:pattern,with:"",options:.regularExpression)
        }
        return value
    }
    private static func withoutStages(_ text:String)->String {
        let closing:[Character:Character]=["（":"）","(":")","【":"】","[":"]"]
        var result="",index=text.startIndex
        while index<text.endIndex {
            let c=text[index]
            guard let end=closing[c] else{result.append(c);index=text.index(after:index);continue}
            var stack=[end],scan=text.index(after:index);let begin=scan
            while scan<text.endIndex {
                let item=text[scan]
                if let close=closing[item]{stack.append(close);if stack.count>32{return result}}else if let top=stack.last,matchesClosing(item,top) {stack.removeLast();if stack.isEmpty{break}}
                scan=text.index(after:scan)
            }
            // An unfinished direction is not a reason to read its contents.
            guard scan<text.endIndex else{break}
            let inner=String(text[begin..<scan]).trimmingCharacters(in:.whitespacesAndNewlines)
            if c=="（" || c=="(" {
                if let tag=speechTags.first(where:{inner.lowercased().hasPrefix($0)}) {result+=" "+explicit(String(inner.dropFirst(tag.count)))+" "}
                else if !isMental(inner),!quoted(inner).isEmpty {result+=" "+dialogue(inner)+" "}
                else if directParenthesis(inner) {result+=" "+inner+" "}
            }
            index=text.index(after:scan)
        }
        return result
    }
    private static func directParenthesis(_ value:String)->Bool {
        guard !isMental(value),!value.contains("想了想"),!stageWords.contains(where:{value.lowercased().contains($0)}),
              value.range(of:#"^(?:我|你|我们|咱|你好|欢迎|嗯|唔|谢谢|对不起|别|请|おかえり|ただいま|うん|はい)"#,options:.regularExpression) != nil else{return false}
        return true
    }
    private struct Quote {let start:String.Index;let end:String.Index;let text:String;let before:String}
    private static func quoted(_ text:String)->[Quote] {
        let pairs:[Character:Character]=["“":"”","「":"」","『":"』","\"":"\""]
        var result:[Quote]=[],index=text.startIndex,previous=text.startIndex
        while index<text.endIndex {
            guard let close=pairs[text[index]] else{index=text.index(after:index);continue}
            let begin=text.index(after:index);var scan=begin,depth=1
            while scan<text.endIndex {
                let c=text[scan]
                if c==close {depth-=1;if depth==0{break}}
                else if text[index] != "\"",c==text[index] {depth+=1}
                scan=text.index(after:scan)
            }
            guard scan<text.endIndex else{break}
            let end=text.index(after:scan)
            result.append(Quote(start:index,end:end,text:String(text[begin..<scan]),before:String(text[previous..<index])));previous=end;index=end
        }
        return result
    }
    private static func isMental(_ text:String)->Bool {
        let value=text.lowercased().trimmingCharacters(in:.whitespacesAndNewlines)
        // Only the current attribution matters, not a previous spoken sentence.
        let tail=value.components(separatedBy:CharacterSet(charactersIn:"。！？!?\n；;")).last ?? value
        return mental.contains{tail.contains($0)}
    }
    private static func narration(_ text:String)->Bool {
        text.components(separatedBy:.newlines).contains{line in
            let value=line.trimmingCharacters(in:.whitespacesAndNewlines.union(.punctuationCharacters)).lowercased()
            if value.range(of:#"^(?:旁白|动作|心理活动|心理|内心独白|神态|外貌|身体描写|表情|舞台说明|narration|action|thoughts?)\s*[:：]"#,options:.regularExpression) != nil{return true}
            if value.range(of:#"^(?:她|他|恩雅|芬妮)[^。！？!?\n]{0,80}(?:说|问|答)[:：]?$"#,options:.regularExpression) != nil{return true}
            if value.range(of:#"^(?:她|他|少女|女孩|女人|角色|恩雅|芬妮|she\b|he\b)"#,options:.regularExpression) != nil,stageWords.contains(where:{value.contains($0)}) {return true}
            return value.range(of:#"^(?:却|又|轻声|柔声|低声|笑着)?(?:说|说道|回答|问道)\s*[:：，,]?$"#,options:.regularExpression) != nil
        }
    }
    private static func remainder(_ text:String)->String {
        text.components(separatedBy:.newlines).compactMap{line -> String? in
            let value=line.trimmingCharacters(in:.whitespacesAndNewlines)
            if narration(value){return nil}
            if let tag=speechTags.first(where:{value.lowercased().hasPrefix($0)}){return String(value.dropFirst(tag.count))}
            return value
        }.joined(separator:"\n")
    }
    private static func finish(_ text:String)->String {
        let value=text.replacingOccurrences(of:#"[*_`#>]"#,with:"",options:.regularExpression)
            .replacingOccurrences(of:#"[ \t]{2,}"#,with:" ",options:.regularExpression).trimmingCharacters(in:.whitespacesAndNewlines)
        return hasWords(value) ? value:""
    }
    private static func hasWords(_ text:String)->Bool {text.rangeOfCharacter(from:.letters.union(.decimalDigits)) != nil}

    private static let emotionKeywords:[(SpeechEmotion,[String])] = [
        (.intimate, ["轻喘","喘息","喘气","发颤","颤音","颤抖","湿热","软糯","呻吟","吐息","热气","气息微乱","气息不稳","沙哑","耳畔","贴近耳边","轻吻","亲吻","息遣い","喘ぎ","震え","あえぎ","息が荒","熱っぽい"]),
        (.shy, ["羞涩","脸红","害羞","支吾","窘迫","红着脸","微红","羞赧","不好意思","别过脸","扭捏","吞吞吐吐","照れ","恥ずかし","赤面","頬を染","もじもじ"]),
        (.angry, ["冷哼","嗔怒","威严","生气","冷声","厉声","哼了一声","恼怒","怒气","怒意","斥责","咬牙","不悦","皱眉","厳しい","怒る","怒っ","睨む","ムッ","苛立"]),
        (.sad, ["委屈","哽咽","叹气","叹息","悲伤","难过","眼泪","泪光","眼眶","抽泣","低落","失落","哀伤","黯然","悲しい","涙","泣く","泣き","ため息","寂しい","しょんぼり","切ない"]),
        (.tease, ["轻笑","逗弄","勾唇","调侃","坏笑","戏谑","打趣","狡黠","眨眼","挑眉","偷笑","笑眯眯","ふふ","くす","からかう","悪戯","いたずら","ニヤリ","にやり","揶揄"]),
        (.happy, ["开心","欣喜","笑逐颜开","高兴","欢快","喜悦","雀跃","明媚","灿烂","微笑","展颜","眉眼弯弯","兴奋","愉快","嬉しい","うれし","楽し","笑顔","微笑む","にっこり","わくわく"]),
        (.soft, ["轻声","柔声","低声","耳语","低语","呢喃","轻语","细语","轻柔","温柔","柔和","悄声","小声","喃喃","ささやく","囁く","囁き","優しく","そっと","静かに","柔らかく"])
    ]
    private static let shortZhChars = Set("嗯啊唔呜哈哼嘶哦呃哟唉哎呀哇嘿喂呐嘛噢咦吁嘘呵呼")
    private static let shortJaTokens:Set<String> = ["ん","んっ","んー","んっー","あっ","あ","ああ","あー","ふぅ","ふう","ふっ","くっ","はぁ","はあ","はっ","えっ","え","ええ","うん","うっ","うぅ","おっ","やっ"]
    private static let shortJaChars = Set("んあいうえおふはくえっッーぅぁぃぇぉほや")

    static func detectEmotionFromCue(_ cue:String) -> SpeechEmotion? {
        let lower = cue.trimmingCharacters(in:.whitespacesAndNewlines).lowercased()
        guard !lower.isEmpty else { return nil }
        for (emo, words) in emotionKeywords {
            if words.contains(where: { lower.contains($0) }) { return emo }
        }
        return nil
    }

    static func effectiveWordText(_ text:String) -> String {
        String(String.UnicodeScalarView(text.unicodeScalars.filter { CharacterSet.letters.contains($0) || CharacterSet.decimalDigits.contains($0) }))
    }

    static func isShortInterjection(_ text:String) -> Bool {
        let cleaned = effectiveWordText(text)
        guard !cleaned.isEmpty, cleaned.count <= 3 else { return false }
        if shortJaTokens.contains(cleaned) { return true }
        if cleaned.allSatisfy({ shortZhChars.contains($0) }) { return true }
        let hasKana = cleaned.unicodeScalars.contains { (0x3040...0x30FF).contains($0.value) }
        return hasKana && cleaned.allSatisfy({ shortJaChars.contains($0) })
    }

    static func detectLanguage(_ text:String, fallback:String = "zh") -> String {
        let hasKana = text.unicodeScalars.contains { (0x3040...0x30FF).contains($0.value) }
        return hasKana ? "ja" : (fallback == "ja" ? "ja" : "zh")
    }

    static func mergeShortInterjections(_ segments:[SpeechSegment]) -> [SpeechSegment] {
        var out:[SpeechSegment] = []
        var pending:SpeechSegment? = nil
        for seg in segments {
            if isShortInterjection(seg.text) {
                if let prev = pending {
                    pending = SpeechSegment(text: prev.text + seg.text, lang: prev.lang, emotion: prev.emotion, pauseMs: prev.pauseMs)
                } else {
                    pending = seg
                }
                continue
            }
            if let pend = pending {
                let emo = seg.emotion != .neutral ? seg.emotion : pend.emotion
                let pause = SpeechProsodyProfile.profile(for: emo).pauseMs
                out.append(SpeechSegment(text: pend.text + seg.text, lang: seg.lang.isEmpty ? pend.lang : seg.lang, emotion: emo, pauseMs: pause))
                pending = nil
            } else {
                out.append(seg)
            }
        }
        if let pend = pending {
            if let last = out.popLast() {
                let emo = last.emotion != .neutral ? last.emotion : pend.emotion
                let pause = SpeechProsodyProfile.profile(for: emo).pauseMs
                out.append(SpeechSegment(text: last.text + pend.text, lang: last.lang, emotion: emo, pauseMs: pause))
            } else {
                out.append(pend)
            }
        }
        return out
    }

    private static func splitLongPiece(_ piece:String) -> [String] {
        if piece.count <= 48 { return [piece] }
        var out:[String] = [], rest = piece
        while rest.count > 48 {
            let chars = Array(rest)
            var cut = -1
            let upper = min(48, chars.count - 1)
            if upper >= 28 {
                for i in stride(from: upper, through: 28, by: -1) {
                    if "，、,；;".contains(chars[i]) {
                        let head = String(chars[0...i]).trimmingCharacters(in:.whitespacesAndNewlines)
                        if !isShortInterjection(head) { cut = i + 1; break }
                    }
                }
            }
            if cut < 0 {
                let extEnd = min(chars.count, 60)
                if 48 < extEnd {
                    for i in 48..<extEnd where "，、,；;。！？!?".contains(chars[i]) { cut = i + 1; break }
                }
            }
            if cut < 0 { cut = min(44, chars.count) }
            let head = String(chars[0..<cut]).trimmingCharacters(in:.whitespacesAndNewlines)
            if !head.isEmpty { out.append(head) }
            rest = String(chars[cut...]).trimmingCharacters(in:.whitespacesAndNewlines)
        }
        if !rest.isEmpty { out.append(rest) }
        return out
    }

    private static func splitPreservingBreath(_ text:String) -> [String] {
        var rawParts:[String] = [], buf = ""
        let trimChars = CharacterSet(charactersIn: "“”「」『』\"' \t\r\n")
        for ch in text {
            buf.append(ch)
            if "。！？!?\n".contains(ch) {
                let cleaned = finish(buf).trimmingCharacters(in: trimChars)
                if !cleaned.isEmpty { rawParts.append(cleaned) }
                buf = ""
            }
        }
        let tail = finish(buf).trimmingCharacters(in: trimChars)
        if !tail.isEmpty { rawParts.append(tail) }
        return rawParts.flatMap(splitLongPiece).filter { !effectiveWordText($0).isEmpty }
    }

    private struct StageToken { let isStage: Bool; let text: String }
    private static func tokenizeStages(_ text:String) -> [StageToken] {
        let closing:[Character:Character] = ["（":"）","(":")","【":"】","[":"]"]
        var tokens:[StageToken] = [], buf = "", idx = text.startIndex
        func flush() { if !buf.isEmpty { tokens.append(StageToken(isStage: false, text: buf)); buf = "" } }
        while idx < text.endIndex {
            let c = text[idx]
            if let end = closing[c] {
                var stack = [end], scan = text.index(after: idx)
                let begin = scan
                while scan < text.endIndex {
                    let item = text[scan]
                    if let close = closing[item] { stack.append(close); if stack.count > 32 { break } }
                    else if let top = stack.last, matchesClosing(item, top) { stack.removeLast(); if stack.isEmpty { break } }
                    scan = text.index(after: scan)
                }
                if scan < text.endIndex && stack.isEmpty {
                    flush()
                    tokens.append(StageToken(isStage: true, text: String(text[begin..<scan]).trimmingCharacters(in:.whitespacesAndNewlines)))
                    idx = text.index(after: scan)
                    continue
                }
                flush(); break
            }
            if c == "*" {
                let nextIdx = text.index(after: idx)
                let prevIsStar = idx > text.startIndex && text[text.index(before: idx)] == "*"
                let nextIsStar = nextIdx < text.endIndex && text[nextIdx] == "*"
                if !prevIsStar && !nextIsStar, let closeIdx = text[nextIdx...].firstIndex(of: "*") {
                    let afterClose = text.index(after: closeIdx)
                    let closeIsDouble = afterClose < text.endIndex && text[afterClose] == "*"
                    let inner = String(text[nextIdx..<closeIdx])
                    if !closeIsDouble && !inner.isEmpty && inner.count <= 200 && !inner.contains("\n\n") {
                        flush()
                        tokens.append(StageToken(isStage: true, text: inner.trimmingCharacters(in:.whitespacesAndNewlines)))
                        idx = afterClose
                        continue
                    }
                }
            }
            buf.append(c)
            idx = text.index(after: idx)
        }
        flush()
        return tokens
    }

    static func directSegments(_ input:String, language:String = "zh", emotionOverride:SpeechEmotion? = nil, filter:SpeechSymbolFilter = SpeechSymbolFilter(), strictCall:Bool = false) -> [SpeechSegment] {
        let extracted = extractEmotion(input)
        let pre = prepare(extracted.cleanText, stageEmphasis: false)
        let tokens = tokenizeStages(pre)
        var rawSegments:[SpeechSegment] = []
        var pendingCue:SpeechEmotion? = nil
        let forced = (emotionOverride != nil && emotionOverride != .neutral) ? emotionOverride : nil
        for i in 0..<tokens.count {
            let tok = tokens[i]
            if tok.isStage {
                if let cue = detectEmotionFromCue(tok.text) { pendingCue = cue }
                continue
            }
            let spoken = dialogue(tok.text, filter: filter, strictCall: strictCall)
            let inlineCue = detectEmotionFromCue(tok.text)
            let hasSpeechAfterNext = (i + 2 < tokens.count) && tokens[(i + 2)...].contains(where: { !$0.isStage && !effectiveWordText($0.text).isEmpty })
            let trailingCue = (i + 1 < tokens.count && tokens[i + 1].isStage && !hasSpeechAfterNext) ? detectEmotionFromCue(tokens[i + 1].text) : nil
            let emo = forced ?? pendingCue ?? inlineCue ?? trailingCue ?? (extracted.emotion != .neutral ? extracted.emotion : .neutral)
            if !effectiveWordText(spoken).isEmpty {
                let pause = SpeechProsodyProfile.profile(for: emo).pauseMs
                for piece in splitPreservingBreath(spoken) {
                    rawSegments.append(SpeechSegment(text: piece, lang: detectLanguage(piece, fallback: language), emotion: emo, pauseMs: pause))
                }
                pendingCue = nil
            }
        }
        return mergeShortInterjections(rawSegments)
    }
}
