import Foundation
import SwiftUI
import WebKit

final class CardGameNoRedirect: NSObject, URLSessionTaskDelegate, @unchecked Sendable {
    func urlSession(
        _ session: URLSession,
        task: URLSessionTask,
        willPerformHTTPRedirection response: HTTPURLResponse,
        newRequest request: URLRequest,
        completionHandler: @escaping (URLRequest?) -> Void
    ) {
        completionHandler(nil)
    }
}

struct CardGameSurface: UIViewRepresentable {
    let view: WKWebView

    func makeUIView(context: Context) -> WKWebView {
        view
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}
}

struct CardGamePlaceholderView: View {
    let hasError: Bool
    let onRetry: () -> Void
    let onClose: () -> Void

    var body: some View {
        VStack(spacing: 16) {
            ProgressView("正在摆好原版牌桌…")
            if hasError {
                Button("重新打开", action: onRetry)
            }
            Button("返回陪伴", action: onClose)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

struct CardGameOverlayBar: View {
    @ObservedObject var controller: CardGameController
    let onClose: () -> Void

    var body: some View {
        VStack(spacing: 6) {
            if controller.importingBusy {
                VStack {
                    ProgressView(value: controller.importProgress)
                    Text("正在校验并导入视听资源… \(Int(controller.importProgress * 100))%")
                        .font(.caption)
                }
                .padding(12)
                .background(.ultraThinMaterial)
            }
            if let notice = controller.notice {
                HStack {
                    Text(notice).font(.caption)
                    Button("知道了") {
                        controller.notice = nil
                    }
                }
                .padding(10)
                .background(.ultraThinMaterial)
                .foregroundStyle(.green)
                .accessibilityIdentifier("cardArtImportSuccess")
            }
            if let error = controller.error {
                HStack {
                    Text(error).font(.caption)
                    Button("重新打开") {
                        controller.retry()
                    }
                    Button("关闭提示") {
                        controller.error = nil
                    }
                    Button("返回陪伴", action: onClose)
                }
                .padding(10)
                .background(.ultraThinMaterial)
                .foregroundStyle(.red)
            }
        }
        .padding(.horizontal, 24)
        .padding(.bottom, 12)
    }
}
