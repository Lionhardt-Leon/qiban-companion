package com.qiban.companion;

import java.util.ArrayList;
import java.util.List;

/**
 * Pure-JVM SQL DDL statements and parameterized query builders for FTS5, FTS4, and LIKE engines.
 */
final class UnifiedMemorySqlBuilder {
    static final String SQL_CREATE_MEMORY_ITEMS =
            "CREATE TABLE IF NOT EXISTS memory_items ("
                    + "id TEXT PRIMARY KEY,"
                    + "persona_id TEXT NOT NULL,"
                    + "scope TEXT NOT NULL,"
                    + "source TEXT NOT NULL,"
                    + "content TEXT NOT NULL,"
                    + "importance REAL DEFAULT 1.0,"
                    + "created_at INTEGER NOT NULL"
                    + ");";
    static final String SQL_CREATE_MEMORY_SCOPE_IDX =
            "CREATE INDEX IF NOT EXISTS idx_memory_scope ON memory_items(scope, persona_id);";
    static final String SQL_CREATE_LIFE_LOGS =
            "CREATE TABLE IF NOT EXISTS life_logs ("
                    + "id TEXT PRIMARY KEY,"
                    + "persona_id TEXT NOT NULL,"
                    + "category TEXT NOT NULL,"
                    + "detail TEXT NOT NULL,"
                    + "created_at INTEGER NOT NULL"
                    + ");";
    static final String SQL_CREATE_LIFE_LOGS_IDX =
            "CREATE INDEX IF NOT EXISTS idx_life_logs ON life_logs(persona_id, created_at);";
    static final String SQL_CREATE_PENDING_PROACTIVE =
            "CREATE TABLE IF NOT EXISTS pending_proactive ("
                    + "id TEXT PRIMARY KEY,"
                    + "persona_id TEXT NOT NULL,"
                    + "character_name TEXT NOT NULL,"
                    + "content TEXT NOT NULL,"
                    + "fire_at INTEGER NOT NULL,"
                    + "consumed INTEGER DEFAULT 0,"
                    + "created_at INTEGER NOT NULL"
                    + ");";
    static final String SQL_CREATE_MEMORY_META =
            "CREATE TABLE IF NOT EXISTS memory_meta ("
                    + "key TEXT PRIMARY KEY,"
                    + "value TEXT NOT NULL"
                    + ");";

    static final String SQL_CREATE_FTS5 =
            "CREATE VIRTUAL TABLE IF NOT EXISTS memory_fts USING fts5(id UNINDEXED, tokens);";
    static final String SQL_PROBE_FTS5 =
            "SELECT id, bm25(memory_fts) FROM memory_fts WHERE memory_fts MATCH '\"qibanprobe\"' LIMIT 0;";

    static final String SQL_CREATE_FTS4 =
            "CREATE VIRTUAL TABLE IF NOT EXISTS memory_fts4 USING fts4(id, tokens, notindexed=id);";
    static final String SQL_PROBE_FTS4 =
            "SELECT id FROM memory_fts4 WHERE memory_fts4 MATCH 'qibanprobe*' LIMIT 0;";

    static final String SQL_CREATE_TOKENS_TABLE =
            "CREATE TABLE IF NOT EXISTS memory_tokens (id TEXT PRIMARY KEY, tokens TEXT NOT NULL);";

    static final String SQL_UPSERT_ITEM =
            "INSERT OR REPLACE INTO memory_items(id,persona_id,scope,source,content,importance,created_at) VALUES(?,?,?,?,?,?,?);";
    static final String SQL_DELETE_ITEM =
            "DELETE FROM memory_items WHERE id = ?;";
    static final String SQL_DELETE_CHAT_STRUCTURED_ITEMS =
            "DELETE FROM memory_items WHERE source = 'chat' AND id NOT LIKE 'chat:rol\\_%' ESCAPE '\\';";

    private static final int MAX_LIKE_TOKENS = 8;

    record SqlQuery(String sql, String[] args) {}

    private UnifiedMemorySqlBuilder() {}

    static String indexTableName(UnifiedMemoryCore.SearchEngine engine) {
        return switch (engine) {
            case FTS5 -> "memory_fts";
            case FTS4 -> "memory_fts4";
            case LIKE -> "memory_tokens";
            case NONE -> "";
        };
    }

    static String deleteIndexByIdSql(UnifiedMemoryCore.SearchEngine engine) {
        String table = indexTableName(engine);
        return table.isEmpty() ? "" : "DELETE FROM " + table + " WHERE id = ?;";
    }

    static String insertIndexSql(UnifiedMemoryCore.SearchEngine engine) {
        String table = indexTableName(engine);
        if (table.isEmpty()) {
            return "";
        }
        return engine == UnifiedMemoryCore.SearchEngine.LIKE
                ? "INSERT OR REPLACE INTO " + table + "(id,tokens) VALUES(?,?);"
                : "INSERT INTO " + table + "(id,tokens) VALUES(?,?);";
    }

    static String deleteIndexByScopeSql(UnifiedMemoryCore.SearchEngine engine) {
        String table = indexTableName(engine);
        return table.isEmpty()
                ? ""
                : "DELETE FROM " + table + " WHERE id IN (SELECT id FROM memory_items WHERE scope = ?);";
    }

    static String deleteIndexByPersonaScopeSourceSql(UnifiedMemoryCore.SearchEngine engine) {
        String table = indexTableName(engine);
        return table.isEmpty()
                ? ""
                : "DELETE FROM " + table
                        + " WHERE id IN (SELECT id FROM memory_items WHERE persona_id=? AND scope=? AND source=?);";
    }

    static String deleteChatStructuredIndexSql(UnifiedMemoryCore.SearchEngine engine) {
        String table = indexTableName(engine);
        return table.isEmpty()
                ? ""
                : "DELETE FROM " + table
                        + " WHERE id IN (SELECT id FROM memory_items WHERE source = 'chat' "
                        + "AND id NOT LIKE 'chat:rol\\_%' ESCAPE '\\');";
    }

    static SqlQuery buildSearchQuery(
            UnifiedMemoryCore.SearchEngine engine,
            List<String> qTokens,
            String rawScope,
            String rawPersonaID
    ) {
        if (engine == null || engine == UnifiedMemoryCore.SearchEngine.NONE || qTokens == null || qTokens.isEmpty()) {
            return null;
        }
        String normScope = UnifiedMemoryCore.normalizeScope(rawScope);
        String normPersona = UnifiedMemoryCore.normalizePersonaID(rawPersonaID);
        boolean isRpg = UnifiedMemoryCore.isRpgScope(normScope);
        boolean isGroup = normScope.startsWith("group:");

        if (engine == UnifiedMemoryCore.SearchEngine.FTS5) {
            String matchExpr = UnifiedMemoryTextRanker.buildFts5MatchExpr(qTokens);
            if (matchExpr.isEmpty()) {
                return null;
            }
            String sql = "SELECT m.id,m.persona_id,m.scope,m.source,m.content,m.importance,m.created_at,"
                    + "bm25(memory_fts),memory_fts.tokens "
                    + "FROM memory_fts JOIN memory_items m ON m.id=memory_fts.id "
                    + "WHERE memory_fts MATCH ? AND " + scopeWhereClause(isRpg, isGroup)
                    + " ORDER BY bm25(memory_fts) LIMIT 40;";
            return new SqlQuery(sql, buildFtsArgs(matchExpr, isRpg, isGroup, normScope, normPersona));
        }

        if (engine == UnifiedMemoryCore.SearchEngine.FTS4) {
            String matchExpr = UnifiedMemoryTextRanker.buildFts4MatchExpr(qTokens);
            if (matchExpr.isEmpty()) {
                return null;
            }
            String sql = "SELECT m.id,m.persona_id,m.scope,m.source,m.content,m.importance,m.created_at,"
                    + "0.0,memory_fts4.tokens "
                    + "FROM memory_fts4 JOIN memory_items m ON m.id=memory_fts4.id "
                    + "WHERE memory_fts4 MATCH ? AND " + scopeWhereClause(isRpg, isGroup)
                    + " ORDER BY m.created_at DESC LIMIT 60;";
            return new SqlQuery(sql, buildFtsArgs(matchExpr, isRpg, isGroup, normScope, normPersona));
        }

        List<String> likeTokens = qTokens.subList(0, Math.min(MAX_LIKE_TOKENS, qTokens.size()));
        StringBuilder likeClause = new StringBuilder("(");
        List<String> args = new ArrayList<>(likeTokens.size() * 2 + 2);
        for (int i = 0; i < likeTokens.size(); i++) {
            if (i > 0) {
                likeClause.append(" OR ");
            }
            String pattern = "%" + UnifiedMemoryTextRanker.escapeLikePattern(likeTokens.get(i)) + "%";
            likeClause.append("t.tokens LIKE ? ESCAPE '\\' OR LOWER(m.content) LIKE ? ESCAPE '\\'");
            args.add(pattern);
            args.add(pattern);
        }
        likeClause.append(")");
        if (isRpg || isGroup) {
            args.add(normScope);
        } else {
            args.add(normPersona);
            args.add(normPersona);
        }
        String sql = "SELECT m.id,m.persona_id,m.scope,m.source,m.content,m.importance,m.created_at,"
                + "0.0,COALESCE(t.tokens,'') "
                + "FROM memory_items m LEFT JOIN memory_tokens t ON t.id=m.id "
                + "WHERE " + likeClause + " AND " + scopeWhereClause(isRpg, isGroup)
                + " ORDER BY m.created_at DESC LIMIT 80;";
        return new SqlQuery(sql, args.toArray(new String[0]));
    }

    private static String scopeWhereClause(boolean isRpg, boolean isGroup) {
        if (isRpg) {
            return "m.scope = ?";
        }
        if (isGroup) {
            return "(m.scope = 'global' OR m.scope = ?)";
        }
        return "((m.scope = 'global' AND (m.persona_id = 'global' OR m.persona_id = '' OR m.persona_id = ?)) "
                + "OR (m.scope = 'private' AND m.persona_id = ?))";
    }

    private static String[] buildFtsArgs(
            String matchExpr,
            boolean isRpg,
            boolean isGroup,
            String normScope,
            String normPersona
    ) {
        if (isRpg || isGroup) {
            return new String[] {matchExpr, normScope};
        }
        return new String[] {matchExpr, normPersona, normPersona};
    }
}
