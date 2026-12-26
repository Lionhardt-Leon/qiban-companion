package com.qiban.companion;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Pure-JVM (zero android.*) canonical sorted-key JSON serializer and strict deep
 * JSON equality comparator that never conflates Boolean(true/false) with Number(1/0).
 */
final class ChatMessageJsonCanonical {
    private ChatMessageJsonCanonical() {}

    static List<String> objectKeys(JSONObject obj) {
        List<String> keys = new ArrayList<>();
        if (obj == null) {
            return keys;
        }
        for (Iterator<?> it = obj.keys(); it.hasNext(); ) {
            Object next = it.next();
            if (next instanceof String s) {
                keys.add(s);
            }
        }
        return keys;
    }

    static String encodeCanonicalJson(Object value) throws ChatMessageStoreException {
        if (value == null || value == JSONObject.NULL) {
            return "null";
        }
        if (!(value instanceof JSONObject) && !(value instanceof JSONArray)) {
            throw ChatMessageStoreException.invalidJson("object is not valid JSON container");
        }
        StringBuilder sb = new StringBuilder();
        writeCanonicalValue(value, sb);
        return sb.toString();
    }

    private static void writeCanonicalValue(Object value, StringBuilder sb)
            throws ChatMessageStoreException {
        if (value == null || value == JSONObject.NULL) {
            sb.append("null");
            return;
        }
        if (value instanceof Boolean b) {
            sb.append(b ? "true" : "false");
            return;
        }
        if (value instanceof Number n) {
            double d = n.doubleValue();
            if (!Double.isFinite(d)) {
                throw ChatMessageStoreException.invalidJson("non-finite number");
            }
            sb.append(n);
            return;
        }
        if (value instanceof String s) {
            sb.append(JSONObject.quote(s));
            return;
        }
        if (value instanceof JSONArray arr) {
            sb.append('[');
            for (int i = 0; i < arr.length(); i++) {
                if (i > 0) {
                    sb.append(',');
                }
                writeCanonicalValue(arr.opt(i), sb);
            }
            sb.append(']');
            return;
        }
        if (value instanceof JSONObject obj) {
            List<String> keys = objectKeys(obj);
            Collections.sort(keys);
            sb.append('{');
            for (int i = 0; i < keys.size(); i++) {
                if (i > 0) {
                    sb.append(',');
                }
                String k = keys.get(i);
                sb.append(JSONObject.quote(k)).append(':');
                writeCanonicalValue(obj.opt(k), sb);
            }
            sb.append('}');
            return;
        }
        throw ChatMessageStoreException.invalidJson(
                "unsupported JSON value type: " + value.getClass().getSimpleName()
        );
    }

    /**
     * Strict deep JSON equality that never conflates Boolean(false/true) with Number(0/1).
     */
    static boolean jsonValuesEqual(Object lhs, Object rhs) {
        boolean lNull = lhs == null || lhs == JSONObject.NULL;
        boolean rNull = rhs == null || rhs == JSONObject.NULL;
        if (lNull || rNull) {
            return lNull && rNull;
        }
        if (lhs instanceof Boolean lb) {
            return rhs instanceof Boolean rb && lb.booleanValue() == rb.booleanValue();
        }
        if (rhs instanceof Boolean) {
            return false;
        }
        if (lhs instanceof String ls) {
            return rhs instanceof String rs && ls.equals(rs);
        }
        if (lhs instanceof Number ln && rhs instanceof Number rn) {
            if ((ln instanceof Long || ln instanceof Integer)
                    && (rn instanceof Long || rn instanceof Integer)) {
                return ln.longValue() == rn.longValue();
            }
            return Math.abs(ln.doubleValue() - rn.doubleValue()) <= 1e-9;
        }
        if (lhs instanceof JSONArray la && rhs instanceof JSONArray ra) {
            if (la.length() != ra.length()) {
                return false;
            }
            for (int i = 0; i < la.length(); i++) {
                if (!jsonValuesEqual(la.opt(i), ra.opt(i))) {
                    return false;
                }
            }
            return true;
        }
        if (lhs instanceof JSONObject lo && rhs instanceof JSONObject ro) {
            if (lo.length() != ro.length()) {
                return false;
            }
            for (String k : objectKeys(lo)) {
                if (!ro.has(k)) {
                    return false;
                }
                if (!jsonValuesEqual(lo.opt(k), ro.opt(k))) {
                    return false;
                }
            }
            return true;
        }
        return false;
    }

    static List<JSONObject> parseObjectArray(JSONObject root, String key)
            throws ChatMessageStoreException {
        if (!root.has(key) || root.isNull(key)) {
            return List.of();
        }
        Object raw = root.opt(key);
        if (!(raw instanceof JSONArray arr)) {
            throw ChatMessageStoreException.invalidPayload(key + " must be an array");
        }
        List<JSONObject> out = new ArrayList<>(arr.length());
        for (int i = 0; i < arr.length(); i++) {
            JSONObject elem = arr.optJSONObject(i);
            if (elem == null) {
                throw ChatMessageStoreException.invalidPayload(key + " element must be an object");
            }
            out.add(elem);
        }
        return out;
    }

    static Map<String, List<JSONObject>> parseMessagesMap(JSONObject root)
            throws ChatMessageStoreException {
        Map<String, List<JSONObject>> map = new LinkedHashMap<>();
        if (!root.has("messages") || root.isNull("messages")) {
            return map;
        }
        Object raw = root.opt("messages");
        if (!(raw instanceof JSONObject dict)) {
            throw ChatMessageStoreException.invalidPayload("messages must be an object");
        }
        for (String cid : objectKeys(dict)) {
            Object bucketRaw = dict.opt(cid);
            if (!(bucketRaw instanceof JSONArray arr)) {
                throw ChatMessageStoreException.invalidPayload("messages[" + cid + "] must be an array");
            }
            List<JSONObject> msgs = new ArrayList<>(arr.length());
            for (int i = 0; i < arr.length(); i++) {
                JSONObject elem = arr.optJSONObject(i);
                if (elem == null) {
                    throw ChatMessageStoreException.invalidPayload("message element must be an object");
                }
                msgs.add(elem);
            }
            map.put(cid, msgs);
        }
        return map;
    }
}
