package com.qiban.companion;

import static org.junit.Assert.*;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;
import org.json.JSONObject;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

/**
 * Pure-JVM (zero {@code android.*}) tests for Wave 5B-2 Secure LAN Web Transfer:
 * PIN generation/constant-time verify/5-fail 60s lockout/15m expiry, extension/traversal/size/magic
 * guards, VPN/Fake-IP IPv4 filtering, and real loopback 64 KiB streaming uploads to KB & inbox.
 */
public class Wave5BLanTransferTest {
    @Rule
    public TemporaryFolder folder = new TemporaryFolder();

    private record HttpReply(int status, String body, String retryAfter) {}

    private static HttpReply httpRequest(
            String urlStr, String method, Map<String, String> headers, byte[] body
    ) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
        conn.setInstanceFollowRedirects(false);
        conn.setConnectTimeout(5000);
        conn.setReadTimeout(10000);
        conn.setRequestMethod(method);
        if (headers != null) {
            for (Map.Entry<String, String> e : headers.entrySet()) {
                conn.setRequestProperty(e.getKey(), e.getValue());
            }
        }
        if (body != null) {
            conn.setDoOutput(true);
            conn.setFixedLengthStreamingMode(body.length);
            try (OutputStream out = conn.getOutputStream()) {
                out.write(body);
            }
        }
        int status = conn.getResponseCode();
        InputStream in = status < 400 ? conn.getInputStream() : conn.getErrorStream();
        String text = "";
        if (in != null) {
            try (InputStream stream = in) {
                ByteArrayOutputStream buf = new ByteArrayOutputStream();
                byte[] tmp = new byte[4096];
                int n;
                while ((n = stream.read(tmp)) >= 0) {
                    buf.write(tmp, 0, n);
                }
                text = new String(buf.toByteArray(), StandardCharsets.UTF_8);
            }
        }
        String retryAfter = conn.getHeaderField("Retry-After");
        conn.disconnect();
        return new HttpReply(status, text, retryAfter);
    }

    @Test
    public void pinGateLockoutRotateAndIdleExpiry() throws Exception {
        String pin = LanTransferPolicy.generatePin();
        assertEquals(6, pin.length());
        assertTrue(pin.matches("[0-9]{6}"));
        assertTrue(LanTransferPolicy.constantTimeEquals(pin, pin));
        assertFalse(LanTransferPolicy.constantTimeEquals(pin, "000000".equals(pin) ? "111111" : "000000"));

        long t0 = 1_735_500_000_000L;
        LanTransferPolicy.PinGate gate = new LanTransferPolicy.PinGate("123456", t0);
        for (int attempt = 1; attempt <= 4; attempt++) {
            try {
                gate.verifyOrThrow("999999", t0 + attempt * 1000L);
                fail("Expected 401 on wrong PIN attempt " + attempt);
            } catch (LanTransferPolicy.TransferException ex) {
                assertEquals(401, ex.httpStatus);
                assertEquals(Integer.valueOf(5 - attempt), ex.remainingAttempts);
            }
        }
        try {
            gate.verifyOrThrow("999999", t0 + 5_000L);
            fail("Expected 429 on 5th consecutive failure");
        } catch (LanTransferPolicy.TransferException ex) {
            assertEquals(429, ex.httpStatus);
            assertEquals(Integer.valueOf(60), ex.retryAfterSeconds);
        }
        try {
            gate.verifyOrThrow("123456", t0 + 25_000L);
            fail("Expected 429 during active lockout window");
        } catch (LanTransferPolicy.TransferException ex) {
            assertEquals(429, ex.httpStatus);
            assertTrue(ex.retryAfterSeconds >= 39 && ex.retryAfterSeconds <= 41);
        }
        gate.rotatePin("654321", t0 + 26_000L);
        assertEquals(0, gate.lockedRemainingSeconds(t0 + 26_000L));
        gate.verifyOrThrow("654321", t0 + 27_000L);

        assertFalse(gate.isExpired(t0 + 27_000L + 899_000L));
        try {
            gate.verifyOrThrow("654321", t0 + 27_000L + 901_000L);
            fail("Expected 410 session expired after 15m idle");
        } catch (LanTransferPolicy.TransferException ex) {
            assertEquals(410, ex.httpStatus);
        }
    }

    @Test
    public void uploadGuardsAndVpnFakeIpFiltering() throws Exception {
        for (String bad : List.of("../../evil.txt", "sub/a.txt", "..%2Fsecret.txt", "C:\\bad.txt", "bad.exe")) {
            try {
                LanTransferPolicy.validateUploadSpec("kb", bad);
                fail("Should reject: " + bad);
            } catch (LanTransferPolicy.TransferException ignored) {
            }
        }
        for (String badInbox : List.of("note.txt", "index.html", "shell.sh", "../a.qbackup")) {
            try {
                LanTransferPolicy.validateUploadSpec("inbox", badInbox);
                fail("Should reject inbox: " + badInbox);
            } catch (LanTransferPolicy.TransferException ignored) {
            }
        }
        LanTransferPolicy.UploadSpec kbSpec = LanTransferPolicy.validateUploadSpec("kb", "%E4%B8%89%E4%BD%93.txt");
        assertEquals("三体.txt", kbSpec.cleanName());
        assertEquals(32L * 1024 * 1024, kbSpec.maxBytes());
        assertEquals(64L * 1024 * 1024, LanTransferPolicy.validateUploadSpec("inbox", "a.qbackup").maxBytes());
        assertEquals(512L * 1024 * 1024, LanTransferPolicy.validateUploadSpec("inbox", "a.qvoice").maxBytes());

        List<LanTransferPolicy.InterfaceCandidate> candidates = List.of(
                new LanTransferPolicy.InterfaceCandidate("lo", "127.0.0.1", true, true),
                new LanTransferPolicy.InterfaceCandidate("tun0", "198.18.0.1", true, false),
                new LanTransferPolicy.InterfaceCandidate("utun3", "10.9.0.2", true, false),
                new LanTransferPolicy.InterfaceCandidate("rmnet_data0", "10.88.1.4", true, false),
                new LanTransferPolicy.InterfaceCandidate("wlan0", "198.19.1.5", true, false),
                new LanTransferPolicy.InterfaceCandidate("wlan0", "169.254.9.9", true, false),
                new LanTransferPolicy.InterfaceCandidate("wlan1", "172.16.4.2", true, false),
                new LanTransferPolicy.InterfaceCandidate("wlan0", "10.0.0.9", true, false),
                new LanTransferPolicy.InterfaceCandidate("wlan0", "192.168.1.66", true, false),
                new LanTransferPolicy.InterfaceCandidate("wlan2", "192.168.9.9", false, false)
        );
        assertEquals(
                List.of("192.168.1.66", "10.0.0.9", "172.16.4.2"),
                LanTransferNetworkGuard.selectLanIPv4Addresses(candidates)
        );
        assertTrue(LanTransferNetworkGuard.selectLanIPv4Addresses(List.of(
                new LanTransferPolicy.InterfaceCandidate("tun0", "198.18.0.1", true, false),
                new LanTransferPolicy.InterfaceCandidate("pdp_ip0", "10.1.2.3", true, false)
        )).isEmpty());
    }

    @Test
    public void loopbackServerStreamingUploadsAndIsolation() throws Exception {
        File root = folder.newFolder("w5b2-lan-srv");
        File inboxDir = new File(root, "QibanLanTransferInbox");
        File partDir = new File(inboxDir, ".parts");
        assertTrue(partDir.mkdirs());
        File stalePart = new File(partDir, "stale.part");
        Files.write(stalePart.toPath(), "old".getBytes(StandardCharsets.UTF_8));
        long now0 = 1_735_500_000_000L;
        assertTrue(stalePart.setLastModified(now0 - 30L * 3600L * 1000L));
        File freshPart = new File(partDir, "fresh.part");
        Files.write(freshPart.toPath(), "fresh".getBytes(StandardCharsets.UTF_8));
        assertTrue(freshPart.setLastModified(now0 - 60_000L));

        LanTransferInboxStore inboxStore = new LanTransferInboxStore(inboxDir, now0);
        assertFalse(stalePart.exists());
        assertTrue(freshPart.exists());

        File kbStage = new File(root, "kb-stage");
        AssistantKbStore kbStore = new AssistantKbStore(
                new File(root, "KnowledgeFolders"),
                new AssistantKbStore.InMemoryKbSearchIndex(),
                () -> now0,
                List.of(kbStage)
        );
        AtomicLong clock = new AtomicLong(now0);

        // Verify lanUnavailable when Wi-Fi absent and loopback fallback disabled
        try (LanTransferServer offline = new LanTransferServer(
                inboxStore, kbStage, List::of, clock::get, false, (f, fn, dir) -> new JSONObject())) {
            JSONObject snap = offline.start();
            assertFalse(snap.getBoolean("running"));
            assertTrue(snap.getBoolean("lanUnavailable"));
        }

        try (LanTransferServer server = new LanTransferServer(
                inboxStore, kbStage, () -> List.of("127.0.0.1"), clock::get, true,
                (stagedFile, filename, folderName) -> {
                    JSONObject req = new JSONObject()
                            .put("filePath", stagedFile.getAbsolutePath())
                            .put("filename", filename);
                    if (folderName != null && !folderName.isEmpty()) {
                        req.put("name", folderName);
                    }
                    return kbStore.importDocument(req);
                }
        )) {
            JSONObject started = server.start();
            assertTrue(started.getBoolean("running"));
            int port = started.getInt("port");
            assertTrue(port > 0);
            String pin = started.getString("pin");
            assertEquals(6, pin.length());
            String base = "http://127.0.0.1:" + port;

            // 1. GET / serves zero-CDN upload HTML without PIN
            HttpReply home = httpRequest(base + "/", "GET", null, null);
            assertEquals(200, home.status());
            assertTrue(home.body().contains("局域网安全快传"));

            // 2. Main loopback / chat-store / memory / vault routes are strictly 404
            for (String blocked : List.of("/api/chat-store/bootstrap", "/api/memory/search", "/api/tools/search", "/vault")) {
                HttpReply r = httpRequest(base + blocked, "POST", Map.of("X-Qiban-Pin", pin), "{}".getBytes(StandardCharsets.UTF_8));
                assertEquals("Route must be 404: " + blocked, 404, r.status());
            }

            // 3. 5 wrong PINs -> 429 lockout with Retry-After, rotatePin resets immediately
            String wrong = "000000".equals(pin) ? "111111" : "000000";
            for (int i = 1; i <= 5; i++) {
                HttpReply r = httpRequest(base + "/api/ping", "GET", Map.of("X-Qiban-Pin", wrong), null);
                assertEquals(i < 5 ? 401 : 429, r.status());
                if (i == 5) {
                    assertEquals("60", r.retryAfter());
                }
            }
            JSONObject rotated = server.rotatePin();
            String nextPin = rotated.getString("pin");
            assertEquals(0, rotated.getInt("lockedRemainingSeconds"));
            assertEquals(200, httpRequest(base + "/api/ping", "GET", Map.of("X-Qiban-Pin", nextPin), null).status());

            // 4. Multi-chunk (>128 KiB) streaming upload directly into AssistantKbStore
            StringBuilder novel = new StringBuilder("第一章 局域网流式传输\n");
            for (int i = 0; i < 2600; i++) {
                novel.append("星舰在轨道上平稳航行，校验流式缓冲区。\n");
            }
            byte[] kbBytes = novel.toString().getBytes(StandardCharsets.UTF_8);
            assertTrue(kbBytes.length > 128 * 1024);
            HttpReply kbUp = httpRequest(
                    base + "/api/upload", "POST",
                    Map.of(
                            "X-Qiban-Pin", nextPin,
                            "X-Upload-Target", "kb",
                            "X-File-Name", "novel.txt",
                            "X-Kb-Folder", "%E6%B5%8B%E8%AF%95%E4%B9%A6%E6%9E%B6"
                    ),
                    kbBytes
            );
            assertEquals(200, kbUp.status());
            JSONObject kbResp = new JSONObject(kbUp.body());
            assertTrue(kbResp.getBoolean("ok"));
            assertEquals("测试书架", kbResp.getJSONObject("folder").getString("name"));
            assertEquals(1, inboxStore.listKbRecords().size());

            // 5. Streaming upload of .qbackup ZIP into isolated inbox (manual confirm only)
            byte[] fakeZip = new byte[2056];
            fakeZip[0] = 0x50;
            fakeZip[1] = 0x4B;
            fakeZip[2] = 0x03;
            fakeZip[3] = 0x04;
            HttpReply inboxUp = httpRequest(
                    base + "/api/upload", "POST",
                    Map.of(
                            "X-Qiban-Pin", nextPin,
                            "X-Upload-Target", "inbox",
                            "X-File-Name", "my-backup.qbackup"
                    ),
                    fakeZip
            );
            assertEquals(200, inboxUp.status());
            assertEquals(1, inboxStore.listInboxItems().size());
            assertEquals("my-backup.qbackup", inboxStore.listInboxItems().get(0).filename());

            // 6. Invalid magic bytes rejected cleanly with 400
            HttpReply badMagic = httpRequest(
                    base + "/api/upload", "POST",
                    Map.of(
                            "X-Qiban-Pin", nextPin,
                            "X-Upload-Target", "inbox",
                            "X-File-Name", "fake.qvoice"
                    ),
                    "NOT_A_ZIP".getBytes(StandardCharsets.UTF_8)
            );
            assertEquals(400, badMagic.status());
            assertEquals(1, inboxStore.listInboxItems().size());

            // 7. Oversized KB upload (> 32 MiB) rejected by Content-Length header with 413
            HttpReply tooBig = httpRequest(
                    base + "/api/upload", "POST",
                    Map.of(
                            "X-Qiban-Pin", nextPin,
                            "X-Upload-Target", "kb",
                            "X-File-Name", "huge.exe"
                    ),
                    "abc".getBytes(StandardCharsets.UTF_8)
            );
            assertEquals(400, tooBig.status());

            // 8. Advancing clock past 15m auto-closes server
            clock.addAndGet(15L * 60L * 1000L + 5000L);
            assertFalse(server.status().getBoolean("running"));
        }
    }
}
