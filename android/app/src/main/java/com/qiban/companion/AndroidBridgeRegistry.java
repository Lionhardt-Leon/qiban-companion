package com.qiban.companion;

import android.Manifest;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.net.Uri;
import android.view.ContextThemeWrapper;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Objects;
import java.util.Set;
import org.json.JSONObject;

/**
 * Centralized Android chat/assistant/tool WebView bridge registration, command allowlists,
 * local bridge dispatch, and teardown registry extracted from {@link MainActivity}
 * with 100% behavioral parity.
 */
final class AndroidBridgeRegistry {
    static final Set<String> CHAT_COMMANDS = Set.of(
            "bootstrap", "ready", "pageError", "persist", "messages", "syncContact",
            "nativeArchive", "restoreNativeArchive", "fetch", "abort", "speak",
            "listVoices", "prewarmVoices", "synthesizeVoice", "audioRoute", "speechText",
            "stopSpeech", "streamStart", "streamAppend", "streamFinish", "streamCancel",
            "bargeIn", "enqueueSpeakerTurn", "setTTSEnabled", "toggleGlobalTtsMute",
            "getGlobalTtsState", "getGlobalPrompt", "setGlobalPrompt", "getCoreDiagnostics",
            "openCallTheme", "setThemeMode", "setOrientation", "playTaptic", "open", "clipboard", "copyText",
            "openURL", "import", "importPortraits", "presentationCatalog",
            "returnToCompanion", "returnToHome", "beginFile", "fileChunk", "finishFile",
            "cancelFile", "exportFile", "localMemoryApi", "localChatStoreApi",
            "localToolProxyApi", "localAssistantTasksApi", "localAssistantMemoryApi",
            "localAssistantKbApi", "lanTransferStart", "lanTransferStatus",
            "lanTransferStop", "lanTransferRotatePin", "lanTransferImportItem",
            "lanTransferDeleteItem", "officeFilesSave", "officeFilesList",
            "officeFilesRead", "officeFilesShare", "officeFilesDelete",
            "officeFilesClear", "officeExtractPdf", "officeOcrImage", "extractPdfText",
            "kbAudiobookUpdateNowPlaying", "kbAudiobookClearNowPlaying"
    );

    static final Set<String> GAME_COMMANDS = Set.of(
            "bootstrap", "ready", "pageError", "persist", "catalog", "importArt",
            "import", "returnToCompanion", "hostRoom", "phoneInfo", "stopPhoneHost",
            "hostRequest", "discoverRooms", "stopDiscovery", "nearbyRequest", "request",
            "stopSpeech", "copyText", "clipboard", "openURL"
    );

    private AndroidBridgeRegistry() {}

    static void attachAssistantAndToolBridges(MainActivity app, File privateRoot) {
        app.streamingTts = AndroidStreamingTtsBridge.attach(app);
        app.toolProxy = AndroidToolProxyBridge.attach(app);
        AndroidTaskReminderBridge.attach(app, privateRoot);
        AndroidAssistantMemoryBridge.attach(app, privateRoot, app.packs);
        AndroidAssistantKbBridge.attach(app, privateRoot, app.getCacheDir());
        AndroidLanTransferBridge.attach(app, app.getCacheDir());
        AndroidOfficeFilesBridge.attach(app, app.getFilesDir());
        AndroidAudiobookSessionBridge.attach(app);
    }

    static void handleAssistantNewIntent(MainActivity app, Intent intent) {
        AndroidTaskReminderBridge.handleNotificationIntent(app, intent);
    }

    static void releaseAllBridges(MainActivity app) {
        if (app.pendingMediaPermission != null) {
            app.pendingMediaPermission.deny();
            app.pendingMediaPermission = null;
        }
        if (app.toolProxy != null) {
            app.toolProxy.shutdown();
        }
        AndroidAssistantMemoryBridge.closeAsync(app);
        AndroidAssistantKbBridge.closeAsync(app);
        AndroidLanTransferBridge.closeAsync(app);
        AndroidAudiobookSessionBridge.release(app);
        AndroidMainHostBridge.destroyHost(app);
    }

    static void checkSurfaceCommandAllowed(String surface, String command) throws IOException {
        if ("chat".equals(surface) && !CHAT_COMMANDS.contains(command)) {
            throw new IOException("通讯页面不允许执行此操作。");
        }
        if ("game".equals(surface) && !GAME_COMMANDS.contains(command)) {
            throw new IOException("牌桌页面不允许执行此操作。");
        }
    }

    static WebView createSurfaceWebView(MainActivity app, String name, String hostSuffix) throws Exception {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            throw new IOException("请先更新 Android System WebView / Chrome，再打开栖伴。");
        }
        WebView view = new WebView(
                "chat".equals(name) ? app : new ContextThemeWrapper(app, R.style.QibanHomeTheme)
        );
        view.setBackgroundColor(ThemeTokens.canvasColor(app.activeChatThemeMode()));
        WebSettings settings = view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportMultipleWindows(false);
        settings.setBuiltInZoomControls(false);
        settings.setTextZoom(100);

        String host = name + hostSuffix;
        String origin = "https://" + host;
        LocalOrigin files = new LocalOrigin(app, app.packs);
        if ("home".equals(name)) {
            app.homeOrigin = files;
        }

        WebViewCompat.addWebMessageListener(
                view,
                "qibanAndroid",
                Set.of(origin),
                (web, message, sourceOrigin, isMainFrame, reply) -> {
                    if (!isMainFrame || !origin.equals(sourceOrigin.toString())) {
                        return;
                    }
                    app.bridgeDispatcher.submit(name, web, message.getData(), reply::postMessage);
                }
        );

        view.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest request) {
                Uri u = request.getUrl();
                if (!"https".equals(u.getScheme()) || !Objects.equals(u.getHost(), host)) {
                    return null;
                }
                WebResourceResponse cached = AndroidToolProxyBridge.interceptIfChatMedia(name, app.toolProxy, u);
                if (cached != null) {
                    return cached;
                }
                try {
                    return files.open(name, u.getPath());
                } catch (Exception e) {
                    return LocalOrigin.error(404, "资源未能读取：" + u.getPath());
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                Uri u = request.getUrl();
                if ("https".equals(u.getScheme()) && Objects.equals(u.getHost(), host) && u.getPort() == -1) {
                    return false;
                }
                String scheme = u.getScheme();
                if (request.hasGesture()
                        && ("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme))) {
                    try {
                        app.startActivity(new Intent(Intent.ACTION_VIEW, u));
                    } catch (ActivityNotFoundException ignored) {
                        app.notice("未找到可打开此链接的应用。");
                    }
                }
                return true;
            }

            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail detail) {
                return app.recoveryHost == null || app.recoveryHost.handleRenderProcessGone(name, v, detail);
            }
        });

        view.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(
                    WebView web,
                    ValueCallback<Uri[]> result,
                    FileChooserParams params
            ) {
                return app.fileBridge().openWebFileChooser(result, params);
            }

            @Override
            public void onPermissionRequest(PermissionRequest request) {
                app.runOnUiThread(() -> {
                    Uri reqOrigin = request.getOrigin();
                    if (!"chat".equals(name)
                            || !"chat".equals(app.activeSurface())
                            || reqOrigin == null
                            || !"https".equals(reqOrigin.getScheme())
                            || !Objects.equals(reqOrigin.getHost(), "chat" + hostSuffix)
                            || app.pendingMediaPermission != null) {
                        request.deny();
                        return;
                    }
                    ArrayList<String> missing = new ArrayList<>();
                    for (String resource : request.getResources()) {
                        String permission = resource.equals(PermissionRequest.RESOURCE_AUDIO_CAPTURE)
                                ? Manifest.permission.RECORD_AUDIO
                                : (resource.equals(PermissionRequest.RESOURCE_VIDEO_CAPTURE)
                                        ? Manifest.permission.CAMERA
                                        : null);
                        if (permission == null) {
                            request.deny();
                            return;
                        }
                        if (app.checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED) {
                            missing.add(permission);
                        }
                    }
                    if (missing.isEmpty()) {
                        request.grant(request.getResources());
                    } else {
                        app.pendingMediaPermission = request;
                        app.requestPermissions(missing.toArray(new String[0]), 303);
                    }
                });
            }

            @Override
            public void onPermissionRequestCanceled(PermissionRequest request) {
                if (app.pendingMediaPermission == request) {
                    app.pendingMediaPermission = null;
                }
            }
        });

        view.loadUrl(origin + ("game".equals(name) ? "/tycoon/index.html" : "/index.html"));
        return view;
    }

    static JSONObject tryDispatchBridgeCommand(MainActivity app, String command, JSONObject b) throws Exception {
        if ("restoreNativeArchive".equals(command)) {
            return AndroidMemoryHostBridge.restoreNativeArchive(app, b);
        }
        if ("localMemoryApi".equals(command)) {
            return AndroidMemoryHostBridge.handleLocalMemoryApi(app, b);
        }
        if ("localChatStoreApi".equals(command)) {
            return AndroidChatStoreHostBridge.handleLocalChatStoreApi(app, b);
        }
        if ("localToolProxyApi".equals(command)) {
            return AndroidToolProxyBridge.handleCommand(app, b);
        }
        if ("localAssistantTasksApi".equals(command)) {
            return AndroidTaskReminderBridge.handleCommand(app, b);
        }
        if ("localAssistantMemoryApi".equals(command)) {
            return AndroidAssistantMemoryBridge.handleCommand(app, b);
        }
        if ("localAssistantKbApi".equals(command)) {
            return AndroidAssistantKbBridge.handleCommand(app, b);
        }
        if (AndroidLanTransferBridge.handlesCommand(command)) {
            return AndroidLanTransferBridge.handleCommand(app, command, b);
        }
        if (AndroidOfficeFilesBridge.handlesCommand(command)) {
            return AndroidOfficeFilesBridge.handleCommand(app, command, b);
        }
        if (AndroidOfficeInputBridge.handlesCommand(command)) {
            return AndroidOfficeInputBridge.handleCommand(command, b);
        }
        if (KbAudiobookSessionPolicy.handlesCommand(command)) {
            return AndroidAudiobookSessionBridge.handleCommand(app, command, b);
        }
        if ("exportFile".equals(command)) {
            return AndroidFileExportBridge.handleCommand(app, b);
        }
        if (AndroidStreamingTtsBridge.handlesCommand(command)) {
            return app.streamingTts.handleCommand(command, b);
        }
        if ("setOrientation".equals(command)) {
            boolean land = b.optBoolean("landscape", false);
            int mode = land ? android.content.pm.ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE : android.content.pm.ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED;
            app.runOnUiThread(() -> app.setRequestedOrientation(mode));
            return MainActivity.json("ok", true, "landscape", land);
        }
        if ("audioRoute".equals(command)) {
            return configureAudioRoute(app, b);
        }
        if (FileTransferBridge.isTransferCommand(command)) {
            return app.fileBridge().handleTransferCommand(command, b);
        }
        return null;
    }

    private static JSONObject configureAudioRoute(MainActivity app, JSONObject b) {
        boolean active = b.optBoolean("active", true);
        boolean bluetoothOnly = b.optBoolean("bluetoothOnly", true);
        boolean speakerphone = b.optBoolean("speakerphone", !bluetoothOnly);
        AudioManager am = (AudioManager) app.getSystemService(MainActivity.AUDIO_SERVICE);
        boolean connected = false;
        String routeName = "";
        if (am != null) {
            for (AudioDeviceInfo d : am.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
                int t = d.getType();
                if (t == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP
                        || t == AudioDeviceInfo.TYPE_BLUETOOTH_SCO
                        || t == AudioDeviceInfo.TYPE_BLE_HEADSET
                        || t == AudioDeviceInfo.TYPE_WIRED_HEADSET
                        || t == AudioDeviceInfo.TYPE_WIRED_HEADPHONES
                        || t == AudioDeviceInfo.TYPE_USB_HEADSET
                        || t == AudioDeviceInfo.TYPE_HEARING_AID) {
                    connected = true;
                    CharSequence pn = d.getProductName();
                    routeName = pn == null ? "耳机/蓝牙" : pn.toString();
                    break;
                }
            }
            try {
                if (active) {
                    am.setMode(AudioManager.MODE_IN_COMMUNICATION);
                    am.setSpeakerphoneOn(!bluetoothOnly && speakerphone && !connected);
                } else {
                    am.setSpeakerphoneOn(false);
                    am.setMode(AudioManager.MODE_NORMAL);
                }
            } catch (Exception ignored) {
            }
        }
        if (app.streamingTts != null) {
            app.streamingTts.updateBluetoothOnly(active && bluetoothOnly);
        }
        return MainActivity.json(
                "connected", connected,
                "routeName", routeName,
                "blocked", bluetoothOnly && !connected
        );
    }
}
