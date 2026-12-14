import SwiftUI
import UIKit

/// Phase 6C/6B Dual-Theme Native Palette & Accent Presets synced with chat-shell/css/theme_tokens.css.
enum QibanThemeMode: String, CaseIterable {
    case obsidian
    case paper

    static func resolve(_ raw: String?) -> QibanThemeMode {
        switch (raw ?? "").trimmingCharacters(in: .whitespacesAndNewlines).lowercased() {
        case "paper", "light":
            return .paper
        case "obsidian", "dark", "":
            return .obsidian
        case "system":
            let style = UITraitCollection.current.userInterfaceStyle
            return style == .light ? .paper : .obsidian
        default:
            return .obsidian
        }
    }
}

struct QibanAccentPreset: Identifiable, Equatable {
    let id: String
    let name: String
    let hex: UInt32
    let hexString: String
    let mode: String // "obsidian" | "paper" | "both"

    var color: Color { Color(qibanHex: hex) }
    var uiColor: UIColor { UIColor(qibanHex: hex) }
}

struct QibanThemePalette {
    let mode: QibanThemeMode
    let canvasHex: UInt32
    let surfaceHex: UInt32
    let elevatedHex: UInt32
    let accentHex: UInt32
    let altAccentHex: UInt32
    let primaryTextHex: UInt32
    let secondaryTextHex: UInt32
    let colorScheme: ColorScheme

    var canvas: Color { Color(qibanHex: canvasHex) }
    var surface: Color { Color(qibanHex: surfaceHex) }
    var elevated: Color { Color(qibanHex: elevatedHex) }
    var accent: Color { Color(qibanHex: accentHex) }
    var altAccent: Color { Color(qibanHex: altAccentHex) }
    var primaryText: Color { Color(qibanHex: primaryTextHex) }
    var secondaryText: Color { Color(qibanHex: secondaryTextHex) }
    var uiCanvas: UIColor { UIColor(qibanHex: canvasHex) }
    var uiSurface: UIColor { UIColor(qibanHex: surfaceHex) }
    var uiAccent: UIColor { UIColor(qibanHex: accentHex) }
    var borderHairline: Color {
        mode == .paper ? Color(red: 38/255, green: 32/255, blue: 24/255, opacity: 0.11)
                       : Color.white.opacity(0.11)
    }
    var hudGlass: Color {
        mode == .paper ? Color(qibanHex: 0xFFFDF9).opacity(0.86)
                       : Color(qibanHex: 0x151722).opacity(0.82)
    }
    var hudScrimBottom: Color {
        mode == .paper ? Color(qibanHex: 0xF7F4EE).opacity(0.72)
                       : Color(qibanHex: 0x0C0D12).opacity(0.68)
    }
    var isLight: Bool { mode == .paper }
}

enum QibanThemeTokens {
    static let themeDefaultsKey = "uiThemeMode"
    static let accentDefaultsKey = "uiAccentId"
    static let customAccentDefaultsKey = "uiCustomAccentHex"

    static let obsidian = QibanThemePalette(
        mode: .obsidian,
        canvasHex: 0x0C0D12,
        surfaceHex: 0x151722,
        elevatedHex: 0x1C1F2E,
        accentHex: 0xDFC191,
        altAccentHex: 0x9B87F5,
        primaryTextHex: 0xF3F1EC,
        secondaryTextHex: 0x9CA3B5,
        colorScheme: .dark
    )

    static let paper = QibanThemePalette(
        mode: .paper,
        canvasHex: 0xF7F4EE,
        surfaceHex: 0xFFFDF9,
        elevatedHex: 0xEFEAE0,
        accentHex: 0x3B5B8C,
        altAccentHex: 0x7C4D6B,
        primaryTextHex: 0x221D17,
        secondaryTextHex: 0x6F6558,
        colorScheme: .light
    )

    static let accentPresets: [QibanAccentPreset] = [
        QibanAccentPreset(id: "champagne", name: "香槟金", hex: 0xDFC191, hexString: "#DFC191", mode: "obsidian"),
        QibanAccentPreset(id: "amethyst", name: "柔紫晶", hex: 0x9B87F5, hexString: "#9B87F5", mode: "obsidian"),
        QibanAccentPreset(id: "daiblue", name: "黛蓝", hex: 0x3B5B8C, hexString: "#3B5B8C", mode: "paper"),
        QibanAccentPreset(id: "plum", name: "绛紫", hex: 0x7C4D6B, hexString: "#7C4D6B", mode: "paper"),
        QibanAccentPreset(id: "sage", name: "苔雾绿", hex: 0x4D8B72, hexString: "#4D8B72", mode: "both"),
        QibanAccentPreset(id: "slate", name: "雾蓝灰", hex: 0x5B6B8C, hexString: "#5B6B8C", mode: "both")
    ]

    static func normalize(_ raw: String?) -> String {
        QibanThemeMode.resolve(raw).rawValue
    }

    static func defaultAccentId(for rawMode: String?) -> String {
        QibanThemeMode.resolve(rawMode) == .paper ? "daiblue" : "champagne"
    }

    static func pairedAccentId(_ current: String?, for rawMode: String?) -> String {
        let mode = QibanThemeMode.resolve(rawMode)
        let id = (current ?? "").trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        if let preset = accentPresets.first(where: { $0.id == id }) {
            if preset.mode == "both" || preset.mode == mode.rawValue { return preset.id }
            switch preset.id {
            case "champagne": return "daiblue"
            case "amethyst": return "plum"
            case "daiblue": return "champagne"
            case "plum": return "amethyst"
            default: return defaultAccentId(for: mode.rawValue)
            }
        }
        return id == "custom" ? "custom" : defaultAccentId(for: mode.rawValue)
    }

    static func resolvedAccentHex(mode rawMode: String?, accentId: String?, customHex: String? = nil) -> UInt32 {
        let mode = QibanThemeMode.resolve(rawMode)
        let normalizedId = (accentId ?? "").trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        if normalizedId == "custom", let parsed = parseHex(customHex) {
            return parsed
        }
        if let preset = accentPresets.first(where: { $0.id == normalizedId }) {
            return preset.hex
        }
        return mode == .paper ? paper.accentHex : obsidian.accentHex
    }

    static func palette(for raw: String?, accentId: String? = nil, customHex: String? = nil) -> QibanThemePalette {
        let base = QibanThemeMode.resolve(raw) == .paper ? paper : obsidian
        let chosenAccentId = accentId ?? UserDefaults.standard.string(forKey: accentDefaultsKey)
        let chosenCustom = customHex ?? UserDefaults.standard.string(forKey: customAccentDefaultsKey)
        let acc = resolvedAccentHex(mode: raw, accentId: chosenAccentId, customHex: chosenCustom)
        return QibanThemePalette(
            mode: base.mode,
            canvasHex: base.canvasHex,
            surfaceHex: base.surfaceHex,
            elevatedHex: base.elevatedHex,
            accentHex: acc,
            altAccentHex: base.altAccentHex,
            primaryTextHex: base.primaryTextHex,
            secondaryTextHex: base.secondaryTextHex,
            colorScheme: base.colorScheme
        )
    }

    /// Harmonious dark frosted HUD palette for the 3D dark home stage regardless of obsidian/paper theme.
    static func stageDarkPalette(accentId: String? = nil, customHex: String? = nil) -> QibanThemePalette {
        let chosenAccentId = accentId ?? UserDefaults.standard.string(forKey: accentDefaultsKey)
        let paired = pairedAccentId(chosenAccentId, for: "obsidian")
        let chosenCustom = customHex ?? UserDefaults.standard.string(forKey: customAccentDefaultsKey)
        let acc = resolvedAccentHex(mode: "obsidian", accentId: paired, customHex: chosenCustom)
        return QibanThemePalette(
            mode: .obsidian,
            canvasHex: obsidian.canvasHex,
            surfaceHex: obsidian.surfaceHex,
            elevatedHex: obsidian.elevatedHex,
            accentHex: acc,
            altAccentHex: obsidian.altAccentHex,
            primaryTextHex: obsidian.primaryTextHex,
            secondaryTextHex: obsidian.secondaryTextHex,
            colorScheme: .dark
        )
    }

    static func uiCanvasColor(for raw: String?) -> UIColor {
        palette(for: raw).uiCanvas
    }

    static func uiAccentColor(for raw: String?, accentId: String? = nil, customHex: String? = nil) -> UIColor {
        palette(for: raw, accentId: accentId, customHex: customHex).uiAccent
    }

    static func accentInk(for hex: UInt32) -> Color {
        let r = Double((hex >> 16) & 0xFF) / 255.0
        let g = Double((hex >> 8) & 0xFF) / 255.0
        let b = Double(hex & 0xFF) / 255.0
        let luma = 0.299 * r + 0.587 * g + 0.114 * b
        return luma >= 0.68 ? Color(qibanHex: 0x111218) : Color(qibanHex: 0xFFFDF9)
    }

    static func parseHex(_ raw: String?) -> UInt32? {
        guard let raw else { return nil }
        let cleaned = raw.trimmingCharacters(in: .whitespacesAndNewlines).replacingOccurrences(of: "#", with: "")
        guard cleaned.count == 6, let val = UInt32(cleaned, radix: 16) else { return nil }
        return val
    }
}

private extension Color {
    init(qibanHex hex: UInt32) {
        self.init(
            red: Double((hex >> 16) & 0xFF) / 255.0,
            green: Double((hex >> 8) & 0xFF) / 255.0,
            blue: Double(hex & 0xFF) / 255.0
        )
    }
}

private extension UIColor {
    convenience init(qibanHex hex: UInt32) {
        self.init(
            red: CGFloat((hex >> 16) & 0xFF) / 255.0,
            green: CGFloat((hex >> 8) & 0xFF) / 255.0,
            blue: CGFloat(hex & 0xFF) / 255.0,
            alpha: 1.0
        )
    }
}
