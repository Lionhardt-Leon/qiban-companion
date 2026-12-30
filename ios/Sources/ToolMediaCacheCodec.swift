import Foundation
import CryptoKit

/// Pure models, magic-byte validation, and SSRF-checked 2-hop manual redirect downloader
/// for `ToolMediaCacheStore` (`/api/tools/media-cache` only; search/fetch remain 0-redirect).
enum ToolMediaCacheCodec {
    static let maxMediaRedirectHops = 2

    struct IndexEntry: Codable, Sendable {
        let id: String
        let fileName: String
        let mime: String
        let bytes: Int
        let sourceUrl: String
        let createdAtMs: Int64
        var lastAccessMs: Int64
    }

    struct CacheStoreResult: Sendable {
        let id: String
        let mime: String
        let bytes: Int
        let evictedCount: Int
        let totalBytes: Int
        let usedFallback: Bool

        init(
            id: String,
            mime: String,
            bytes: Int,
            evictedCount: Int,
            totalBytes: Int,
            usedFallback: Bool = false
        ) {
            self.id = id
            self.mime = mime
            self.bytes = bytes
            self.evictedCount = evictedCount
            self.totalBytes = totalBytes
            self.usedFallback = usedFallback
        }
    }

    enum MediaCacheError: LocalizedError, Sendable {
        case invalidId
        case invalidImageFormat
        case imageTooLarge
        case downloadFailed(String)

        var errorDescription: String? {
            switch self {
            case .invalidId:
                return "invalid media cache id"
            case .invalidImageFormat:
                return "unsupported or corrupted image magic bytes"
            case .imageTooLarge:
                return "image exceeds 5 MiB size limit"
            case .downloadFailed(let msg):
                return "media download failed: \(msg)"
            }
        }
    }

    static func isValidImageId(_ id: String) -> Bool {
        guard !id.isEmpty, id.count <= 80 else { return false }
        for scalar in id.unicodeScalars {
            let v = scalar.value
            let ok = (v >= 48 && v <= 57) || (v >= 65 && v <= 90) || (v >= 97 && v <= 122) || v == 95 || v == 45
            if !ok { return false }
        }
        return true
    }

    static func deriveId(for urlString: String) -> String {
        let digest = SHA256.hash(data: Data(urlString.utf8))
        let hex = digest.prefix(8).map { String(format: "%02x", $0) }.joined()
        return "img_\(hex)"
    }

    static func detectImageFormat(_ data: Data) -> (mime: String, ext: String)? {
        guard data.count >= 12 else { return nil }
        let b = [UInt8](data.prefix(12))
        if b[0] == 0xFF && b[1] == 0xD8 && b[2] == 0xFF {
            return ("image/jpeg", "jpg")
        }
        if b[0] == 0x89 && b[1] == 0x50 && b[2] == 0x4E && b[3] == 0x47
            && b[4] == 0x0D && b[5] == 0x0A && b[6] == 0x1A && b[7] == 0x0A {
            return ("image/png", "png")
        }
        if b[0] == 0x47 && b[1] == 0x49 && b[2] == 0x46 && b[3] == 0x38
            && (b[4] == 0x37 || b[4] == 0x39) && b[5] == 0x61 {
            return ("image/gif", "gif")
        }
        if b[0] == 0x52 && b[1] == 0x49 && b[2] == 0x46 && b[3] == 0x46
            && b[8] == 0x57 && b[9] == 0x45 && b[10] == 0x42 && b[11] == 0x50 {
            return ("image/webp", "webp")
        }
        return nil
    }

    /// Performs GET for media caching with up to 2 manual redirects.
    /// Every redirect `Location` is resolved and re-validated through `ToolUrlGuard`
    /// (scheme, host, IP literal, and DNS IP inside `DefaultToolHttpTransport`).
    static func downloadImageWithSafeRedirects(
        initialURL: URL,
        maxBytes: Int,
        transport: ToolHttpTransport
    ) async throws -> (response: ToolHttpResponse, finalURL: URL) {
        var currentURL = initialURL
        for hop in 0...maxMediaRedirectHops {
            var req = URLRequest(url: currentURL)
            req.httpMethod = "GET"
            req.timeoutInterval = 15
            req.setValue("image/webp,image/png,image/jpeg,image/gif,*/*;q=0.5", forHTTPHeaderField: "Accept")
            req.setValue(ToolSearchFetchHelpers.desktopUserAgent, forHTTPHeaderField: "User-Agent")
            let response: ToolHttpResponse
            do {
                response = try await transport.send(req, maxBytes: maxBytes)
            } catch let guardErr as ToolUrlGuardError {
                throw guardErr
            } catch {
                throw MediaCacheError.downloadFailed(error.localizedDescription)
            }
            if [301, 302, 303, 307, 308].contains(response.statusCode) {
                guard hop < maxMediaRedirectHops else {
                    throw MediaCacheError.downloadFailed("too many redirects")
                }
                let rawLoc = (response.headers["location"] ?? "")
                    .trimmingCharacters(in: .whitespacesAndNewlines)
                guard !rawLoc.isEmpty,
                      let resolved = URL(string: rawLoc, relativeTo: currentURL)?.absoluteURL else {
                    throw MediaCacheError.downloadFailed("invalid redirect Location")
                }
                switch ToolUrlGuard.validatePublicHttpURL(resolved.absoluteString) {
                case .success(let safeNext):
                    currentURL = safeNext
                    continue
                case .failure(let guardErr):
                    throw guardErr
                }
            }
            return (response, currentURL)
        }
        throw MediaCacheError.downloadFailed("too many redirects")
    }
}
