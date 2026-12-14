import XCTest

final class AASpeechUITests:XCTestCase {
    func testGlobalSpeechSettingsSaveAndReopenWithoutVoicePackage() {
        continueAfterFailure=false
        let app=XCUIApplication();app.launchArguments=["--ui-character-import-fixture","--ui-dialogue-fixture"];app.launch()
        UITestHomeNav.openSettings(app)
        let entry=app.buttons["离线语音与中／日配音"]
        UITestHomeNav.scrollToButton(app, entry, maxSwipes: 8)
        XCTAssertTrue(entry.exists);entry.tap()
        XCTAssertTrue(app.buttons["importVoicePackage"].waitForExistence(timeout:10))
        let toggle=app.buttons["speechAutoPlay"]
        for _ in 0..<6 {if toggle.isHittable {break};app.swipeUp()}
        XCTAssertTrue(toggle.exists)
        if toggle.value as? String != "1" {toggle.tap()}
        XCTAssertEqual(toggle.value as? String,"1")
        let picker=app.buttons["speechVoicePicker"]
        for _ in 0..<4 {if picker.isHittable {break};app.swipeDown()}
        picker.tap();app.buttons["系统日语（非训练音色）"].tap()
        XCTAssertEqual(toggle.value as? String,"1")
        let save=app.buttons["saveSpeechSettings"]
        for _ in 0..<5 {if save.isHittable {break};app.swipeUp()}
        if !save.isHittable {for _ in 0..<5 {if save.isHittable {break};app.swipeDown()}}
        save.tap();XCTAssertTrue(app.staticTexts["speechSettingsNotice"].waitForExistence(timeout:5))
        let shot=XCTAttachment(screenshot:app.screenshot());shot.name="Offline-speech-settings";shot.lifetime = .keepAlways;add(shot)
        app.buttons["完成"].tap();UITestHomeNav.openSettings(app)
        UITestHomeNav.scrollToButton(app, entry, maxSwipes: 8);entry.tap()
        XCTAssertTrue(app.buttons["importVoicePackage"].waitForExistence(timeout:10))
        for _ in 0..<6 {if app.buttons["speechAutoPlay"].isHittable {break};app.swipeUp()}
        XCTAssertTrue(app.buttons["speechAutoPlay"].waitForExistence(timeout:10));XCTAssertEqual(app.buttons["speechAutoPlay"].value as? String,"1")
        XCTAssertTrue(app.buttons["speechVoicePicker"].label.contains("系统日语"))
    }
}
