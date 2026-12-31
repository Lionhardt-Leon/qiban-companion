package com.qiban.companion;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Pure-JVM (zero {@code android.*}) customization model, upgrade migration, and anti-lockout
 * policy for the Android Home Edge Quick Rail. Mirrors iOS {@code EdgeQuickRailConfig.swift} 1:1.
 */
final class EdgeQuickRailConfig {
    static final int CURRENT_VERSION = 1;
    static final String PREF_KEY = "edgeQuickRailConfigV1";

    record Slot(String id, String title, String glyph, boolean coreEntry) {}

    record Snapshot(int version, List<String> knownSlotIds, List<String> orderIds, List<String> hiddenIds) {
        List<Slot> orderedSlots() {
            List<Slot> out = new ArrayList<>(orderIds.size());
            for (String id : orderIds) {
                Slot s = REGISTRY.get(id);
                if (s != null) {
                    out.add(s);
                }
            }
            return Collections.unmodifiableList(out);
        }

        List<Slot> visibleSlots() {
            Set<String> hiddenSet = new LinkedHashSet<>(hiddenIds);
            List<Slot> out = new ArrayList<>(orderIds.size());
            for (String id : orderIds) {
                Slot s = hiddenSet.contains(id) ? null : REGISTRY.get(id);
                if (s != null) {
                    out.add(s);
                }
            }
            if (out.isEmpty()) {
                out.add(REGISTRY.get("chat"));
            }
            return Collections.unmodifiableList(out);
        }

        boolean isVisible(String slotId) {
            return REGISTRY.containsKey(slotId) && !hiddenIds.contains(slotId);
        }

        boolean canHide(String slotId) {
            Slot slot = REGISTRY.get(slotId);
            if (slot == null) return false;
            if (!isVisible(slotId)) return true;
            List<Slot> visible = visibleSlots();
            if (visible.size() <= 1) return false;
            if (!slot.coreEntry()) return true;
            return visible.stream().filter(Slot::coreEntry).count() > 1;
        }
    }

    static final List<Slot> DEFAULT_SLOTS = List.of(
            new Slot("chat", "通讯", "💬", true),
            new Slot("office", "办公", "💼", true),
            new Slot("partner", "伙伴", "✦", false),
            new Slot("stage", "舞台", "◈", false),
            new Slot("ar", "AR", "◎", false),
            new Slot("table", "牌桌", "♠", false),
            new Slot("settings", "设置", "⚙", true)
    );

    static final List<String> DEFAULT_ORDER_IDS;
    private static final Map<String, Slot> REGISTRY;

    static {
        List<String> ids = new ArrayList<>(DEFAULT_SLOTS.size());
        Map<String, Slot> reg = new LinkedHashMap<>();
        for (Slot slot : DEFAULT_SLOTS) {
            ids.add(slot.id());
            reg.put(slot.id(), slot);
        }
        DEFAULT_ORDER_IDS = Collections.unmodifiableList(ids);
        REGISTRY = Collections.unmodifiableMap(reg);
    }

    private EdgeQuickRailConfig() {}

    static Slot slotById(String id) {
        return id == null ? null : REGISTRY.get(id);
    }

    static Snapshot defaultSnapshot() {
        return new Snapshot(CURRENT_VERSION, DEFAULT_ORDER_IDS, DEFAULT_ORDER_IDS, List.of());
    }

    static Snapshot normalize(List<String> rawOrder, List<String> rawHidden, List<String> rawKnown) {
        List<String> order = new ArrayList<>(DEFAULT_SLOTS.size());
        Set<String> seen = new LinkedHashSet<>();
        addKnownIds(rawOrder, seen, order);

        Set<String> knownSet = new LinkedHashSet<>();
        if (rawKnown != null && !rawKnown.isEmpty()) {
            addKnownIds(rawKnown, knownSet, null);
        } else {
            knownSet.addAll(order);
        }
        if (!seen.contains("office")) {
            int chatIdx = order.indexOf("chat");
            order.add(chatIdx >= 0 ? chatIdx + 1 : 0, "office");
            seen.add("office");
        }
        for (String id : DEFAULT_ORDER_IDS) {
            if (seen.add(id)) {
                order.add(id);
            }
        }

        Set<String> hiddenSet = new LinkedHashSet<>();
        addKnownIds(rawHidden, hiddenSet, null);
        Set<String> originalSet = rawOrder == null ? Set.of() : new LinkedHashSet<>(rawOrder);
        for (String id : DEFAULT_ORDER_IDS) {
            if (!knownSet.contains(id) && !originalSet.contains(id)) {
                hiddenSet.remove(id);
            }
        }
        ensureCoreVisible(order, hiddenSet);

        List<String> orderedHidden = new ArrayList<>();
        for (String id : order) {
            if (hiddenSet.contains(id)) {
                orderedHidden.add(id);
            }
        }
        return new Snapshot(
                CURRENT_VERSION,
                DEFAULT_ORDER_IDS,
                Collections.unmodifiableList(order),
                Collections.unmodifiableList(orderedHidden)
        );
    }

    static Snapshot setVisible(Snapshot current, String slotId, boolean visible) {
        Snapshot base = current == null ? defaultSnapshot() : current;
        if (slotId == null || !REGISTRY.containsKey(slotId) || (!visible && !base.canHide(slotId))) {
            return base;
        }
        List<String> nextHidden = new ArrayList<>(base.hiddenIds());
        if (visible) {
            nextHidden.remove(slotId);
        } else if (!nextHidden.contains(slotId)) {
            nextHidden.add(slotId);
        }
        return normalize(base.orderIds(), nextHidden, DEFAULT_ORDER_IDS);
    }

    static Snapshot moveSlot(Snapshot current, String slotId, int delta) {
        Snapshot base = current == null ? defaultSnapshot() : current;
        int idx = slotId == null ? -1 : base.orderIds().indexOf(slotId);
        int target = idx + delta;
        if (delta == 0 || idx < 0 || target < 0 || target >= base.orderIds().size()) {
            return base;
        }
        List<String> nextOrder = new ArrayList<>(base.orderIds());
        nextOrder.add(target, nextOrder.remove(idx));
        return normalize(nextOrder, base.hiddenIds(), DEFAULT_ORDER_IDS);
    }

    static Snapshot fromJson(String rawJson) {
        if (rawJson == null || rawJson.trim().isEmpty()) {
            return defaultSnapshot();
        }
        try {
            JSONObject obj = new JSONObject(rawJson);
            return normalize(
                    readStrings(obj.optJSONArray("order")),
                    readStrings(obj.optJSONArray("hidden")),
                    obj.has("knownSlots") ? readStrings(obj.optJSONArray("knownSlots")) : null
            );
        } catch (Exception ignored) {
            return defaultSnapshot();
        }
    }

    static String toJson(Snapshot snapshot) {
        Snapshot s = snapshot == null ? defaultSnapshot() : snapshot;
        JSONObject obj = new JSONObject();
        try {
            obj.put("version", s.version());
            obj.put("knownSlots", new JSONArray(s.knownSlotIds()));
            obj.put("order", new JSONArray(s.orderIds()));
            obj.put("hidden", new JSONArray(s.hiddenIds()));
        } catch (Exception ignored) {
        }
        return obj.toString();
    }

    private static void addKnownIds(List<String> source, Set<String> set, List<String> list) {
        if (source == null) {
            return;
        }
        for (String raw : source) {
            if (raw != null && REGISTRY.containsKey(raw) && set.add(raw) && list != null) {
                list.add(raw);
            }
        }
    }

    private static void ensureCoreVisible(List<String> order, Set<String> hiddenSet) {
        for (String id : order) {
            Slot s = REGISTRY.get(id);
            if (s != null && s.coreEntry() && !hiddenSet.contains(id)) return;
        }
        if (order.contains("chat")) {
            hiddenSet.remove("chat");
            return;
        }
        for (String id : order) {
            Slot s = REGISTRY.get(id);
            if (s != null && s.coreEntry()) {
                hiddenSet.remove(id);
                return;
            }
        }
    }

    private static List<String> readStrings(JSONArray arr) {
        List<String> out = new ArrayList<>();
        if (arr == null) return out;
        for (int i = 0; i < arr.length(); i++) {
            String val = arr.optString(i, "");
            if (!val.isEmpty()) out.add(val);
        }
        return out;
    }
}
