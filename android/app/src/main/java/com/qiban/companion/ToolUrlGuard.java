package com.qiban.companion;

import java.io.IOException;
import java.net.InetAddress;
import java.net.URI;
import java.util.Locale;
import java.util.Set;

/**
 * Pure-JVM (zero android.*) SSRF URL & IP validator shared by
 * {@link ToolSearchFetchService}, {@link ToolMediaCacheStore}, and {@link ToolWeatherService}.
 */
final class ToolUrlGuard {
    static final int MAX_URL_LENGTH = 4096;

    private static final Set<String> FORBIDDEN_HOSTS = Set.of(
            "localhost", "localhost.localdomain", "ip6-localhost", "ip6-loopback",
            "metadata", "metadata.google.internal", "metadata.goog", "instance-data"
    );

    static final class BlockedUrlException extends IOException {
        private static final long serialVersionUID = 1L;
        final boolean ssrfBlocked;

        BlockedUrlException(String message, boolean ssrfBlocked) {
            super(message);
            this.ssrfBlocked = ssrfBlocked;
        }
    }

    static final class DnsValidationResult {
        final String blockedReason;
        final boolean fakeIpBypass;

        DnsValidationResult(String blockedReason, boolean fakeIpBypass) {
            this.blockedReason = blockedReason;
            this.fakeIpBypass = fakeIpBypass;
        }
    }

    private ToolUrlGuard() {}

    static URI validatePublicHttpUrl(String raw) throws BlockedUrlException {
        if (raw == null) {
            throw new BlockedUrlException("invalid_url: null URL", false);
        }
        String trimmed = raw.trim();
        if (trimmed.isEmpty() || trimmed.length() > MAX_URL_LENGTH) {
            throw new BlockedUrlException("invalid_url: empty or oversized URL", false);
        }
        if (trimmed.indexOf('\r') >= 0 || trimmed.indexOf('\n') >= 0) {
            throw new BlockedUrlException("invalid_url: control characters in URL", false);
        }
        URI uri;
        try {
            uri = URI.create(trimmed);
        } catch (IllegalArgumentException e) {
            throw new BlockedUrlException("invalid_url: malformed syntax", false);
        }
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        if (!"http".equals(scheme) && !"https".equals(scheme)) {
            throw new BlockedUrlException("blocked_ssrf: only http/https schemes allowed", true);
        }
        if (uri.getRawUserInfo() != null) {
            throw new BlockedUrlException("blocked_ssrf: userinfo not permitted", true);
        }
        String host = uri.getHost();
        if (host == null || host.isEmpty()) {
            throw new BlockedUrlException("invalid_url: missing host", false);
        }
        String reason = blockedHostReason(host);
        if (reason != null) {
            throw new BlockedUrlException("blocked_ssrf: " + reason, true);
        }
        return uri;
    }

    static String blockedHostReason(String rawHost) {
        if (rawHost == null) {
            return "empty host";
        }
        String host = rawHost.trim().toLowerCase(Locale.ROOT);
        if (host.startsWith("[") && host.endsWith("]")) {
            host = host.substring(1, host.length() - 1);
        }
        int zoneIdx = host.indexOf('%');
        if (zoneIdx >= 0) {
            host = host.substring(0, zoneIdx);
        }
        while (host.endsWith(".")) {
            host = host.substring(0, host.length() - 1);
        }
        if (host.isEmpty()) {
            return "empty host";
        }
        if (FORBIDDEN_HOSTS.contains(host)
                || host.endsWith(".localhost")
                || host.endsWith(".local")
                || host.endsWith(".internal")
                || host.endsWith(".home.arpa")) {
            return "internal or local hostname blocked";
        }
        byte[] ipv4 = parseCanonicalIpv4(host);
        if (ipv4 != null) {
            return isPublicIpv4(ipv4) ? null : "non-public IPv4 address blocked";
        }
        if (isNumericObfuscatedHost(host)) {
            return "obfuscated numeric IP host blocked";
        }
        if (host.indexOf(':') >= 0) {
            byte[] ipv6 = parseIpv6Literal(host);
            if (ipv6 == null) {
                return "malformed IPv6 literal blocked";
            }
            return isPublicIpv6(ipv6) ? null : "non-public IPv6 address blocked";
        }
        return null;
    }

    static String validateResolvedHostIps(String host) {
        return validateResolvedHostIpsResult(host).blockedReason;
    }

    static DnsValidationResult validateResolvedHostIpsResult(String host) {
        String direct = blockedHostReason(host);
        if (direct != null) {
            return new DnsValidationResult(direct, false);
        }
        try {
            InetAddress[] addrs = InetAddress.getAllByName(host);
            java.util.List<byte[]> rawList = new java.util.ArrayList<>(addrs.length);
            for (InetAddress addr : addrs) {
                rawList.add(addr.getAddress());
            }
            return validateResolvedIps(host, rawList);
        } catch (Exception e) {
            return new DnsValidationResult("DNS lookup failed: " + (e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage()), false);
        }
    }

    static DnsValidationResult validateResolvedIps(String host, java.util.List<byte[]> resolvedAddresses) {
        String direct = blockedHostReason(host);
        if (direct != null) {
            return new DnsValidationResult(direct, false);
        }
        boolean fakeIpBypass = false;
        if (resolvedAddresses != null) {
            for (byte[] raw : resolvedAddresses) {
                if (raw == null) {
                    continue;
                }
                if (raw.length == 4) {
                    if (isFakeIpv4(raw)) {
                        fakeIpBypass = true;
                    } else if (!isPublicIpv4(raw)) {
                        return new DnsValidationResult("resolved private/local IPv4 blocked", false);
                    }
                } else if (raw.length == 16) {
                    if (isFakeIpv6(raw)) {
                        fakeIpBypass = true;
                    } else if (!isPublicIpv6(raw)) {
                        return new DnsValidationResult("resolved private/local IPv6 blocked", false);
                    }
                }
            }
        }
        return new DnsValidationResult(null, fakeIpBypass);
    }

    static boolean isFakeIpv4(byte[] b) {
        return b != null && b.length == 4 && (b[0] & 0xff) == 198 && ((b[1] & 0xff) == 18 || (b[1] & 0xff) == 19);
    }

    static boolean isFakeIpv6(byte[] b) {
        return b != null && b.length == 16
                && hasEmbeddedIpv4Prefix(b)
                && isFakeIpv4(new byte[] { b[12], b[13], b[14], b[15] });
    }

    private static boolean hasEmbeddedIpv4Prefix(byte[] b) {
        boolean mapped = (b[10] & 0xff) == 0xff && (b[11] & 0xff) == 0xff;
        for (int i = 0; i < 10 && mapped; i++) {
            mapped = b[i] == 0;
        }
        if (mapped) {
            return true;
        }
        boolean nat64 = (b[0] & 0xff) == 0x00 && (b[1] & 0xff) == 0x64
                && (b[2] & 0xff) == 0xff && (b[3] & 0xff) == 0x9b;
        for (int i = 4; i < 12 && nat64; i++) {
            nat64 = b[i] == 0;
        }
        return nat64;
    }

    static byte[] parseCanonicalIpv4(String host) {
        String[] parts = host.split("\\.", -1);
        if (parts.length != 4) {
            return null;
        }
        byte[] out = new byte[4];
        for (int i = 0; i < 4; i++) {
            String p = parts[i];
            if (p.isEmpty() || p.length() > 3 || (p.length() > 1 && p.charAt(0) == '0')) {
                return null;
            }
            int val = 0;
            for (int j = 0; j < p.length(); j++) {
                char c = p.charAt(j);
                if (c < '0' || c > '9') {
                    return null;
                }
                val = val * 10 + (c - '0');
            }
            if (val > 255) {
                return null;
            }
            out[i] = (byte) val;
        }
        return out;
    }

    static boolean isPublicIpv4(byte[] b) {
        if (b == null || b.length != 4) {
            return false;
        }
        int a = b[0] & 0xff;
        int c = b[1] & 0xff;
        int d = b[2] & 0xff;
        if (a == 0 || a == 10 || a == 127) {
            return false;
        }
        if (a == 100 && c >= 64 && c <= 127) {
            return false;
        }
        if (a == 169 && c == 254) {
            return false;
        }
        if (a == 172 && c >= 16 && c <= 31) {
            return false;
        }
        if (a == 192 && c == 0 && (d == 0 || d == 2)) {
            return false;
        }
        if (a == 192 && c == 168) {
            return false;
        }
        if (a == 198 && (c == 18 || c == 19)) {
            return false;
        }
        return a < 224;
    }

    static byte[] parseIpv6Literal(String host) {
        if (host == null || host.indexOf(':') < 0) {
            return null;
        }
        for (int i = 0; i < host.length(); i++) {
            char c = host.charAt(i);
            boolean ok = (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || c == ':' || c == '.';
            if (!ok) {
                return null;
            }
        }
        try {
            InetAddress addr = InetAddress.getByName("[" + host + "]");
            byte[] raw = addr.getAddress();
            if (raw.length == 16) {
                return raw;
            }
            if (raw.length == 4) {
                byte[] mapped = new byte[16];
                mapped[10] = (byte) 0xff;
                mapped[11] = (byte) 0xff;
                System.arraycopy(raw, 0, mapped, 12, 4);
                return mapped;
            }
            return null;
        } catch (Exception e) {
            return null;
        }
    }

    private static boolean isAllZero(byte[] b, int endExclusive) {
        for (int i = 0; i < endExclusive; i++) {
            if (b[i] != 0) {
                return false;
            }
        }
        return true;
    }

    static boolean isPublicIpv6(byte[] b) {
        if (b == null || b.length != 16) {
            return false;
        }
        if (isAllZero(b, 16) || (b[15] == 1 && isAllZero(b, 15))) {
            return false;
        }
        if (hasEmbeddedIpv4Prefix(b)) {
            return isPublicIpv4(new byte[] { b[12], b[13], b[14], b[15] });
        }
        if (isAllZero(b, 12)) {
            return false;
        }
        int first = b[0] & 0xff;
        int second = b[1] & 0xff;
        if ((first & 0xfe) == 0xfc) return false;
        if (first == 0xfe && ((second & 0xc0) == 0x80 || (second & 0xc0) == 0xc0)) return false;
        if (first == 0x20 && second == 0x02) return false;
        if (first == 0x20 && second == 0x01 && (b[2] & 0xff) == 0x00 && (b[3] & 0xff) == 0x00) return false;
        if (first == 0x00 && second == 0x64 && (b[2] & 0xff) == 0xff && (b[3] & 0xff) == 0x9b && (b[4] & 0xff) == 0x00 && (b[5] & 0xff) == 0x01) return false;
        return first != 0xff;
    }

    private static boolean isNumericObfuscatedHost(String host) {
        String[] parts = host.split("\\.", -1);
        if (parts.length == 0 || parts.length > 4) {
            return false;
        }
        for (String p : parts) {
            if (p.isEmpty()) {
                return false;
            }
            if (p.startsWith("0x")) {
                if (p.length() <= 2) {
                    return false;
                }
                for (int i = 2; i < p.length(); i++) {
                    char c = p.charAt(i);
                    boolean hex = (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f');
                    if (!hex) {
                        return false;
                    }
                }
            } else {
                for (int i = 0; i < p.length(); i++) {
                    char c = p.charAt(i);
                    if (c < '0' || c > '9') {
                        return false;
                    }
                }
            }
        }
        return true;
    }
}
