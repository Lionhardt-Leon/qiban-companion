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
}
