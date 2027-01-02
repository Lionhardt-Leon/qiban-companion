package com.qiban.companion;

import static org.junit.Assert.*;

import android.media.AudioManager;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;
import org.json.JSONObject;
import org.junit.Assume;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

/**
 * Regression tests for VM Slice 4 (t4): API 30 compatibility helpers, LAN transfer header/Referer/
 * framing/Bidi hardening, KB symlink-escape guard, and audiobook audio-focus/noisy state machine.
 */
public class VmSlice4RegressionTest {
    @Rule
    public TemporaryFolder folder = new TemporaryFolder();

    private static String rawExchange(int port, String rawRequest) throws Exception {
        try (Socket sock = new Socket("127.0.0.1", port)) {
            sock.setSoTimeout(5000);
            OutputStream out = sock.getOutputStream();
            out.write(rawRequest.getBytes(StandardCharsets.UTF_8));
            out.flush();
            InputStream in = sock.getInputStream();
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            byte[] tmp = new byte[4096];
            int n;
            while ((n = in.read(tmp)) >= 0) {
                buf.write(tmp, 0, n);
            }
            return new String(buf.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    @Test
    public void api30UrlCodecAndUnicodeStripHelpers() {
        assertEquals("三体.txt", LanTransferNetworkGuard.decodePercentSafe("%E4%B8%89%E4%BD%93.txt"));
        assertEquals("a+b c.txt", LanTransferNetworkGuard.decodePercentSafe("a+b%20c.txt"));
        assertEquals("bad%ZZ", LanTransferNetworkGuard.decodePercentSafe("bad%ZZ"));

        assertEquals("%E4%B8%8A%E6%B5%B7%20%E5%A4%A9%E6%B0%94", ToolOpenMediaProviders.urlEncode("上海 天气"));
        assertEquals("", ToolOpenMediaProviders.urlEncode(null));

        assertEquals("你好世界", StreamingTtsTextChars.stripUnicodeWhitespace("\u3000\t你好世界\n\u3000 "));
        assertEquals("", StreamingTtsTextChars.stripUnicodeWhitespace("\u3000 \r\n\t\u3000"));
        assertEquals("测试句", StreamingTtsTextChars.finalizeCandidate("\u3000- \u3000• 测试句\u3000"));
        assertNull(StreamingTtsTextChars.finalizeCandidate("\u3000- \u3000😊\u3000"));
    }

    @Test
    public void lanHostOriginRefererAndBidiGuards() throws Exception {
        List<String> ips = List.of("192.168.1.50");
        assertFalse(LanTransferHttpCodec.isAllowedHostAndOrigin(null, null, 49188, ips));
        assertFalse(LanTransferHttpCodec.isAllowedHostAndOrigin("   ", null, 49188, ips));
        assertTrue(LanTransferHttpCodec.isAllowedHostOriginAndReferer(
                "127.0.0.1:49188", null, "http://127.0.0.1:49188/", 49188, ips));
        assertFalse(LanTransferHttpCodec.isAllowedHostOriginAndReferer(
                "127.0.0.1:49188", null, "http://evil.example:49188/", 49188, ips));
        assertFalse(LanTransferHttpCodec.isAllowedHostOriginAndReferer(
                "127.0.0.1:49188", null, "https://127.0.0.1:49188/", 49188, ips));
        assertFalse(LanTransferHttpCodec.isSameOrigin(
                "http://127.0.0.1:49188@evil.example/", "127.0.0.1:49188"));
        assertFalse(LanTransferHttpCodec.isSameOrigin(
                "http://user:pass@127.0.0.1:49188/", "127.0.0.1:49188"));

        String bidiName = "safe\u202A\u202B\u202C\u202D\u202E\u2066\u2067\u2068\u2069\u200E\u200F\u061Cname.txt";
        assertEquals("safename.txt", LanTransferPolicy.sanitizeFilename(bidiName));
        assertEquals("书架名", LanTransferPolicy.sanitizeKbFolderName("书架\u202E\u2066\u061C名"));
        try {
            LanTransferPolicy.sanitizeFilename(".\u202E.secret.txt");
            fail("Expected PATH_TRAVERSAL for bidi-obfuscated dot-dot");
        } catch (LanTransferPolicy.TransferException ex) {
            assertEquals("PATH_TRAVERSAL", ex.code);
        }
        try {
            LanTransferPolicy.validateUploadSpec("kb", "evil\u202Etxt.exe");
            fail("Expected UNSUPPORTED_EXTENSION after stripping Bidi control");
        } catch (LanTransferPolicy.TransferException ex) {
            assertEquals("UNSUPPORTED_EXTENSION", ex.code);
        }
    }

    @Test
    public void lanServerRejectsMissingHostDuplicatesCrossOriginRefererAndSendsFrameHeaders() throws Exception {
        File root = folder.newFolder("t4-lan-sec");
        LanTransferInboxStore inbox = new LanTransferInboxStore(new File(root, "inbox"), 1_735_500_000_000L);
        AtomicLong clock = new AtomicLong(1_735_500_000_000L);
        try (LanTransferServer server = new LanTransferServer(
                inbox, new File(root, "kb"), () -> List.of("127.0.0.1"), clock::get, true,
                (f, fn, dir) -> new JSONObject())) {
            JSONObject started = server.start();
            int port = started.getInt("port");
            String pin = started.getString("pin");
            String host = "127.0.0.1:" + port;

            // Missing Host -> 400
            String noHost = rawExchange(port, "GET /api/ping HTTP/1.1\r\nX-Qiban-Pin: " + pin + "\r\n\r\n");
            assertTrue("Expected 400 for missing Host, got: " + noHost, noHost.startsWith("HTTP/1.1 400 "));

            // Duplicate singleton headers -> 400
            for (String dup : List.of(
                    "Host: " + host + "\r\nhost: evil.example:" + port + "\r\n",
                    "Host: " + host + "\r\nOrigin: http://" + host + "\r\nORIGIN: http://" + host + "\r\n",
                    "Host: " + host + "\r\nReferer: http://" + host + "/\r\nreferer: http://" + host + "/\r\n",
                    "Host: " + host + "\r\nX-Qiban-Pin: " + pin + "\r\nx-qiban-pin: 000000\r\n",
                    "Host: " + host + "\r\nX-Upload-Target: kb\r\nx-upload-target: inbox\r\n",
                    "Host: " + host + "\r\nX-File-Name: a.txt\r\nx-file-name: b.txt\r\n"
            )) {
                String resp = rawExchange(port, "GET /api/ping HTTP/1.1\r\n" + dup + "\r\n");
                assertTrue("Expected 400 for duplicate header, got: " + resp, resp.startsWith("HTTP/1.1 400 "));
            }

            // Cross-origin Referer -> 403
            String badRef = rawExchange(port,
                    "GET /api/ping HTTP/1.1\r\nHost: " + host + "\r\nReferer: http://evil.example/\r\nX-Qiban-Pin: " + pin + "\r\n\r\n");
            assertTrue("Expected 403 for cross-origin Referer, got: " + badRef, badRef.startsWith("HTTP/1.1 403 "));

            // Same-origin Referer -> 200
            String okRef = rawExchange(port,
                    "GET /api/ping HTTP/1.1\r\nHost: " + host + "\r\nReferer: http://" + host + "/index.html\r\nX-Qiban-Pin: " + pin + "\r\n\r\n");
            assertTrue("Expected 200 for same-origin Referer, got: " + okRef, okRef.startsWith("HTTP/1.1 200 "));

            // HTML clickjacking protection headers
            String html = rawExchange(port, "GET / HTTP/1.1\r\nHost: " + host + "\r\n\r\n");
            assertTrue(html.startsWith("HTTP/1.1 200 "));
            assertTrue(html.contains("X-Frame-Options: DENY\r\n"));
            assertTrue(html.contains("frame-ancestors 'none'"));
        }
    }

    @Test
    public void kbResolveInsideBlocksSymlinkEscapes() throws Exception {
        File base = folder.newFolder("t4-kb-sym");
        File kbRoot = new File(base, "book");
        File outside = new File(base, "outside");
        assertTrue(new File(kbRoot, "原著分章").mkdirs());
        assertTrue(outside.mkdirs());
        File secretFile = new File(outside, "secret.txt");
        Files.write(secretFile.toPath(), "secret".getBytes(StandardCharsets.UTF_8));

        File ok = AssistantKbModels.resolveInside(kbRoot, "原著分章/0001_intro.txt");
        assertTrue(ok.getPath().endsWith("0001_intro.txt"));

        Path linkFile = kbRoot.toPath().resolve("原著分章").resolve("escape.txt");
        boolean symlinksSupported = true;
        try {
            Files.createSymbolicLink(linkFile, secretFile.toPath());
        } catch (UnsupportedOperationException | SecurityException | java.nio.file.FileSystemException e) {
            symlinksSupported = false;
        }
        Assume.assumeTrue("OS denied creating test symlink without admin/developer mode", symlinksSupported);

        try {
            AssistantKbModels.resolveInside(kbRoot, "原著分章/escape.txt");
            fail("Expected SYMLINK_REJECTED for escaping file symlink");
        } catch (AssistantKbModels.KbException ex) {
            assertEquals(AssistantKbModels.ErrorCode.SYMLINK_REJECTED, ex.code);
        }

        Path linkDir = kbRoot.toPath().resolve("索引");
        Files.createSymbolicLink(linkDir, outside.toPath());
        try {
            AssistantKbModels.resolveInside(kbRoot, "索引/nonexistent_write.md");
            fail("Expected SYMLINK_REJECTED for escaping dir symlink");
        } catch (AssistantKbModels.KbException ex) {
            assertEquals(AssistantKbModels.ErrorCode.SYMLINK_REJECTED, ex.code);
        }

        Path linkRoot = base.toPath().resolve("book-link");
        Files.createSymbolicLink(linkRoot, outside.toPath());
        try {
            AssistantKbModels.resolveInside(linkRoot.toFile(), "meta.json");
            fail("Expected SYMLINK_REJECTED for symlinked folderRoot");
        } catch (AssistantKbModels.KbException ex) {
            assertEquals(AssistantKbModels.ErrorCode.SYMLINK_REJECTED, ex.code);
        }
    }

    @Test
    public void audiobookAudioFocusAndBecomingNoisyStateMachine() {
        AudiobookAudioFocusPolicy fp = new AudiobookAudioFocusPolicy();
        // Transient loss pauses and remembers to auto-resume even after JS confirms the pause.
        assertEquals(AudiobookAudioFocusPolicy.Action.PAUSE,
                fp.onFocusChange(AudiobookAudioFocusPolicy.FocusEvent.LOSS_TRANSIENT, true));
        assertTrue(fp.isPausedByTransientFocusLoss());
        fp.onExternalPlaybackUpdate(false);
        assertTrue(fp.isPausedByTransientFocusLoss());
        assertEquals(AudiobookAudioFocusPolicy.Action.RESUME,
                fp.onFocusChange(AudiobookAudioFocusPolicy.FocusEvent.GAIN, false));
        assertFalse(fp.isPausedByTransientFocusLoss());
        assertEquals(AudiobookAudioFocusPolicy.Action.NONE,
                fp.onFocusChange(AudiobookAudioFocusPolicy.FocusEvent.GAIN, false));

        // Manual pause after transient ack cancels auto-resume.
        assertEquals(AudiobookAudioFocusPolicy.Action.PAUSE,
                fp.onFocusChange(AudiobookAudioFocusPolicy.FocusEvent.LOSS_TRANSIENT, true));
        fp.onExternalPlaybackUpdate(false);
        fp.onExternalPlaybackUpdate(false);
        assertFalse(fp.isPausedByTransientFocusLoss());
        assertEquals(AudiobookAudioFocusPolicy.Action.NONE,
                fp.onFocusChange(AudiobookAudioFocusPolicy.FocusEvent.GAIN, false));

        // Permanent loss pauses and never auto-resumes.
        assertEquals(AudiobookAudioFocusPolicy.Action.PAUSE,
                fp.onFocusChange(AudiobookAudioFocusPolicy.FocusEvent.LOSS, true));
        assertFalse(fp.isPausedByTransientFocusLoss());
        assertEquals(AudiobookAudioFocusPolicy.Action.NONE,
                fp.onFocusChange(AudiobookAudioFocusPolicy.FocusEvent.GAIN, false));

        // Unplugging headphones pauses and never auto-resumes; also clears pending transient resume.
        assertEquals(AudiobookAudioFocusPolicy.Action.PAUSE,
                fp.onFocusChange(AudiobookAudioFocusPolicy.FocusEvent.LOSS_TRANSIENT, true));
        assertEquals(AudiobookAudioFocusPolicy.Action.NONE, fp.onBecomingNoisy(false));
        assertFalse(fp.isPausedByTransientFocusLoss());
        assertEquals(AudiobookAudioFocusPolicy.Action.NONE,
                fp.onFocusChange(AudiobookAudioFocusPolicy.FocusEvent.GAIN, false));
        assertEquals(AudiobookAudioFocusPolicy.Action.PAUSE, fp.onBecomingNoisy(true));
        assertEquals(AudiobookAudioFocusPolicy.Action.NONE,
                fp.onFocusChange(AudiobookAudioFocusPolicy.FocusEvent.GAIN, false));

        // Duck does not trigger pause or auto-resume.
        assertEquals(AudiobookAudioFocusPolicy.Action.NONE,
                fp.onFocusChange(AudiobookAudioFocusPolicy.FocusEvent.LOSS_TRANSIENT_CAN_DUCK, true));
        assertFalse(fp.isPausedByTransientFocusLoss());

        // KbAudiobookSessionPolicy.markPaused immediately marks session paused while keeping it active.
        KbAudiobookSessionPolicy sp = new KbAudiobookSessionPolicy();
        sp.updateNowPlaying(AssistantKbModels.json("bookTitle", "书", "chapterTitle", "第一章", "isPlaying", true), 1000L);
        assertTrue(sp.isAudiobookPlaying());
        sp.markPaused(2000L);
        assertTrue(sp.isSessionActive());
        assertFalse(sp.isAudiobookPlaying());
        assertTrue(sp.isPauseTimeoutElapsed(62_000L, KbAudiobookSessionPolicy.DEFAULT_PAUSE_TIMEOUT_MS));
    }

    @Test
    public void transientFocusLossSurvivesKeepSessionStopSpeechAndResumesOnGain() throws Exception {
        KbAudiobookSessionPolicy session = new KbAudiobookSessionPolicy();
        AudiobookAudioFocusPolicy focus = new AudiobookAudioFocusPolicy();
        session.updateNowPlaying(AssistantKbModels.json(
                "bookTitle", "长夜听书",
                "chapterTitle", "第一章",
                "isPlaying", true
        ), 10_000L);
        focus.onExternalPlaybackUpdate(true);
        assertTrue(session.isAudiobookPlaying());

        // 1. Incoming transient focus loss pauses without scheduling 60s auto-clear timeout.
        assertTrue(AudiobookAudioFocusPolicy.isResumableLoss(
                AudiobookAudioFocusPolicy.FocusEvent.LOSS_TRANSIENT));
        assertEquals(AudiobookAudioFocusPolicy.Action.PAUSE,
                focus.onFocusChange(AudiobookAudioFocusPolicy.FocusEvent.LOSS_TRANSIENT,
                        session.isAudiobookPlaying()));
        session.markPaused(11_000L);
        assertFalse(focus.shouldSchedulePauseTimeout(false));

        // 2. JS pause() calls stopSpeech with keepAudiobookSession=true -> MUST NOT clear session/focus.
        JSONObject keepBody = new JSONObject().put("keepAudiobookSession", true);
        assertFalse(KbAudiobookSessionPolicy.shouldInterruptOnCommand("stopSpeech", keepBody));
        assertFalse(KbAudiobookSessionPolicy.shouldInterruptOnCommand("speak", keepBody));
        assertTrue(session.isSessionActive());
        assertTrue(focus.isPausedByTransientFocusLoss());

        // 3. JS acks kbAudiobookUpdateNowPlaying(isPlaying=false) -> STILL resumable, no 60s timeout.
        focus.onExternalPlaybackUpdate(false);
        session.updateNowPlaying(AssistantKbModels.json(
                "bookTitle", "长夜听书",
                "chapterTitle", "第一章",
                "isPlaying", false
        ), 12_000L);
        assertTrue(focus.isPausedByTransientFocusLoss());
        assertFalse(focus.shouldSchedulePauseTimeout(false));

        // 4. AUDIOFOCUS_GAIN after >60s call still dispatches RESUME ("play").
        assertEquals(AudiobookAudioFocusPolicy.Action.RESUME,
                focus.onFocusChange(AudiobookAudioFocusPolicy.FocusEvent.GAIN,
                        session.isAudiobookPlaying()));
        assertFalse(focus.isPausedByTransientFocusLoss());

        // 5. Ordinary stopSpeech / speak / voiceCall still interrupt and clear session.
        assertTrue(KbAudiobookSessionPolicy.shouldInterruptOnCommand("stopSpeech", null));
        assertTrue(KbAudiobookSessionPolicy.shouldInterruptOnCommand(
                "stopSpeech", new JSONObject().put("keepAudiobookSession", false)));
        assertTrue(KbAudiobookSessionPolicy.shouldInterruptOnCommand("speak", null));
        assertTrue(KbAudiobookSessionPolicy.shouldInterruptOnCommand(
                "voiceCall", new JSONObject().put("enabled", true).put("keepAudiobookSession", true)));
        assertFalse(KbAudiobookSessionPolicy.shouldInterruptOnCommand(
                "voiceCall", new JSONObject().put("enabled", false)));

        // 6. Permanent LOSS and becoming noisy are NOT resumable and DO schedule 60s pause timeout.
        assertFalse(AudiobookAudioFocusPolicy.isResumableLoss(
                AudiobookAudioFocusPolicy.FocusEvent.LOSS));
        assertEquals(AudiobookAudioFocusPolicy.Action.PAUSE,
                focus.onFocusChange(AudiobookAudioFocusPolicy.FocusEvent.LOSS, true));
        assertTrue(focus.shouldSchedulePauseTimeout(false));
        assertEquals(AudiobookAudioFocusPolicy.Action.PAUSE, focus.onBecomingNoisy(true));
        assertTrue(focus.shouldSchedulePauseTimeout(false));
    }

    @Test
    public void audioFocusHelperAndBridgeKeepSessionAcrossTransientLossAndClearOnStopOrPermanentLoss() throws Exception {
        KbAudiobookSessionPolicy session = new KbAudiobookSessionPolicy();
        List<String> actions = new ArrayList<>();
        AndroidAudiobookAudioFocus focus = new AndroidAudiobookAudioFocus(
                null,
                null,
                session::isAudiobookPlaying,
                (action, resumable) -> {
                    if (action == AudiobookAudioFocusPolicy.Action.PAUSE) {
                        session.markPaused(System.currentTimeMillis());
                        actions.add(resumable ? "pause_resumable" : "pause_final");
                    } else if (action == AudiobookAudioFocusPolicy.Action.RESUME) {
                        actions.add("resume_play");
                    }
                }
        );

        // 1. Active playback -> transient focus loss -> background stop keeps session & focus alive -> GAIN resumes.
        session.updateNowPlaying(AssistantKbModels.json(
                "bookTitle", "长夜听书",
                "chapterTitle", "第二章",
                "isPlaying", true
        ), 10_000L);
        focus.onExternalPlaybackUpdate(true);
        assertTrue(AndroidAudiobookSessionBridge.shouldKeepSession(session, focus));
        assertFalse(focus.isPausedByTransientFocusLoss());

        focus.handleFocusChangeOnMain(AudioManager.AUDIOFOCUS_LOSS_TRANSIENT);
        assertTrue(session.isSessionActive());
        assertFalse(session.isAudiobookPlaying());
        assertTrue(focus.isPausedByTransientFocusLoss());
        assertFalse(focus.shouldSchedulePauseTimeout(false));
        assertTrue("Background stop must keep session alive during transient focus loss",
                AndroidAudiobookSessionBridge.shouldKeepSession(session, focus));

        // JS pause ack keeps resumable state and background keepalive intact.
        focus.onExternalPlaybackUpdate(false);
        session.updateNowPlaying(AssistantKbModels.json(
                "bookTitle", "长夜听书",
                "chapterTitle", "第二章",
                "isPlaying", false
        ), 11_000L);
        assertTrue(focus.isPausedByTransientFocusLoss());
        assertTrue(AndroidAudiobookSessionBridge.shouldKeepSession(session, focus));

        // Passive background stopSpeech during transient focus loss MUST preserve session & focus so GAIN resumes.
        JSONObject passiveStop = new JSONObject().put("passiveBackground", true);
        boolean keepDuringLoss = AndroidAudiobookSessionBridge.shouldKeepSession(session, focus);
        assertTrue(keepDuringLoss);
        assertFalse(KbAudiobookSessionPolicy.shouldInterruptOnCommand("stopSpeech", passiveStop, keepDuringLoss));
        assertTrue(KbAudiobookSessionPolicy.isPassiveBackgroundStopSpeech("stopSpeech", passiveStop));
        assertTrue("Passive background stopSpeech still stops non-audiobook TTS when no session kept",
                KbAudiobookSessionPolicy.shouldInterruptOnCommand("stopSpeech", passiveStop, false));

        // Explicit bare stopSpeech MUST interrupt and clear pausedByTransientFocusLoss even during transient loss.
        assertTrue(KbAudiobookSessionPolicy.shouldInterruptOnCommand("stopSpeech", null, keepDuringLoss));
        assertTrue(KbAudiobookSessionPolicy.shouldInterruptOnCommand("stopSpeech", new JSONObject(), keepDuringLoss));
        assertFalse(KbAudiobookSessionPolicy.isPassiveBackgroundStopSpeech("stopSpeech", null));

        focus.handleFocusChangeOnMain(AudioManager.AUDIOFOCUS_GAIN);
        assertFalse(focus.isPausedByTransientFocusLoss());
        assertEquals(List.of("pause_resumable", "resume_play"), actions);
        assertFalse(AndroidAudiobookSessionBridge.shouldKeepSession(session, focus));

        // 2. Permanent AUDIOFOCUS_LOSS clears transient flag and releases session on background stop.
        session.updateNowPlaying(AssistantKbModels.json("bookTitle", "长夜听书", "isPlaying", true), 20_000L);
        focus.onExternalPlaybackUpdate(true);
        focus.handleFocusChangeOnMain(AudioManager.AUDIOFOCUS_LOSS_TRANSIENT);
        assertTrue(focus.isPausedByTransientFocusLoss());
        focus.handleFocusChangeOnMain(AudioManager.AUDIOFOCUS_LOSS);
        assertFalse(focus.isPausedByTransientFocusLoss());
        assertFalse(AndroidAudiobookSessionBridge.shouldKeepSession(session, focus));
        focus.handleFocusChangeOnMain(AudioManager.AUDIOFOCUS_GAIN);
        assertEquals(List.of("pause_resumable", "resume_play", "pause_resumable"), actions);

        // 3. Explicit abandon / clear (including explicit stopSpeech path) resets transient flag and keepalive.
        session.updateNowPlaying(AssistantKbModels.json("bookTitle", "长夜听书", "isPlaying", true), 30_000L);
        focus.onExternalPlaybackUpdate(true);
        focus.handleFocusChangeOnMain(AudioManager.AUDIOFOCUS_LOSS_TRANSIENT);
        assertTrue(focus.isPausedByTransientFocusLoss());
        focus.abandonFocusOnMain();
        assertFalse(focus.isPausedByTransientFocusLoss());
        assertFalse(AndroidAudiobookSessionBridge.shouldKeepSession(session, focus));

        session.updateNowPlaying(AssistantKbModels.json("bookTitle", "长夜听书", "isPlaying", true), 40_000L);
        focus.onExternalPlaybackUpdate(true);
        focus.handleFocusChangeOnMain(AudioManager.AUDIOFOCUS_LOSS_TRANSIENT);
        assertTrue(focus.isPausedByTransientFocusLoss());
        assertTrue(KbAudiobookSessionPolicy.shouldInterruptOnCommand(
                "stopSpeech", null, AndroidAudiobookSessionBridge.shouldKeepSession(session, focus)));
        focus.resetPolicy();
        session.clear("stopSpeech");
        assertFalse(focus.isPausedByTransientFocusLoss());
        assertFalse(AndroidAudiobookSessionBridge.shouldKeepSession(session, focus));
        assertFalse(AndroidAudiobookSessionBridge.shouldKeepSession(null, focus));
    }
}
