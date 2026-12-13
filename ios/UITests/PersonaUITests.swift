import XCTest

final class PersonaUITests:XCTestCase {
    func testEditApplyAndReopenPersonaThroughSettings() {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchArguments += ["--ui-character-import-fixture","--ui-dialogue-fixture"]
        app.launch()
        UITestHomeNav.openSettings(app)
        let entry = app.buttons["人设与陪伴"]
        UITestHomeNav.scrollToButton(app, entry, maxSwipes: 8)
        XCTAssertTrue(entry.waitForExistence(timeout:5));entry.tap()
        let name = app.textFields["personaNameInput"]
        XCTAssertTrue(name.waitForExistence(timeout:10));name.tap();name.typeText("测试")
        app.buttons["savePersona"].tap()
        XCTAssertTrue(app.staticTexts["personaNotice"].waitForExistence(timeout:5))
        XCTAssertTrue(app.staticTexts["personaNotice"].label.contains("已保存"))
        let attachment = XCTAttachment(screenshot:app.screenshot());attachment.name = "Persona-editor";attachment.lifetime = .keepAlways;add(attachment)
        app.buttons["完成"].firstMatch.tap()
        UITestHomeNav.openSettings(app, timeout: 10)
        UITestHomeNav.scrollToButton(app, entry, maxSwipes: 8)
        entry.tap();XCTAssertTrue(name.waitForExistence(timeout:10))
        XCTAssertTrue((name.value as? String)?.contains("测试") == true)
        app.buttons["身体能力"].tap()
        let body = XCTAttachment(screenshot:app.screenshot());body.name = "Persona-body-capabilities";body.lifetime = .keepAlways;add(body)
    }
}
