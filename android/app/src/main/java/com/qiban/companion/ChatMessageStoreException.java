package com.qiban.companion;

/**
 * Pure-JVM (zero android.*) typed error hierarchy for ChatMessageStore operations,
 * 100% aligned with iOS 2-3A ChatMessageStoreError.
 */
final class ChatMessageStoreException extends Exception {
    enum Kind {
        STORE_CLOSED,
        DATABASE_UNAVAILABLE,
        INVALID_JSON,
        INVALID_PAYLOAD,
        SQLITE_FAILURE,
        MIGRATION_VERIFICATION_FAILED
    }

    private final Kind kind;

    ChatMessageStoreException(Kind kind, String message) {
        super(message == null ? kind.name() : message);
        this.kind = kind;
    }

    ChatMessageStoreException(Kind kind, String message, Throwable cause) {
        super(message == null ? kind.name() : message, cause);
        this.kind = kind;
    }

    Kind kind() {
        return kind;
    }

    static ChatMessageStoreException storeClosed() {
        return new ChatMessageStoreException(Kind.STORE_CLOSED, "Chat message store is closed.");
    }

    static ChatMessageStoreException databaseUnavailable() {
        return new ChatMessageStoreException(
                Kind.DATABASE_UNAVAILABLE,
                "Chat message SQLite database is unavailable."
        );
    }

    static ChatMessageStoreException invalidJson(String detail) {
        return new ChatMessageStoreException(Kind.INVALID_JSON, "Invalid JSON payload: " + detail);
    }

    static ChatMessageStoreException invalidPayload(String detail) {
        return new ChatMessageStoreException(Kind.INVALID_PAYLOAD, "Invalid chat store payload: " + detail);
    }

    static ChatMessageStoreException sqliteFailure(String detail) {
        return new ChatMessageStoreException(Kind.SQLITE_FAILURE, "SQLite operation failed: " + detail);
    }

    static ChatMessageStoreException migrationVerificationFailed(String detail) {
        return new ChatMessageStoreException(
                Kind.MIGRATION_VERIFICATION_FAILED,
                "Chat store migration verification failed: " + detail
        );
    }
}
