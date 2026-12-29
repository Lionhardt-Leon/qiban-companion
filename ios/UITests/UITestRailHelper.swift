import CoreGraphics
import XCTest

enum UITestHomeNav {
    static func openRailSlot(_ app: XCUIApplication, slotID: String, timeout: TimeInterval = 15) {
        let maxAttempts = 3
        var lastExists = false
        var lastHittable = false
        var lastFrameDesc = "unavailable"

        for attempt in 1...maxAttempts {
            let existingSlot = app.buttons[slotID].firstMatch
            if existingSlot.exists && existingSlot.isHittable && hasValidHitFrame(existingSlot) {
                existingSlot.tap()
                return
            }

            if existingSlot.exists {
                // Rail is open but Simulator AX frame/hittability stalled (e.g. CGRectNull after cover dismiss):
                // tap upper-left backdrop to collapse isTapMenuOpen and force a fresh AX layout pass.
                app.coordinate(withNormalizedOffset: CGVector(dx: 0.15, dy: 0.25)).tap()
                let collapsed = XCTNSPredicateExpectation(
                    predicate: NSPredicate(format: "exists == false"),
                    object: app.buttons[slotID].firstMatch
                )
                _ = XCTWaiter.wait(for: [collapsed], timeout: 2.0)
                pauseForAnimation(0.35)
            }

            let handle = app.buttons["edgeQuickRailHandle"].firstMatch
            let handleTimeout = attempt == 1 ? timeout : 5.0
            if !handle.waitForExistence(timeout: handleTimeout) {
                if attempt < maxAttempts {
                    pauseForAnimation(0.45)
                    continue
                }
                XCTFail("Edge quick rail handle must exist before opening \(slotID)")
                return
            }

            if waitUntilHittable(handle, timeout: 3.0) {
                handle.tap()
            } else if attempt < maxAttempts {
                pauseForAnimation(0.45)
                continue
            } else {
                XCTFail(
                    "Edge quick rail handle not hittable before opening \(slotID) "
                        + "(exists=\(handle.exists), isHittable=\(handle.isHittable), frame=\(String(describing: handle.frame)))"
                )
                return
            }

            let slot = app.buttons[slotID].firstMatch
            if slot.waitForExistence(timeout: 5.0) {
                if waitUntilHittable(slot, timeout: 3.5) {
                    slot.tap()
                    return
                }
                pauseForAnimation(0.4)
                let refreshedSlot = app.buttons[slotID].firstMatch
                if refreshedSlot.exists && refreshedSlot.isHittable && hasValidHitFrame(refreshedSlot) {
                    refreshedSlot.tap()
                    return
                }
                lastExists = refreshedSlot.exists
                lastHittable = refreshedSlot.isHittable
                lastFrameDesc = String(describing: refreshedSlot.frame)
            } else {
                lastExists = false
                lastHittable = false
                lastFrameDesc = "missing"
            }

            if attempt < maxAttempts {
                pauseForAnimation(0.45)
            }
        }

        XCTFail(
            "Edge quick rail slot \(slotID) failed to become hittable after \(maxAttempts) attempts "
                + "(exists=\(lastExists), isHittable=\(lastHittable), frame=\(lastFrameDesc))"
        )
    }

    static func openSettings(_ app: XCUIApplication, timeout: TimeInterval = 15) {
        openRailSlot(app, slotID: "railSlot_settings", timeout: timeout)
    }

    static func openStage(_ app: XCUIApplication, timeout: TimeInterval = 15) {
        openRailSlot(app, slotID: "railSlot_stage", timeout: timeout)
    }

    static func scrollToButton(_ app: XCUIApplication, _ button: XCUIElement, maxSwipes: Int = 8) {
        for _ in 0..<maxSwipes {
            if button.exists && button.isHittable && button.frame.midY < app.frame.maxY - 70 {
                break
            }
            app.swipeUp()
        }
    }

    private static func hasValidHitFrame(_ element: XCUIElement) -> Bool {
        let frame = element.frame
        guard !frame.isNull, !frame.isInfinite else { return false }
        guard frame.origin.x.isFinite, frame.origin.y.isFinite else { return false }
        guard frame.size.width.isFinite, frame.size.height.isFinite else { return false }
        return frame.size.width >= 1 && frame.size.height >= 1
    }

    private static func waitUntilHittable(_ element: XCUIElement, timeout: TimeInterval) -> Bool {
        if element.exists && element.isHittable && hasValidHitFrame(element) {
            return true
        }
        let predicate = NSPredicate(format: "exists == true AND isHittable == true")
        let expectation = XCTNSPredicateExpectation(predicate: predicate, object: element)
        let result = XCTWaiter.wait(for: [expectation], timeout: timeout)
        if result == .completed && element.exists && element.isHittable && hasValidHitFrame(element) {
            return true
        }
        return false
    }

    private static func pauseForAnimation(_ seconds: TimeInterval) {
        RunLoop.current.run(until: Date().addingTimeInterval(seconds))
    }
}
