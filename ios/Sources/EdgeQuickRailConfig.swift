import Foundation
import SwiftUI

/// All available Edge Quick Rail entries across Home.
/// Canonical default order places "办公" immediately below "通讯".
enum EdgeQuickRailSlot: String, CaseIterable, Identifiable, Codable, Sendable {
    case chat, office, partner, stage, ar, table, settings

    static let defaultOrder: [EdgeQuickRailSlot] = [
        .chat, .office, .partner, .stage, .ar, .table, .settings
    ]
    static let coreSlots: Set<EdgeQuickRailSlot> = [.chat, .office, .settings]

    var id: String { rawValue }
    var isCoreEntry: Bool { Self.coreSlots.contains(self) }
    var accessibilityID: String { "railSlot_\(rawValue)" }

    var title: String {
        switch self {
        case .chat: return "通讯"
        case .office: return "办公"
        case .partner: return "伙伴"
        case .stage: return "舞台"
        case .ar: return "AR"
        case .table: return "牌桌"
        case .settings: return "设置"
        }
    }

    var icon: String {
        switch self {
        case .chat: return "bubble.left.and.bubble.right.fill"
        case .office: return "briefcase.fill"
        case .partner: return "person.crop.circle.fill"
        case .stage: return "figure.dance"
        case .ar: return "arkit"
        case .table: return "suit.spade.fill"
        case .settings: return "gearshape.fill"
        }
    }
}

/// Versioned, upgrade-safe snapshot of Edge Quick Rail visibility and ordering.
struct EdgeQuickRailLayoutSnapshot: Equatable, Codable, Sendable {
    static let currentVersion = 1

    let version: Int
    let knownSlots: [EdgeQuickRailSlot]
    let order: [EdgeQuickRailSlot]
    let hidden: [EdgeQuickRailSlot]

    var visibleSlots: [EdgeQuickRailSlot] {
        let hiddenSet = Set(hidden)
        let active = order.filter { !hiddenSet.contains($0) }
        return active.isEmpty ? [.chat] : active
    }

    static var defaultSnapshot: EdgeQuickRailLayoutSnapshot {
        EdgeQuickRailLayoutSnapshot(
            version: currentVersion,
            knownSlots: EdgeQuickRailSlot.defaultOrder,
            order: EdgeQuickRailSlot.defaultOrder,
            hidden: []
        )
    }

    func isVisible(_ slot: EdgeQuickRailSlot) -> Bool {
        !hidden.contains(slot)
    }

    /// Anti-lockout guardrail: always retain at least 1 core entry visible.
    func canHide(_ slot: EdgeQuickRailSlot) -> Bool {
        guard isVisible(slot) else { return true }
        let currentVisible = visibleSlots
        guard currentVisible.count > 1 else { return false }
        return slot.isCoreEntry ? currentVisible.filter(\.isCoreEntry).count > 1 : true
    }

    static func normalize(
        rawOrder: [String],
        rawHidden: [String],
        rawKnown: [String]?
    ) -> EdgeQuickRailLayoutSnapshot {
        var order: [EdgeQuickRailSlot] = []
        var seen = Set<EdgeQuickRailSlot>()
        for raw in rawOrder {
            if let slot = EdgeQuickRailSlot(rawValue: raw), seen.insert(slot).inserted {
                order.append(slot)
            }
        }
        let knownSet: Set<EdgeQuickRailSlot> = (rawKnown?.isEmpty == false)
            ? Set(rawKnown!.compactMap(EdgeQuickRailSlot.init(rawValue:)))
            : Set(order)

        if !seen.contains(.office) {
            let insertIndex = order.firstIndex(of: .chat).map { $0 + 1 } ?? 0
            order.insert(.office, at: insertIndex)
            seen.insert(.office)
        }
        for slot in EdgeQuickRailSlot.defaultOrder where seen.insert(slot).inserted {
            order.append(slot)
        }

        var hiddenSet = Set(rawHidden.compactMap(EdgeQuickRailSlot.init(rawValue:)))
        let originalOrderSet = Set(rawOrder)
        for slot in EdgeQuickRailSlot.defaultOrder where !knownSet.contains(slot) && !originalOrderSet.contains(slot.rawValue) {
            hiddenSet.remove(slot)
        }

        if order.allSatisfy({ hiddenSet.contains($0) || !$0.isCoreEntry }) {
            if order.contains(.chat) {
                hiddenSet.remove(.chat)
            } else if let firstCore = order.first(where: \.isCoreEntry) {
                hiddenSet.remove(firstCore)
            }
        }

        return EdgeQuickRailLayoutSnapshot(
            version: currentVersion,
            knownSlots: EdgeQuickRailSlot.defaultOrder,
            order: order,
            hidden: order.filter { hiddenSet.contains($0) }
        )
    }

    static func decode(jsonString: String) -> EdgeQuickRailLayoutSnapshot {
        guard let data = jsonString.data(using: .utf8),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            return .defaultSnapshot
        }
        return normalize(
            rawOrder: obj["order"] as? [String] ?? [],
            rawHidden: obj["hidden"] as? [String] ?? [],
            rawKnown: obj["knownSlots"] as? [String]
        )
    }

    func encodeJSONString() -> String {
        let payload: [String: Any] = [
            "version": version,
            "knownSlots": knownSlots.map(\.rawValue),
            "order": order.map(\.rawValue),
            "hidden": hidden.map(\.rawValue)
        ]
        guard let data = try? JSONSerialization.data(withJSONObject: payload, options: [.sortedKeys]),
              let text = String(data: data, encoding: .utf8) else {
            return "{}"
        }
        return text
    }
}

/// Persistent `UserDefaults`-backed store for Edge Quick Rail customization.
@MainActor
final class EdgeQuickRailStore: ObservableObject {
    static let shared = EdgeQuickRailStore()
    static let defaultsKey = "edgeQuickRailConfigV1"

    @Published private(set) var snapshot: EdgeQuickRailLayoutSnapshot
    private let defaults: UserDefaults
    private let key: String

    init(defaults: UserDefaults = .standard, key: String = EdgeQuickRailStore.defaultsKey) {
        self.defaults = defaults
        self.key = key
        if let raw = defaults.string(forKey: key), !raw.isEmpty {
            let decoded = EdgeQuickRailLayoutSnapshot.decode(jsonString: raw)
            self.snapshot = decoded
            let normalizedJSON = decoded.encodeJSONString()
            if normalizedJSON != raw {
                defaults.set(normalizedJSON, forKey: key)
            }
        } else {
            self.snapshot = .defaultSnapshot
        }
    }

    var visibleSlots: [EdgeQuickRailSlot] { snapshot.visibleSlots }
    var orderedSlots: [EdgeQuickRailSlot] { snapshot.order }
    func isVisible(_ slot: EdgeQuickRailSlot) -> Bool { snapshot.isVisible(slot) }
    func canHide(_ slot: EdgeQuickRailSlot) -> Bool { snapshot.canHide(slot) }

    @discardableResult
    func setVisible(_ slot: EdgeQuickRailSlot, _ visible: Bool) -> Bool {
        guard visible || snapshot.canHide(slot) else { return false }
        var hidden = Set(snapshot.hidden)
        if visible { hidden.remove(slot) } else { hidden.insert(slot) }
        commit(order: snapshot.order, hidden: Array(hidden))
        return true
    }

    @discardableResult
    func moveSlot(_ slot: EdgeQuickRailSlot, offset: Int) -> Bool {
        guard offset != 0, let idx = snapshot.order.firstIndex(of: slot) else { return false }
        let target = idx + offset
        guard target >= 0, target < snapshot.order.count else { return false }
        var nextOrder = snapshot.order
        nextOrder.insert(nextOrder.remove(at: idx), at: target)
        commit(order: nextOrder, hidden: snapshot.hidden)
        return true
    }

    func move(fromOffsets source: IndexSet, toOffset destination: Int) {
        var nextOrder = snapshot.order
        nextOrder.move(fromOffsets: source, toOffset: destination)
        commit(order: nextOrder, hidden: snapshot.hidden)
    }

    func resetToDefault() {
        apply(.defaultSnapshot)
    }

    private func commit(order: [EdgeQuickRailSlot], hidden: [EdgeQuickRailSlot]) {
        apply(EdgeQuickRailLayoutSnapshot.normalize(
            rawOrder: order.map(\.rawValue),
            rawHidden: hidden.map(\.rawValue),
            rawKnown: EdgeQuickRailSlot.defaultOrder.map(\.rawValue)
        ))
    }

    private func apply(_ next: EdgeQuickRailLayoutSnapshot) {
        snapshot = next
        defaults.set(next.encodeJSONString(), forKey: key)
    }
}
