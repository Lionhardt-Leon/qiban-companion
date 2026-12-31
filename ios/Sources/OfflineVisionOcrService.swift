import Foundation
import ImageIO
import UIKit
import Vision

/// Normalized text observation box in Apple Vision space (`[0, 1]`, bottom-left origin).
struct OcrTextBlock: Equatable, Sendable {
    let text: String
    let minX: Double
    let maxX: Double
    let minY: Double
    let maxY: Double
    let confidence: Float

    var midY: Double { (minY + maxY) * 0.5 }
    var height: Double { max(0.001, maxY - minY) }
}

/// Structured offline OCR output returned to the chat-shell office input bar.
struct OfflineOcrResult: Equatable, Sendable {
    let text: String
    let lines: [String]
    let blockCount: Int
    let lineCount: Int
    let tableLike: Bool
    let elapsedMs: Double

    func toDictionary() -> [String: Any] {
        [
            "ok": true,
            "text": text,
            "lines": lines,
            "blockCount": blockCount,
            "lineCount": lineCount,
            "tableLike": tableLike,
            "elapsedMs": (elapsedMs * 100.0).rounded() / 100.0
        ]
    }
}

enum OfflineOcrError: Error, LocalizedError, Equatable, Sendable {
    case emptyInput
    case invalidBase64
    case imageTooLarge
    case decodeFailed

    var errorDescription: String? {
        switch self {
        case .emptyInput: return "未提供待识别图片。"
        case .invalidBase64: return "图片 Base64 数据格式无效。"
        case .imageTooLarge: return "图片超过 16 MiB 大小上限，请压缩后再识图。"
        case .decodeFailed: return "无法解码该图片，请确认格式为 PNG / JPEG / HEIC。"
        }
    }
}

/// Zero-bloat local offline OCR service powered by Apple's native `Vision` (`VNRecognizeTextRequest`).
/// Runs off-main, bounds decoded pixel dimensions to avoid OOM, and clusters recognized boxes
/// into visually aligned rows with tab-delimited columns for effortless Markdown/Excel conversion.
enum OfflineVisionOcrService {
    static let maxImageBytes = 16 * 1024 * 1024
    static let maxBase64Bytes = 22_369_792
    static let maxDecodedPixelSide = 4096

    static func decodeImageBase64(_ rawBase64: String) throws -> Data {
        let trimmed = rawBase64.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { throw OfflineOcrError.emptyInput }
        let payload: String
        if let comma = trimmed.firstIndex(of: ","),
           trimmed[..<comma].lowercased().contains("base64") {
            payload = String(trimmed[trimmed.index(after: comma)...])
        } else {
            payload = trimmed
        }
        guard !payload.isEmpty else { throw OfflineOcrError.emptyInput }
        guard payload.utf8.count <= maxBase64Bytes else { throw OfflineOcrError.imageTooLarge }
        guard let data = Data(base64Encoded: payload, options: .ignoreUnknownCharacters),
              !data.isEmpty else {
            throw OfflineOcrError.invalidBase64
        }
        guard data.count <= maxImageBytes else { throw OfflineOcrError.imageTooLarge }
        return data
    }

    static func recognizeImageData(_ data: Data) async throws -> OfflineOcrResult {
        guard !data.isEmpty else { throw OfflineOcrError.emptyInput }
        guard data.count <= maxImageBytes else { throw OfflineOcrError.imageTooLarge }
        return try await Task.detached(priority: .userInitiated) {
            try recognizeSync(data)
        }.value
    }

    static func layoutBlocks(_ rawBlocks: [OcrTextBlock]) -> (text: String, lines: [String], tableLike: Bool) {
        let blocks = rawBlocks.compactMap { b -> OcrTextBlock? in
            let clean = b.text.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !clean.isEmpty else { return nil }
            return OcrTextBlock(
                text: clean, minX: b.minX, maxX: b.maxX,
                minY: b.minY, maxY: b.maxY, confidence: b.confidence
            )
        }
        guard !blocks.isEmpty else { return ("", [], false) }

        let sortedByY = blocks.sorted { lhs, rhs in
            abs(lhs.midY - rhs.midY) > 0.002 ? lhs.midY > rhs.midY : lhs.minX < rhs.minX
        }
        var rows: [[OcrTextBlock]] = []
        var rowAnchors: [Double] = []
        var rowHeights: [Double] = []

        for block in sortedByY {
            var matchedIndex: Int?
            var bestDelta = Double.greatestFiniteMagnitude
            for idx in rows.indices {
                let tol = max(min(rowHeights[idx], block.height) * 0.65, 0.014)
                let delta = abs(block.midY - rowAnchors[idx])
                let overlap = max(0.0, min(block.maxY, rows[idx][0].maxY) - max(block.minY, rows[idx][0].minY))
                let ratio = overlap / min(block.height, rowHeights[idx])
                if (delta <= tol || ratio >= 0.45) && delta < bestDelta {
                    bestDelta = delta
                    matchedIndex = idx
                }
            }
            if let idx = matchedIndex {
                rows[idx].append(block)
                let n = Double(rows[idx].count)
                rowAnchors[idx] = ((rowAnchors[idx] * (n - 1.0)) + block.midY) / n
                rowHeights[idx] = ((rowHeights[idx] * (n - 1.0)) + block.height) / n
            } else {
                rows.append([block])
                rowAnchors.append(block.midY)
                rowHeights.append(block.height)
            }
        }

        var lines: [String] = []
        var multiColumnRows = 0
        for row in rows {
            let ordered = row.sorted { $0.minX < $1.minX }
            var line = ordered[0].text
            var hasColumns = false
            for idx in 1..<ordered.count {
                let prev = ordered[idx - 1]
                let cur = ordered[idx]
                let gap = cur.minX - prev.maxX
                let unit = max(prev.height, cur.height, 0.012)
                if gap >= max(unit * 1.15, 0.028) {
                    line += "\t" + cur.text
                    hasColumns = true
                } else if gap >= unit * 0.22 || needsAsciiSpace(prev.text, cur.text) {
                    line += " " + cur.text
                } else {
                    line += cur.text
                }
            }
            if hasColumns { multiColumnRows += 1 }
            lines.append(line)
        }
        return (lines.joined(separator: "\n"), lines, multiColumnRows >= 2)
    }

    private static func recognizeSync(_ data: Data) throws -> OfflineOcrResult {
        let started = ProcessInfo.processInfo.systemUptime
        guard let cgImage = decodeBoundedCGImage(data) else {
            throw OfflineOcrError.decodeFailed
        }
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.recognitionLanguages = ["zh-Hans", "zh-Hant", "en-US"]
        request.usesLanguageCorrection = true
        let handler = VNImageRequestHandler(cgImage: cgImage, orientation: .up, options: [:])
        try handler.perform([request])

        let observations = request.results ?? []
        var blocks: [OcrTextBlock] = []
        blocks.reserveCapacity(observations.count)
        for obs in observations {
            guard let candidate = obs.topCandidates(1).first else { continue }
            let box = obs.boundingBox
            blocks.append(OcrTextBlock(
                text: candidate.string,
                minX: Double(box.minX), maxX: Double(box.maxX),
                minY: Double(box.minY), maxY: Double(box.maxY),
                confidence: candidate.confidence
            ))
        }
        let laid = layoutBlocks(blocks)
        return OfflineOcrResult(
            text: laid.text,
            lines: laid.lines,
            blockCount: blocks.count,
            lineCount: laid.lines.count,
            tableLike: laid.tableLike,
            elapsedMs: (ProcessInfo.processInfo.systemUptime - started) * 1000.0
        )
    }

    private static func decodeBoundedCGImage(_ data: Data) -> CGImage? {
        guard let source = CGImageSourceCreateWithData(data as CFData, nil) else {
            return UIImage(data: data)?.cgImage
        }
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceShouldCacheImmediately: false,
            kCGImageSourceThumbnailMaxPixelSize: maxDecodedPixelSide
        ]
        return CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary)
            ?? CGImageSourceCreateImageAtIndex(source, 0, nil)
    }

    private static func needsAsciiSpace(_ lhs: String, _ rhs: String) -> Bool {
        guard let a = lhs.unicodeScalars.last, let b = rhs.unicodeScalars.first else { return false }
        return a.isASCII && b.isASCII
            && CharacterSet.alphanumerics.contains(a)
            && CharacterSet.alphanumerics.contains(b)
    }
}
