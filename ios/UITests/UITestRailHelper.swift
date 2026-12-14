import XCTest

enum UITestHomeNav {
    static func openRailSlot(_ app: XCUIApplication, slotID: String, timeout: TimeInterval = 15) {
        let handle = app.buttons["edgeQuickRailHandle"]
        XCTAssertTrue(handle.waitForExistence(timeout: timeout), "Edge quick rail handle must exist")
        handle.tap()
        let slot = app.buttons[slotID]
        XCTAssertTrue(slot.waitForExistence(timeout: 5), "Edge quick rail slot \(slotID) must appear")
        let hittable = XCTNSPredicateExpectation(predicate: NSPredicate(format: "isHittable == true"), object: slot)
        _ = XCTWaiter.wait(for: [hittable], timeout: 3)
        slot.tap()
    }

    static func openSettings(_ app: XCUIApplication, timeout: TimeInterval = 15) {
        openRailSlot(app, slotID: "railSlot_settings", timeout: timeout)
    }

    static func openStage(_ app: XCUIApplication, timeout: TimeInterval = 15) {
        openRailSlot(app, slotID: "railSlot_stage", timeout: timeout)
    }

    static func scrollToButton(_ app: XCUIApplication, _ button: XCUIElement, maxSwipes: Int = 8) {
        for _ in 0..<maxSwipes {
            if button.exists && button.isHittable && button.frame.midY < app.frame.maxY - 70 { break }
            app.swipeUp()
        }
    }
}
