package com.qiban.companion;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Pure-JVM (zero android.*) loader reading DeepSeek primary and backup keys strictly from
 * existing 9-key hardware Vault storage ({@code fritia_tool_config}, {@code fritia_settings},
 * {@code fritia_qiban_group_pool_v1}) and App native settings. Never introduces new Vault keys.
 */
final class ToolKeyPoolLoader {
    @FunctionalInterface
    interface StateReader {
        String read(String key);
    }

    @FunctionalInterface
    interface VaultResolver {
        String resolve(String token, String targetUrl) throws Exception;
    }

    private ToolKeyPoolLoader() {}

    static List<ToolKeyPoolModels.KeySlot> loadSlots(
            StateReader stateReader,
            VaultResolver vaultResolver,
            String mainEndpoint,
            String mainKey,
            String searchEndpoint,
            String searchProtocol,
            String searchKey
    ) {
        List<String> rawKeys = new ArrayList<>();
        boolean mainIsDeepSeek = ToolKeyPool.isDeepSeekHost(mainEndpoint);

        // 1. Explicit tool config (`fritia_tool_config`)
        JSONObject toolObj = parseObject(stateReader != null ? stateReader.read("fritia_tool_config") : null);
        if (toolObj != null) {
            for (String sectionKey : List.of("search", "deepseek")) {
                JSONObject sec = toolObj.optJSONObject(sectionKey);
                if (sec == null) {
                    continue;
                }
                String base = firstUrl(sec);
                if (base.isEmpty()) {
                    base = ToolKeyPool.DEEPSEEK_DEFAULT_BASE;
                }
                if (ToolKeyPool.isDeepSeekHost(base)) {
                    String target = searchTargetUrl(base);
                    appendKey(rawKeys, firstSecret(sec), target, vaultResolver);
                    appendExtraLines(rawKeys, sec.optString("extraKeysText", ""), base, mainIsDeepSeek, vaultResolver);
                }
            }
            appendExtraLines(
                    rawKeys,
                    toolObj.optString("extraKeysText", ""),
                    ToolKeyPool.DEEPSEEK_DEFAULT_BASE,
                    mainIsDeepSeek,
                    vaultResolver
            );
        }

        // 2. Settings providers (`fritia_settings` / `fritia-settings`)
        String defaultBase = ToolKeyPool.DEEPSEEK_DEFAULT_BASE;
        for (String settingsKey : List.of("fritia_settings", "fritia-settings")) {
            JSONObject obj = parseObject(stateReader != null ? stateReader.read(settingsKey) : null);
            if (obj == null) {
                continue;
            }
            JSONArray providers = obj.optJSONArray("chatProviders");
            if (providers != null && providers.length() > 0) {
                String defId = obj.optString("defaultChatProviderId", "").trim();
                List<JSONObject> ordered = new ArrayList<>();
                for (int i = 0; i < providers.length(); i++) {
                    JSONObject p = providers.optJSONObject(i);
                    if (p != null && defId.equals(p.optString("id", ""))) {
                        ordered.add(p);
                    }
                }
                for (int i = 0; i < providers.length(); i++) {
                    JSONObject p = providers.optJSONObject(i);
                    if (p != null && !defId.equals(p.optString("id", ""))) {
                        ordered.add(p);
                    }
                }
                if (!ordered.isEmpty()) {
                    String firstBase = firstUrl(ordered.get(0));
                    if (!firstBase.isEmpty()) {
                        defaultBase = firstBase;
                    }
                }
                for (JSONObject prov : ordered) {
                    String base = firstUrl(prov);
                    if (ToolKeyPool.isDeepSeekHost(base)) {
                        appendKey(rawKeys, firstSecret(prov), searchTargetUrl(base), vaultResolver);
                    }
                }
            }
            String topBase = firstUrl(obj);
            if (ToolKeyPool.isDeepSeekHost(topBase)) {
                appendKey(rawKeys, firstSecret(obj), searchTargetUrl(topBase), vaultResolver);
            }
        }

        // 3. App native main key & independent search service key
        if (mainIsDeepSeek) {
            appendKey(rawKeys, mainKey, ToolKeyPool.DEEPSEEK_SEARCH_URL, vaultResolver);
        }
        if ("deepSeekSearch".equals(searchProtocol) && ToolKeyPool.isDeepSeekHost(searchEndpoint)) {
            appendKey(rawKeys, searchKey, ToolKeyPool.DEEPSEEK_SEARCH_URL, vaultResolver);
        }

        // 4. Backup pool (`fritia_qiban_group_pool_v1`)
        JSONObject poolObj = parseObject(stateReader != null ? stateReader.read("fritia_qiban_group_pool_v1") : null);
        if (poolObj != null) {
            appendExtraLines(
                    rawKeys,
                    poolObj.optString("extraKeysText", ""),
                    defaultBase,
                    mainIsDeepSeek,
                    vaultResolver
            );
        }

        List<ToolKeyPoolModels.KeySlot> slots = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (String key : rawKeys) {
            String fp = ToolKeyPoolModels.fingerprint(key);
            if (seen.add(fp)) {
                String slotId = slots.isEmpty() ? "primary" : "backup-" + slots.size();
                slots.add(new ToolKeyPoolModels.KeySlot(slotId, key));
            }
        }
        return slots;
    }

    static ToolOverseasSearchService.OverseasConfig loadOverseasConfig(
            StateReader stateReader,
            VaultResolver vaultResolver
    ) {
        JSONObject obj = parseObject(stateReader != null ? stateReader.read("fritia_tool_config") : null);
        if (obj == null) {
            return ToolOverseasSearchService.OverseasConfig.DISABLED;
        }
        JSONObject searchObj = obj.optJSONObject("search");
        boolean overseas = obj.has("overseasSearch")
                ? obj.optBoolean("overseasSearch", false)
                : (searchObj != null && searchObj.optBoolean("overseasSearch", false));
        String rawKey = searchObj != null
                ? ToolSearchFetchCodec.firstString(searchObj, "serperApiKey", "serper_api_key")
                : "";
        if (rawKey.isEmpty()) {
            rawKey = obj.optString("serperApiKey", "").trim();
        }
        String resolved = "";
        if (!rawKey.isEmpty()) {
            if (rawKey.startsWith("qiban-vault:") && vaultResolver != null) {
                try {
                    String plain = vaultResolver.resolve(rawKey, ToolOverseasSearchService.SERPER_SEARCH_URL);
                    resolved = plain == null ? "" : plain.trim();
                } catch (Exception ignored) {
                }
            } else if (!rawKey.startsWith("qiban-vault:")) {
                resolved = rawKey;
            }
        }
        return new ToolOverseasSearchService.OverseasConfig(overseas, resolved);
    }

    private static void appendKey(
            List<String> out,
            String raw,
            String targetUrl,
            VaultResolver resolver
    ) {
        if (raw == null) {
            return;
        }
        String trimmed = raw.trim();
        if (trimmed.isEmpty() || "qiban-app-managed".equals(trimmed)) {
            return;
        }
        if (trimmed.startsWith("qiban-vault:")) {
            if (resolver == null) {
                return;
            }
            try {
                String plain = resolver.resolve(trimmed, targetUrl);
                if (plain != null && !plain.trim().isEmpty()) {
                    out.add(plain.trim());
                }
            } catch (Exception ignored) {
            }
            return;
        }
        out.add(trimmed);
    }

    private static void appendExtraLines(
            List<String> out,
            String rawText,
            String defaultBase,
            boolean mainIsDeepSeek,
            VaultResolver resolver
    ) {
        if (rawText == null || rawText.isEmpty()) {
            return;
        }
        for (String rawLine : rawText.split("\\r?\\n")) {
            String line = rawLine.trim();
            if (line.isEmpty() || line.startsWith("#") || line.startsWith("//")) {
                continue;
            }
            String[] parts = line.split("\\s*[|｜,，]\\s*", -1);
            String token = parts.length > 0 ? parts[0].trim() : "";
            if (token.isEmpty()) {
                continue;
            }
            String explicit = parts.length >= 2 ? parts[1].trim().replaceAll("/+$", "") : "";
            String lower = explicit.toLowerCase(Locale.ROOT);
            boolean hasUrl = lower.startsWith("http://") || lower.startsWith("https://");
            String effectiveBase = hasUrl ? explicit : defaultBase;
            if (ToolKeyPool.isDeepSeekHost(effectiveBase)) {
                appendKey(out, token, searchTargetUrl(effectiveBase), resolver);
            } else if (!hasUrl && mainIsDeepSeek && effectiveBase.toLowerCase(Locale.ROOT).contains("qiban.app")) {
                appendKey(out, token, ToolKeyPool.MANAGED_POOL_URL, resolver);
            }
        }
    }

    private static String searchTargetUrl(String base) {
        String trimmed = base.trim().replaceAll("/+$", "");
        if (trimmed.endsWith("/v1")) {
            return trimmed + "/tools/search";
        }
        return trimmed + "/v1/tools/search";
    }

    private static JSONObject parseObject(String raw) {
        if (raw == null || raw.trim().isEmpty()) {
            return null;
        }
        try {
            return new JSONObject(raw);
        } catch (Exception e) {
            return null;
        }
    }

    private static String firstUrl(JSONObject obj) {
        for (String k : List.of("baseUrl", "url", "serverUrl", "endpoint")) {
            String v = obj.optString(k, "").trim();
            if (!v.isEmpty()) {
                return v;
            }
        }
        return "";
    }

    private static String firstSecret(JSONObject obj) {
        for (String k : List.of("apiKey", "api_key")) {
            String v = obj.optString(k, "").trim();
            if (!v.isEmpty()) {
                return v;
            }
        }
        return "";
    }
}
