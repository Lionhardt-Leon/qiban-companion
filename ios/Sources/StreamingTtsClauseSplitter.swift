import Foundation

/// Configuration for the frozen cross-platform two-tier streaming TTS clause splitter.
/// Designed to be 100% pure logic (zero I/O, zero platform APIs) for symmetric Android pure-JVM porting.
struct StreamingTtsSplitConfig: Equatable, Sendable {
    let firstMinChars: Int
    let firstTargetMaxChars: Int
    let firstHardLimitChars: Int
    let nextMinChars: Int
    let nextTargetMaxChars: Int
    let nextWeakFallbackChars: Int
    let nextHardLimitChars: Int

    static let `default` = StreamingTtsSplitConfig(
        firstMinChars: 8,
        firstTargetMaxChars: 18,
        firstHardLimitChars: 22,
        nextMinChars: 24,
        nextTargetMaxChars: 48,
        nextWeakFallbackChars: 56,
        nextHardLimitChars: 64
    )
}

/// Incremental two-tier bilingual (ZH/JA/EN) clause splitter for `< 1s` TTFA streaming TTS.
///
/// Guarantees 100% deterministic equivalence between char-by-char `appendDelta` + `finish()`
/// and one-shot `splitAll(_:)`: every transition inspects only the accumulated stream prefix.
struct StreamingTtsClauseSplitter: Sendable {
    let config: StreamingTtsSplitConfig

    private var pending = ""
    private var pendingEffective = 0
    private var pendingDecimalDot = false
    private var lastAsciiWordChar = false
    private var lastWasSpace = false
    private(set) var emittedCount = 0

    private static let strongPunct: Set<Character> = [
        "。", "！", "？", "；", "…", "\n", "!", "?", ";"
    ]
    private static let weakPunct: Set<Character> = [
        "，", "：", "、", ",", ":"
    ]
    private static let markdownStrip: Set<Character> = [
        "*", "_", "`", "#", "~", ">"
    ]

    init(config: StreamingTtsSplitConfig = .default) {
        self.config = config
    }

    static func splitAll(_ text: String, config: StreamingTtsSplitConfig = .default) -> [String] {
        var splitter = StreamingTtsClauseSplitter(config: config)
        var chunks = splitter.appendDelta(text)
        chunks.append(contentsOf: splitter.finish())
        return chunks
    }

    static func effectiveCharCount(of text: String) -> Int {
        var count = 0
        for ch in text {
            if isEffectiveSpokenChar(ch) {
                count += 1
            }
        }
        return count
    }

    static func isEffectiveSpokenChar(_ ch: Character) -> Bool {
        if isEmojiCharacter(ch) {
            return false
        }
        return ch.isLetter || ch.isNumber
    }

    static func isEmojiCharacter(_ ch: Character) -> Bool {
        var hasEmojiScalar = false
        for scalar in ch.unicodeScalars {
            if scalar.isASCII {
                return false
            }
            if scalar.properties.isEmojiPresentation {
                hasEmojiScalar = true
            } else if scalar.properties.isEmoji && scalar.value >= 0x2000 {
                hasEmojiScalar = true
            }
        }
        return hasEmojiScalar
    }

    mutating func reset() {
        pending = ""
        pendingEffective = 0
        pendingDecimalDot = false
        lastAsciiWordChar = false
        lastWasSpace = false
        emittedCount = 0
    }

    mutating func appendDelta(_ delta: String) -> [String] {
        guard !delta.isEmpty else { return [] }
        var emitted: [String] = []
        for ch in delta {
            feedCharacter(ch, into: &emitted)
        }
        return emitted
    }

    mutating func finish() -> [String] {
        pendingDecimalDot = false
        var emitted: [String] = []
        if let cleaned = finalizeCandidate(pending) {
            emitted.append(cleaned)
            emittedCount += 1
        }
        pending = ""
        pendingEffective = 0
        lastAsciiWordChar = false
        lastWasSpace = false
        return emitted
    }

    private mutating func feedCharacter(_ ch: Character, into emitted: inout [String]) {
        // Resolve deferred ASCII period `.` before processing the next character.
        if pendingDecimalDot {
            pendingDecimalDot = false
            let isDigit = ch.isASCII && ch.isNumber
            let isDot = (ch == ".")
            if !isDigit && !isDot {
                tryFlushAfterStrongPunctuation(into: &emitted)
            }
        }

        if Self.isEmojiCharacter(ch) || Self.markdownStrip.contains(ch) {
            return
        }
        if ch == "\r" {
            return
        }
        if ch == "\n" {
            pending.append("\n")
            lastAsciiWordChar = false
            lastWasSpace = true
            tryFlushAfterStrongPunctuation(into: &emitted)
            return
        }
        if ch.isWhitespace {
            if !pending.isEmpty && !lastWasSpace {
                pending.append(" ")
                lastWasSpace = true
            }
            lastAsciiWordChar = false
            if emittedCount == 0 && pendingEffective >= config.firstHardLimitChars {
                flushPrefix(at: pending.endIndex, into: &emitted)
            } else if emittedCount > 0 && pendingEffective >= config.nextHardLimitChars {
                flushPrefix(at: pending.endIndex, into: &emitted)
            }
            return
        }

        lastWasSpace = false
        let isEffective = Self.isEffectiveSpokenChar(ch)
        let isAsciiWord = ch.isASCII && (ch.isLetter || ch.isNumber)

        // If we previously hit the hard limit mid-ASCII-word and just left the word (not punctuation), flush first.
        let isPunct = (ch == ".") || Self.strongPunct.contains(ch) || Self.weakPunct.contains(ch)
        if !isAsciiWord && !isPunct && lastAsciiWordChar {
            let hardLimit = emittedCount == 0 ? config.firstHardLimitChars : config.nextHardLimitChars
            if pendingEffective >= hardLimit {
                flushPrefix(at: pending.endIndex, into: &emitted)
            }
        }

        pending.append(ch)
        if isEffective {
            pendingEffective += 1
        }
        lastAsciiWordChar = isAsciiWord

        if ch == "." {
            pendingDecimalDot = true
            return
        }

        if Self.strongPunct.contains(ch) {
            tryFlushAfterStrongPunctuation(into: &emitted)
            return
        }

        if Self.weakPunct.contains(ch) {
            if emittedCount == 0 && pendingEffective >= config.firstMinChars {
                flushPrefix(at: pending.endIndex, into: &emitted)
                return
            }
            if emittedCount > 0 && pendingEffective >= config.nextWeakFallbackChars {
                flushPrefix(at: pending.endIndex, into: &emitted)
                return
            }
        }

        // First-chunk hard ceiling (22 effective chars) at safe word boundary.
        if emittedCount == 0 && pendingEffective >= config.firstHardLimitChars {
            if !isAsciiWord {
                flushPrefix(at: pending.endIndex, into: &emitted)
                return
            }
            if pendingEffective > config.firstHardLimitChars {
                flushAtSafeWordBoundary(minEffective: config.firstMinChars, into: &emitted)
                return
            }
        }

        // Subsequent chunks: > 56 effective chars falls back to the last weak punctuation.
        if emittedCount > 0 && pendingEffective > config.nextWeakFallbackChars {
            if let cutIdx = findLastWeakCutIndex(minEffective: config.nextMinChars, maxEffective: config.nextWeakFallbackChars) {
                flushPrefix(at: cutIdx, into: &emitted)
                return
            }
            if let fallbackIdx = findLastWeakCutIndex(minEffective: 12, maxEffective: config.nextWeakFallbackChars) {
                flushPrefix(at: fallbackIdx, into: &emitted)
                return
            }
        }

        // Absolute ceiling for unpunctuated walls of text (keeps ONNX phoneme length bounded).
        if emittedCount > 0 && pendingEffective >= config.nextHardLimitChars {
            if !isAsciiWord {
                flushPrefix(at: pending.endIndex, into: &emitted)
            } else if pendingEffective > config.nextHardLimitChars {
                flushAtSafeWordBoundary(minEffective: config.nextMinChars, into: &emitted)
            }
        }
    }

    private mutating func tryFlushAfterStrongPunctuation(into emitted: inout [String]) {
        if emittedCount == 0 {
            if pendingEffective >= config.firstMinChars {
                flushPrefix(at: pending.endIndex, into: &emitted)
            }
        } else {
            if pendingEffective >= config.nextMinChars {
                flushPrefix(at: pending.endIndex, into: &emitted)
            }
        }
    }

    private mutating func flushAtSafeWordBoundary(minEffective: Int, into emitted: inout [String]) {
        if let spaceCut = findLastSpaceIndex(minEffective: minEffective) {
            flushPrefix(at: spaceCut, into: &emitted)
            return
        }
        // Single unspaced token longer than hard limit: cut before the overflowing char.
        if pending.count > 1 {
            let beforeLast = pending.index(before: pending.endIndex)
            flushPrefix(at: beforeLast, into: &emitted)
        }
    }

    private mutating func flushPrefix(at cutIndex: String.Index, into emitted: inout [String]) {
        let head = String(pending[..<cutIndex])
        let tail = String(pending[cutIndex...]).drop(while: { $0.isWhitespace })
        if let cleaned = finalizeCandidate(head) {
            emitted.append(cleaned)
            emittedCount += 1
        }
        pending = String(tail)
        pendingEffective = Self.effectiveCharCount(of: pending)
        lastWasSpace = pending.last?.isWhitespace ?? false
        if let last = pending.last {
            lastAsciiWordChar = last.isASCII && (last.isLetter || last.isNumber)
        } else {
            lastAsciiWordChar = false
        }
    }

    private func findLastWeakCutIndex(minEffective: Int, maxEffective: Int) -> String.Index? {
        var eff = 0
        var best: String.Index? = nil
        var idx = pending.startIndex
        while idx < pending.endIndex {
            let ch = pending[idx]
            let nextIdx = pending.index(after: idx)
            if Self.isEffectiveSpokenChar(ch) {
                eff += 1
            }
            if eff >= minEffective && eff <= maxEffective && Self.weakPunct.contains(ch) {
                best = nextIdx
            }
            idx = nextIdx
        }
        return best
    }

    private func findLastSpaceIndex(minEffective: Int) -> String.Index? {
        var eff = 0
        var best: String.Index? = nil
        var idx = pending.startIndex
        while idx < pending.endIndex {
            let ch = pending[idx]
            let nextIdx = pending.index(after: idx)
            if Self.isEffectiveSpokenChar(ch) {
                eff += 1
            } else if ch.isWhitespace && eff >= minEffective {
                best = nextIdx
            }
            idx = nextIdx
        }
        return best
    }

    private func finalizeCandidate(_ raw: String) -> String? {
        var cleaned = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        while cleaned.hasPrefix("- ") || cleaned.hasPrefix("• ") {
            cleaned = String(cleaned.dropFirst(2)).trimmingCharacters(in: .whitespacesAndNewlines)
        }
        guard Self.effectiveCharCount(of: cleaned) > 0 else {
            return nil
        }
        return cleaned
    }
}
