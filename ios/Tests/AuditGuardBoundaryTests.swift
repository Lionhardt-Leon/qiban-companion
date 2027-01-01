import Foundation
import XCTest
@testable import QibanCompanion

final class AuditGuardBoundaryTests: XCTestCase {
    func testLoopbackHostGuardHandlesIPv6AndPorts() {
        let blocked = [
            "[::1]:8080",
            "[::1]",
            "::1",
            "[::ffff:127.0.0.1]:49157",
            "[fe80::1%25en0]:8080",
            "127.0.0.1:49157",
            "localhost:8080",
            "[::1]:abc",
            "[::1]:0",
            "[::1"
        ]
        for host in blocked {
            XCTAssertTrue(LoopbackHostGuard.isBlocked(host), "Expected blocked host: \(host)")
        }

        let allowed = [
            "192.168.1.5:11434",
            "[fd12:3456::1]:11434",
            "10.0.0.8",
            "api.deepseek.com:443",
            "[2001:4860:4860::8888]:443"
        ]
        for host in allowed {
            XCTAssertFalse(LoopbackHostGuard.isBlocked(host), "Expected allowed host: \(host)")
        }
    }

    func testChatModuleServerHttpGuardHostAndContentLengthValidation() {
        XCTAssertTrue(ChatModuleServerHttpGuard.isValidLoopbackHost(
            lines: ["GET /favicon.ico HTTP/1.1", "Host: 127.0.0.1:49157"],
            expectedPort: 49157
        ))
        XCTAssertFalse(ChatModuleServerHttpGuard.isValidLoopbackHost(
            lines: ["GET /favicon.ico HTTP/1.1", "Host: 127.0.0.1:49158"],
            expectedPort: 49157
        ))
        XCTAssertFalse(ChatModuleServerHttpGuard.isValidLoopbackHost(
            lines: ["GET /favicon.ico HTTP/1.1", "Host: [::1]:49157"],
            expectedPort: 49157
        ))
        XCTAssertFalse(ChatModuleServerHttpGuard.isValidLoopbackHost(
            lines: ["GET /favicon.ico HTTP/1.1", "Host: localhost:49157"],
            expectedPort: 49157
        ))
        XCTAssertFalse(ChatModuleServerHttpGuard.isValidLoopbackHost(
            lines: ["GET /favicon.ico HTTP/1.1"],
            expectedPort: 49157
        ))
        XCTAssertFalse(ChatModuleServerHttpGuard.isValidLoopbackHost(
            lines: ["GET /favicon.ico HTTP/1.1", "Host: 127.0.0.1:49157", "Host: 127.0.0.1:49157"],
            expectedPort: 49157
        ))
        XCTAssertFalse(ChatModuleServerHttpGuard.isValidLoopbackHost(
            lines: ["GET /favicon.ico HTTP/1.1", "Host: 127.0.0.1:49157", "Host: evil.com"],
            expectedPort: 49157
        ))

        if case .success(let zero) = ChatModuleServerHttpGuard.parseAndValidateContentLength(
            headText: "GET /a HTTP/1.1\r\nHost: 127.0.0.1:49157"
        ) {
            XCTAssertEqual(zero, 0)
        } else {
            XCTFail("Expected missing Content-Length to parse as 0")
        }

        if case .success(let value) = ChatModuleServerHttpGuard.parseAndValidateContentLength(
            headText: "POST /a HTTP/1.1\r\nHost: 127.0.0.1:49157\r\nContent-Length: 42"
        ) {
            XCTAssertEqual(value, 42)
        } else {
            XCTFail("Expected valid Content-Length 42")
        }

        let invalidHeads = [
            "POST /a HTTP/1.1\r\nTransfer-Encoding: chunked",
            "POST /a HTTP/1.1\r\nContent-Length: 10\r\nContent-Length: 10",
            "POST /a HTTP/1.1\r\nContent-Length: -5",
            "POST /a HTTP/1.1\r\nContent-Length: 12abc"
        ]
        for head in invalidHeads {
            if case .success = ChatModuleServerHttpGuard.parseAndValidateContentLength(headText: head) {
                XCTFail("Expected header rejection for: \(head)")
            }
        }

        for denied in ["html", "SVG", "mjs", "js"] {
            XCTAssertFalse(ChatModuleServerHttpGuard.isPresentationExtensionAllowed(denied))
        }
        for allowed in ["png", "json"] {
            XCTAssertTrue(ChatModuleServerHttpGuard.isPresentationExtensionAllowed(allowed))
        }
    }

    func testChatModuleServerFavicon204AndTokenGatedMediaCache() async throws {
        let siteDir = FileManager.default.temporaryDirectory
            .appendingPathComponent("audit-guard-srv-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: siteDir, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: siteDir) }
        try Data("<html>ok</html>".utf8).write(to: siteDir.appendingPathComponent("index.html"))

        let pngBytes = Data([0x89, 0x50, 0x4E, 0x47])
        let server = ChatModuleServer(
            root: siteDir,
            port: 0,
            asyncGetHandler: { relative, query in
                guard relative == "api/tools/media-cache", query == "id=img_ok" else {
                    return nil
                }
                return ("200 OK", "image/png", pngBytes)
            }
        )
        defer { server.stop() }
        try await server.start(useEphemeralPort: true)
        let base = "http://127.0.0.1:\(server.activePort)"

        let (favData, favResp) = try await URLSession.shared.data(from: URL(string: "\(base)/favicon.ico")!)
        XCTAssertEqual((favResp as? HTTPURLResponse)?.statusCode, 204)
        XCTAssertTrue(favData.isEmpty)

        let (_, unauthResp) = try await URLSession.shared.data(
            from: URL(string: "\(base)/api/tools/media-cache?id=img_ok")!
        )
        XCTAssertEqual((unauthResp as? HTTPURLResponse)?.statusCode, 404)

        let (tokenData, tokenResp) = try await URLSession.shared.data(
            from: URL(string: "\(base)/\(server.token)/api/tools/media-cache?id=img_ok")!
        )
        XCTAssertEqual((tokenResp as? HTTPURLResponse)?.statusCode, 200)
        XCTAssertEqual(tokenData, pngBytes)

        let (subData, subResp) = try await URLSession.shared.data(
            from: URL(string: "\(base)/\(server.token)/chat-shell/api/tools/media-cache?id=img_ok")!
        )
        XCTAssertEqual((subResp as? HTTPURLResponse)?.statusCode, 200)
        XCTAssertEqual(subData, pngBytes)
    }

    func testLanTransferServerRejectsForgedHostWithoutOrigin() {
        XCTAssertFalse(LanTransferServer.isAllowedRequest(
            origin: nil,
            host: "evil.com:49188",
            activePort: 49188,
            activeIPs: ["192.168.1.5"]
        ))
        XCTAssertTrue(LanTransferServer.isAllowedRequest(
            origin: nil,
            host: "192.168.1.5:49188",
            activePort: 49188,
            activeIPs: ["192.168.1.5"]
        ))
        XCTAssertTrue(LanTransferServer.isAllowedRequest(
            origin: nil,
            host: "127.0.0.1:49188",
            activePort: 49188,
            activeIPs: ["192.168.1.5"]
        ))
        XCTAssertFalse(LanTransferServer.isAllowedRequest(
            origin: "http://evil.com",
            host: "192.168.1.5:49188",
            activePort: 49188,
            activeIPs: ["192.168.1.5"]
        ))
        XCTAssertTrue(LanTransferServer.isAllowedRequest(
            origin: "http://192.168.1.5:49188",
            host: "192.168.1.5:49188",
            activePort: 49188,
            activeIPs: ["192.168.1.5"]
        ))
    }
}
