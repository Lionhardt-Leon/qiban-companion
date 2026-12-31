import SwiftUI
import UIKit

/// Independent Edge Quick Rail overlay:
/// - Hot zone strictly <= 26pt on configured edge(s); center 3D model interaction 100% untouched.
/// - Takes over only when |dx| >= 14pt and |dx| > |dy| * 1.25.
/// - Dynamic customizable slots (default 7: 通讯 / 办公 / 伙伴 / 舞台 / AR / 牌桌 / 设置), anchored at touch-down Y0 (54pt + 6pt hysteresis).
/// - Retreating <= 15pt from active edge enters cancel ("松手取消") regret zone.
struct EdgeQuickRailView: View {
    let palette: QibanThemePalette
    let enabled: Bool
    let onSelect: (EdgeQuickRailSlot) -> Void
    var onCustomize: (() -> Void)? = nil

    @ObservedObject private var prefs = TapticPreferences.shared
    @ObservedObject private var railStore = EdgeQuickRailStore.shared
    @State private var isRevealed = false
    @State private var isTapMenuOpen = false
    @State private var activeSide: EdgeTriggerSide = .right
    @State private var anchorTopY: CGFloat = 220
    @State private var activeSlot: EdgeQuickRailSlot? = .chat
    @State private var isCancelling = false
    @State private var breathing = false

    private let slotHeight: CGFloat = 54
    private let inwardOffset: CGFloat = 14

    private var visibleSlots: [EdgeQuickRailSlot] {
        railStore.visibleSlots
    }

    var body: some View {
        GeometryReader { geo in
            ZStack {
                if isTapMenuOpen {
                    Color.black.opacity(0.001)
                        .ignoresSafeArea()
                        .onTapGesture {
                            withAnimation(.spring(response: 0.22, dampingFraction: 0.86)) {
                                isTapMenuOpen = false
                            }
                        }
                }

                if enabled {
                    // Subtle resting breathing edge handle(s): 3x44pt
                    if prefs.triggerEdge == .right || prefs.triggerEdge == .both {
                        breathingBar(isLeft: false, geo: geo)
                    }
                    if prefs.triggerEdge == .left || prefs.triggerEdge == .both {
                        breathingBar(isLeft: true, geo: geo)
                    }

                    // Active rail visual panel (either drag-revealed or tap-pinned)
                    if isRevealed || isTapMenuOpen {
                        railPanel(geo: geo)
                            .transition(.opacity.combined(with: .scale(scale: 0.94, anchor: activeSide == .left ? .leading : .trailing)))
                    }

                    // Transparent UIKit edge-zone gesture host (returns nil hitTest outside <= 26pt strips!)
                    EdgeQuickRailTouchHost(
                        triggerEdge: prefs.triggerEdge,
                        visibleSlots: visibleSlots,
                        safeTop: geo.safeAreaInsets.top,
                        safeBottom: geo.safeAreaInsets.bottom,
                        onReveal: { side, topY in
                            UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
                            isTapMenuOpen = false
                            activeSide = side
                            anchorTopY = topY
                            activeSlot = visibleSlots.first
                            isCancelling = false
                            withAnimation(.spring(response: 0.22, dampingFraction: 0.84)) {
                                isRevealed = true
                            }
                        },
                        onSlotChanged: { slot, cancelling in
                            withAnimation(.spring(response: 0.18, dampingFraction: 0.82)) {
                                activeSlot = slot
                                isCancelling = cancelling
                            }
                        },
                        onFinish: { committedSlot in
                            withAnimation(.spring(response: 0.22, dampingFraction: 0.86)) {
                                isRevealed = false
                                isCancelling = false
                            }
                            if let slot = committedSlot {
                                // Decouple destination navigation to the next render frame so rail collapse qiban at 0ms.
                                DispatchQueue.main.asyncAfter(deadline: .now() + 0.016) {
                                    onSelect(slot)
                                }
                            }
                        },
                        onTapBar: { side, tapY in
                            UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
                            let clamped = Self.clampAnchorTopY(
                                rawY: tapY,
                                containerHeight: geo.size.height + geo.safeAreaInsets.top + geo.safeAreaInsets.bottom,
                                safeTop: geo.safeAreaInsets.top,
                                safeBottom: geo.safeAreaInsets.bottom,
                                slotCount: visibleSlots.count,
                                includeCustomizeFooter: onCustomize != nil
                            )
                            activeSide = side
                            anchorTopY = clamped
                            activeSlot = visibleSlots.first
                            isCancelling = false
                            TapticAudioEngine.shared.play(.reveal)
                            withAnimation(.spring(response: 0.22, dampingFraction: 0.84)) {
                                isTapMenuOpen.toggle()
                            }
                        }
                    )
                    .allowsHitTesting(!isTapMenuOpen)
                    .accessibilityHidden(true)
                    .ignoresSafeArea()
                }
            }
            .onAppear {
                withAnimation(.easeInOut(duration: 2.2).repeatForever(autoreverses: true)) {
                    breathing = true
                }
            }
        }
    }

    @ViewBuilder
    private func breathingBar(isLeft: Bool, geo: GeometryProxy) -> some View {
        let hidden = isRevealed || isTapMenuOpen
        Button {
            UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
            let side: EdgeTriggerSide = isLeft ? .left : .right
            let clamped = Self.clampAnchorTopY(
                rawY: geo.size.height * 0.42,
                containerHeight: geo.size.height,
                safeTop: geo.safeAreaInsets.top,
                safeBottom: geo.safeAreaInsets.bottom,
                slotCount: visibleSlots.count,
                includeCustomizeFooter: onCustomize != nil
            )
            activeSide = side
            anchorTopY = clamped
            activeSlot = visibleSlots.first
            isCancelling = false
            TapticAudioEngine.shared.play(.reveal)
            withAnimation(.spring(response: 0.22, dampingFraction: 0.84)) {
                isTapMenuOpen.toggle()
            }
        } label: {
            Capsule()
                .fill(palette.accent.opacity(breathing ? 0.68 : 0.30))
                .frame(width: 3, height: 44)
                .shadow(color: palette.accent.opacity(breathing ? 0.55 : 0.15), radius: 5, x: 0, y: 0)
                .frame(width: 24, height: 64, alignment: isLeft ? .leading : .trailing)
                .padding(isLeft ? .leading : .trailing, 3)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("边缘快切栏")
        .accessibilityIdentifier(isLeft ? "edgeQuickRailHandleLeft" : "edgeQuickRailHandle")
        .opacity(hidden ? 0 : 1)
        .position(
            x: isLeft ? 13 : max(13, geo.size.width - 13),
            y: geo.size.height * 0.48
        )
    }

    @ViewBuilder
    private func railPanel(geo: GeometryProxy) -> some View {
        let isLeft = (activeSide == .left)
        VStack(alignment: isLeft ? .leading : .trailing, spacing: 6) {
            if isCancelling {
                Text("松手取消")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(palette.primaryText)
                    .padding(.horizontal, 12)
                    .padding(.vertical, 6)
                    .background(palette.hudGlass, in: Capsule())
                    .overlay(Capsule().stroke(palette.borderHairline, lineWidth: 1))
                    .transition(.opacity.combined(with: .scale(scale: 0.9)))
            }
            VStack(spacing: 0) {
                ForEach(visibleSlots) { slot in
                    let selected = !isCancelling && activeSlot == slot
                    railRow(slot: slot, selected: selected, isLeft: isLeft)
                        .frame(height: slotHeight)
                        .contentShape(Rectangle())
                        .onTapGesture {
                            guard isTapMenuOpen else { return }
                            TapticAudioEngine.shared.play(.confirm)
                            withAnimation(.spring(response: 0.22, dampingFraction: 0.86)) {
                                isTapMenuOpen = false
                            }
                            DispatchQueue.main.asyncAfter(deadline: .now() + 0.016) {
                                onSelect(slot)
                            }
                        }
                        .accessibilityElement(children: .combine)
                        .accessibilityAddTraits(.isButton)
                        .accessibilityLabel(slot.title)
                        .accessibilityIdentifier(slot.accessibilityID)
                }
                if isTapMenuOpen, let onCustomize {
                    Divider()
                        .overlay(palette.borderHairline)
                        .padding(.horizontal, 10)
                        .padding(.top, 2)
                    Button {
                        TapticAudioEngine.shared.play(.tick(slotIndex: 1))
                        withAnimation(.spring(response: 0.22, dampingFraction: 0.86)) {
                            isTapMenuOpen = false
                        }
                        DispatchQueue.main.asyncAfter(deadline: .now() + 0.016) {
                            onCustomize()
                        }
                    } label: {
                        HStack(spacing: 6) {
                            Image(systemName: "slider.horizontal.3")
                                .font(.system(size: 12, weight: .semibold))
                            Text("自定义")
                                .font(.system(size: 12, weight: .medium))
                        }
                        .foregroundStyle(palette.secondaryText)
                        .frame(height: 36)
                        .padding(.horizontal, 10)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityIdentifier("railSlot_customize")
                }
            }
            .padding(.vertical, 6)
            .padding(.horizontal, 8)
            .background(palette.hudGlass, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 26, style: .continuous).stroke(palette.borderHairline, lineWidth: 1))
            .shadow(color: Color.black.opacity(palette.isLight ? 0.14 : 0.42), radius: 22, x: 0, y: 10)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: isLeft ? .topLeading : .topTrailing)
        .padding(.top, max(12, anchorTopY - geo.safeAreaInsets.top - 6))
        .padding(isLeft ? .leading : .trailing, inwardOffset)
    }

    @ViewBuilder
    private func railRow(slot: EdgeQuickRailSlot, selected: Bool, isLeft: Bool) -> some View {
        let labelView = Text(slot.title)
            .font(.system(size: 14, weight: selected ? .semibold : .medium))
            .foregroundStyle(selected ? palette.accent : palette.primaryText.opacity(0.68))
            .offset(x: selected ? (isLeft ? 4 : -4) : 0)

        let iconView = ZStack {
            Circle()
                .fill(selected ? palette.accent.opacity(0.22) : palette.surface.opacity(0.45))
                .frame(width: 38, height: 38)
                .overlay(
                    Circle().stroke(selected ? palette.accent.opacity(0.85) : palette.borderHairline, lineWidth: selected ? 1.5 : 1)
                )
                .shadow(color: selected ? palette.accent.opacity(0.65) : .clear, radius: selected ? 10 : 0)
            Image(systemName: slot.icon)
                .font(.system(size: 16, weight: selected ? .semibold : .regular))
                .foregroundStyle(selected ? palette.accent : palette.primaryText.opacity(0.75))
        }
        .scaleEffect(selected ? 1.18 : 1.0)

        HStack(spacing: 10) {
            if isLeft {
                iconView
                labelView
            } else {
                labelView
                iconView
            }
        }
        .padding(.horizontal, 8)
        .animation(.spring(response: 0.22, dampingFraction: 0.80), value: selected)
    }

    static func clampAnchorTopY(
        rawY: CGFloat,
        containerHeight: CGFloat,
        safeTop: CGFloat,
        safeBottom: CGFloat,
        slotCount: Int = EdgeQuickRailSlot.defaultOrder.count,
        includeCustomizeFooter: Bool = false
    ) -> CGFloat {
        let count = max(1, slotCount)
        let footerHeight: CGFloat = includeCustomizeFooter ? 40.0 : 0.0
        let totalHeight = CGFloat(count) * 54.0 + 16.0 + footerHeight
        let minTop = safeTop + 20.0
        let maxTop = max(minTop, containerHeight - safeBottom - totalHeight - 20.0)
        // Anchor slot 1 center near touch-down Y0
        let desiredTop = rawY - 27.0
        return min(maxTop, max(minTop, desiredTop))
    }
}

// MARK: - UIKit Edge-Only Gesture Host (Guaranteed Zero Penetration to Center 3D Model)

private struct EdgeQuickRailTouchHost: UIViewRepresentable {
    let triggerEdge: EdgeTriggerSide
    let visibleSlots: [EdgeQuickRailSlot]
    let safeTop: CGFloat
    let safeBottom: CGFloat
    let onReveal: (EdgeTriggerSide, CGFloat) -> Void
    let onSlotChanged: (EdgeQuickRailSlot?, Bool) -> Void
    let onFinish: (EdgeQuickRailSlot?) -> Void
    let onTapBar: (EdgeTriggerSide, CGFloat) -> Void

    func makeUIView(context: Context) -> EdgeRailOverlayUIView {
        let view = EdgeRailOverlayUIView()
        view.backgroundColor = .clear
        view.isMultipleTouchEnabled = false
        update(view)
        return view
    }

    func updateUIView(_ uiView: EdgeRailOverlayUIView, context: Context) {
        update(uiView)
    }

    private func update(_ view: EdgeRailOverlayUIView) {
        view.triggerEdge = triggerEdge
        view.visibleSlots = visibleSlots.isEmpty ? [.chat] : visibleSlots
        view.safeTop = safeTop
        view.safeBottom = safeBottom
        view.onReveal = onReveal
        view.onSlotChanged = onSlotChanged
        view.onFinish = onFinish
        view.onTapBar = onTapBar
    }
}

private final class EdgeRailOverlayUIView: UIView {
    var triggerEdge: EdgeTriggerSide = .right
    var visibleSlots: [EdgeQuickRailSlot] = EdgeQuickRailSlot.defaultOrder
    var safeTop: CGFloat = 44
    var safeBottom: CGFloat = 34
    var onReveal: ((EdgeTriggerSide, CGFloat) -> Void)?
    var onSlotChanged: ((EdgeQuickRailSlot?, Bool) -> Void)?
    var onFinish: ((EdgeQuickRailSlot?) -> Void)?
    var onTapBar: ((EdgeTriggerSide, CGFloat) -> Void)?

    // Geometry constants matching Phase 6B contract
    private let hotZoneWidth: CGFloat = 26
    private let activateDx: CGFloat = 14
    private let directionalSlope: CGFloat = 1.25
    private let cancelEdgeDistance: CGFloat = 15
    private let slotHeight: CGFloat = 54
    private let hysteresis: CGFloat = 6

    private var trackingTouch: UITouch?
    private var startPoint: CGPoint = .zero
    private var startTime: TimeInterval = 0
    private var lastY: CGFloat = 0
    private var lastTime: TimeInterval = 0
    private var touchSide: EdgeTriggerSide = .right
    private var revealed = false
    private var cancelledBySlope = false
    private var anchorTopY: CGFloat = 200
    private var currentSlotIndex: Int? = 0
    private var inCancelZone = false
    private var hitBoundary = false

    private var activeSlotList: [EdgeQuickRailSlot] {
        visibleSlots.isEmpty ? [.chat] : visibleSlots
    }

    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
        guard !isHidden, alpha > 0.01, bounds.width > 0 else { return nil }
        if revealed { return self }
        let onRight = (triggerEdge == .right || triggerEdge == .both) && point.x >= bounds.width - hotZoneWidth
        let onLeft = (triggerEdge == .left || triggerEdge == .both) && point.x <= hotZoneWidth
        return (onRight || onLeft) ? self : nil
    }

    override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) {
        guard trackingTouch == nil, let touch = touches.first else { return }
        let pt = touch.location(in: self)
        let onRight = (triggerEdge == .right || triggerEdge == .both) && pt.x >= bounds.width - hotZoneWidth
        let onLeft = (triggerEdge == .left || triggerEdge == .both) && pt.x <= hotZoneWidth
        guard onRight || onLeft else { return }

        trackingTouch = touch
        startPoint = pt
        startTime = touch.timestamp
        lastY = pt.y
        lastTime = touch.timestamp
        touchSide = onLeft && !onRight ? .left : (onRight ? .right : .left)
        revealed = false
        cancelledBySlope = false
        inCancelZone = false
        hitBoundary = false
        currentSlotIndex = 0
        TapticAudioEngine.shared.prepare()
    }

    override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent?) {
        guard let touch = trackingTouch, touches.contains(touch), !cancelledBySlope else { return }
        let pt = touch.location(in: self)
        let dx = pt.x - startPoint.x
        let dy = pt.y - startPoint.y
        let inwardDx = touchSide == .right ? -dx : dx
        let slots = activeSlotList

        if !revealed {
            if abs(dy) > 18 && abs(dx) <= abs(dy) * directionalSlope {
                cancelledBySlope = true
                return
            }
            if inwardDx >= activateDx && abs(dx) > abs(dy) * directionalSlope {
                revealed = true
                anchorTopY = EdgeQuickRailView.clampAnchorTopY(
                    rawY: startPoint.y,
                    containerHeight: bounds.height,
                    safeTop: safeTop,
                    safeBottom: safeBottom,
                    slotCount: slots.count
                )
                currentSlotIndex = 0
                inCancelZone = false
                hitBoundary = false
                TapticAudioEngine.shared.play(.reveal)
                onReveal?(touchSide, anchorTopY)
            }
            return
        }

        // Check regret/cancel zone (<= 15pt from active edge)
        let distFromEdge = touchSide == .right ? (bounds.width - pt.x) : pt.x
        if distFromEdge <= cancelEdgeDistance {
            if !inCancelZone {
                inCancelZone = true
                currentSlotIndex = nil
                TapticAudioEngine.shared.play(.cancel)
                onSlotChanged?(nil, true)
            }
            lastY = pt.y
            lastTime = touch.timestamp
            return
        } else if inCancelZone {
            inCancelZone = false
        }

        // Compute slot index with 6pt hysteresis dead-zone & boundary detection
        let relY = pt.y - anchorTopY
        let count = slots.count
        let maxY = CGFloat(count) * slotHeight
        if relY < 0 || relY > maxY {
            if !hitBoundary {
                hitBoundary = true
                TapticAudioEngine.shared.play(.boundary)
            }
            let clampedIdx = relY < 0 ? 0 : count - 1
            if currentSlotIndex != clampedIdx {
                currentSlotIndex = clampedIdx
                onSlotChanged?(slots[clampedIdx], false)
            }
            lastY = pt.y
            lastTime = touch.timestamp
            return
        } else {
            hitBoundary = false
        }

        let rawIdx = max(0, min(count - 1, Int(floor(relY / slotHeight))))
        if let prevIdx = currentSlotIndex, prevIdx != rawIdx {
            let boundaryY = CGFloat(rawIdx > prevIdx ? prevIdx + 1 : prevIdx) * slotHeight
            if abs(relY - boundaryY) < hysteresis {
                lastY = pt.y
                lastTime = touch.timestamp
                return
            }
        }

        if currentSlotIndex != rawIdx {
            let dt = max(0.008, touch.timestamp - lastTime)
            let velocity = (pt.y - lastY) / CGFloat(dt)
            currentSlotIndex = rawIdx
            if rawIdx == 0 {
                TapticAudioEngine.shared.play(.homeAnchor)
            } else {
                TapticAudioEngine.shared.play(.tick(slotIndex: rawIdx, velocity: velocity))
            }
            onSlotChanged?(slots[rawIdx], false)
        }
        lastY = pt.y
        lastTime = touch.timestamp
    }

    override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent?) {
        guard let touch = trackingTouch, touches.contains(touch) else { return }
        let pt = touch.location(in: self)
        let moved = hypot(pt.x - startPoint.x, pt.y - startPoint.y)
        let elapsed = touch.timestamp - startTime
        defer { resetTracking() }

        if revealed {
            let slots = activeSlotList
            if !inCancelZone, let idx = currentSlotIndex, idx >= 0, idx < slots.count {
                TapticAudioEngine.shared.play(.confirm)
                onFinish?(slots[idx])
            } else {
                onFinish?(nil)
            }
        } else if !cancelledBySlope && moved < 10 && elapsed < 0.35 {
            // Quick tap near the 3x44pt resting breathing handle opens tap-to-pick rail
            let barCenterY = safeTop + (bounds.height - safeTop - safeBottom) * 0.48
            if abs(pt.y - barCenterY) <= 56 {
                onTapBar?(touchSide, pt.y)
            }
        }
    }

    override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent?) {
        guard let touch = trackingTouch, touches.contains(touch) else { return }
        let wasRevealed = revealed
        resetTracking()
        if wasRevealed { onFinish?(nil) }
    }

    private func resetTracking() {
        trackingTouch = nil
        revealed = false
        cancelledBySlope = false
        inCancelZone = false
        hitBoundary = false
    }
}
