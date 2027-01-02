import UIKit
import WebKit
import XCTest
@testable import QibanCompanion

final class HomeStageTransitionTests: XCTestCase {
    func testComposerStaysHiddenDuringChatAndBottomSheetDismissal() {
        let normal = HomeStageHudVisibility(
            chatVisible: false,
            cleanDeskMode: false,
            hudHidden: false,
            arPlacing: false,
            partnerSheetPresented: false,
            stageSheetPresented: false,
            isStageSwitchingOrLoading: false
        )
        XCTAssertTrue(normal.showsComposer)
        XCTAssertFalse(normal.showsCollapsedHudHandle)
        XCTAssertTrue(normal.showsEdgeQuickRail(hasModalSheet: false))

        let inChat = HomeStageHudVisibility(
            chatVisible: true,
            cleanDeskMode: false,
            hudHidden: false,
            arPlacing: false,
            partnerSheetPresented: false,
            stageSheetPresented: false,
            isStageSwitchingOrLoading: false
        )
        XCTAssertFalse(inChat.showsComposer)
        XCTAssertFalse(inChat.showsCollapsedHudHandle)
        XCTAssertFalse(inChat.showsEdgeQuickRail(hasModalSheet: false))

        let partnerDismissing = HomeStageHudVisibility(
            chatVisible: false,
            cleanDeskMode: false,
            hudHidden: false,
            arPlacing: false,
            partnerSheetPresented: true,
            stageSheetPresented: false,
            isStageSwitchingOrLoading: false
        )
        XCTAssertTrue(partnerDismissing.isBottomSheetCoveringHome)
        XCTAssertFalse(partnerDismissing.showsComposer)
        XCTAssertFalse(partnerDismissing.showsCollapsedHudHandle)
        XCTAssertFalse(partnerDismissing.showsEdgeQuickRail(hasModalSheet: false))

        let stageDismissing = HomeStageHudVisibility(
            chatVisible: false,
            cleanDeskMode: false,
            hudHidden: true,
            arPlacing: false,
            partnerSheetPresented: false,
            stageSheetPresented: true,
            isStageSwitchingOrLoading: false
        )
        XCTAssertTrue(stageDismissing.isBottomSheetCoveringHome)
        XCTAssertFalse(stageDismissing.showsComposer)
        XCTAssertFalse(stageDismissing.showsCollapsedHudHandle)
    }

    func testStageLoadingHidesComposerUntilPortraitOrSnowbreakReady() {
        XCTAssertTrue(
            HomeStageHudVisibility.isStageLoading(
                engine: "portrait",
                portraitReady: false,
                portraitHasModels: true,
                portraitHasError: false,
                snowbreakReady: true,
                snowbreakHasError: false,
                nativeLoading: false
            )
        )
        XCTAssertFalse(
            HomeStageHudVisibility.isStageLoading(
                engine: "portrait",
                portraitReady: true,
                portraitHasModels: true,
                portraitHasError: false,
                snowbreakReady: false,
                snowbreakHasError: false,
                nativeLoading: false
            )
        )
        XCTAssertFalse(
            HomeStageHudVisibility.isStageLoading(
                engine: "portrait",
                portraitReady: false,
                portraitHasModels: false,
                portraitHasError: false,
                snowbreakReady: false,
                snowbreakHasError: false,
                nativeLoading: false
            )
        )
        XCTAssertFalse(
            HomeStageHudVisibility.isStageLoading(
                engine: "portrait",
                portraitReady: false,
                portraitHasModels: true,
                portraitHasError: true,
                snowbreakReady: false,
                snowbreakHasError: false,
                nativeLoading: false
            )
        )
        XCTAssertTrue(
            HomeStageHudVisibility.isStageLoading(
                engine: "snowbreak",
                portraitReady: false,
                portraitHasModels: false,
                portraitHasError: false,
                snowbreakReady: false,
                snowbreakHasError: false,
                nativeLoading: false
            )
        )
        XCTAssertFalse(
            HomeStageHudVisibility.isStageLoading(
                engine: "native",
                portraitReady: false,
                portraitHasModels: false,
                portraitHasError: false,
                snowbreakReady: false,
                snowbreakHasError: false,
                nativeLoading: false
            )
        )

        let switchingToPortrait = HomeStageHudVisibility(
            chatVisible: false,
            cleanDeskMode: false,
            hudHidden: false,
            arPlacing: false,
            partnerSheetPresented: false,
            stageSheetPresented: false,
            isStageSwitchingOrLoading: true
        )
        XCTAssertFalse(switchingToPortrait.showsComposer)
        XCTAssertFalse(switchingToPortrait.showsCollapsedHudHandle)
    }

    @MainActor
    func testNonAnimatedWebViewContainerIgnoresZeroBoundsAndSwapsWebViewCleanly() {
        let first = WKWebView(frame: .zero, configuration: WKWebViewConfiguration())
        let container = NonAnimatedWebViewContainer(webView: first, backgroundColor: .black)

        container.frame = CGRect(x: 0, y: 0, width: 440, height: 956)
        container.layoutIfNeeded()
        XCTAssertEqual(first.frame, CGRect(x: 0, y: 0, width: 440, height: 956))

        // Transient degenerate 0x0 bounds must not collapse the mounted WKWebView frame.
        container.frame = .zero
        container.layoutIfNeeded()
        XCTAssertEqual(first.frame, CGRect(x: 0, y: 0, width: 440, height: 956))

        let second = WKWebView(frame: .zero, configuration: WKWebViewConfiguration())
        container.frame = CGRect(x: 0, y: 0, width: 430, height: 932)
        container.attach(second)
        XCTAssertNil(first.superview)
        XCTAssertTrue(second.superview === container)
        XCTAssertEqual(second.frame, CGRect(x: 0, y: 0, width: 430, height: 932))
    }

    func testRailEditorPresentationHidesComposerAndEdgeQuickRail() {
        let editorOpen = HomeStageHudVisibility(
            chatVisible: false,
            cleanDeskMode: false,
            hudHidden: false,
            arPlacing: false,
            partnerSheetPresented: false,
            stageSheetPresented: false,
            isStageSwitchingOrLoading: false,
            railEditorPresented: true
        )
        XCTAssertTrue(editorOpen.isBottomSheetCoveringHome)
        XCTAssertFalse(editorOpen.showsComposer)
        XCTAssertFalse(editorOpen.showsCollapsedHudHandle)
        XCTAssertFalse(editorOpen.showsEdgeQuickRail(hasModalSheet: false))
    }

    @MainActor
    func testGameOrientationIsolatesGameAndChatLandscapeFlags() {
        defer {
            GameOrientation.setGame(false)
            GameOrientation.setChatLandscape(false)
        }
        GameOrientation.setGame(false)
        GameOrientation.setChatLandscape(false)
        XCTAssertFalse(GameOrientation.isForcedLandscape)
        XCTAssertEqual(
            GameOrientation.effectiveMask(inGame: false, inChatLandscape: false, savedMode: .portrait),
            .portrait
        )

        GameOrientation.setChatLandscape(true)
        XCTAssertTrue(GameOrientation.isChatLandscapeActive)
        XCTAssertFalse(GameOrientation.isGameActive)
        XCTAssertTrue(GameOrientation.isForcedLandscape)

        // Closing Game must not clear an active Chat GAL landscape request.
        GameOrientation.setGame(false)
        XCTAssertTrue(GameOrientation.isForcedLandscape)
        XCTAssertEqual(
            GameOrientation.effectiveMask(inGame: false, inChatLandscape: true, savedMode: .portrait),
            .landscape
        )

        // Entering Game while Chat GAL is active, then exiting Chat GAL keeps Game locked landscape.
        GameOrientation.setGame(true)
        GameOrientation.setChatLandscape(false)
        XCTAssertTrue(GameOrientation.isGameActive)
        XCTAssertFalse(GameOrientation.isChatLandscapeActive)
        XCTAssertTrue(GameOrientation.isForcedLandscape)

        GameOrientation.setGame(false)
        XCTAssertFalse(GameOrientation.isForcedLandscape)
    }

    func testEdgeQuickRailLayoutMetricsAvoidOverflowOnShortLandscape() {
        let slotH = EdgeQuickRailLayoutMetrics.effectiveSlotHeight(
            containerHeight: 390,
            safeTop: 0,
            safeBottom: 0,
            slotCount: 7,
            includeCustomizeFooter: true
        )
        XCTAssertGreaterThanOrEqual(slotH, EdgeQuickRailLayoutMetrics.minSlotHeight)
        XCTAssertLessThan(slotH, EdgeQuickRailLayoutMetrics.preferredSlotHeight)

        let topY = EdgeQuickRailLayoutMetrics.clampAnchorTopY(
            rawY: 360,
            containerHeight: 390,
            safeTop: 0,
            safeBottom: 0,
            slotCount: 7,
            includeCustomizeFooter: true,
            slotHeight: slotH
        )
        let panelHeight = 7 * slotH + EdgeQuickRailLayoutMetrics.footerHeight + 16
        XCTAssertGreaterThanOrEqual(topY - 6, 8)
        XCTAssertLessThanOrEqual(topY + panelHeight, 390 - 8 + 0.01)

        // Portrait keeps default 54pt rows and stays inside safe bounds.
        let portraitH = EdgeQuickRailLayoutMetrics.effectiveSlotHeight(
            containerHeight: 800,
            safeTop: 0,
            safeBottom: 0,
            slotCount: 7,
            includeCustomizeFooter: true
        )
        XCTAssertEqual(portraitH, EdgeQuickRailLayoutMetrics.preferredSlotHeight)
    }

    func testSheetDismissalRestoresHomeActiveState() {
        XCTAssertFalse(HomeStageHudVisibility.isHomeActive(
            scenePhaseActive: true,
            hasFullScreenSheet: false,
            chatVisible: false,
            partnerSheetPresented: true,
            stageSheetPresented: false,
            railEditorPresented: false
        ))
        XCTAssertFalse(HomeStageHudVisibility.isHomeActive(
            scenePhaseActive: true,
            hasFullScreenSheet: false,
            chatVisible: false,
            partnerSheetPresented: false,
            stageSheetPresented: true,
            railEditorPresented: false
        ))
        XCTAssertFalse(HomeStageHudVisibility.isHomeActive(
            scenePhaseActive: true,
            hasFullScreenSheet: false,
            chatVisible: false,
            partnerSheetPresented: false,
            stageSheetPresented: false,
            railEditorPresented: true
        ))
        XCTAssertTrue(HomeStageHudVisibility.isHomeActive(
            scenePhaseActive: true,
            hasFullScreenSheet: false,
            chatVisible: false,
            partnerSheetPresented: false,
            stageSheetPresented: false,
            railEditorPresented: false
        ))
    }
}
