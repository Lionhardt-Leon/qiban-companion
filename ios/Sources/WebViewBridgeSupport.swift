import Combine
import Foundation
import UIKit
import WebKit

/// Weak proxy breaking the strong retain cycle between WKUserContentController and WKScriptMessageHandler.
@MainActor
final class WeakScriptMessageProxy: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?

    init(_ target: WKScriptMessageHandler) {
        self.target = target
        super.init()
    }

    func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage
    ) {
        target?.userContentController(userContentController, didReceive: message)
    }
}

/// Weak proxy breaking the strong retain cycle for WKScriptMessageHandlerWithReply.
/// Guarantees WebKit's replyHandler is always invoked even after target deallocation.
@MainActor
final class WeakScriptMessageReplyProxy: NSObject, WKScriptMessageHandlerWithReply {
    weak var target: WKScriptMessageHandlerWithReply?

    init(_ target: WKScriptMessageHandlerWithReply) {
        self.target = target
        super.init()
    }

    func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage,
        replyHandler: @escaping (Any?, String?) -> Void
    ) {
        guard let target else {
            replyHandler(nil, "页面已关闭。")
            return
        }
        target.userContentController(userContentController, didReceive: message, replyHandler: replyHandler)
    }
}

@MainActor
private final class OneShotContinuationGate {
    private var continuation: CheckedContinuation<Void, Never>?
    private var timeoutTask: Task<Void, Never>?

    init(_ continuation: CheckedContinuation<Void, Never>) {
        self.continuation = continuation
    }

    func attachTimeout(_ task: Task<Void, Never>) {
        guard continuation != nil else {
            task.cancel()
            return
        }
        timeoutTask = task
    }

    func resolve() {
        timeoutTask?.cancel()
        timeoutTask = nil
        guard let pending = continuation else { return }
        continuation = nil
        pending.resume()
    }
}

/// Hard wall-clock timeout wrapper for WebKit JS bridge calls whose underlying Objective-C
/// completion handlers do not respond to Swift Task cancellation.
enum WebViewAsyncTimeout {
    @MainActor
    static func run(
        seconds: TimeInterval,
        operation: @escaping @MainActor () async -> Void
    ) async {
        let clamped = max(0.05, seconds)
        await withCheckedContinuation { (continuation: CheckedContinuation<Void, Never>) in
            let gate = OneShotContinuationGate(continuation)
            let delayNs = UInt64(clamped * 1_000_000_000)
            let timeoutTask = Task { @MainActor in
                try? await Task.sleep(nanoseconds: delayNs)
                gate.resolve()
            }
            gate.attachTimeout(timeoutTask)
            Task { @MainActor in
                await operation()
                gate.resolve()
            }
        }
    }
}

/// Shared JS visibility and bounded flush bridge helpers for hot-keepalive chat WKWebView.
@MainActor
enum WebViewSurfaceBridge {
    static func setChatVisible(_ webView: WKWebView?, visible: Bool) {
        let flag = visible ? "true" : "false"
        webView?.evaluateJavaScript(
            "window.QibanNative?.setChatVisible?.(\(flag));",
            completionHandler: nil
        )
    }

    static func suspendChatSurface(_ webView: WKWebView?) {
        webView?.evaluateJavaScript(
            "window.QibanNative?.suspendSurface ? window.QibanNative.suspendSurface() : window.QibanNative?.setChatVisible?.(false);",
            completionHandler: nil
        )
    }

    static func resumeChatSurface(_ webView: WKWebView?) {
        webView?.evaluateJavaScript(
            "window.QibanNative?.resumeSurface ? window.QibanNative.resumeSurface() : window.QibanNative?.setChatVisible?.(true);",
            completionHandler: nil
        )
    }

    static func hideAndFlushChat(_ webView: WKWebView?) async {
        guard let webView else { return }
        _ = try? await webView.callAsyncJavaScript(
            "window.QibanNative?.setChatVisible?.(false); if(window.QibanNative?.flush) await window.QibanNative.flush();",
            arguments: [:],
            in: nil,
            contentWorld: .page
        )
    }

    static func flushChatWithTimeout(_ webView: WKWebView?, seconds: TimeInterval) async {
        guard let webView else { return }
        await WebViewAsyncTimeout.run(seconds: seconds) {
            await hideAndFlushChat(webView)
        }
    }
}

/// Thread-safe one-shot token tracking a UIBackgroundTaskIdentifier across actors.
private final class BackgroundFlushTaskToken: @unchecked Sendable {
    private let lock = NSLock()
    private var taskId: UIBackgroundTaskIdentifier = .invalid

    func set(_ id: UIBackgroundTaskIdentifier) {
        lock.lock()
        taskId = id
        lock.unlock()
    }

    func take() -> UIBackgroundTaskIdentifier {
        lock.lock()
        let id = taskId
        taskId = .invalid
        lock.unlock()
        return id
    }
}

private func runSyncOnMainActor(_ body: @MainActor () -> Void) {
    if Thread.isMainThread {
        MainActor.assumeIsolated(body)
    } else {
        DispatchQueue.main.sync {
            MainActor.assumeIsolated(body)
        }
    }
}

/// Encapsulates hot-keepalive visibility syncing, suspend/resume hooks, and WebContent crash recovery
/// for ChatModuleController so the controller remains lean and free of duplicate lifecycle state.
@MainActor
final class ChatWebLifecycleCoordinator {
    private let recovery = WebContentRecoveryController()
    private(set) var surfaceVisible = true
    private(set) var suspended = false
    private(set) var contentProcessTerminated = false

    private var ensureServerHandler: (@MainActor () async -> Bool)?
    private var reloadHandler: (@MainActor () async -> Void)?
    private var statusHandler: (@MainActor (String) -> Void)?
    private var errorHandler: (@MainActor (String?) -> Void)?
    private var backupRestoreCancellable: AnyCancellable?
    private var backgroundCancellable: AnyCancellable?
    private weak var trackedWebView: WKWebView?
    private var pendingReloadAfterRestore = false
    private var deferredHideTask: Task<Void, Never>?

    var isForegroundVisible: Bool {
        surfaceVisible && !suspended
    }

    var recoveryState: WebContentRecoveryState {
        recovery.state
    }

    func bind(
        ensureServer: @escaping @MainActor () async -> Bool,
        onReload: @escaping @MainActor () async -> Void,
        onStatus: @escaping @MainActor (String) -> Void,
        onError: @escaping @MainActor (String?) -> Void
    ) {
        ensureServerHandler = ensureServer
        reloadHandler = onReload
        statusHandler = onStatus
        errorHandler = onError
        backupRestoreCancellable = NotificationCenter.default
            .publisher(for: QibanBackupPolicy.didRestoreNotification)
            .receive(on: RunLoop.main)
            .sink { [weak self] _ in
                Task { @MainActor [weak self] in self?.handleBackupRestored() }
            }
        backgroundCancellable = NotificationCenter.default
            .publisher(for: UIApplication.didEnterBackgroundNotification)
            .sink { [weak self] _ in
                runSyncOnMainActor {
                    self?.flushImmediatelyOnEnterBackground()
                }
            }
    }

    func markPageReady(webView: WKWebView?) {
        trackedWebView = webView
        contentProcessTerminated = false
        recovery.markReady()
        if !surfaceVisible || suspended {
            WebViewSurfaceBridge.setChatVisible(webView, visible: false)
        }
    }

    func resetForDispose() {
        deferredHideTask?.cancel()
        deferredHideTask = nil
        trackedWebView = nil
        recovery.reset()
        surfaceVisible = true
        suspended = false
        contentProcessTerminated = false
        pendingReloadAfterRestore = false
    }

    func beginManualReload() {
        recovery.reset()
    }

    func markReloadDispatched() {
        contentProcessTerminated = false
    }

    func prepareBackgroundHide(webView: WKWebView?) {
        trackedWebView = webView ?? trackedWebView
        guard surfaceVisible else { return }
        surfaceVisible = false
        recovery.markHidden()
        deferredHideTask?.cancel()
        deferredHideTask = Task { @MainActor [weak self, weak webView] in
            // Defer keyboard resign & JS persistence flush until the 0.16s GPU fade-out completes
            // so exiting Chat back to Home has zero main-thread layout thrash or mid-transition hang.
            try? await Task.sleep(nanoseconds: 180_000_000)
            guard let self, !Task.isCancelled, !self.surfaceVisible else { return }
            UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
            webView?.endEditing(true)
            if let view = webView, !self.contentProcessTerminated {
                await WebViewSurfaceBridge.hideAndFlushChat(view)
            }
        }
    }

    func prepareForegroundShow(
        webView: WKWebView?,
        onVisibleSync: @escaping @MainActor () async -> Void
    ) {
        trackedWebView = webView ?? trackedWebView
        deferredHideTask?.cancel()
        deferredHideTask = nil
        surfaceVisible = true
        if pendingReloadAfterRestore {
            pendingReloadAfterRestore = false
            recovery.reset()
            Task { @MainActor [weak self] in
                await self?.reloadHandler?()
            }
            return
        }
        if recovery.needsReloadOnForeground {
            triggerRecovery(terminated: false)
            return
        }
        guard !contentProcessTerminated else { return }
        Task { [weak self, weak webView] in
            if let ensureServer = self?.ensureServerHandler {
                _ = await ensureServer()
            }
            guard let self, self.isForegroundVisible, !self.contentProcessTerminated else { return }
            WebViewSurfaceBridge.setChatVisible(webView, visible: true)
            await onVisibleSync()
        }
    }

    func setSuspended(
        _ value: Bool,
        webView: WKWebView?,
        onSuspendWork: @MainActor () -> Void
    ) {
        trackedWebView = webView ?? trackedWebView
        let changed = suspended != value
        suspended = value
        if value {
            recovery.markHidden()
            onSuspendWork()
            if !contentProcessTerminated {
                WebViewSurfaceBridge.suspendChatSurface(webView)
            }
            return
        }
        if surfaceVisible, pendingReloadAfterRestore {
            pendingReloadAfterRestore = false
            recovery.reset()
            Task { @MainActor [weak self] in
                await self?.reloadHandler?()
            }
            return
        }
        if surfaceVisible, recovery.needsReloadOnForeground {
            triggerRecovery(terminated: false)
            return
        }
        Task { [weak self, weak webView] in
            if let ensureServer = self?.ensureServerHandler {
                _ = await ensureServer()
            }
            guard let self, self.isForegroundVisible, changed, !self.contentProcessTerminated else { return }
            WebViewSurfaceBridge.resumeChatSurface(webView)
        }
    }

    func handleProcessTerminated() {
        contentProcessTerminated = true
        triggerRecovery(terminated: true)
    }

    private func handleBackupRestored() {
        guard reloadHandler != nil else { return }
        if suspended || !surfaceVisible {
            pendingReloadAfterRestore = true
            return
        }
        pendingReloadAfterRestore = false
        recovery.reset()
        Task { @MainActor [weak self] in
            await self?.reloadHandler?()
        }
    }

    func flushImmediatelyOnEnterBackground(webView: WKWebView? = nil) {
        deferredHideTask?.cancel()
        deferredHideTask = nil
        guard let view = webView ?? trackedWebView, !contentProcessTerminated else { return }
        let token = BackgroundFlushTaskToken()
        let newBgID = UIApplication.shared.beginBackgroundTask(withName: "qiban.chat.flush") {
            let id = token.take()
            if id != .invalid {
                UIApplication.shared.endBackgroundTask(id)
            }
        }
        token.set(newBgID)
        Task { @MainActor in
            await WebViewSurfaceBridge.flushChatWithTimeout(view, seconds: 2.5)
            let id = token.take()
            if id != .invalid {
                UIApplication.shared.endBackgroundTask(id)
            }
        }
    }

    private func triggerRecovery(terminated: Bool) {
        let action = recovery.recover(
            terminated: terminated,
            isForegroundVisible: isForegroundVisible,
            onReload: { [weak self] _, _ in
                guard let self, self.isForegroundVisible else { return }
                await self.reloadHandler?()
            },
            onExhausted: { [weak self] _ in
                self?.statusHandler?("")
                self?.errorHandler?("通讯页面连续被系统回收，请关闭高内存应用后点重新打开；已写入资料仍保存在本机。")
            }
        )
        if case .reloadAfter = action {
            errorHandler?(nil)
            statusHandler?("通讯页面正在自动恢复…")
        }
    }
}
