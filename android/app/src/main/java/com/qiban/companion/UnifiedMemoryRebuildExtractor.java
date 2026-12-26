package com.qiban.companion;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Pure-JVM extractor converting ArchiveStore JSON and chat-state structured memory / RPG store
 * JSON into normalized PreparedItem records for UnifiedMemoryIndex rebuilds.
 */
final class UnifiedMemoryRebuildExtractor {
    private static final String[][] WORLD_MEMORY_FIELDS = {
            {"chronicle", "世界编年史"},
            {"npcs", "NPC人物志"},
            {"milestones", "关键里程碑与刻痕"}
    };

    private UnifiedMemoryRebuildExtractor() {}

    static List<UnifiedMemoryCore.PreparedItem> extract(
            JSONObject archive,
            String structuredMemoryJson,
            String rpgStoreJson,
            long nowSec
    ) {
        LinkedHashMap<String, UnifiedMemoryCore.PreparedItem> byId = new LinkedHashMap<>();
        if (archive != null) {
            extractArchiveSections(byId, archive, nowSec);
        }
        addStructuredChatMemories(byId, structuredMemoryJson, nowSec);
        addRpgStoreMemories(byId, rpgStoreJson, nowSec);
        return new ArrayList<>(byId.values());
    }

    static List<UnifiedMemoryCore.PreparedItem> extractMemoryLines(
            String text,
            String personaID,
            String scope,
            String source,
            double importance,
            long nowSec
    ) {
        if (text == null || text.isEmpty()) {
            return List.of();
        }
        String key = UnifiedMemoryCore.normalizePersonaID(personaID);
        String normScope = UnifiedMemoryCore.normalizeScope(scope);
        String normSource = (source == null || source.trim().isEmpty())
                ? "memory"
                : UnifiedMemoryCore.truncate(source.trim(), UnifiedMemoryCore.MAX_SOURCE_CHARS);
        List<UnifiedMemoryCore.PreparedItem> out = new ArrayList<>();
        String[] lines = text.split("\\R");
        int idx = 0;
        for (String raw : lines) {
            String line = raw.trim();
            if (line.isEmpty()) {
                continue;
            }
            if (idx >= 200) {
                break;
            }
            UnifiedMemoryCore.PreparedItem item = UnifiedMemoryCore.prepareItem(
                    normSource + ":" + key + ":" + idx,
                    key,
                    normScope,
                    normSource,
                    line,
                    importance,
                    nowSec,
                    nowSec
            );
            if (item != null) {
                out.add(item);
            }
            idx++;
        }
        return out;
    }

    private static void extractArchiveSections(
            LinkedHashMap<String, UnifiedMemoryCore.PreparedItem> byId,
            JSONObject archive,
            long nowSec
    ) {
        String activePersona = resolveActivePersona(archive);
        JSONObject personaConvs = archive.optJSONObject("personaConversations");
        if (personaConvs != null) {
            for (Iterator<?> it = personaConvs.keys(); it.hasNext(); ) {
                String key = String.valueOf(it.next());
                JSONObject conv = personaConvs.optJSONObject(key);
                if (conv != null) {
                    addConversationItems(byId, conv.optString("memories", ""), conv.optJSONArray("diary"), key, "", nowSec);
                }
            }
        }
        addConversationItems(byId, archive.optString("memories", ""), archive.optJSONArray("diary"), activePersona, "", nowSec);

        Map<String, String> ownerBySession = new HashMap<>();
        JSONArray sessions = archive.optJSONArray("conversationSessions");
        if (sessions != null) {
            for (int i = 0; i < sessions.length(); i++) {
                JSONObject meta = sessions.optJSONObject(i);
                if (meta != null && !meta.optString("id", "").isEmpty()) {
                    ownerBySession.put(meta.optString("id"), meta.optString("personaKey", activePersona));
                }
            }
        }
        JSONObject histories = archive.optJSONObject("sessionHistories");
        if (histories != null) {
            for (Iterator<?> it = histories.keys(); it.hasNext(); ) {
                String sid = String.valueOf(it.next());
                JSONObject conv = histories.optJSONObject(sid);
                if (conv != null) {
                    String owner = ownerBySession.getOrDefault(sid, activePersona);
                    addConversationItems(
                            byId,
                            conv.optString("memories", ""),
                            conv.optJSONArray("diary"),
                            owner,
                            "sess:" + sid + ":",
                            nowSec
                    );
                }
            }
        }
    }

    private static String resolveActivePersona(JSONObject archive) {
        String key = archive.optString("personaSessionKey", "").trim();
        if (!key.isEmpty()) {
            return key;
        }
        JSONObject settings = archive.optJSONObject("settings");
        JSONObject personas = settings != null ? settings.optJSONObject("personas") : null;
        String defId = personas != null ? personas.optString("defaultCardID", "").trim() : "";
        return defId.isEmpty() ? "default" : defId;
    }

    private static void addConversationItems(
            LinkedHashMap<String, UnifiedMemoryCore.PreparedItem> out,
            String memories,
            JSONArray diary,
            String personaID,
            String prefix,
            long nowSec
    ) {
        for (UnifiedMemoryCore.PreparedItem item :
                extractMemoryLines(memories, personaID, "private", prefix + "memory", 1.2, nowSec)) {
            out.put(item.id(), item);
        }
        if (diary == null) {
            return;
        }
        for (int i = 0; i < diary.length(); i++) {
            JSONObject entry = diary.optJSONObject(i);
            if (entry == null) {
                continue;
            }
            String eid = entry.optString("id", "").trim();
            String text = entry.optString("text", "");
            if (eid.isEmpty() || text.trim().isEmpty()) {
                continue;
            }
            long ts = entry.has("createdAt")
                    ? UnifiedMemoryCore.swiftSecondsToUnixSeconds(entry.optDouble("createdAt", Double.NaN), nowSec)
                    : nowSec;
            putPrepared(out, "diary:" + eid, personaID, "private", "diary", text, 1.0, ts, nowSec);
        }
    }

    private static void addStructuredChatMemories(
            LinkedHashMap<String, UnifiedMemoryCore.PreparedItem> out,
            String rawJson,
            long nowSec
    ) {
        if (rawJson == null || rawJson.trim().isEmpty()) {
            return;
        }
        try {
            JSONArray list = new JSONArray(rawJson);
            for (int i = 0; i < list.length(); i++) {
                JSONObject item = list.optJSONObject(i);
                if (item == null || !item.optBoolean("enabled", true)) {
                    continue;
                }
                String id = item.optString("id", "").trim();
                String content = item.optString("content", "");
                if (id.isEmpty() || content.trim().isEmpty()) {
                    continue;
                }
                String rawScope = item.optString("scope", "global").trim();
                if (rawScope.startsWith("rpg:")) {
                    continue;
                }
                boolean isGlobal = rawScope.isEmpty() || "global".equals(rawScope) || "all".equals(rawScope);
                String scope = isGlobal ? "global" : (rawScope.startsWith("group:") ? rawScope : "private");
                String pid = isGlobal
                        ? "global"
                        : (rawScope.startsWith("group:") ? "" : UnifiedMemoryCore.normalizePersonaID(rawScope));
                double weight = item.optDouble("weight", 60.0);
                double imp = Double.isFinite(weight) ? Math.max(0.2, Math.min(2.0, weight / 50.0)) : 1.2;
                long ts = UnifiedMemoryCore.millisToUnixSeconds(item.optDouble("createdAt", Double.NaN), nowSec);
                String title = item.optString("title", "").trim();
                String text = (title.isEmpty() || content.startsWith(title)) ? content : (title + "：" + content);
                putPrepared(out, "chat:" + id, pid, scope, "chat", text, imp, ts, nowSec);
            }
        } catch (Exception ignored) {
        }
    }

    private static void addRpgStoreMemories(
            LinkedHashMap<String, UnifiedMemoryCore.PreparedItem> out,
            String rawJson,
            long nowSec
    ) {
        if (rawJson == null || rawJson.trim().isEmpty()) {
            return;
        }
        try {
            JSONObject rpgObj = new JSONObject(rawJson);
            JSONObject campaigns = rpgObj.optJSONObject("campaigns");
            if (campaigns == null) {
                return;
            }
            for (Iterator<?> it = campaigns.keys(); it.hasNext(); ) {
                String campID = String.valueOf(it.next());
                if (campID == null || campID.isEmpty()) {
                    continue;
                }
                JSONObject camp = campaigns.optJSONObject(campID);
                if (camp == null) {
                    continue;
                }
                String scope = "rpg:" + campID;
                addRpgKbEntries(out, camp.optJSONArray("kbEntries"), scope, nowSec);
                addWorldMemoryFields(out, camp.optJSONObject("worldMemory"), scope, "wm_camp_", 1.5, nowSec);
            }
            JSONObject slots = rpgObj.optJSONObject("slots");
            if (slots != null) {
                for (Iterator<?> it = slots.keys(); it.hasNext(); ) {
                    String slotID = String.valueOf(it.next());
                    JSONObject slot = slots.optJSONObject(slotID);
                    if (slot == null) {
                        continue;
                    }
                    String campID = slot.optString("campaignId", "").trim();
                    if (campID.isEmpty() || !campaigns.has(campID)) {
                        continue;
                    }
                    addWorldMemoryFields(
                            out,
                            slot.optJSONObject("worldMemory"),
                            "rpg:" + campID,
                            "wm_" + slotID + "_",
                            1.6,
                            nowSec
                    );
                }
            }
        } catch (Exception ignored) {
        }
    }

    private static void addRpgKbEntries(
            LinkedHashMap<String, UnifiedMemoryCore.PreparedItem> out,
            JSONArray kbs,
            String scope,
            long nowSec
    ) {
        if (kbs == null) {
            return;
        }
        for (int i = 0; i < kbs.length(); i++) {
            JSONObject kb = kbs.optJSONObject(i);
            if (kb == null || !kb.optBoolean("enabled", true)) {
                continue;
            }
            String kbID = kb.optString("id", "").trim();
            String content = kb.optString("content", "");
            if (kbID.isEmpty() || content.trim().isEmpty()) {
                continue;
            }
            String title = kb.optString("title", "").trim();
            String text = (title.isEmpty() || content.startsWith(title)) ? content : (title + "：" + content);
            double weight = kb.optDouble("weight", 75.0);
            double imp = Double.isFinite(weight) ? Math.max(0.2, Math.min(2.0, weight / 50.0)) : 1.5;
            long ts = UnifiedMemoryCore.millisToUnixSeconds(kb.optDouble("updatedAt", Double.NaN), nowSec);
            putPrepared(out, scope + ":kb_" + kbID, "", scope, "rpg", text, imp, ts, nowSec);
        }
    }

    private static void addWorldMemoryFields(
            LinkedHashMap<String, UnifiedMemoryCore.PreparedItem> out,
            JSONObject wm,
            String scope,
            String idPrefix,
            double importance,
            long nowSec
    ) {
        if (wm == null) {
            return;
        }
        for (String[] pair : WORLD_MEMORY_FIELDS) {
            String body = wm.optString(pair[0], "").trim();
            if (!body.isEmpty()) {
                putPrepared(out, scope + ":" + idPrefix + pair[0], "", scope, "rpg",
                        pair[1] + "：" + body, importance, nowSec, nowSec);
            }
        }
    }

    private static void putPrepared(
            LinkedHashMap<String, UnifiedMemoryCore.PreparedItem> out,
            String id,
            String personaID,
            String scope,
            String source,
            String content,
            double importance,
            long createdAt,
            long nowSec
    ) {
        UnifiedMemoryCore.PreparedItem item =
                UnifiedMemoryCore.prepareItem(id, personaID, scope, source, content, importance, createdAt, nowSec);
        if (item != null) {
            out.put(item.id(), item);
        }
    }
}
