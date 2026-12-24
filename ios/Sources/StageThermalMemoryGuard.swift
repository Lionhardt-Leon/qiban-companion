import Combine
import Foundation
import UIKit

enum StageThermalLevel: String, Equatable, CaseIterable, Sendable {
    case nominal
    case fair
    case serious
    case critical

    init(processState: ProcessInfo.ThermalState) {
        switch processState {
        case .nominal: self = .nominal
        case .fair: self = .fair
        case .serious: self = .serious
        case .critical: self = .critical
        @unknown default: self = .fair
        }
    }

    static var current: StageThermalLevel {
        StageThermalLevel(processState: ProcessInfo.processInfo.thermalState)
    }
}

enum StageMemoryCleanupReason: String, Equatable, Sendable {
    case criticalThermal
    case seriousLowMemory
    case memoryWarning
    case manualRelease
}

struct StageThermalBudgetDecision: Equatable, Sendable {
    let rawThermal: StageThermalLevel
    let effectiveThermal: StageThermalLevel
    let effectiveWebMode: String
    let effectiveLowPower: Bool
    let stage2dMaxFPS: Int
    let sceneKitFPS: Int
    let shouldClearArchiveCache: Bool
    let shouldTeardownInactiveStage: Bool
    let isLowMemoryDevice: Bool
}

/// Pure 4-level thermal + low-RAM (<= 6 GiB) downgrade policy shared across 3D, 2D, and SceneKit stages.
enum StageThermalPolicy {
    static let sixGiBBytes: UInt64 = 6 * 1024 * 1024 * 1024

    static func isLowMemoryDevice(physicalMemory: UInt64 = ProcessInfo.processInfo.physicalMemory) -> Bool {
        physicalMemory <= sixGiBBytes
    }

    static func evaluate(
        thermal: StageThermalLevel,
        lowPowerMode: Bool,
        preferredMode: PerformanceMode,
        physicalMemory: UInt64 = ProcessInfo.processInfo.physicalMemory
    ) -> StageThermalBudgetDecision {
        let lowRam = isLowMemoryDevice(physicalMemory: physicalMemory)
        switch thermal {
        case .nominal:
            let sceneFPS = AppleHardwareBudget.frameRate(thermal: "nominal", lowPower: lowPowerMode, mode: preferredMode)
            return StageThermalBudgetDecision(
                rawThermal: .nominal,
                effectiveThermal: .nominal,
                effectiveWebMode: preferredMode.webMode,
                effectiveLowPower: lowPowerMode,
                stage2dMaxFPS: lowPowerMode ? 20 : 30,
                sceneKitFPS: sceneFPS,
                shouldClearArchiveCache: false,
                shouldTeardownInactiveStage: false,
                isLowMemoryDevice: lowRam
            )

        case .fair:
            if lowRam {
                // <= 6 GiB devices step down one tier earlier at .fair: cap 3D to 30fps, 1.6M pixels, MSAA=0.
                return StageThermalBudgetDecision(
                    rawThermal: .fair,
                    effectiveThermal: .serious,
                    effectiveWebMode: preferredMode == .powersave ? "battery" : "adaptive",
                    effectiveLowPower: lowPowerMode,
                    stage2dMaxFPS: 20,
                    sceneKitFPS: 30,
                    shouldClearArchiveCache: false,
                    shouldTeardownInactiveStage: false,
                    isLowMemoryDevice: true
                )
            }
            let sceneFPS = AppleHardwareBudget.frameRate(thermal: "fair", lowPower: lowPowerMode, mode: preferredMode)
            return StageThermalBudgetDecision(
                rawThermal: .fair,
                effectiveThermal: .fair,
                effectiveWebMode: preferredMode.webMode,
                effectiveLowPower: lowPowerMode,
                stage2dMaxFPS: lowPowerMode ? 20 : 30,
                sceneKitFPS: sceneFPS,
                shouldClearArchiveCache: false,
                shouldTeardownInactiveStage: false,
                isLowMemoryDevice: false
            )

        case .serious:
            if lowRam {
                // <= 6 GiB devices disable HDR PostFX (battery mode) and drop redundant 3D ZIP caches at .serious.
                return StageThermalBudgetDecision(
                    rawThermal: .serious,
                    effectiveThermal: .serious,
                    effectiveWebMode: "battery",
                    effectiveLowPower: true,
                    stage2dMaxFPS: 15,
                    sceneKitFPS: 20,
                    shouldClearArchiveCache: true,
                    shouldTeardownInactiveStage: false,
                    isLowMemoryDevice: true
                )
            }
            return StageThermalBudgetDecision(
                rawThermal: .serious,
                effectiveThermal: .serious,
                effectiveWebMode: preferredMode == .powersave ? "battery" : "adaptive",
                effectiveLowPower: lowPowerMode,
                stage2dMaxFPS: 20,
                sceneKitFPS: 30,
                shouldClearArchiveCache: false,
                shouldTeardownInactiveStage: false,
                isLowMemoryDevice: false
            )

        case .critical:
            return StageThermalBudgetDecision(
                rawThermal: .critical,
                effectiveThermal: .critical,
                effectiveWebMode: "battery",
                effectiveLowPower: true,
                stage2dMaxFPS: 15,
                sceneKitFPS: 20,
                shouldClearArchiveCache: true,
                shouldTeardownInactiveStage: true,
                isLowMemoryDevice: lowRam
            )
        }
    }

    static func currentDecision(
        preferredMode: PerformanceMode = AppleHardwareBudget.currentMode
    ) -> StageThermalBudgetDecision {
        evaluate(
            thermal: StageThermalLevel.current,
            lowPowerMode: ProcessInfo.processInfo.isLowPowerModeEnabled,
            preferredMode: preferredMode
        )
    }
}

private final class StageThermalObserverBag: @unchecked Sendable {
    private let center: NotificationCenter
    private let lock = NSLock()
    private var observers: [NSObjectProtocol] = []

    init(center: NotificationCenter) {
        self.center = center
    }

    func add(_ token: NSObjectProtocol) {
        lock.lock()
        observers.append(token)
        lock.unlock()
    }

    deinit {
        lock.lock()
        let current = observers
        observers.removeAll()
        lock.unlock()
        for token in current {
            center.removeObserver(token)
        }
    }
}

/// Self-subscribing thermal and memory guard for active 3D/2D/SceneKit stages.
/// Keeps SwiftUI views thin by owning all system thermal, low-power, and memory warning observers.
@MainActor
final class StageThermalMemoryGuard: ObservableObject {
    private let bag: StageThermalObserverBag
    private let physicalMemory: UInt64
    private let thermalProvider: @MainActor () -> StageThermalLevel
    private let lowPowerProvider: @MainActor () -> Bool
    private let modeProvider: @MainActor () -> PerformanceMode

    private weak var snowbreak: SnowbreakStage?
    private weak var portrait: PortraitStage?
    private weak var nativeStage: CompanionStage?
    private var activeEngine: String = "native"

    @Published private(set) var lastDecision: StageThermalBudgetDecision?
    var onDecisionApplied: (@MainActor (StageThermalBudgetDecision, Bool) -> Void)?
    var onCleanupTriggered: (@MainActor (StageMemoryCleanupReason, String) -> Void)?

    init(
        notificationCenter: NotificationCenter = .default,
        physicalMemory: UInt64 = ProcessInfo.processInfo.physicalMemory,
        thermalProvider: @MainActor @escaping () -> StageThermalLevel = { StageThermalLevel.current },
        lowPowerProvider: @MainActor @escaping () -> Bool = { ProcessInfo.processInfo.isLowPowerModeEnabled },
        modeProvider: @MainActor @escaping () -> PerformanceMode = { AppleHardwareBudget.currentMode }
    ) {
        self.bag = StageThermalObserverBag(center: notificationCenter)
        self.physicalMemory = physicalMemory
        self.thermalProvider = thermalProvider
        self.lowPowerProvider = lowPowerProvider
        self.modeProvider = modeProvider
        registerObservers(on: notificationCenter)
    }

    func attach(
        snowbreak: SnowbreakStage?,
        portrait: PortraitStage?,
        nativeStage: CompanionStage?,
        activeEngine: String
    ) {
        self.snowbreak = snowbreak
        self.portrait = portrait
        self.nativeStage = nativeStage
        self.activeEngine = activeEngine
        applyCurrentPolicy(reloadOnTierChange: false)
    }

    @discardableResult
    func applyCurrentPolicy(
        reloadOnTierChange: Bool = false,
        allowCleanup: Bool = true
    ) -> StageThermalBudgetDecision {
        let decision = StageThermalPolicy.evaluate(
            thermal: thermalProvider(),
            lowPowerMode: lowPowerProvider(),
            preferredMode: modeProvider(),
            physicalMemory: physicalMemory
        )
        lastDecision = decision
        snowbreak?.applyHardwareBudget(decision: decision, reloadOnTierChange: reloadOnTierChange)
        portrait?.applyThermalBudget(thermal: decision.effectiveThermal.rawValue, maxFPS: decision.stage2dMaxFPS)
        nativeStage?.applyHardwareBudget(fps: decision.sceneKitFPS)
        onDecisionApplied?(decision, reloadOnTierChange)

        if allowCleanup {
            if decision.shouldTeardownInactiveStage {
                performCleanup(reason: .criticalThermal, teardownInactive: true, clearArchiveCache: true)
            } else if decision.shouldClearArchiveCache {
                performCleanup(reason: .seriousLowMemory, teardownInactive: false, clearArchiveCache: true)
            }
        }
        return decision
    }

    func handleMemoryWarning() {
        URLCache.shared.removeAllCachedResponses()
        performCleanup(reason: .memoryWarning, teardownInactive: true, clearArchiveCache: true)
        if activeEngine == "snowbreak" {
            snowbreak?.releaseMemory(reload: false)
        }
        _ = applyCurrentPolicy(reloadOnTierChange: false, allowCleanup: false)
    }

    func handleManualRelease() {
        performCleanup(reason: .manualRelease, teardownInactive: true, clearArchiveCache: true)
    }

    private func performCleanup(
        reason: StageMemoryCleanupReason,
        teardownInactive: Bool,
        clearArchiveCache: Bool
    ) {
        if clearArchiveCache {
            snowbreak?.clearArchiveCache()
        }
        if teardownInactive {
            if activeEngine != "portrait" {
                portrait?.teardown()
            }
            if activeEngine != "native" {
                nativeStage?.stop()
            }
            if activeEngine != "snowbreak" {
                snowbreak?.clearArchiveCache()
                if snowbreak?.isMounted == true {
                    snowbreak?.pause()
                }
            }
        }
        onCleanupTriggered?(reason, activeEngine)
    }

    private func observe(
        _ center: NotificationCenter,
        name: Notification.Name,
        action: @escaping @MainActor (StageThermalMemoryGuard, Bool) -> Void
    ) {
        bag.add(center.addObserver(forName: name, object: nil, queue: .main) { [weak self] note in
            let reload = (note.userInfo?["reloadOnTierChange"] as? Bool) ?? false
            Task { @MainActor [weak self] in
                guard let self else { return }
                action(self, reload)
            }
        })
    }

    private func registerObservers(on center: NotificationCenter) {
        observe(center, name: ProcessInfo.thermalStateDidChangeNotification) { guardObj, _ in
            _ = guardObj.applyCurrentPolicy(reloadOnTierChange: false)
        }
        observe(center, name: Notification.Name.NSProcessInfoPowerStateDidChange) { guardObj, _ in
            _ = guardObj.applyCurrentPolicy(reloadOnTierChange: false)
        }
        observe(center, name: AppleHardwareBudget.modeChangedNotification) { guardObj, reload in
            _ = guardObj.applyCurrentPolicy(reloadOnTierChange: reload)
        }
        observe(center, name: UIApplication.didReceiveMemoryWarningNotification) { guardObj, _ in
            guardObj.handleMemoryWarning()
        }
        observe(center, name: AppleHardwareBudget.releaseMemoryNotification) { guardObj, _ in
            guardObj.handleManualRelease()
        }
    }
}
