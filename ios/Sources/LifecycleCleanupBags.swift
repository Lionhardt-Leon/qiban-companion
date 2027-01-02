import Foundation

/// Swift 6 strict-concurrency-safe cleanup bags for `@MainActor` classes whose `deinit`
/// must release observers, cancellable tasks, or main-thread timers without touching actor-isolated state.
final class NotificationObserverBag: @unchecked Sendable {
    private let lock = NSLock()
    private let notificationCenter: NotificationCenter
    private var tokens: [NSObjectProtocol] = []

    init(notificationCenter: NotificationCenter = .default) {
        self.notificationCenter = notificationCenter
    }

    func add(_ observer: NSObjectProtocol) {
        lock.lock()
        tokens.append(observer)
        lock.unlock()
    }

    func removeAll() {
        lock.lock()
        let old = tokens
        tokens.removeAll()
        lock.unlock()
        for obs in old {
            notificationCenter.removeObserver(obs)
        }
    }

    deinit {
        removeAll()
    }
}

final class TaskCancelBag: @unchecked Sendable {
    private let lock = NSLock()
    private var slots: [String: @Sendable () -> Void] = [:]

    func set(_ key: String, cancel: (@Sendable () -> Void)?) {
        lock.lock()
        if let cancel {
            slots[key] = cancel
        } else {
            slots.removeValue(forKey: key)
        }
        lock.unlock()
    }

    func cancelAll() {
        lock.lock()
        let actions = Array(slots.values)
        slots.removeAll()
        lock.unlock()
        for action in actions {
            action()
        }
    }

    deinit {
        cancelAll()
    }
}

final class MainThreadTimerBag: @unchecked Sendable {
    private let lock = NSLock()
    private var timer: Timer?

    func replace(_ next: Timer?) {
        lock.lock()
        let old = timer
        timer = next
        lock.unlock()
        guard let old else { return }
        if Thread.isMainThread {
            old.invalidate()
        } else {
            DispatchQueue.main.async { old.invalidate() }
        }
    }

    func invalidate() {
        replace(nil)
    }

    deinit {
        invalidate()
    }
}

final class URLSessionInvalidationBag: @unchecked Sendable {
    private let lock = NSLock()
    private var session: URLSession?

    func current() -> URLSession? {
        lock.lock()
        defer { lock.unlock() }
        return session
    }

    func replace(_ next: URLSession?) {
        lock.lock()
        let old = session
        session = next
        lock.unlock()
        if let old, old !== next {
            old.invalidateAndCancel()
        }
    }

    func invalidateAndCancel() {
        replace(nil)
    }

    deinit {
        invalidateAndCancel()
    }
}
