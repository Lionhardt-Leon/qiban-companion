import Foundation

struct AssistantKbSplitChapter: Equatable, Sendable {
    let index, charCount, offsetStart, offsetEnd: Int
    let title, filename, path, content: String
}

/// Streaming 64 KiB ZIP/DOCX unpacker built on Wave 2 `StreamingZipReader` with Zip Slip,
/// symlink, entry-count, single-file, total-uncompressed, and 100:1 compression-ratio guards.
enum AssistantKbZipUnpacker {
    private static let kbZipLimits = StreamingZipLimits(
        maxEntryCount: AssistantKbLimits.maxFileCount,
        maxSingleEntryBytes: AssistantKbLimits.maxSingleFileBytes,
        maxTotalUncompressedBytes: AssistantKbLimits.maxTotalUncompressedBytes,
        maxCentralDirectoryBytes: 16 * 1024 * 1024,
        chunkSize: AssistantKbLimits.streamChunkSize
    )

    static func extractZip(url: URL, tempDir: URL, consume: (String, String, String) throws -> Void) throws {
        var cumulative: UInt64 = 0
        do {
            let reader = try StreamingZipReader(url: url, limits: kbZipLimits)
            try validateArchiveEntries(reader.entries)
            let targets = reader.entries
                .filter { !shouldSkipEntry($0.name) && AssistantKbLimits.textExtensions.contains(AssistantKbPathGuard.fileExtension($0.name)) }
                .sorted { $0.name.localizedStandardCompare($1.name) == .orderedAscending }
            guard !targets.isEmpty else {
                throw AssistantKbError.blocked(.unsupportedFormat, "ZIP 内未发现受支持的文本文件")
            }
            for (idx, entry) in targets.enumerated() {
                let title = AssistantKbPathGuard.stripExtension(entry.name)
                let entryExt = AssistantKbPathGuard.fileExtension(entry.name)
                if entryExt == "docx" {
                    let nested = tempDir.appendingPathComponent("nested_\(idx).docx")
                    defer { try? FileManager.default.removeItem(at: nested) }
                    let summary = try reader.extractEntry(entry, to: nested)
                    try addCumulative(&cumulative, delta: summary.bytesRead)
                    try consume(entry.name, title, try extractDocx(url: nested, cumulative: &cumulative))
                } else if entryExt == "pdf" {
                    let raw = try readEntryGuarded(reader: reader, entry: entry, cumulative: &cumulative)
                    try consume(entry.name, title, try OfflinePdfExtractor.extractForKnowledgeBase(data: raw))
                } else {
                    let raw = try readEntryGuarded(reader: reader, entry: entry, cumulative: &cumulative)
                    try consume(entry.name, title, AssistantKbTextDecoder.decodeTextData(raw))
                }
            }
        } catch let err as AssistantKbError {
            throw err
        } catch let err as StreamingZipError {
            throw mapZipError(err)
        }
    }

    static func extractDocx(url: URL) throws -> String {
        var cumulative: UInt64 = 0
        return try extractDocx(url: url, cumulative: &cumulative)
    }

    static func extractDocx(url: URL, cumulative: inout UInt64) throws -> String {
        do {
            let reader = try StreamingZipReader(url: url, limits: kbZipLimits)
            try validateArchiveEntries(reader.entries)
            let docEntry = reader.entry(named: "word/document.xml")
                ?? reader.entries.first { $0.name.lowercased() == "word/document.xml" }
            guard let docEntry else {
                throw AssistantKbError.blocked(.unsupportedFormat, "DOCX 文件缺少 word/document.xml")
            }
            let xmlData = try readEntryGuarded(reader: reader, entry: docEntry, cumulative: &cumulative)
            return AssistantKbTextDecoder.extractDocxXmlToText(AssistantKbTextDecoder.decodeTextData(xmlData))
        } catch let err as AssistantKbError {
            throw err
        } catch let err as StreamingZipError {
            throw mapZipError(err)
        }
    }

    private static func validateArchiveEntries(_ entries: [StreamingZipEntry]) throws {
        guard entries.count <= AssistantKbLimits.maxFileCount else {
            throw AssistantKbError.blocked(.tooManyFiles, "ZIP 文件数超过上限：\(entries.count)")
        }
        for e in entries {
            if e.compressedSize > 0
                && e.uncompressedSize > AssistantKbLimits.ratioMinUncompressedBytes
                && (e.uncompressedSize / e.compressedSize) > AssistantKbLimits.maxCompressionRatio {
                throw AssistantKbError.blocked(.zipBomb, "检测到高压缩比炸弹：\(e.name)")
            }
        }
    }

    private static func addCumulative(_ total: inout UInt64, delta: UInt64) throws {
        if delta > AssistantKbLimits.maxTotalUncompressedBytes - total {
            throw AssistantKbError.blocked(.zipBomb, "累计解压体积超过 128 MiB 上限")
        }
        total += delta
    }

    private static func readEntryGuarded(reader: StreamingZipReader, entry: StreamingZipEntry, cumulative: inout UInt64) throws -> Data {
        var out = Data()
        out.reserveCapacity(Int(min(entry.uncompressedSize, 65_536)))
        try reader.streamEntry(entry, maxBytes: AssistantKbLimits.maxSingleFileBytes) { chunk in
            try addCumulative(&cumulative, delta: UInt64(chunk.count))
            out.append(chunk)
        }
        return out
    }

    static func shouldSkipEntry(_ name: String) -> Bool {
        if name.isEmpty || name.hasSuffix("/") || name.hasPrefix("__MACOSX/") || name.contains("/__MACOSX/") {
            return true
        }
        let base = (name as NSString).lastPathComponent
        return base.hasPrefix("._") || base == ".DS_Store"
    }

    static func mapZipError(_ err: StreamingZipError) -> AssistantKbError {
        let msg = err.localizedDescription
        switch err {
        case .invalidPath: return .blocked(.zipSlip, msg)
        case .symlinkRejected: return .blocked(.symlinkRejected, msg)
        case .zipBombDetected(let detail):
            return detail.contains("entry count") ? .blocked(.tooManyFiles, msg) : .blocked(.zipBomb, msg)
        default: return .badRequest(msg)
        }
    }
}

/// Single-pass O(N) million-character chapter splitter with natural paragraph-break fallback.
enum AssistantKbSplitter {
    static let noHeadingFallbackChars = 4_500
    static let longChapterLimitChars = 12_000
    static let minChunkChars = 3_500
    static let targetChunkChars = 4_000
    static let maxChunkChars = 4_800
    static let maxHeadingLineChars = 80

    private static let cnRegex = try! NSRegularExpression(
        pattern: "^(?:第[零一二三四五六七八九十百千万〇两0-9]+[卷部回章节篇幕集]|[卷部篇][零一二三四五六七八九十百千万0-9]+|楔子|序章|序幕|序言|引言|前言|尾声|番外|后记|终章)(?:[\\s：:·\\-—._、].{0,60})?$"
    )
    private static let enRegex = try! NSRegularExpression(
        pattern: "^(?:(?:Chapter|Part|Book|Volume|Act)\\s+[0-9IVXivx]+|(?:Prologue|Epilogue)(?:\\s+[0-9IVXivx]+)?)(?:[\\s:.\\-—].{0,60})?$",
        options: [.caseInsensitive]
    )
    private static let mdRegex = try! NSRegularExpression(pattern: "^#{1,2}\\s+\\S.{0,76}$")
    private static let cnStarters: Set<UInt16> = Set("第卷部篇楔序引前尾番后终".utf16)
    private static let enStarters: Set<UInt16> = Set("CPBVAECpbvae".utf16)
    private static let sentenceEnds: Set<UInt16> = Set("。！？；.!?;”」".utf16)

    private struct RawSection {
        let title, content: String
    }
    private struct HeadingMatch {
        let utf16Start: Int
        let title: String
    }

    static func normalizeNewlines(_ raw: String) -> String {
        guard raw.utf8.contains(13) else { return raw }
        return raw.replacingOccurrences(of: "\r\n", with: "\n").replacingOccurrences(of: "\r", with: "\n")
    }

    static func splitText(_ rawText: String, fallbackTitle: String) -> [AssistantKbSplitChapter] {
        finalizeChapters(extractSections(rawText: rawText, fallbackTitle: fallbackTitle))
    }

    static func splitSources(titles: [String], texts: [String]) -> [AssistantKbSplitChapter] {
        var sections: [RawSection] = []
        for i in 0..<min(titles.count, texts.count) {
            sections.append(contentsOf: extractSections(rawText: texts[i], fallbackTitle: titles[i]))
        }
        return finalizeChapters(sections)
    }

    private static func extractSections(rawText: String, fallbackTitle: String) -> [RawSection] {
        let text = normalizeNewlines(rawText)
        let trimmedAll = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmedAll.isEmpty else { return [] }
        let base = fallbackTitle.trimmingCharacters(in: .whitespacesAndNewlines)
        let resolvedBase = base.isEmpty ? "正文" : base
        let nsText = text as NSString
        let units = Array(text.utf16)
        let headings = scanHeadings(units: units, nsText: nsText)
        var out: [RawSection] = []
        if headings.count >= 2 {
            if headings[0].utf16Start > 0 {
                let pre = nsText.substring(with: NSRange(location: 0, length: headings[0].utf16Start))
                    .trimmingCharacters(in: .whitespacesAndNewlines)
                if !pre.isEmpty { appendMaybeSplit(&out, title: "序言", content: pre) }
            }
            for i in 0..<headings.count {
                let start = headings[i].utf16Start
                let end = (i + 1 < headings.count) ? headings[i + 1].utf16Start : units.count
                let body = nsText.substring(with: NSRange(location: start, length: end - start))
                    .trimmingCharacters(in: .whitespacesAndNewlines)
                if !body.isEmpty { appendMaybeSplit(&out, title: headings[i].title, content: body) }
            }
            return out
        }
        let title = headings.count == 1 ? headings[0].title : resolvedBase
        if units.count > noHeadingFallbackChars {
            appendSplitChunks(&out, baseTitle: title, content: trimmedAll)
        } else {
            out.append(RawSection(title: title, content: trimmedAll))
        }
        return out
    }

    private static func finalizeChapters(_ sections: [RawSection]) -> [AssistantKbSplitChapter] {
        var out: [AssistantKbSplitChapter] = []
        out.reserveCapacity(sections.count)
        var offset = 0
        var idx = 1
        for sec in sections where !sec.content.isEmpty {
            let chars = AssistantKbPathGuard.charCount(sec.content)
            let fileName = AssistantKbPathGuard.safeChapterFilename(index: idx, title: sec.title)
            out.append(AssistantKbSplitChapter(
                index: idx, charCount: chars, offsetStart: offset, offsetEnd: offset + chars,
                title: sec.title, filename: fileName, path: "\(AssistantKbLimits.dirChapters)/\(fileName)", content: sec.content
            ))
            offset += chars
            idx += 1
        }
        return out
    }

    private static func appendMaybeSplit(_ out: inout [RawSection], title: String, content: String) {
        if content.utf16.count > longChapterLimitChars { appendSplitChunks(&out, baseTitle: title, content: content) }
        else { out.append(RawSection(title: title, content: content)) }
    }

    private static func appendSplitChunks(_ out: inout [RawSection], baseTitle: String, content: String) {
        let pieces = splitByNaturalBreaks(content)
        if pieces.count <= 1 {
            out.append(RawSection(title: baseTitle, content: content))
            return
        }
        for (i, piece) in pieces.enumerated() { out.append(RawSection(title: "\(baseTitle) (\(i + 1))", content: piece)) }
    }

    private static func scanHeadings(units: [UInt16], nsText: NSString) -> [HeadingMatch] {
        var matches: [HeadingMatch] = []
        let total = units.count
        var lineStart = 0
        while lineStart < total {
            var nl = lineStart
            while nl < total && units[nl] != 10 { nl += 1 }
            var s = lineStart
            var e = nl
            while s < e && isInlineSpace(units[s]) { s += 1 }
            while e > s && isInlineSpace(units[e - 1]) { e -= 1 }
            if e - s >= 1 && e - s <= maxHeadingLineChars,
               let title = matchHeading(firstUnit: units[s], nsText: nsText, range: NSRange(location: s, length: e - s)) {
                matches.append(HeadingMatch(utf16Start: lineStart, title: title))
            }
            lineStart = nl < total ? nl + 1 : total
        }
        return matches
    }

    private static func matchHeading(firstUnit: UInt16, nsText: NSString, range: NSRange) -> String? {
        if firstUnit == 35 {
            let line = nsText.substring(with: range)
            guard mdRegex.firstMatch(in: line, range: NSRange(location: 0, length: line.utf16.count)) != nil else { return nil }
            return line.drop { $0 == "#" || $0 == " " || $0 == "\t" }.trimmingCharacters(in: .whitespaces)
        }
        if cnStarters.contains(firstUnit) {
            let line = nsText.substring(with: range)
            return cnRegex.firstMatch(in: line, range: NSRange(location: 0, length: line.utf16.count)) != nil ? line : nil
        }
        if enStarters.contains(firstUnit) {
            let line = nsText.substring(with: range)
            return enRegex.firstMatch(in: line, range: NSRange(location: 0, length: line.utf16.count)) != nil ? line : nil
        }
        return nil
    }

    private static func isInlineSpace(_ u: UInt16) -> Bool {
        u == 32 || u == 9 || u == 0x3000 || u == 0xFEFF
    }

    static func splitByNaturalBreaks(_ text: String) -> [String] {
        let units = Array(text.utf16)
        let nsText = text as NSString
        let total = units.count
        var out: [String] = []
        var cursor = 0
        while cursor < total {
            while cursor < total && (units[cursor] == 10 || isInlineSpace(units[cursor])) { cursor += 1 }
            if cursor >= total { break }
            if total - cursor <= maxChunkChars {
                let tail = nsText.substring(with: NSRange(location: cursor, length: total - cursor))
                    .trimmingCharacters(in: .whitespacesAndNewlines)
                if !tail.isEmpty { out.append(tail) }
                break
            }
            var cut = findBestCut(
                units: units, minEnd: min(total, cursor + minChunkChars),
                targetEnd: min(total, cursor + targetChunkChars), maxEnd: min(total, cursor + maxChunkChars)
            )
            if cut < total && units[cut] >= 0xDC00 && units[cut] <= 0xDFFF { cut -= 1 }
            if cut <= cursor { cut = min(total, cursor + targetChunkChars) }
            let chunk = nsText.substring(with: NSRange(location: cursor, length: cut - cursor))
                .trimmingCharacters(in: .whitespacesAndNewlines)
            if !chunk.isEmpty { out.append(chunk) }
            cursor = cut
        }
        return out
    }

    private static func findBestCut(units: [UInt16], minEnd: Int, targetEnd: Int, maxEnd: Int) -> Int {
        var bestDouble = -1
        var bestSingle = -1
        var bestPunct = -1
        var dDouble = Int.max
        var dSingle = Int.max
        var dPunct = Int.max
        for i in minEnd..<maxEnd {
            let u = units[i]
            if u == 10 && i + 1 < maxEnd && units[i + 1] == 10 {
                let dist = abs(i + 2 - targetEnd)
                if dist < dDouble {
                    dDouble = dist
                    bestDouble = i + 2
                }
            } else if u == 10 {
                let dist = abs(i + 1 - targetEnd)
                if dist < dSingle {
                    dSingle = dist
                    bestSingle = i + 1
                }
            } else if sentenceEnds.contains(u) {
                let dist = abs(i + 1 - targetEnd)
                if dist < dPunct {
                    dPunct = dist
                    bestPunct = i + 1
                }
            }
        }
        if bestDouble >= 0 { return bestDouble }
        if bestSingle >= 0 { return bestSingle }
        return bestPunct >= 0 ? bestPunct : targetEnd
    }
}
