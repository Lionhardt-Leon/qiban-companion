package com.qiban.companion;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.UnsupportedEncodingException;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.URLDecoder;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Enumeration;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Pure-JVM (zero {@code android.*}) real LAN IPv4 discovery (filtering VPN/Fake-IP/loopback/cellular)
 * and file magic-byte validator shared by {@link LanTransferPolicy} and {@link LanTransferServer}.
 */
final class LanTransferNetworkGuard {
    private static final List<String> BLOCKED_IFACE_PREFIXES = List.of(
            "lo", "pdp_ip", "utun", "tun", "tap", "ppp", "ipsec", "wg",
            "tailscale", "awdl", "llw", "anpi", "rmnet", "ccmni", "v4-rmnet", "dummy"
    );

    private LanTransferNetworkGuard() {}

    static List<String> detectLanIPv4Addresses() {
        List<LanTransferPolicy.InterfaceCandidate> candidates = new ArrayList<>();
        try {
            Enumeration<NetworkInterface> ifaces = NetworkInterface.getNetworkInterfaces();
            while (ifaces != null && ifaces.hasMoreElements()) {
                NetworkInterface nif = ifaces.nextElement();
                boolean up = nif.isUp();
                boolean loopback = nif.isLoopback();
                String name = nif.getName();
                Enumeration<InetAddress> addrs = nif.getInetAddresses();
                while (addrs.hasMoreElements()) {
                    InetAddress addr = addrs.nextElement();
                    if (addr instanceof Inet4Address) {
                        candidates.add(new LanTransferPolicy.InterfaceCandidate(
                                name, addr.getHostAddress(), up, loopback));
                    }
                }
            }
        } catch (Exception ignored) {
        }
        return selectLanIPv4Addresses(candidates);
    }

    static List<String> selectLanIPv4Addresses(List<LanTransferPolicy.InterfaceCandidate> candidates) {
        record Scored(String ip, int ifaceRank, int subnetRank) {}
        Set<String> seen = new HashSet<>();
        List<Scored> scored = new ArrayList<>();
        for (LanTransferPolicy.InterfaceCandidate item : candidates) {
            if (item == null || !item.isUp() || item.isLoopback()
                    || item.interfaceName() == null || item.ipv4() == null) {
                continue;
            }
            String iface = item.interfaceName().toLowerCase(Locale.ROOT);
            boolean blocked = false;
            for (String prefix : BLOCKED_IFACE_PREFIXES) {
                if (iface.startsWith(prefix)) {
                    blocked = true;
                    break;
                }
            }
            if (blocked) {
                continue;
            }
            int subnetRank = rfc1918Priority(item.ipv4());
            if (subnetRank < 0 || !seen.add(item.ipv4())) {
                continue;
            }
            scored.add(new Scored(item.ipv4(), interfacePriority(iface), subnetRank));
        }
        scored.sort(Comparator.comparingInt(Scored::ifaceRank)
                .thenComparingInt(Scored::subnetRank)
                .thenComparing(Scored::ip));
        List<String> out = new ArrayList<>(scored.size());
        for (Scored s : scored) {
            out.add(s.ip());
        }
        return out;
    }

    static void validateMagicBytes(File file, LanTransferPolicy.Target target, String ext)
            throws LanTransferPolicy.TransferException, IOException {
        byte[] buf = new byte[4096];
        int read;
        try (FileInputStream in = new FileInputStream(file)) {
            read = in.read(buf);
        }
        if (read <= 0) {
            throw new LanTransferPolicy.TransferException(400, "Bad Request", "INVALID_MAGIC",
                    "上传文件为空。", null, null);
        }
        boolean isZip = read >= 4 && buf[0] == 0x50 && buf[1] == 0x4B && buf[2] == 0x03 && buf[3] == 0x04;
        boolean isJson = startsWithJsonBrace(buf, read);
        String lower = ext.toLowerCase(Locale.ROOT);
        switch (lower) {
            case "zip", "docx", "qchat", "qvoice", "snowbreak", "qstage", "qcards" -> {
                if (!isZip) {
                    throw new LanTransferPolicy.TransferException(400, "Bad Request", "INVALID_MAGIC",
                            "." + lower + " 文件魔数校验失败（需有效 ZIP 头）。", null, null);
                }
            }
            case "qbackup" -> {
                if (!isZip && !isJson) {
                    throw new LanTransferPolicy.TransferException(400, "Bad Request", "INVALID_MAGIC",
                            ".qbackup 文件魔数校验失败（需 v2 ZIP 或 v1 JSON 头）。", null, null);
                }
            }
            case "qmotion" -> {
                if (!isJson) {
                    throw new LanTransferPolicy.TransferException(400, "Bad Request", "INVALID_MAGIC",
                            ".qmotion 文件魔数校验失败（需有效 JSON 对象）。", null, null);
                }
            }
            case "txt", "md" -> {
                if (target != LanTransferPolicy.Target.KB || containsNul(buf, read)) {
                    throw new LanTransferPolicy.TransferException(400, "Bad Request", "INVALID_MAGIC",
                            "文本文件包含非法二进制字节，已拒绝。", null, null);
                }
            }
            case "pdf" -> {
                if (target != LanTransferPolicy.Target.KB || !OfflinePdfExtractor.isValidPdfHeader(buf, read)) {
                    throw new LanTransferPolicy.TransferException(400, "Bad Request", "INVALID_MAGIC",
                            ".pdf 文件魔数校验失败（需有效 %PDF- 头）。", null, null);
                }
            }
            default -> throw new LanTransferPolicy.TransferException(
                    400, "Bad Request", "UNSUPPORTED_EXTENSION", "不支持的文件扩展名。", null, null);
        }
    }

    static String decodePercentSafe(String raw) {
        try {
            return URLDecoder.decode(raw.replace("+", "%2B"), "UTF-8");
        } catch (UnsupportedEncodingException | IllegalArgumentException e) {
            return raw;
        }
    }

    private static int interfacePriority(String lowerName) {
        if ("wlan0".equals(lowerName) || "en0".equals(lowerName)) {
            return 0;
        }
        if (lowerName.startsWith("wlan") || lowerName.startsWith("en")) {
            return 1;
        }
        if (lowerName.startsWith("ap") || lowerName.startsWith("bridge")) {
            return 2;
        }
        return 3;
    }

    private static int rfc1918Priority(String ipv4) {
        String[] parts = ipv4.split("\\.", -1);
        if (parts.length != 4) {
            return -1;
        }
        int[] o = new int[4];
        for (int i = 0; i < 4; i++) {
            try {
                o[i] = Integer.parseInt(parts[i]);
            } catch (NumberFormatException e) {
                return -1;
            }
            if (o[i] < 0 || o[i] > 255) {
                return -1;
            }
        }
        int a = o[0];
        int b = o[1];
        if (a == 127 || a == 0 || (a == 169 && b == 254) || (a == 198 && (b == 18 || b == 19))) {
            return -1;
        }
        if (a == 192 && b == 168) {
            return 0;
        }
        if (a == 10) {
            return 1;
        }
        if (a == 172 && b >= 16 && b <= 31) {
            return 2;
        }
        return -1;
    }

    private static boolean startsWithJsonBrace(byte[] buf, int len) {
        int i = 0;
        if (len >= 3 && (buf[0] & 0xFF) == 0xEF && (buf[1] & 0xFF) == 0xBB && (buf[2] & 0xFF) == 0xBF) {
            i = 3;
        }
        while (i < len) {
            byte b = buf[i];
            if (b == 0x20 || b == 0x09 || b == 0x0A || b == 0x0D) {
                i++;
                continue;
            }
            return b == 0x7B;
        }
        return false;
    }

    private static boolean containsNul(byte[] buf, int len) {
        for (int i = 0; i < len; i++) {
            if (buf[i] == 0) {
                return true;
            }
        }
        return false;
    }
}
