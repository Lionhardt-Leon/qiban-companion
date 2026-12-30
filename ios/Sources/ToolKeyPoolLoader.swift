import Foundation

/// Loads DeepSeek primary and backup tool keys strictly from the existing 9 hardware-Vault
/// protected storage keys (`fritia_tool_config`, `fritia_settings`, `fritia_qiban_group_pool_v1`)
/// and native App settings, without introducing any new Vault keys or logging plaintext secrets.
enum ToolKeyPoolLoader {
    static func loadSlots(
        stateReader: (String) -> String?,
        mainEndpoint: String? = nil,
        mainKey: String? = nil,
        searchEndpoint: String? = nil,
        searchProtocol: String? = nil,
        searchKey: String? = nil,
        vaultResolver: ((String, URL) throws -> String)? = nil
    ) -> [ToolKeySlot] {
        let resolve = vaultResolver ?? { token, url in
            let resolved = try ChatModuleVault.headers(["X-Secret": token], url: url)
            return resolved["X-Secret"] ?? ""
        }
        var rawKeys: [String] = []
        let mainIsDeepSeek = ToolKeyPool.isDeepSeekHost(mainEndpoint ?? "")

        func appendKey(_ raw: String?, targetURL: URL) {
            let trimmed = (raw ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            guard !trimmed.isEmpty, trimmed != "qiban-app-managed" else { return }
            let resolved: String
            if trimmed.hasPrefix("qiban-vault:") {
                guard let plain = try? resolve(trimmed, targetURL), !plain.isEmpty else { return }
                resolved = plain
            } else {
                resolved = trimmed
            }
            rawKeys.append(resolved)
        }

        // 1. Explicit tool config (`fritia_tool_config`)
        if let toolRaw = stateReader("fritia_tool_config"),
           let toolObj = parseJSONObject(toolRaw) {
            for sectionKey in ["search", "deepseek"] {
                if let sec = toolObj[sectionKey] as? [String: Any] {
                    let base = firstURL(sec) ?? ToolKeyPool.deepSeekDefaultBase
                    if ToolKeyPool.isDeepSeekHost(base),
                       let target = searchTargetURL(fromBase: base) {
                        appendKey(sec["apiKey"] as? String ?? sec["api_key"] as? String, targetURL: target)
                        appendExtraLines(
                            sec["extraKeysText"] as? String,
                            defaultBase: base,
                            mainIsDeepSeek: mainIsDeepSeek,
                            append: appendKey
                        )
                    }
                }
            }
            appendExtraLines(
                toolObj["extraKeysText"] as? String,
                defaultBase: ToolKeyPool.deepSeekDefaultBase,
                mainIsDeepSeek: mainIsDeepSeek,
                append: appendKey
            )
        }

        // 2. Settings providers (`fritia_settings` / `fritia-settings`)
        var defaultBase = ToolKeyPool.deepSeekDefaultBase
        for settingsKey in ["fritia_settings", "fritia-settings"] {
            guard let raw = stateReader(settingsKey), let obj = parseJSONObject(raw) else { continue }
            if let providers = obj["chatProviders"] as? [[String: Any]] {
                let defId = (obj["defaultChatProviderId"] as? String ?? "")
                    .trimmingCharacters(in: .whitespacesAndNewlines)
                let ordered = providers.sorted { a, b in
                    let aDef = (a["id"] as? String) == defId
                    let bDef = (b["id"] as? String) == defId
                    return aDef && !bDef
                }
                if let firstBase = ordered.first.flatMap(firstURL) {
                    defaultBase = firstBase
                }
                for prov in ordered {
                    guard let base = firstURL(prov),
                          ToolKeyPool.isDeepSeekHost(base),
                          let target = searchTargetURL(fromBase: base) else {
                        continue
                    }
                    appendKey(prov["apiKey"] as? String ?? prov["api_key"] as? String, targetURL: target)
                }
            }
            if let base = firstURL(obj),
               ToolKeyPool.isDeepSeekHost(base),
               let target = searchTargetURL(fromBase: base) {
                appendKey(obj["apiKey"] as? String ?? obj["api_key"] as? String, targetURL: target)
            }
        }

        // 3. App native main key & independent search key
        if mainIsDeepSeek {
            appendKey(mainKey, targetURL: ToolKeyPool.deepSeekSearchURL)
        }
        if searchProtocol == "deepSeekSearch", ToolKeyPool.isDeepSeekHost(searchEndpoint ?? "") {
            appendKey(searchKey, targetURL: ToolKeyPool.deepSeekSearchURL)
        }

        // 4. Backup pool (`fritia_qiban_group_pool_v1`)
        if let poolRaw = stateReader("fritia_qiban_group_pool_v1"),
           let poolObj = parseJSONObject(poolRaw) {
            appendExtraLines(
                poolObj["extraKeysText"] as? String,
                defaultBase: defaultBase,
                mainIsDeepSeek: mainIsDeepSeek,
                append: appendKey
            )
        }

        var slots: [ToolKeySlot] = []
        var seen = Set<String>()
        for key in rawKeys {
            let fp = ToolKeyPool.fingerprint(key)
            guard seen.insert(fp).inserted else { continue }
            let slotId = slots.isEmpty ? "primary" : "backup-\(slots.count)"
            slots.append(ToolKeySlot(slotId: slotId, apiKey: key))
        }
        return slots
    }

    private static func appendExtraLines(
        _ rawText: String?,
        defaultBase: String,
        mainIsDeepSeek: Bool,
        append: (String?, URL) -> Void
    ) {
        guard let rawText, !rawText.isEmpty else { return }
        let seps: Set<Character> = ["|", "｜", ",", "，"]
        for rawLine in rawText.components(separatedBy: .newlines) {
            let line = rawLine.trimmingCharacters(in: .whitespacesAndNewlines)
            if line.isEmpty || line.hasPrefix("#") || line.hasPrefix("//") { continue }
            let parts = line.split(omittingEmptySubsequences: false, whereSeparator: { seps.contains($0) })
                .map { String($0).trimmingCharacters(in: .whitespaces) }
            guard let token = parts.first, !token.isEmpty else { continue }
            let explicit = parts.count >= 2
                ? parts[1].trimmingCharacters(in: CharacterSet(charactersIn: "/"))
                : ""
            let lowerExp = explicit.lowercased()
            let hasURL = lowerExp.hasPrefix("http://") || lowerExp.hasPrefix("https://")
            let effectiveBase = hasURL ? explicit : defaultBase
            if ToolKeyPool.isDeepSeekHost(effectiveBase),
               let target = searchTargetURL(fromBase: effectiveBase) {
                append(token, target)
            } else if !hasURL, mainIsDeepSeek, effectiveBase.lowercased().contains("qiban.app") {
                append(token, ToolKeyPool.managedPoolURL)
            }
        }
    }

    private static func searchTargetURL(fromBase base: String) -> URL? {
        let trimmed = base.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        if trimmed.hasSuffix("/v1") {
            return URL(string: "\(trimmed)/tools/search")
        }
        return URL(string: "\(trimmed)/v1/tools/search")
    }

    private static func parseJSONObject(_ raw: String) -> [String: Any]? {
        (try? JSONSerialization.jsonObject(with: Data(raw.utf8))) as? [String: Any]
    }

    private static func firstURL(_ dict: [String: Any]) -> String? {
        for key in ["baseUrl", "url", "serverUrl", "endpoint"] {
            if let s = dict[key] as? String {
                let t = s.trimmingCharacters(in: .whitespacesAndNewlines)
                if !t.isEmpty { return t }
            }
        }
        return nil
    }
}
