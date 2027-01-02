import UIKit
import UserNotifications

enum AppOrientationMode: String, CaseIterable, Identifiable {
    case auto
    case portrait
    case landscape

    var id: String { rawValue }
    var label: String {
        switch self {
        case .auto: return "自动旋转"
        case .portrait: return "锁定竖屏"
        case .landscape: return "锁定横屏"
        }
    }
    var shortLabel: String {
        switch self {
        case .auto: return "自动"
        case .portrait: return "竖屏"
        case .landscape: return "横屏"
        }
    }
    var icon: String {
        switch self {
        case .auto: return "rectangle.portrait.rotate"
        case .portrait: return "rectangle.portrait"
        case .landscape: return "rectangle"
        }
    }
    var mask: UIInterfaceOrientationMask {
        switch self {
        case .auto: return .allButUpsideDown
        case .portrait: return .portrait
        case .landscape: return .landscape
        }
    }
    var next: AppOrientationMode {
        switch self {
        case .auto: return .landscape
        case .landscape: return .portrait
        case .portrait: return .auto
        }
    }
    static var saved: AppOrientationMode {
        AppOrientationMode(rawValue: UserDefaults.standard.string(forKey: "appOrientationMode") ?? "") ?? .auto
    }
}

@MainActor final class CompanionAppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    nonisolated static let openAssistantSessionNotification = Notification.Name("QibanOpenAssistantSession")
    nonisolated static let openCompanionChatNotification = Notification.Name("QibanOpenCompanionChat")
    static var orientation: UIInterfaceOrientationMask = AppOrientationMode.saved.mask
    static var pendingAssistantSessionId: String?
    static var pendingCompanionTarget: CompanionNotificationTarget?

    static func consumePendingAssistantSessionId() -> String? {
        let sid = pendingAssistantSessionId?.trimmingCharacters(in: .whitespacesAndNewlines)
        pendingAssistantSessionId = nil
        return (sid?.isEmpty == false) ? sid : nil
    }

    static func consumePendingCompanionTarget() -> CompanionNotificationTarget? {
        let target = pendingCompanionTarget
        pendingCompanionTarget = nil
        return target
    }

    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
    ) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        return true
    }

    func application(_ application: UIApplication, supportedInterfaceOrientationsFor window: UIWindow?) -> UIInterfaceOrientationMask {
        Self.orientation
    }

    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        completionHandler([.banner, .sound])
    }

    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
        withCompletionHandler completionHandler: @escaping () -> Void
    ) {
        let userInfo = response.notification.request.content.userInfo
        if let route = CompanionReminderSupport.extractNotificationRoute(from: userInfo) {
            Task { @MainActor in
                switch route {
                case let .companion(target):
                    CompanionAppDelegate.pendingAssistantSessionId = nil
                    CompanionAppDelegate.pendingCompanionTarget = target
                    NotificationCenter.default.post(
                        name: CompanionAppDelegate.openCompanionChatNotification,
                        object: nil,
                        userInfo: [
                            "characterId": target.characterId,
                            "sessionId": target.sessionId,
                            "taskId": target.taskId
                        ]
                    )
                case let .office(sid, _):
                    CompanionAppDelegate.pendingCompanionTarget = nil
                    CompanionAppDelegate.pendingAssistantSessionId = sid
                    NotificationCenter.default.post(
                        name: CompanionAppDelegate.openAssistantSessionNotification,
                        object: nil,
                        userInfo: ["sessionId": sid]
                    )
                }
            }
        }
        completionHandler()
    }
}

@MainActor enum GameOrientation {
    private static var inGame = false
    private static var inChatLandscape = false

    static var isGameActive: Bool { inGame }
    static var isChatLandscapeActive: Bool { inChatLandscape }
    static var isForcedLandscape: Bool { inGame || inChatLandscape }

    static func effectiveMask(
        inGame: Bool,
        inChatLandscape: Bool,
        savedMode: AppOrientationMode
    ) -> UIInterfaceOrientationMask {
        (inGame || inChatLandscape) ? .landscape : savedMode.mask
    }

    static func applySaved() {
        let mode = AppOrientationMode.saved
        if !isForcedLandscape {
            applyMask(mode.mask, requestUpdate: mode != .auto)
        }
        let keepAwake = UserDefaults.standard.bool(forKey: "deskPetKeepAwake")
        UIApplication.shared.isIdleTimerDisabled = keepAwake
    }

    static func setUserMode(_ mode: AppOrientationMode) {
        UserDefaults.standard.set(mode.rawValue, forKey: "appOrientationMode")
        guard !isForcedLandscape else { return }
        applyMask(mode.mask, requestUpdate: true)
    }

    static func setKeepAwake(_ enabled: Bool) {
        UserDefaults.standard.set(enabled, forKey: "deskPetKeepAwake")
        UIApplication.shared.isIdleTimerDisabled = enabled
    }

    static func setGame(_ enabled: Bool) {
        inGame = enabled
        applyEffectiveMask()
    }

    static func setChatLandscape(_ enabled: Bool) {
        inChatLandscape = enabled
        applyEffectiveMask()
    }

    private static func applyEffectiveMask() {
        let mask = effectiveMask(
            inGame: inGame,
            inChatLandscape: inChatLandscape,
            savedMode: AppOrientationMode.saved
        )
        applyMask(mask, requestUpdate: true)
    }

    private static func applyMask(_ mask: UIInterfaceOrientationMask, requestUpdate: Bool) {
        CompanionAppDelegate.orientation = mask
        for scene in UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene }) where scene.activationState != .unattached {
            for window in scene.windows {
                window.rootViewController?.setNeedsUpdateOfSupportedInterfaceOrientations()
                window.rootViewController?.presentedViewController?.setNeedsUpdateOfSupportedInterfaceOrientations()
            }
            if requestUpdate {
                scene.requestGeometryUpdate(.iOS(interfaceOrientations: mask))
            }
        }
    }
}
