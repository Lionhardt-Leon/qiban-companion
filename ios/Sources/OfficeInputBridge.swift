import Foundation

/// MainActor bridge routing Wave 5D-1 office input commands (`officeExtractPdf`, `officeOcrImage`)
/// off the main thread to `OfflinePdfExtractor` and `OfflineVisionOcrService`.
@MainActor
final class OfficeInputBridge {
    private static let supportedCommands: Set<String> = [
        "officeExtractPdf",
        "officeOcrImage"
    ]

    static func handlesCommand(_ command: String) -> Bool {
        supportedCommands.contains(command)
    }

    func handle(_ command: String, body: [String: Any], suspended: Bool = false) async throws -> [String: Any] {
        guard !suspended else {
            throw CompanionError.message("App 已挂起。")
        }
        switch command {
        case "officeExtractPdf":
            return try await handleExtractPdf(body)
        case "officeOcrImage":
            return try await handleOcrImage(body)
        default:
            throw CompanionError.message("不支持的办公输入指令：\(command)")
        }
    }

    private enum PdfBridgeOutcome: Sendable {
        case success(OfflinePdfExtractionResult)
        case encrypted
        case failed(String)
    }

    private func handleExtractPdf(_ body: [String: Any]) async throws -> [String: Any] {
        let rawB64 = (body["dataBase64"] as? String)
            ?? (body["base64"] as? String)
            ?? (body["data"] as? String)
            ?? ""
        let maxPages = max(
            1,
            min(
                OfflinePdfExtractor.maxPagesLimit,
                (body["maxPages"] as? NSNumber)?.intValue ?? OfflinePdfExtractor.maxPagesLimit
            )
        )
        let maxChars = max(
            500,
            min(
                OfflinePdfExtractor.defaultKbMaxChars,
                (body["maxChars"] as? NSNumber)?.intValue ?? OfflinePdfExtractor.defaultChatMaxChars
            )
        )
        let outcome: PdfBridgeOutcome = try await Task.detached(priority: .userInitiated) {
            do {
                let data = try OfflinePdfExtractor.decodeBase64Guarded(rawB64)
                let res = try OfflinePdfExtractor.extract(
                    data: data,
                    maxPages: maxPages,
                    maxChars: maxChars,
                    includePageMarkers: true
                )
                return .success(res)
            } catch OfflinePdfError.encryptedPdf {
                return .encrypted
            } catch let err as OfflinePdfError {
                return .failed(err.localizedDescription)
            }
        }.value
        switch outcome {
        case let .success(res):
            return res.toDictionary()
        case .encrypted:
            return [
                "ok": false,
                "encrypted": true,
                "isScannedLikely": false,
                "error": OfflinePdfError.encryptedPdf.localizedDescription
            ]
        case let .failed(message):
            return [
                "ok": false,
                "encrypted": false,
                "isScannedLikely": false,
                "error": message
            ]
        }
    }

    private func handleOcrImage(_ body: [String: Any]) async throws -> [String: Any] {
        let rawB64 = (body["dataBase64"] as? String)
            ?? (body["base64"] as? String)
            ?? (body["dataUrl"] as? String)
            ?? ""
        let imageData: Data = try await Task.detached(priority: .userInitiated) {
            try OfflineVisionOcrService.decodeImageBase64(rawB64)
        }.value
        let result = try await OfflineVisionOcrService.recognizeImageData(imageData)
        return result.toDictionary()
    }
}
