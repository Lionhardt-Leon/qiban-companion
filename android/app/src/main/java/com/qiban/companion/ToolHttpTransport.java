package com.qiban.companion;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.zip.GZIPInputStream;
import java.util.zip.InflaterInputStream;

/**
 * Pure-JVM (zero android.*) injectable bounded HTTP transport with SSRF DNS enforcement
 * and redirect blocking shared by all Wave 4A tool services.
 */
interface ToolHttpTransport {
    final class HttpResponse {
        final int statusCode;
        final Map<String, String> headers;
        final byte[] body;

        HttpResponse(int statusCode, Map<String, String> headers, byte[] body) {
            this.statusCode = statusCode;
            this.headers = headers != null ? headers : Map.of();
            this.body = body != null ? body : new byte[0];
        }
    }

    HttpResponse send(String method, String url, Map<String, String> headers, byte[] body, int maxBytes)
            throws IOException;

    default HttpResponse sendAllowingRedirectStatus(
            String method, String url, Map<String, String> headers, byte[] body, int maxBytes
    ) throws IOException {
        return send(method, url, headers, body, maxBytes);
    }

    default HttpResponse sendWithTimeout(
            String method, String url, Map<String, String> headers, byte[] body, int maxBytes, int timeoutMs
    ) throws IOException {
        return send(method, url, headers, body, maxBytes);
    }

    final class Default implements ToolHttpTransport {
        private final int connectTimeoutMs;
        private final int readTimeoutMs;
        private final boolean enforceDnsSsrf;

        Default() {
            this(10_000, 15_000, true);
        }

        Default(int connectTimeoutMs, int readTimeoutMs, boolean enforceDnsSsrf) {
            this.connectTimeoutMs = connectTimeoutMs;
            this.readTimeoutMs = readTimeoutMs;
            this.enforceDnsSsrf = enforceDnsSsrf;
        }

        @Override
        public HttpResponse send(String method, String url, Map<String, String> headers, byte[] body, int maxBytes)
                throws IOException {
            return sendInternal(method, url, headers, body, maxBytes, false, connectTimeoutMs, readTimeoutMs);
        }

        @Override
        public HttpResponse sendAllowingRedirectStatus(
                String method, String url, Map<String, String> headers, byte[] body, int maxBytes
        ) throws IOException {
            return sendInternal(method, url, headers, body, maxBytes, true, connectTimeoutMs, readTimeoutMs);
        }

        @Override
        public HttpResponse sendWithTimeout(
                String method, String url, Map<String, String> headers, byte[] body, int maxBytes, int timeoutMs
        ) throws IOException {
            int eff = Math.max(500, timeoutMs);
            return sendInternal(method, url, headers, body, maxBytes, false, eff, eff);
        }

        private HttpResponse sendInternal(
                String method,
                String url,
                Map<String, String> headers,
                byte[] body,
                int maxBytes,
                boolean returnRedirects,
                int connTimeout,
                int readTimeout
        ) throws IOException {
            URI uri = ToolUrlGuard.validatePublicHttpUrl(url);
            boolean fakeIpBypass = false;
            if (enforceDnsSsrf) {
                ToolUrlGuard.DnsValidationResult dns = ToolUrlGuard.validateResolvedHostIpsResult(uri.getHost());
                if (dns.blockedReason != null) {
                    throw new ToolUrlGuard.BlockedUrlException("blocked_ssrf: " + dns.blockedReason, true);
                }
                fakeIpBypass = dns.fakeIpBypass;
            }
            HttpURLConnection conn = (HttpURLConnection) uri.toURL().openConnection();
            conn.setConnectTimeout(connTimeout);
            conn.setReadTimeout(readTimeout);
            conn.setUseCaches(false);
            conn.setInstanceFollowRedirects(false);
            conn.setRequestMethod(method);
            if (headers != null) {
                for (Map.Entry<String, String> e : headers.entrySet()) {
                    conn.setRequestProperty(e.getKey(), e.getValue());
                }
            }
            try {
                if (body != null && body.length > 0) {
                    conn.setDoOutput(true);
                    conn.setFixedLengthStreamingMode(body.length);
                    try (OutputStream out = conn.getOutputStream()) {
                        out.write(body);
                    }
                }
                int status = conn.getResponseCode();
                Map<String, String> respHeaders = new LinkedHashMap<>();
                for (Map.Entry<String, List<String>> e : conn.getHeaderFields().entrySet()) {
                    if (e.getKey() != null && e.getValue() != null) {
                        respHeaders.put(e.getKey().toLowerCase(Locale.ROOT), String.join(",", e.getValue()));
                    }
                }
                if (fakeIpBypass) {
                    respHeaders.put("x-qiban-fakeip-bypass", "1");
                }
                if (status >= 300 && status < 400) {
                    if (returnRedirects) {
                        return new HttpResponse(status, respHeaders, new byte[0]);
                    }
                    throw new IOException("redirect blocked for security");
                }
                long declared = conn.getContentLengthLong();
                if (declared > maxBytes) {
                    throw new IOException("response exceeds size limit");
                }
                InputStream in = status < 400 ? conn.getInputStream() : conn.getErrorStream();
                in = unwrapContentEncoding(in, respHeaders.get("content-encoding"));
                byte[] bytes = readBounded(in, maxBytes);
                return new HttpResponse(status, respHeaders, bytes);
            } finally {
                conn.disconnect();
            }
        }

        private static InputStream unwrapContentEncoding(InputStream in, String encoding) throws IOException {
            if (in == null || encoding == null || encoding.isEmpty()) {
                return in;
            }
            String lower = encoding.toLowerCase(Locale.ROOT);
            if (lower.contains("gzip")) {
                return new GZIPInputStream(in);
            }
            if (lower.contains("deflate")) {
                return new InflaterInputStream(in);
            }
            return in;
        }

        private static byte[] readBounded(InputStream in, int maxBytes) throws IOException {
            if (in == null) {
                return new byte[0];
            }
            try (InputStream stream = in) {
                ByteArrayOutputStream out = new ByteArrayOutputStream(Math.min(maxBytes, 16_384));
                byte[] buf = new byte[8192];
                int n;
                int total = 0;
                while ((n = stream.read(buf)) != -1) {
                    total += n;
                    if (total > maxBytes) {
                        throw new IOException("response exceeds size limit");
                    }
                    out.write(buf, 0, n);
                }
                return out.toByteArray();
            }
        }
    }
}
