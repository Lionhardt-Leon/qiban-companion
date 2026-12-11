import XCTest
@testable import QibanCompanion

final class CompanionAssistantTests: XCTestCase {
    private func makeTempIndex() throws -> (dir: URL, index: UnifiedMemoryIndex) {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("qiban-assist-" + UUID().uuidString, isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return (dir, UnifiedMemoryIndex(url: dir.appendingPathComponent("memory.sqlite3")))
    }

    func testSpokenDialogueExtractsAndStripsActionAndEmotionTagsCleanly() {
        let raw = "[emo:happy]好的，明早我叫你起床！[act:remind|吃早餐|2026-12-12 08:00] [act:event|项目评审|2026-12-12 14:30|45] [act:log|睡眠|凌晨2点睡] [act:remind|畸形缺时间]"
        let parsed = SpokenDialogue.extractTags(raw)
        XCTAssertEqual(parsed.emotion, .happy)
        XCTAssertEqual(parsed.cleanText, "好的，明早我叫你起床！")
        XCTAssertFalse(parsed.cleanText.contains("[act:"))
        XCTAssertFalse(parsed.cleanText.contains("[emo:"))
        XCTAssertEqual(parsed.actions, [
            .remind(title: "吃早餐", dateString: "2026-12-12 08:00"),
            .event(title: "项目评审", dateString: "2026-12-12 14:30", durationMinutes: 45),
            .log(category: "睡眠", detail: "凌晨2点睡")
        ])
        // Even with skipSquareBrackets disabled, TTS must never read [act:...] or [emo:...].
        var lenient = SpeechSymbolFilter()
        lenient.skipSquareBrackets = false
        let spoken = SpokenDialogue.dialogue(raw, filter: lenient)
        XCTAssertEqual(spoken, "好的，明早我叫你起床！")
        XCTAssertFalse(spoken.contains("act"))
        XCTAssertFalse(spoken.contains("2026-12-12"))
    }

    func testProactiveNotificationDefersQuietHoursToMorning() throws {
        var cal = Calendar(identifier: .gregorian)
        let tz = try XCTUnwrap(TimeZone(secondsFromGMT: 8 * 3600))
        cal.timeZone = tz

        func makeDate(_ y: Int, _ m: Int, _ d: Int, _ h: Int, _ min: Int) throws -> Date {
            try XCTUnwrap(cal.date(from: DateComponents(timeZone: tz, year: y, month: m, day: d, hour: h, minute: min)))
        }

        // 22:00 + 4h = 02:00 (inside 0:00~8:00 DND) -> deferred to next day 08:10
        let nightBase = try makeDate(2026, 12, 11, 22, 0)
        let nightFire = CompanionAssistantKit.nextAllowedFireDate(from: nightBase, delayHours: 4.0, calendar: cal)
        let nightComps = cal.dateComponents([.day, .hour, .minute], from: nightFire)
        XCTAssertEqual(nightComps.day, 12)
        XCTAssertEqual(nightComps.hour, 8)
        XCTAssertEqual(nightComps.minute, 10)

        // 01:00 + 5h = 06:00 (inside 0:00~8:00 DND) -> deferred to same day 08:10
        let earlyBase = try makeDate(2026, 12, 12, 1, 0)
        let earlyFire = CompanionAssistantKit.nextAllowedFireDate(from: earlyBase, delayHours: 5.0, calendar: cal)
        let earlyComps = cal.dateComponents([.day, .hour, .minute], from: earlyFire)
        XCTAssertEqual(earlyComps.day, 12)
        XCTAssertEqual(earlyComps.hour, 8)
        XCTAssertEqual(earlyComps.minute, 10)

        // 09:00 + 5h = 14:00 (daytime) -> stays 14:00
        let dayBase = try makeDate(2026, 12, 12, 9, 0)
        let dayFire = CompanionAssistantKit.nextAllowedFireDate(from: dayBase, delayHours: 5.0, calendar: cal)
        let dayComps = cal.dateComponents([.day, .hour, .minute], from: dayFire)
        XCTAssertEqual(dayComps.day, 12)
        XCTAssertEqual(dayComps.hour, 14)
        XCTAssertEqual(dayComps.minute, 0)
    }

    @MainActor
    func testLifeLogsWindowInvalidDatesAndProactiveLifecycle() throws {
        let (dir, index) = try makeTempIndex(); defer { try? FileManager.default.removeItem(at: dir) }
        let now: Int64 = 1_800_000_000

        // Write 4 logs within 7 days + 1 expired log (9 days ago) + 1 other persona log
        index.logLife(id: "l_old", personaID: "enya", category: "睡眠", detail: "九天前早睡", createdAt: now - 9 * 86_400)
        index.logLife(id: "l_other", personaID: "fenny", category: "运动", detail: "芬妮线跑步", createdAt: now - 3600)
        index.logLife(id: "l1", personaID: "enya", category: "睡眠", detail: "凌晨2点睡", createdAt: now - 4 * 86_400)
        index.logLife(id: "l2", personaID: "enya", category: "喝水", detail: "喝了两杯温水", createdAt: now - 2 * 86_400)
        index.logLife(id: "l3", personaID: "enya", category: "运动", detail: "夜跑5公里", createdAt: now - 86_400)
        index.logLife(id: "l4", personaID: "enya", category: "心情", detail: "今天状态很好", createdAt: now - 1800)

        let recent = index.recentLifeLogs(personaID: "qiban_enya", days: 7, limit: 3, now: now)
        XCTAssertEqual(recent.map(\.id), ["l4", "l3", "l2"])

        // Verify life_logs inject into KV-Cache dynamic tail without altering static system prefix
        var settings = APISettings(); settings.endpoint = "https://example.invalid/v1"; settings.model = "fixture"
        let base = try APIClient.makeRequest(settings: settings, key: "", history: [Message(role: "user", content: "早安")], memories: "固定记忆", actions: [])
        let withLogs = try APIClient.makeRequest(settings: settings, key: "", history: [Message(role: "user", content: "早安")], memories: "固定记忆", actions: [], lifeLogs: recent)
        let baseMsgs = try XCTUnwrap((JSONSerialization.jsonObject(with: base.httpBody!) as? [String: Any])?["messages"] as? [[String: Any]])
        let logMsgs = try XCTUnwrap((JSONSerialization.jsonObject(with: withLogs.httpBody!) as? [String: Any])?["messages"] as? [[String: Any]])
        XCTAssertEqual(baseMsgs[0]["content"] as? String, logMsgs[0]["content"] as? String)
        let tailText = try XCTUnwrap(logMsgs.last?["content"] as? String)
        XCTAssertTrue(tailText.contains("夜跑5公里"))

        // Invalid dates safely return nil and never crash or enqueue approval
        XCTAssertNil(CompanionAssistantKit.parseDate("明天晚上八点"))
        XCTAssertNil(CompanionAssistantKit.parseDate("2026-02-30 25:99"))
        XCTAssertNil(CompanionAssistantKit.parseDate(""))
        XCTAssertNotNil(CompanionAssistantKit.parseDate("2026-12-12 08:30"))

        let kit = CompanionAssistantKit.shared
        while kit.pendingApproval != nil { kit.dismissPending() }
        kit.dispatch([.remind(title: "坏日期", dateString: "2026-02-30 25:99"), .log(category: "作息", detail: "午休半小时")], personaID: "enya", index: index)
        XCTAssertNil(kit.pendingApproval)
        XCTAssertTrue(index.recentLifeLogs(personaID: "enya", days: 7, limit: 3).contains { $0.detail == "午休半小时" })

        // Proactive message stays hidden before fireAt and is consumed exactly once after fireAt
        CompanionAssistantKit.saveProactive(id: "p1", personaID: "enya", characterName: "恩雅", content: "忙完了吗？记得喝点热水。", fireAt: now + 3600, index: index)
        XCTAssertTrue(CompanionAssistantKit.popDueProactive(personaID: "enya", index: index, now: now).isEmpty)
        let popped = CompanionAssistantKit.popDueProactive(personaID: "enya", index: index, now: now + 3601)
        XCTAssertEqual(popped.count, 1)
        XCTAssertEqual(popped.first?.content, "忙完了吗？记得喝点热水。")
        XCTAssertTrue(CompanionAssistantKit.popDueProactive(personaID: "enya", index: index, now: now + 7200).isEmpty)
    }
}
