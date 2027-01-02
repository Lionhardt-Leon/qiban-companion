import AVFoundation
import QuartzCore
import SwiftUI
import UIKit
import WebKit

/// Pure layout/visibility state machine decoupling Home HUD & bottom sheets
/// from the full-screen 3D/2D stage and hot-keepalive Chat container.
struct HomeStageHudVisibility: Equatable, Sendable {
    let chatVisible: Bool
    let cleanDeskMode: Bool
    let hudHidden: Bool
    let arPlacing: Bool
    let partnerSheetPresented: Bool
    let stageSheetPresented: Bool
    let isStageSwitchingOrLoading: Bool
    var railEditorPresented: Bool = false

    var isBottomSheetCoveringHome: Bool {
        partnerSheetPresented || stageSheetPresented || railEditorPresented
    }

    var showsComposer: Bool {
        !chatVisible
            && !cleanDeskMode
            && !hudHidden
            && !arPlacing
            && !isBottomSheetCoveringHome
            && !isStageSwitchingOrLoading
    }

    var showsCollapsedHudHandle: Bool {
        !chatVisible
            && !cleanDeskMode
            && hudHidden
            && !arPlacing
            && !isBottomSheetCoveringHome
            && !isStageSwitchingOrLoading
    }

    func showsEdgeQuickRail(hasModalSheet: Bool) -> Bool {
        !hasModalSheet
            && !isBottomSheetCoveringHome
            && !chatVisible
            && !arPlacing
    }

    static func isHomeActive(
        scenePhaseActive: Bool,
        hasFullScreenSheet: Bool,
        chatVisible: Bool,
        partnerSheetPresented: Bool,
        stageSheetPresented: Bool,
        railEditorPresented: Bool
    ) -> Bool {
        scenePhaseActive
            && !hasFullScreenSheet
            && !chatVisible
            && !partnerSheetPresented
            && !stageSheetPresented
            && !railEditorPresented
    }

    static func isStageLoading(
        engine: String,
        portraitReady: Bool,
        portraitHasModels: Bool,
        portraitHasError: Bool,
        snowbreakReady: Bool,
        snowbreakHasError: Bool,
        nativeLoading: Bool
    ) -> Bool {
        if engine == "portrait" {
            return !portraitReady && portraitHasModels && !portraitHasError
        }
        if engine == "snowbreak" {
            return !snowbreakReady && !snowbreakHasError
        }
        return nativeLoading
    }
}

/// Pure safe-area layout metrics for EdgeQuickRailView to avoid landscape overflow
/// and double safe-area inset subtraction.
enum EdgeQuickRailLayoutMetrics {
    static let preferredSlotHeight: CGFloat = 54
    static let minSlotHeight: CGFloat = 38
    static let footerHeight: CGFloat = 38

    static func effectiveSlotHeight(
        containerHeight: CGFloat,
        safeTop: CGFloat,
        safeBottom: CGFloat,
        slotCount: Int,
        includeCustomizeFooter: Bool
    ) -> CGFloat {
        let count = max(1, slotCount)
        let footer: CGFloat = includeCustomizeFooter ? footerHeight : 0
        let chrome: CGFloat = footer + 16 + 28
        let available = max(CGFloat(count) * 28, containerHeight - safeTop - safeBottom - chrome)
        return min(preferredSlotHeight, max(minSlotHeight, available / CGFloat(count)))
    }

    static func clampAnchorTopY(
        rawY: CGFloat,
        containerHeight: CGFloat,
        safeTop: CGFloat,
        safeBottom: CGFloat,
        slotCount: Int,
        includeCustomizeFooter: Bool,
        slotHeight: CGFloat? = nil
    ) -> CGFloat {
        let count = max(1, slotCount)
        let itemH = slotHeight ?? effectiveSlotHeight(
            containerHeight: containerHeight,
            safeTop: safeTop,
            safeBottom: safeBottom,
            slotCount: count,
            includeCustomizeFooter: includeCustomizeFooter
        )
        let footer: CGFloat = includeCustomizeFooter ? footerHeight : 0
        let totalHeight = CGFloat(count) * itemH + 16 + footer
        let margin: CGFloat = (containerHeight - safeTop - safeBottom) >= 520 ? 20 : 14
        let bottomMargin: CGFloat = (containerHeight - safeTop - safeBottom) >= 520 ? 20 : 8
        let minTop = safeTop + margin
        let maxTop = max(minTop, containerHeight - safeBottom - totalHeight - bottomMargin)
        let desiredTop = rawY - itemH * 0.5
        return min(maxTop, max(minTop, desiredTop))
    }

    static func maxScrollHeight(
        containerHeight: CGFloat,
        safeTop: CGFloat,
        safeBottom: CGFloat,
        includeCustomizeFooter: Bool,
        isCancelling: Bool
    ) -> CGFloat {
        let footer: CGFloat = includeCustomizeFooter ? footerHeight + 6 : 0
        let cancelPill: CGFloat = isCancelling ? 34 : 0
        return max(80, containerHeight - safeTop - safeBottom - footer - cancelPill - 32)
    }
}

/// Hosts a WKWebView inside a plain UIView container whose layoutSubviews()
/// updates webView.frame strictly without UIKit or CoreAnimation implicit animations.
/// Also ignores degenerate zero/collapsed bounds during transient SwiftUI passes
/// so WebGL canvases never shrink or stretch across container transitions.
@MainActor
final class NonAnimatedWebViewContainer: UIView {
    private(set) var webView: WKWebView

    init(webView: WKWebView, backgroundColor: UIColor = .clear, opaque: Bool = false) {
        self.webView = webView
        super.init(frame: .zero)
        self.backgroundColor = backgroundColor
        self.isOpaque = opaque
        self.clipsToBounds = false
        configureWebView(webView)
        addSubview(webView)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    func attach(_ next: WKWebView) {
        guard webView !== next else { return }
        if webView.superview === self {
            webView.removeFromSuperview()
        }
        webView = next
        configureWebView(next)
        addSubview(next)
        syncWebViewFrameWithoutAnimation()
    }

    func updateBackground(_ color: UIColor, opaque: Bool? = nil) {
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        let solid = opaque ?? isOpaque
        isOpaque = solid
        backgroundColor = color
        webView.isOpaque = solid
        webView.backgroundColor = color
        webView.scrollView.backgroundColor = color
        if solid, #available(iOS 15.0, *) {
            webView.underPageBackgroundColor = color
        }
        CATransaction.commit()
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        syncWebViewFrameWithoutAnimation()
    }

    private func configureWebView(_ target: WKWebView) {
        target.translatesAutoresizingMaskIntoConstraints = true
        target.autoresizingMask = []
    }

    private func syncWebViewFrameWithoutAnimation() {
        let targetBounds = bounds
        guard targetBounds.width >= 1, targetBounds.height >= 1 else { return }
        guard webView.frame != targetBounds else { return }
        UIView.performWithoutAnimation {
            CATransaction.begin()
            CATransaction.setDisableActions(true)
            webView.frame = targetBounds
            webView.layoutIfNeeded()
            CATransaction.commit()
        }
    }
}

/// Pure sibling HUD overlay for CompanionHome: renders top controls (clean-desk button,
/// AR HUD, rear camera preview) and bottom composer / collapsed handle without altering
/// the full-screen bounds of the underlying 3D/2D WebGL stage or the top-level Chat layer.
struct HomeHudOverlayView<ARTopHUD: View, ComposerContent: View>: View {
    let palette: QibanThemePalette
    let visibility: HomeStageHudVisibility
    let chatVisible: Bool
    let cleanDeskMode: Bool
    let arActive: Bool
    let cameraSession: AVCaptureSession?
    let cameraAnalysisDisabled: Bool
    let onExitCleanDesk: () -> Void
    let onAnalyzeCamera: () -> Void
    let onToggleHud: () -> Void
    @ViewBuilder let arTopHUD: () -> ARTopHUD
    @ViewBuilder let composer: () -> ComposerContent

    var body: some View {
        ZStack {
            if cleanDeskMode {
                VStack {
                    HStack {
                        Spacer()
                        Button(action: onExitCleanDesk) {
                            Image(systemName: "eye.slash")
                                .font(.system(size: 16))
                                .foregroundStyle(palette.primaryText.opacity(0.85))
                                .frame(width: 38, height: 38)
                                .background(palette.hudGlass, in: Circle())
                        }
                        .accessibilityLabel("显示界面")
                        .padding(.trailing, 16)
                        .padding(.top, 10)
                    }
                    Spacer()
                }
            } else if arActive {
                arTopHUD()
            } else if let session = cameraSession {
                VStack {
                    HStack {
                        Spacer()
                        VStack(spacing: 6) {
                            RearCameraPreview(session: session)
                                .frame(width: 112, height: 164)
                                .background(.black)
                                .clipShape(RoundedRectangle(cornerRadius: 18))
                                .overlay(alignment: .topLeading) {
                                    Text("后置主摄 · 1×")
                                        .font(.system(size: 9))
                                        .padding(5)
                                        .background(.black.opacity(0.5), in: Capsule())
                                        .padding(5)
                                }
                                .accessibilityLabel("后置主摄实时预览")
                                .accessibilityIdentifier("rearCameraPreview")
                            Button("看看镜头", action: onAnalyzeCamera)
                                .font(.caption)
                                .padding(7)
                                .background(palette.hudGlass, in: Capsule())
                                .foregroundStyle(palette.primaryText)
                                .disabled(cameraAnalysisDisabled)
                                .accessibilityIdentifier("analyzeCameraFrame")
                        }
                        .padding(.trailing, 16)
                        .padding(.top, 10)
                    }
                    Spacer()
                }
            }

            VStack(spacing: 0) {
                Spacer(minLength: 0)
                if visibility.showsComposer {
                    composer()
                        .transition(.opacity)
                } else if visibility.showsCollapsedHudHandle {
                    Button(action: onToggleHud) {
                        Capsule()
                            .fill(palette.accent.opacity(0.45))
                            .frame(width: 44, height: 4)
                            .padding(.vertical, 12)
                            .padding(.horizontal, 28)
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("显示底部控制栏")
                    .transition(.opacity)
                }
            }
            .animation(.easeOut(duration: 0.16), value: visibility.showsComposer)
            .animation(.easeOut(duration: 0.16), value: visibility.showsCollapsedHudHandle)
        }
        .opacity(chatVisible ? 0.0 : 1.0)
        .allowsHitTesting(!chatVisible)
        .accessibilityHidden(chatVisible)
        .animation(.easeOut(duration: 0.16), value: chatVisible)
    }
}

