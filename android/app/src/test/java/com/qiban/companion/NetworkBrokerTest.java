package com.qiban.companion;

import org.json.JSONObject;
import org.junit.Test;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;

public final class NetworkBrokerTest {

    private static final class FakeHttpConnection extends HttpURLConnection {
        final int statusCode;
        final InputStream bodyStream;
        final InputStream errStream;
        final Map<String, List<String>> respHeaders;
        final ByteArrayOutputStream written = new ByteArrayOutputStream();
        final AtomicInteger disconnectCalls = new AtomicInteger(0);
        boolean streamClosed = false;

        FakeHttpConnection(URL u, int status, InputStream body, InputStream err, Map<String, List<String>> headers) {
            super(u);
            this.statusCode = status;
            this.bodyStream = body;
            this.errStream = err;
            this.respHeaders = headers;
        }

        private InputStream tracked(InputStream raw) {
            if (raw == null) return null;
            return new InputStream() {
                @Override public int read() throws IOException { return raw.read(); }
                @Override public int read(byte[] b, int off, int len) throws IOException { return raw.read(b, off, len); }
                @Override public void close() throws IOException { streamClosed = true; raw.close(); }
            };
        }

        @Override public int getResponseCode() { return statusCode; }
        @Override public InputStream getInputStream() { return tracked(bodyStream); }
        @Override public InputStream getErrorStream() { return tracked(errStream); }
        @Override public OutputStream getOutputStream() { return written; }
        @Override public Map<String, List<String>> getHeaderFields() { return respHeaders; }
        @Override public void disconnect() { disconnectCalls.incrementAndGet(); }
        @Override public boolean usingProxy() { return false; }
        @Override public void connect() {}
    }

    private static NetworkBroker brokerWith(FakeHttpConnection conn) {
        return new NetworkBroker(null, null, uri -> conn);
    }

    @Test
    public void exchangePreservesKeepAlivePoolOnDrained200And4xx() throws Exception {
        byte[] payload = "{\"ok\":true}".getBytes(StandardCharsets.UTF_8);
        FakeHttpConnection okConn = new FakeHttpConnection(
                new URL("https://api.example.com/v1/chat/completions"),
                200,
                new ByteArrayInputStream(payload),
                null,
                Map.of("Content-Type", List.of("application/json"))
        );
        byte[] result = brokerWith(okConn).exchange(
                "https://api.example.com/v1/chat/completions",
                Collections.emptyMap(),
                "{}".getBytes(StandardCharsets.UTF_8),
                "POST",
                4096
        );
        assertEquals("{\"ok\":true}", new String(result, StandardCharsets.UTF_8));
        assertTrue("input stream must be closed to return socket to OkHttp pool", okConn.streamClosed);
        assertEquals("normal completed exchange must NOT call disconnect()", 0, okConn.disconnectCalls.get());
        assertFalse("redirects must stay disabled", okConn.getInstanceFollowRedirects());

        byte[] errPayload = "{\"error\":\"bad key sk-secret123456\"}".getBytes(StandardCharsets.UTF_8);
        FakeHttpConnection errConn = new FakeHttpConnection(
                new URL("https://api.example.com/v1/chat/completions"),
                401,
                null,
                new ByteArrayInputStream(errPayload),
                Map.of("Content-Type", List.of("application/json"))
        );
        try {
            brokerWith(errConn).exchange("https://api.example.com/v1/chat/completions", Collections.emptyMap(), null, "GET", 4096);
            fail("expected HTTP 401 IOException");
        } catch (IOException expected) {
            assertTrue(expected.getMessage().contains("401"));
            assertFalse("error detail must redact sk- keys", expected.getMessage().contains("sk-secret123456"));
        }
        assertTrue(errConn.streamClosed);
        assertEquals("fully drained 4xx ErrorStream keeps connection pooled", 0, errConn.disconnectCalls.get());
    }

    @Test
    public void exchangeDisconnectsOnOversizeRedirectAndReadException() throws Exception {
        // 1. Oversize body stops before draining stream -> MUST disconnect
        FakeHttpConnection oversizeConn = new FakeHttpConnection(
                new URL("https://api.example.com/big"),
                200,
                new ByteArrayInputStream(new byte[256]),
                null,
                Collections.emptyMap()
        );
        try {
            brokerWith(oversizeConn).exchange("https://api.example.com/big", Collections.emptyMap(), null, "GET", 64);
            fail("expected oversize error");
        } catch (IOException expected) {
            assertTrue(expected.getMessage().contains("上限"));
        }
        assertEquals("oversize undrained stream must disconnect()", 1, oversizeConn.disconnectCalls.get());

        // 2. 3xx redirect -> MUST reject and disconnect
        FakeHttpConnection redirConn = new FakeHttpConnection(
                new URL("https://api.example.com/redir"),
                302,
                new ByteArrayInputStream(new byte[0]),
                null,
                Collections.emptyMap()
        );
        try {
            brokerWith(redirConn).exchange("https://api.example.com/redir", Collections.emptyMap(), null, "GET", 4096);
            fail("expected 3xx redirect rejection");
        } catch (IOException expected) {
            assertTrue(expected.getMessage().contains("重定向"));
        }
        assertEquals("redirect rejection must disconnect()", 1, redirConn.disconnectCalls.get());

        // 3. Mid-stream IOException -> MUST disconnect
        InputStream broken = new InputStream() {
            @Override public int read() throws IOException { throw new IOException("socket reset"); }
        };
        FakeHttpConnection errReadConn = new FakeHttpConnection(
                new URL("https://api.example.com/broken"),
                200,
                broken,
                null,
                Collections.emptyMap()
        );
        try {
            brokerWith(errReadConn).exchange("https://api.example.com/broken", Collections.emptyMap(), null, "GET", 4096);
            fail("expected socket reset");
        } catch (IOException expected) {
            assertTrue(expected.getMessage().contains("socket reset"));
        }
        assertEquals("read exception must disconnect()", 1, errReadConn.disconnectCalls.get());
    }

    @Test
    public void fetchPreservesKeepAliveOnCleanSSEAndDisconnectsOnAbortOrSSRF() throws Exception {
        // 1. Clean SSE stream completion preserves Keep-Alive pool (disconnect == 0)
        byte[] sseBytes = "data: {\"choices\":[{\"delta\":{\"content\":\"hi\"}}]}\n\ndata: [DONE]\n\n".getBytes(StandardCharsets.UTF_8);
        Map<String, List<String>> sseHeaders = new LinkedHashMap<>();
        sseHeaders.put("Content-Type", List.of("text/event-stream; charset=utf-8"));
        FakeHttpConnection sseConn = new FakeHttpConnection(
                new URL("https://api.example.com/v1/chat/completions"),
                200,
                new ByteArrayInputStream(sseBytes),
                null,
                sseHeaders
        );
        List<String> eventTypes = new ArrayList<>();
        NetworkBroker sseBroker = brokerWith(sseConn);
        sseBroker.fetch(new JSONObject().put("id", "req-sse-1").put("url", "https://api.example.com/v1/chat/completions").put("method", "GET"), ev -> eventTypes.add(ev.getString("type")));
        assertEquals(List.of("fetchHeaders", "fetchChunk", "fetchEnd"), eventTypes);
        assertTrue(sseConn.streamClosed);
        assertEquals("cleanly drained SSE fetch must preserve Keep-Alive", 0, sseConn.disconnectCalls.get());

        // 2. Active abort() mid-stream disconnects immediately
        final NetworkBroker[] holder = new NetworkBroker[1];
        InputStream abortingStream = new InputStream() {
            private int step = 0;
            @Override public int read(byte[] b, int off, int len) {
                if (step++ == 0) {
                    holder[0].abort("req-abort-1");
                    b[off] = 'x';
                    return 1;
                }
                return -1;
            }
            @Override public int read() { return -1; }
        };
        FakeHttpConnection abortConn = new FakeHttpConnection(
                new URL("https://api.example.com/v1/stream"),
                200,
                abortingStream,
                null,
                sseHeaders
        );
        holder[0] = brokerWith(abortConn);
        try {
            holder[0].fetch(new JSONObject().put("id", "req-abort-1").put("url", "https://api.example.com/v1/stream").put("method", "GET"), ev -> {});
            fail("expected InterruptedException on abort");
        } catch (InterruptedException expected) {
            // Expected
        }
        assertTrue("aborted fetch must disconnect()", abortConn.disconnectCalls.get() >= 1);

        // 3. SSRF protection rejects loopback & link-local before opening any socket
        AtomicInteger openCount = new AtomicInteger(0);
        NetworkBroker ssrfBroker = new NetworkBroker(null, null, (URI u) -> {
            openCount.incrementAndGet();
            throw new AssertionError("SSRF host must never open connection: " + u);
        });
        for (String bad : new String[]{"http://127.0.0.1:8080/a", "http://localhost/b", "http://169.254.169.254/latest", "http://[::1]/c"}) {
            try {
                ssrfBroker.exchange(bad, Collections.emptyMap(), null, "GET", 1024);
                fail("expected SSRF rejection for " + bad);
            } catch (IOException expected) {
                assertTrue(expected.getMessage().contains("网络地址无效"));
            }
        }
        assertEquals(0, openCount.get());
    }

    @Test
    public void managedPayloadPreservesExplicitModelTemperatureAndMaxTokens() throws Exception {
        JSONObject proReq = new JSONObject()
                .put("model", "deepseek-v4-pro")
                .put("temperature", 1.25)
                .put("max_tokens", 4096);
        JSONObject resolvedPro = NetworkBroker.resolveManagedPayload(proReq, "deepseek-v4-flash", 0.7);
        assertEquals("deepseek-v4-pro", resolvedPro.getString("model"));
        assertEquals(1.25, resolvedPro.getDouble("temperature"), 0.0001);
        assertEquals(4096, resolvedPro.getInt("max_tokens"));

        JSONObject lightReq = new JSONObject()
                .put("model", "deepseek-v4-flash")
                .put("temperature", 0.2)
                .put("max_tokens", 600);
        JSONObject resolvedLight = NetworkBroker.resolveManagedPayload(lightReq, "deepseek-v4-pro", 0.9);
        assertEquals("deepseek-v4-flash", resolvedLight.getString("model"));
        assertEquals(0.2, resolvedLight.getDouble("temperature"), 0.0001);
        assertEquals(600, resolvedLight.getInt("max_tokens"));

        JSONObject fallbackReq = new JSONObject().put("model", "qiban-chat");
        JSONObject resolvedFallback = NetworkBroker.resolveManagedPayload(fallbackReq, "deepseek-v4-flash", 0.85);
        assertEquals("deepseek-v4-flash", resolvedFallback.getString("model"));
        assertEquals(0.85, resolvedFallback.getDouble("temperature"), 0.0001);

        JSONObject emptyReq = new JSONObject().put("model", "   ");
        JSONObject resolvedEmpty = NetworkBroker.resolveManagedPayload(emptyReq, "deepseek-chat", 0.7);
        assertEquals("deepseek-chat", resolvedEmpty.getString("model"));
        assertEquals(0.7, resolvedEmpty.getDouble("temperature"), 0.0001);
    }
}
