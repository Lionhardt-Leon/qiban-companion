package com.qiban.companion;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.*;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.*;
import android.provider.OpenableColumns;
import android.view.*;
import android.view.animation.PathInterpolator;
import android.view.inputmethod.InputMethodManager;
import android.webkit.*;
import android.widget.*;
import androidx.webkit.*;
import org.json.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;

public final class MainActivity extends Activity {
    private final ExecutorService io=Executors.newFixedThreadPool(4),streams=Executors.newFixedThreadPool(12),persistPool=Executors.newSingleThreadExecutor(),ttsPool=Executors.newFixedThreadPool(2);
    private static final Set<String> CHAT_COMMANDS=Set.of("bootstrap","ready","pageError","persist","messages","syncContact","nativeArchive","restoreNativeArchive","fetch","abort","speak","listVoices","prewarmVoices","synthesizeVoice","audioRoute","speechText","stopSpeech","setTTSEnabled","toggleGlobalTtsMute","getGlobalTtsState","getGlobalPrompt","setGlobalPrompt","getCoreDiagnostics","openCallTheme","setThemeMode","playTaptic","open","clipboard","copyText","openURL","import","importPortraits","presentationCatalog","returnToCompanion","returnToHome","beginFile","fileChunk","finishFile","cancelFile");
    private static final Set<String> GAME_COMMANDS=Set.of("bootstrap","ready","pageError","persist","catalog","importArt","import","returnToCompanion","hostRoom","phoneInfo","stopPhoneHost","hostRequest","discoverRooms","stopDiscovery","nearbyRequest","request","stopSpeech","copyText","clipboard","openURL");
    private final Map<String,WebView> views=new ConcurrentHashMap<>();private final Map<String,CompletableFuture<Void>> acknowledgements=new ConcurrentHashMap<>();
    private final Map<String,Write> writes=new ConcurrentHashMap<>();private final Map<Integer,ValueCallback<Uri[]>> pickers=new HashMap<>();
    private FrameLayout root,content;private PortNavigationBar toolbar;private TextView ttsButton,toolbarTitle;private volatile String surface="home";private int nextPicker=1000;
    private TapticAudioEngine taptic;private EdgeQuickRailView edgeRail;
    private static final PathInterpolator MOTION_EASE=new PathInterpolator(0.22f,1f,0.36f,1f);
    ArchiveStore store;PackLibrary packs;SecretVault vault;NetworkBroker network;PhoneRooms rooms;RoomDiscovery discovery;SpeechPlayer speech;Sensors sensors;AndroidAR ar;HomeConversation conversation;
    private LocalOrigin homeOrigin;
    private File exportFile;private CompletableFuture<JSONObject> exportResult;private String stagedModel="";private volatile String modelNonce="";
    private record PendingEmotionPick(String voiceID,String emotion,String kind,CompletableFuture<JSONObject> future){}
    private volatile PendingEmotionPick pendingEmotionPick;
    private static final int IMPORT_EMOTION_REF=103;
    private final Object modelSelectionLock = new Object();private volatile JSONObject bodyState=new JSONObject();private volatile JSONArray availableActions=new JSONArray();
    volatile long modelRevision=0;private String modelLabel="本地伙伴";
    private PermissionRequest pendingMediaPermission;
    private volatile boolean destroyed=false,suspended=false,resumedInForeground=false,stageEditing=false,stageInteracting=false;
    private volatile String lastCrashedHomeModel;
    private volatile boolean requireModelChoice;
    WebViewRecoveryHost recoveryHost;
    ThermalMemoryGuard thermalGuard;
    private final ScheduledExecutorService interactionQueue=Executors.newSingleThreadScheduledExecutor();private final ArrayDeque<JSONObject> pendingTouches=new ArrayDeque<>();
    private File oversizedArchive;
    private static final int EXPORT_OVERSIZED = 704, IMPORT_RECOVERED = 705;
    @Override public void onCreate(Bundle state){super.onCreate(state);getWindow().setDecorFitsSystemWindows(false);if(Build.VERSION.SDK_INT>=33)getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,this::handleBack);getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);getWindow().setStatusBarColor(Color.rgb(35,29,45));getWindow().setNavigationBarColor(Color.rgb(25,21,33));
        try{ArchiveStore.timingSink=CoreDiagnostics::recordTiming;File privateRoot=new File(getFilesDir(),"QibanCompanion");File active=MobileBackup.active(privateRoot);store=new ArchiveStore(privateRoot,active);packs=new PackLibrary(new File(privateRoot,"libraries"));if(!active.equals(privateRoot))packs.useState(active);vault=new SecretVault(this);network=new NetworkBroker(store,vault);rooms=new PhoneRooms();discovery=new RoomDiscovery(this);speech=new SpeechPlayer(this,store,packs,network,this::speechEvent);conversation=new HomeConversation(this);sensors=new Sensors(this);ar=new AndroidAR(this);
            taptic=new TapticAudioEngine(this,()->(speech!=null&&speech.isBusy())||(sensors!=null&&sensors.isVoiceCallActive()));
            String initTheme=activeChatThemeMode();int initCanvas=ThemeTokens.canvasColor(initTheme);
            getWindow().setStatusBarColor(initCanvas);getWindow().setNavigationBarColor(initCanvas);
            root=new FrameLayout(this);root.setBackgroundColor(initCanvas);root.setOnApplyWindowInsetsListener((v,insets)->{int top=insets.getSystemWindowInsetTop(),bottom=insets.getStableInsetBottom();if(Build.VERSION.SDK_INT>=30){android.graphics.Insets bars=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());top=bars.top;bottom=bars.bottom;}root.setPadding(0,top,0,bottom);return insets;});LinearLayout column=new LinearLayout(this);column.setOrientation(LinearLayout.VERTICAL);toolbar=new PortNavigationBar(this,()->show("home"),()->safe(()->toggleTTS()),this::showMenu,this::pickImport);toolbarTitle=toolbar.title;ttsButton=toolbar.tts;column.addView(toolbar,new LinearLayout.LayoutParams(-1,dp(50)));content=new FrameLayout(this);content.setBackgroundColor(initCanvas);column.addView(content,new LinearLayout.LayoutParams(-1,0,1));root.addView(column);
            edgeRail=new EdgeQuickRailView(this,taptic,this::handleEdgeRailSlot);edgeRail.setTriggerEdge(taptic.getTriggerEdge());edgeRail.updateTheme(initTheme,activeAccentColor(initTheme));root.addView(edgeRail,new FrameLayout.LayoutParams(-1,-1));
            setContentView(root);
            recoveryHost = WebViewRecoveryHost.attach(this);
            thermalGuard = ThermalMemoryGuard.attach(this);
            thermalGuard.start();
            applyUserOrientation();applyKeepAwake();show("home");refreshTTS();
            CoreDiagnostics.installMainThreadMonitor(this);CoreDiagnostics.markColdStartReady();
            interactionQueue.scheduleWithFixedDelay(this::drainTouches,350,350,TimeUnit.MILLISECONDS);
        }catch(Exception e){TextView failure=new TextView(this);failure.setPadding(dp(24),dp(48),dp(24),dp(24));failure.setText("本地资料未能打开，原文件已保留。\n"+e.getMessage());setContentView(failure);offerArchiveRecovery(failure);}
    }
    private void offerArchiveRecovery(TextView message){
        try {
            File privateRoot=new File(getFilesDir(),"QibanCompanion");
            File archive=new File(MobileBackup.active(privateRoot),"archive.json");
            if(!archive.isFile()||archive.length()<=FilesSupport.ARCHIVE_LIMIT)return;
            oversizedArchive=archive;
            LinearLayout layout=new LinearLayout(this);layout.setOrientation(LinearLayout.VERTICAL);
            ((ViewGroup)message.getParent()).removeView(message);
            setContentView(layout);
            layout.addView(message);
            message.setText("旧版资料超过当前可安全打开的容量。请先导出原件，整理至 100 MiB 内，再导入恢复副本。原件将保留。");
            Button save=new Button(this);save.setText("导出旧版原件");
            save.setOnClickListener(v->startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json").putExtra(Intent.EXTRA_TITLE,"qiban-legacy-archive.json"),EXPORT_OVERSIZED));
            layout.addView(save);
            Button load=new Button(this);load.setText("导入整理后的副本");
            load.setOnClickListener(v->startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),IMPORT_RECOVERED));
            layout.addView(load);
        } catch(Exception e){notice(cleanError(e));}
    }
    private void recoverOversized(int request,Uri uri){
        io.execute(()->{
            File temp=null, scratch=null;
            try {
                if(request==EXPORT_OVERSIZED){
                    try(InputStream in=new FileInputStream(oversizedArchive);OutputStream out=getContentResolver().openOutputStream(uri,"wt")){
                        if(out==null)throw new IOException("无法打开目标文件。");
                        byte[] bytes=new byte[65536];int n;while((n=in.read(bytes))!=-1)out.write(bytes,0,n);
                    }
                    notice("旧版原件已导出。");return;
                }
                File root=new File(getFilesDir(),"QibanCompanion"),active=MobileBackup.active(root);
                temp=File.createTempFile("recovery-",".json",getCacheDir());
                try(InputStream in=getContentResolver().openInputStream(uri);OutputStream out=new FileOutputStream(temp)){
                    if(in==null)throw new IOException("无法打开恢复文件。");
                    byte[] bytes=new byte[65536];int n;long count=0;
                    while((n=in.read(bytes))!=-1){if((count+=n)>FilesSupport.ARCHIVE_LIMIT)throw new IOException("整理后的副本仍超过100 MiB。");out.write(bytes,0,n);}
                }
                JSONObject data=MobileBackup.read(temp);
                scratch=java.nio.file.Files.createTempDirectory(getCacheDir().toPath(),"archive-recovery-").toFile();
                ArchiveStore recovered=new ArchiveStore(root,scratch);
                PackLibrary libraries=new PackLibrary(new File(root,"libraries"));
                if(!active.equals(root))libraries.useState(active);
                SecretVault recVault=new SecretVault(this);
                MobileBackup.restore(data,recovered,libraries,(k,v)->"fritia_qiban_group_pool_v1".equals(k)?recVault.setting(k,v,libraries.readDefaultBase()):recVault.setting(k,v));
                runOnUiThread(this::recreate);
            }catch(Exception e){notice("恢复操作未完成："+cleanError(e));}
            finally{if(temp!=null)temp.delete();if(scratch!=null)try{FilesSupport.deleteTree(scratch,getCacheDir());}catch(Exception ignored){}}
        });
    }
    private interface Action {void run()throws Exception;}
    private void safe(Action action){try{action.run();}catch(Exception e){notice(e.getMessage());}}
    int dp(int n){return(int)(getResources().getDisplayMetrics().density*n+.5f);}
    ViewGroup overlay(){return root;}
    void attachARBackground(TextureView view) {
        runOnUiThread(() -> {
            if (content == null || destroyed) return;
            if (view.getParent() instanceof ViewGroup vg) vg.removeView(view);
            content.addView(view, 0, new FrameLayout.LayoutParams(-1, -1));
        });
    }
    void detachARBackground(TextureView view) {
        runOnUiThread(() -> {
            if (view.getParent() instanceof ViewGroup vg) vg.removeView(view);
        });
    }
    void setHomeWebViewTransparent(boolean transparent) {
        runOnUiThread(() -> {
            int canvas = ThemeTokens.canvasColor(activeChatThemeMode());
            WebView w = views.get("home");
            if (w != null) w.setBackgroundColor(transparent ? Color.TRANSPARENT : canvas);
            if (root != null) root.setBackgroundColor(transparent ? Color.BLACK : canvas);
            if (content != null) content.setBackgroundColor(transparent ? Color.TRANSPARENT : canvas);
        });
    }
    private void handleEdgeRailSlot(String slot) {
        if (slot == null) return;
        switch (slot) {
            case "chat" -> show("chat");
            case "partner" -> homeEvent(json("type", "openPane", "pane", "appearance"));
            case "stage" -> homeEvent(json("type", "openPane", "pane", "actions"));
            case "ar" -> homeEvent(json("type", "toggleAR"));
            case "table" -> show("game");
            case "settings" -> homeEvent(json("type", "openPane", "pane", "settings"));
            default -> {}
        }
    }
    private void hideKeyboard(View target) {
        try {
            InputMethodManager imm = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
            View focus = target != null ? target : getCurrentFocus();
            if (imm != null && focus != null && focus.getWindowToken() != null) {
                imm.hideSoftInputFromWindow(focus.getWindowToken(), 0);
            }
            if (focus != null) focus.clearFocus();
        } catch (Exception ignored) {}
    }
    private void applyUserOrientation() {
        runOnUiThread(() -> {
            if (surface.equals("game")) {
                setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
                return;
            }
            String mode = getPreferences(0).getString("appOrientationMode", "auto");
            int req = switch (mode) {
                case "portrait" -> ActivityInfo.SCREEN_ORIENTATION_PORTRAIT;
                case "landscape" -> ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE;
                default -> ActivityInfo.SCREEN_ORIENTATION_FULL_USER;
            };
            setRequestedOrientation(req);
        });
    }
    private void applyKeepAwake() {
        runOnUiThread(() -> {
            boolean keep = surface.equals("game") || getPreferences(0).getBoolean("deskPetKeepAwake", false);
            if (keep) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
    }
    void clearTouches(){synchronized(pendingTouches){pendingTouches.clear();}}
    private void drainTouches(){try{if(destroyed||suspended||!surface.equals("home")||stageEditing||stageInteracting||conversation.busy()||speech.isBusy())return;ArrayList<String> text=new ArrayList<>();synchronized(pendingTouches){while(!pendingTouches.isEmpty()){JSONObject t=pendingTouches.removeFirst();if(System.currentTimeMillis()-t.optLong("at")<30000)text.add(t.optString("text"));}}if(text.isEmpty())return;conversation.send(json("text",String.join("\n",text),"observation",true),availableActions,bodyState,sensors);}catch(Exception e){notice(e.getMessage());}}
    private String activeChatThemeMode() {
        return ThemeTokens.normalize(getPreferences(0).getString("uiThemeMode", ThemeTokens.OBSIDIAN), this);
    }
    private String activeAccentId(String themeMode) {
        return getPreferences(0).getString("uiAccentId", ThemeTokens.defaultAccentId(themeMode));
    }
    private String activeCustomAccentHex() {
        return getPreferences(0).getString("uiCustomAccentHex", "");
    }
    private int activeAccentColor(String themeMode) {
        return ThemeTokens.accentColor(themeMode, activeAccentId(themeMode), activeCustomAccentHex());
    }
    private void syncThemeEverywhere(boolean notifyHome, boolean notifyChat) {
        String mode = activeChatThemeMode();
        String accentId = activeAccentId(mode);
        String customHex = activeCustomAccentHex();
        int canvas = ThemeTokens.canvasColor(mode);
        int accent = ThemeTokens.accentColor(mode, accentId, customHex);
        String accentHex = ThemeTokens.accentHex(mode, accentId, customHex);
        runOnUiThread(() -> {
            if (root != null && (ar == null || !ar.isActive())) root.setBackgroundColor(canvas);
            if (content != null && (ar == null || !ar.isActive())) content.setBackgroundColor(canvas);
            WebView chatView = views.get("chat");
            if (chatView != null) chatView.setBackgroundColor(canvas);
            WebView homeView = views.get("home");
            if (homeView != null && (ar == null || !ar.isActive())) homeView.setBackgroundColor(canvas);
            if (edgeRail != null) edgeRail.updateTheme(mode, accent);
            setSurfaceChrome(surface);
        });
        if (notifyHome) {
            homeEvent(json("type", "themeSync", "mode", mode, "accentId", accentId, "customAccent", customHex, "accentColor", accentHex));
        }
        if (notifyChat && views.containsKey("chat")) {
            script("chat", "window.QibanNative?.receive(" + json("type", "themeSync", "mode", mode, "accentId", accentId, "customAccent", customHex) + ")");
        }
    }
    private WebView create(String name)throws Exception {
        if(!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER))throw new IOException("请先更新 Android System WebView / Chrome，再打开栖伴。");
        WebView view=new WebView(name.equals("chat")?this:new android.view.ContextThemeWrapper(this,R.style.QibanHomeTheme));view.setBackgroundColor(ThemeTokens.canvasColor(activeChatThemeMode()));WebSettings settings=view.getSettings();settings.setJavaScriptEnabled(true);settings.setDomStorageEnabled(true);settings.setAllowFileAccess(false);settings.setAllowContentAccess(false);settings.setMediaPlaybackRequiresUserGesture(false);settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);settings.setSupportMultipleWindows(false);settings.setBuiltInZoomControls(false);settings.setTextZoom(100);
        String origin="https://"+name+".qiban.local";LocalOrigin files=new LocalOrigin(this,packs);if(name.equals("home"))homeOrigin=files;
        WebViewCompat.addWebMessageListener(view,"qibanAndroid",Set.of(origin),(web,message,sourceOrigin,isMainFrame,reply)->{
            if(!isMainFrame||!origin.equals(sourceOrigin.toString()))return;
            try{String raw=message.getData();if(raw==null||raw.length()>64*1024*1024)throw new IOException("本地消息过大。");JSONObject envelope=new JSONObject(raw);String id=envelope.optString("id"),channel=envelope.optString("channel");if(channel.equals("ack")){CompletableFuture<Void> ack=acknowledgements.remove(id);if(ack!=null)ack.complete(null);return;}
                if(!channel.equals(name.equals("chat")?"qibanChat":name.equals("game")?"qibanGame":"home")&&!(name.equals("home")&&channel.equals("snowbreak")))throw new IOException("此页面不能调用该功能。");
                JSONObject body=envelope.getJSONObject("body");String cmd=body.optString("command");ExecutorService pool="persist".equals(cmd)?persistPool:"synthesizeVoice".equals(cmd)?ttsPool:io;pool.execute(()->{try{JSONObject result=command(name,channel,body);respond(reply,id,result,null);}catch(Exception|LinkageError error){respond(reply,id,null,cleanError(error));}});
            }catch(Exception error){respond(reply,"",null,error.getMessage());}
        });
        view.setWebViewClient(new WebViewClient(){@Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest request){Uri u=request.getUrl();if(!"https".equals(u.getScheme())||!Objects.equals(u.getHost(),name+".qiban.local"))return null;try{return files.open(name,u.getPath());}catch(Exception e){return LocalOrigin.error(404,"资源未能读取："+u.getPath());}}
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest request){Uri u=request.getUrl();if("https".equals(u.getScheme())&&Objects.equals(u.getHost(),name+".qiban.local")&&u.getPort()==-1)return false;String scheme=u.getScheme();if(request.hasGesture()&&("http".equalsIgnoreCase(scheme)||"https".equalsIgnoreCase(scheme))){try{startActivity(new Intent(Intent.ACTION_VIEW,u));}catch(ActivityNotFoundException ignored){notice("未找到可打开此链接的应用。");}}return true;}
            @Override public boolean onRenderProcessGone(WebView v,RenderProcessGoneDetail detail){
                return recoveryHost == null || recoveryHost.handleRenderProcessGone(name, v, detail);
            }
        });
        view.setWebChromeClient(new WebChromeClient(){@Override public boolean onShowFileChooser(WebView web,ValueCallback<Uri[]> result,FileChooserParams params){int id=nextPicker++;pickers.put(id,result);Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,params.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE);try{startActivityForResult(intent,id);return true;}catch(ActivityNotFoundException e){pickers.remove(id);result.onReceiveValue(null);notice("系统未安装文件选择器。");return false;}}
            @Override public void onPermissionRequest(PermissionRequest request){runOnUiThread(()->{
                if(!name.equals("chat")||!surface.equals("chat")||!"https".equals(request.getOrigin().getScheme())||!Objects.equals(request.getOrigin().getHost(),"chat.qiban.local")||pendingMediaPermission!=null){request.deny();return;}
                ArrayList<String> missing=new ArrayList<>();for(String resource:request.getResources()){String permission=resource.equals(PermissionRequest.RESOURCE_AUDIO_CAPTURE)?Manifest.permission.RECORD_AUDIO:resource.equals(PermissionRequest.RESOURCE_VIDEO_CAPTURE)?Manifest.permission.CAMERA:null;if(permission==null){request.deny();return;}if(checkSelfPermission(permission)!=PackageManager.PERMISSION_GRANTED)missing.add(permission);}
                if(missing.isEmpty())request.grant(request.getResources());else {pendingMediaPermission=request;requestPermissions(missing.toArray(new String[0]),303);}
            });}
            @Override public void onPermissionRequestCanceled(PermissionRequest request){if(pendingMediaPermission==request)pendingMediaPermission=null;}
        });
        view.loadUrl(origin+(name.equals("game")?"/tycoon/index.html":"/index.html"));return view;
    }
    private void respond(JavaScriptReplyProxy reply,String id,JSONObject value,String error){runOnUiThread(()->{if(destroyed)return;try{JSONObject result=new JSONObject().put("id",id);if(error!=null)result.put("error",error);else result.put("value",value==null?new JSONObject():value);reply.postMessage(result.toString());}catch(Exception ignored){}});}
    private static String cleanError(Throwable e){Throwable cause=e instanceof ExecutionException&&e.getCause()!=null?e.getCause():e;return cause.getMessage()==null?cause.getClass().getSimpleName():cause.getMessage();}
    void onWebViewDetached(String name, boolean didCrash) {
        if (!"home".equals(name)) {
            return;
        }
        clearHomeArchiveCache();
        if (didCrash) {
            String model = stagedModel.isEmpty() ? getPreferences(0).getString("model", "") : stagedModel;
            requireModelChoice = model.equals(lastCrashedHomeModel);
            lastCrashedHomeModel = model;
        }
        modelRevision++;
        modelNonce = "";
        availableActions = new JSONArray();
        bodyState = new JSONObject();
        stageEditing = false;
        clearTouches();
    }
    void enterSafeModelChoice() {
        requireModelChoice = true;
        show("home");
    }
    void show(String name){runOnUiThread(()->safe(()->{
        if(!name.equals("home")&&!name.equals("chat")&&!name.equals("game"))return;
        if(conversation.busy()&&!name.equals(surface)){notice("请先停止或等待当前回复。");return;}
        if(recoveryHost!=null)recoveryHost.clearSafeModeOverlay();
        speech.stop();network.cancelAll();String previous=surface;WebView prevView=views.get(previous);surface=name;
        hideKeyboard(prevView);
        if(!previous.equals(name)&&recoveryHost!=null)recoveryHost.markHidden(previous);
        if(previous.equals("home")&&!name.equals("home")){clearTouches();script("home","window.QibanHome?.suspend()");}
        if(previous.equals("game")&&!name.equals("game"))script("game","window.QibanCards?.suspend()");
        if(previous.equals("chat")&&!name.equals("chat"))script("chat","window.QibanNative?.setChatVisible?.(false);window.QibanNative?.flush?.().catch(()=>{});window.QibanAndroid?.suspend();window.QibanNative?.stopAllSpeech?.()");
        WebView next=views.get(name);boolean createdNow=false;
        if(next==null){
            if(recoveryHost!=null&&recoveryHost.blockIfExhaustedForShow(name)){
                for(Map.Entry<String,WebView> e:views.entrySet()){e.getValue().setVisibility(e.getKey().equals("chat")?View.INVISIBLE:View.GONE);}
                return;
            }
            next=create(name);views.put(name,next);content.addView(next,new FrameLayout.LayoutParams(-1,-1));createdNow=true;
        }
        int canvas=ThemeTokens.canvasColor(activeChatThemeMode());
        if(name.equals("chat"))next.setBackgroundColor(canvas);
        next.animate().cancel();
        if(prevView!=null&&prevView!=next){prevView.animate().cancel();}
        boolean hotTransition=!createdNow&&prevView!=null&&prevView!=next&&((previous.equals("home")&&name.equals("chat"))||(previous.equals("chat")&&name.equals("home")));
        for(Map.Entry<String,WebView> e:views.entrySet()){
            WebView v=e.getValue();
            if(v==next)continue;
            if(hotTransition&&v==prevView)continue;
            v.setVisibility(e.getKey().equals("chat")?View.INVISIBLE:View.GONE);
        }
        next.setVisibility(View.VISIBLE);next.bringToFront();next.onResume();
        if(hotTransition){
            float shift=dp(name.equals("chat")?36:-24);
            next.setAlpha(0f);next.setTranslationX(shift);
            next.animate().alpha(1f).translationX(0f).setDuration(220L).setInterpolator(MOTION_EASE).start();
            final WebView hiding=prevView;final boolean keepInvisible=previous.equals("chat");
            hiding.animate().alpha(0f).setDuration(180L).setInterpolator(MOTION_EASE).withEndAction(()->{
                hiding.setAlpha(1f);hiding.setTranslationX(0f);
                if(!surface.equals(previous))hiding.setVisibility(keepInvisible?View.INVISIBLE:View.GONE);
            }).start();
        } else {
            next.setAlpha(1f);next.setTranslationX(0f);
        }
        toolbar.setVisibility(View.GONE);toolbar.surface(name);setSurfaceChrome(name);
        if(edgeRail!=null)edgeRail.setRailEnabled(name.equals("home"));
        applyUserOrientation();applyKeepAwake();
        if(root!=null)root.requestApplyInsets();
        if(name.equals("home")){script(name,"window.QibanHome?.resume()");sensors.resume();if(ar!=null)ar.resume();}else {sensors.pause();if(ar!=null)ar.pause();}
        if(name.equals("chat")&&!createdNow){
            String tm=activeChatThemeMode();
            script("chat","window.QibanNative?.setChatVisible?.(true);window.QibanNative?.receive("+json("type","themeSync","mode",tm,"accentId",activeAccentId(tm),"customAccent",activeCustomAccentHex())+");window.QibanNative?.receive("+store.globalPromptSnapshot().put("type","globalPromptSync")+");window.QibanNative?.reconcileLayout?.();");
        }
        if(name.equals("game"))script(name,"window.QibanCards?.resume()");
    }));}
    private void setSurfaceChrome(String page){WindowInsetsController controller=getWindow().getInsetsController();if(controller==null)return;boolean game=page.equals("game"),home=page.equals("home");applyKeepAwake();String chatTheme=activeChatThemeMode();int barColor=(home||game)?ThemeTokens.OBSIDIAN_CANVAS:ThemeTokens.canvasColor(chatTheme);boolean lightBars=!game&&!home&&ThemeTokens.isLight(chatTheme);getWindow().setStatusBarColor(barColor);getWindow().setNavigationBarColor(barColor);int appearance=WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS|WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;controller.setSystemBarsAppearance(lightBars?appearance:0,appearance);if(game){controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);controller.hide(WindowInsets.Type.systemBars());}else controller.show(WindowInsets.Type.systemBars());}
    void script(String name,String code){script(name,code,null);}
    void script(String name,String code,Runnable done){runOnUiThread(()->{WebView w=views.get(name);if(w!=null&&!destroyed)w.evaluateJavascript(code,done==null?null:v->done.run());else if(done!=null)done.run();});}
    void homeEvent(JSONObject event){if(event.optString("type").equals("busy")&&!event.optBoolean("value")&&sensors!=null)runOnUiThread(()->sensors.replyFinished());script("home","window.QibanHome?.receive("+event+")");}
    void notice(String text){String safe=text==null?"操作未完成。":text;runOnUiThread(()->{if(!destroyed)Toast.makeText(this,safe,Toast.LENGTH_LONG).show();});try{homeEvent(new JSONObject().put("type","notice").put("message",safe));}catch(JSONException ignored){}}
    private void emitChat(JSONObject event)throws Exception {if(destroyed||suspended||!surface.equals("chat"))throw new InterruptedException();String ack=UUID.randomUUID().toString();CompletableFuture<Void> done=new CompletableFuture<>();acknowledgements.put(ack,done);try{script("chat","window.__qibanEmit("+event+","+JSONObject.quote(ack)+")");done.get(35,TimeUnit.SECONDS);}finally{acknowledgements.remove(ack);}}
    private void speechEvent(JSONObject event){if(event.optString("type").equals("speech")&&sensors!=null)sensors.speechChanged();if(event.optString("type").equals("level")){script("home","window.QibanHome?.stage({type:'speechLevel',value:"+event.optDouble("value")+"})");if(surface.equals("chat"))script("chat","window.QibanNative?.receive("+event+")");return;}homeEvent(event);if(surface.equals("chat"))script("chat","window.QibanNative?.receive("+event+")");}
    private String protectChatSetting(String key,String value)throws Exception {
        return "fritia_qiban_group_pool_v1".equals(key)?vault.setting(key,value,packs.readDefaultBase()):vault.setting(key,value);
    }
    private JSONObject command(String from,String channel,JSONObject b)throws Exception {
        String command=b.optString("command");if(channel.equals("snowbreak")){modelEvent(b);return new JSONObject().put("ok",true);}
        if(from.equals("chat")&&!CHAT_COMMANDS.contains(command))throw new IOException("通讯页面不允许执行此操作。");
        if(from.equals("game")&&!GAME_COMMANDS.contains(command))throw new IOException("牌桌页面不允许执行此操作。");
        if(command.equals("presentationCatalog"))return new PortraitLibrary(packs.root).catalog();
        if(command.equals("importPortraits")){runOnUiThread(this::pickImport);return new JSONObject().put("opened",true);}
        if(command.equals("bootstrap")){
            if(from.equals("game")){JSONObject c=packs.catalog();String gameState=packs.game();JSONArray personas=new JSONArray();JSONObject lib=store.settings().getJSONObject("personas");Set<String> names=new LinkedHashSet<>();names.add(lib.optString("userName"));for(int i=0;i<lib.getJSONArray("cards").length();i++)names.add(lib.getJSONArray("cards").getJSONObject(i).optString("userName"));for(String n:names)if(!n.isEmpty())personas.put(new JSONObject().put("name",n));return c.put("state",gameState==null?JSONObject.NULL:gameState).put("personas",personas).put("phoneHosting",true).put("hostInfo",rooms.info());}
            if(from.equals("chat")){synchronized(store){long bs0=System.nanoTime();String tm=activeChatThemeMode();JSONObject prof=store.profile().put("storage",packs.storage(this::protectChatSetting)).put("appearance",ThemeTokens.isLight(tm)?"light":"dark").put("themeMode",tm);CoreDiagnostics.recordTiming("chatBootstrapMs",(System.nanoTime()-bs0)/1_000_000.0);return prof;}}
            return homeBootstrap();
        }
        if(command.equals("ready")){
            if(recoveryHost!=null)runOnUiThread(()->recoveryHost.markReady(from));
            if("chat".equals(from)){
                boolean visible="chat".equals(surface)&&!suspended;
                script("chat","window.QibanNative?.setChatVisible?.("+(visible?"true":"false")+");");
            }
            return new JSONObject().put("ready",true);
        }
        if(command.equals("pageError")){notice(b.optString("message"));return new JSONObject();}
        if(command.equals("persist")){String key=b.optString("key");if(from.equals("game")){String value=b.getString("value");packs.saveGame(value);return new JSONObject().put("ok",true);}String value=b.isNull("value")?null:b.getString("value");value=protectChatSetting(key,value);packs.persist(key,value);return new JSONObject().put("saved",true).put("value",value==null?JSONObject.NULL:value);}
        if(command.equals("messages"))return store.messages(b.optString("id"),b.optString("sessionID"),b.optInt("offset"));
        if(command.equals("syncContact")){if(conversation.busy())throw new IOException("本体正在回复，请稍后同步。");return store.sync(b.getJSONObject("contact"),b.optBoolean("active"));}
        if(command.equals("nativeArchive"))return new JSONObject().put("archive",store.snapshot().toString());
        if(command.equals("restoreNativeArchive")){if(conversation.busy())throw new IOException("请先停止当前回复。");JSONObject next=new JSONObject(b.getString("archive"));ArchiveStore.prepare(next);store.save(next);return new JSONObject().put("restored",true);}
        if(command.equals("fetch")){if(suspended)throw new IOException("App 已挂起。");streams.execute(()->{try{network.fetch(b,this::emitChat);}catch(Exception e){try{emitChat(new JSONObject().put("type","fetchError").put("id",b.optString("id")).put("error",cleanError(e)));}catch(Exception ignored){}}});return new JSONObject().put("started",true);}
        if(command.equals("abort")){network.abort(b.optString("id"));return new JSONObject().put("cancelled",true);}
        if(command.equals("speak"))return speech.speak(b,()->{});
        if(command.equals("listVoices"))return speech.listVoices();
        if(command.equals("prewarmVoices"))return new JSONObject().put("prewarming",0);
        if(command.equals("synthesizeVoice"))return speech.synthesizeWav(b);
        if(command.equals("audioRoute"))return configureAudioRoute(b);
        if(command.equals("speechText"))return new JSONObject().put("text",speech.text(b));
        if(command.equals("stopSpeech")){speech.stop();return new JSONObject().put("stopped",true);}
        if(command.equals("setTTSEnabled")){setTTS(b.optBoolean("enabled"));return json("enabled",b.optBoolean("enabled"),"muted",!b.optBoolean("enabled"));}
        if(command.equals("toggleGlobalTtsMute")){boolean cur=store.settings().getJSONObject("speech").optBoolean("enabled",true);boolean next=b.has("muted")?!b.optBoolean("muted"):(b.has("enabled")?b.optBoolean("enabled"):!cur);setTTS(next);return json("enabled",next,"muted",!next);}
        if(command.equals("getGlobalTtsState")){boolean en=store.settings().getJSONObject("speech").optBoolean("enabled",true);return json("enabled",en,"muted",!en);}
        if(command.equals("getGlobalPrompt"))return store.globalPromptSnapshot();
        if(command.equals("getCoreDiagnostics"))return CoreDiagnostics.collect(this,b);
        if(command.equals("setGlobalPrompt")){if(conversation.busy())throw new IOException("请先停止或等待当前回复。");String txt=b.has("text")?b.optString("text",""):b.optString("systemPrompt",b.optString("globalPrompt",""));JSONObject snap=store.updateGlobalSystemPrompt(txt);homeEvent(json("type","archive","archive",store.snapshot()));return snap.put("ok",true);}
        if(command.equals("openCallTheme")){return json("opened",false,"supported",false);}
        if(command.equals("setThemeMode")){String mode=ThemeTokens.normalize(b.optString("mode",ThemeTokens.OBSIDIAN),this);android.content.SharedPreferences.Editor ed=getPreferences(0).edit().putString("uiThemeMode",mode);if(b.has("accentId")){String acc=b.optString("accentId","");if(!acc.isEmpty()){ed.putString("uiAccentId",acc);if("custom".equals(acc)&&b.has("accentColor"))ed.putString("uiCustomAccentHex",b.optString("accentColor",""));}}ed.apply();syncThemeEverywhere(true,false);return json("mode",mode);}
        if(command.equals("playTaptic")){if(taptic!=null){String cue=b.optString("cue","tick").trim();if(b.has("slotIndex")&&"tick".equalsIgnoreCase(cue)){int slot=Math.max(1,Math.min(6,b.optInt("slotIndex",2)));taptic.play(TapticAudioEngine.Cue.TICK,slot,0f);}else{taptic.playByName(cue);}}return json("ok",true);}
        if(command.equals("open")){show("home");homeEvent(new JSONObject().put("type","settings").put("pane",b.optString("pane","persona")));return new JSONObject().put("opened",true);}
        if(command.equals("clipboard")){CompletableFuture<String> value=new CompletableFuture<>();runOnUiThread(()->{ClipboardManager clipboard=(ClipboardManager)getSystemService(CLIPBOARD_SERVICE);ClipData data=clipboard.getPrimaryClip();value.complete(data==null||data.getItemCount()==0?"":data.getItemAt(0).coerceToText(this).toString());});return new JSONObject().put("text",value.get(5,TimeUnit.SECONDS));}
        if(command.equals("copyText")){String text=b.getString("text");if(text.length()>65536)throw new IOException("复制内容过长。");runOnUiThread(()->((ClipboardManager)getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("栖伴",text)));return new JSONObject().put("copied",true);}
        if(command.equals("openURL")){Uri uri=Uri.parse(b.getString("url"));String scheme=uri.getScheme();if(!("http".equalsIgnoreCase(scheme)||"https".equalsIgnoreCase(scheme))||uri.getHost()==null)throw new IOException("外部链接无效。");runOnUiThread(()->{try{startActivity(new Intent(Intent.ACTION_VIEW,uri));}catch(ActivityNotFoundException ignored){notice("未找到可打开此链接的应用。");}});return new JSONObject().put("opened",true);}
        if(command.equals("catalog"))return packs.catalog();
        if(command.equals("importArt")||command.equals("import")){runOnUiThread(this::pickImport);return new JSONObject().put("opened",true);}
        if(command.equals("returnToCompanion")||command.equals("returnToHome")){show("home");return new JSONObject().put("ok",true);}
        if(command.equals("hostRoom")){if(suspended)throw new IOException("请保持 App 前台开房。");String source;try(InputStream in=getAssets().open("game/room-runtime.js")){source=new String(FilesSupportBytes.read(in,2*1024*1024),StandardCharsets.UTF_8);}JSONObject result=rooms.start(source,b.getJSONObject("input"));runOnUiThread(()->{discovery.advertise(result.optJSONObject("hostInfo"));getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);startForegroundService(new Intent(this,RoomHostService.class));});return result;}
        if(command.equals("phoneInfo"))return rooms.info();
        if(command.equals("stopPhoneHost")){rooms.stop();runOnUiThread(()->{discovery.stopAdvertisement();stopService(new Intent(this,RoomHostService.class));applyKeepAwake();});return new JSONObject().put("stopped",true);}
        if(command.equals("hostRequest"))return rooms.command(b.getJSONObject("body"));
        if(command.equals("discoverRooms")){runOnUiThread(()->discovery.start((rows,error)->script("game","window.QibanCards?.nearbyChanged("+rows+","+(error==null?"null":JSONObject.quote(error))+")")));return new JSONObject().put("searching",true);}
        if(command.equals("stopDiscovery")){runOnUiThread(()->discovery.stop());return new JSONObject().put("stopped",true);}
        if(command.equals("nearbyRequest"))return discovery.request(b.getString("id"),b.getJSONObject("body"));
        if(command.equals("request"))return PhoneRooms.request(b.getString("url"),b.optString("key"),b.getJSONObject("body"));
        if(command.equals("beginFile")){long size=b.getLong("size");if(size<0||size>300L*1024*1024||writes.size()>=2)throw new IOException("文件过大或有其他保存任务。");String id=UUID.randomUUID().toString();File file=File.createTempFile("qiban-export-",".tmp",getCacheDir());writes.put(id,new Write(file,new FileOutputStream(file),b.optString("name","export.zip"),size));return new JSONObject().put("id",id);}
        if(command.equals("fileChunk")){Write write=writes.get(b.getString("id"));if(write==null)throw new IOException("文件任务已取消。");synchronized(write){byte[] data=android.util.Base64.decode(b.getString("data"),0);if(data.length>65536||b.getLong("offset")!=write.bytes||write.bytes+data.length>write.size)throw new IOException("文件分片顺序无效。");write.out.write(data);write.bytes+=data.length;}return new JSONObject().put("written",write.bytes);}
        if(command.equals("finishFile")){Write write=writes.remove(b.getString("id"));if(write==null)throw new IOException("文件任务不存在。");try{write.out.close();}catch(IOException ignored){}if(write.bytes!=write.size){write.file.delete();throw new IOException("文件不完整。");}return export(write.file,write.name,b.optString("mime","application/octet-stream"));}
        if(command.equals("cancelFile")){Write write=writes.remove(b.getString("id"));if(write!=null){write.out.close();write.file.delete();}return new JSONObject().put("cancelled",true);}
        if(!from.equals("home"))throw new IOException("请使用远程 HTTP MCP，本机不运行 stdio / npx。");
        return homeCommand(command,b);
    }
    private void bindPortrait(String model,String name)throws Exception {
        synchronized (store) {
            JSONObject a=store.snapshot(),lib=a.getJSONObject("settings").getJSONObject("personas"),bindings=lib.getJSONObject("modelBindings");if(bindings.has(model))return;JSONArray cards=lib.getJSONArray("cards");String id="";for(int i=0;i<cards.length();i++)if(cards.getJSONObject(i).optString("name").equals(name)){id=cards.getJSONObject(i).getString("id");break;}if(id.isEmpty()){if(cards.length()>=50)throw new IOException("角色卡已满，请先绑定已有角色。");id=ArchiveStore.uuid();cards.put(ArchiveStore.card(id,name,"你是"+name+"，通过屏幕上的2D剧情立绘与用户面对面。遵守已设置人设，不编造共同经历，表情和动作以素材支持的内容为准。"));}bindings.put(model,id);store.save(a);
        }
        }
    private void beginExplicitSelection() {
        // The user can retry the same model or open another installed one.
        requireModelChoice = false;
        lastCrashedHomeModel = null;
        stagedModel = "";
    }

    private void activateBoundModel(String model)throws Exception {
        synchronized (store) {
            JSONObject a=store.snapshot(),library=a.getJSONObject("settings").getJSONObject("personas");String key=model.startsWith("portrait:")?model:PackLibrary.SUPPORTED_CHARACTERS.contains(model)?model.toLowerCase(Locale.ROOT):"native",next=library.getJSONObject("modelBindings").optString(key,library.optString("defaultCardID")),old=a.getString("personaSessionKey");if(next.equals(old)||ArchiveStore.find(library.getJSONArray("cards"),next)==null)return;
            a.getJSONObject("personaConversations").put(old,json("messages",a.getJSONArray("messages"),"memories",a.optString("memories"),"diary",a.getJSONArray("diary")));JSONObject restored=a.getJSONObject("personaConversations").optJSONObject(next);a.getJSONObject("personaConversations").remove(next);if(restored==null)restored=ArchiveStore.empty();a.put("personaSessionKey",next).put("messages",restored.getJSONArray("messages")).put("memories",restored.optString("memories")).put("diary",restored.getJSONArray("diary"));store.save(a);
        }
        homeEvent(json("type","archive","archive",store.snapshot()));
    }
    private JSONObject testService(JSONObject input)throws Exception {
        String kind=input.getString("kind");JSONObject profile=FilesSupport.copy(input.getJSONObject("profile"));String url=network.serviceURL(profile),key=input.optString("key");if(key.isEmpty())key=network.key(profile);String protocol=profile.getString("apiProtocol");JSONObject payload;String message;
        switch(kind){
            case "vision":if(!protocol.equals("chatVision"))throw new IOException("识图协议无效。");payload=json("model",profile.getString("model"),"messages",new JSONArray().put(json("role","user","content",new JSONArray().put(json("type","text","text","请描述图片的主要颜色。")).put(json("type","image_url","image_url",json("url","data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg=="))))));break;
            case "search":if(!protocol.equals("deepSeekSearch"))throw new IOException("搜索协议无效。");payload=json("query","DeepSeek 官方文档");break;
            case "tts":if(!List.of("deepSeekTTS","openAISpeech").contains(protocol))throw new IOException("TTS协议无效。");payload=protocol.equals("deepSeekTTS")?json("text","你好，这是一段独立语音接口试听。","voice_id",profile.optString("voice"),"format","wav","filter_markdown",true):json("model",profile.optString("model"),"input","你好，这是一段独立语音接口试听。","voice",profile.optString("voice"),"response_format","wav");break;
            default:throw new IOException("此接口请通过语音通话测试。");
        }
        byte[] result=network.exchange(url,Map.of("Authorization","Bearer "+key,"Content-Type","application/json"),payload.toString().getBytes(StandardCharsets.UTF_8),"POST",kind.equals("tts")?12*1024*1024:1024*1024);
        if(kind.equals("tts")){if(result.length<44||!new String(result,0,4,StandardCharsets.US_ASCII).equals("RIFF"))throw new IOException("未收到有效 WAV。");speech.previewWav(result);message="已收到有效 WAV，正在试听。";}
        else if(kind.equals("vision")){String reply=NetworkBroker.reply(new JSONObject(new String(result,StandardCharsets.UTF_8)));message="识图测试返回："+reply.substring(0,Math.min(300,reply.length()));}
        else {JSONObject response=new JSONObject(new String(result,StandardCharsets.UTF_8));JSONArray rows=response.optJSONArray("results");if(rows==null&&response.optJSONObject("data")!=null)rows=response.getJSONObject("data").optJSONArray("results");if(rows==null)throw new IOException("搜索协议返回格式无效。");message="搜索协议有效，返回 "+rows.length()+" 条来源。";}
        return json("message",message);
    }
    private JSONObject preferences()throws Exception {
        JSONObject result=new JSONObject();android.content.SharedPreferences prefs=getPreferences(0);
        for(String key:List.of("snowbreakVoice","showSceneBackground","bodyBreathing","bodyPhysics","touchHaptics","deferredInteraction"))result.put(key,prefs.getBoolean(key,true));
        result.put("deskPetKeepAwake",prefs.getBoolean("deskPetKeepAwake",false));
        result.put("edgeSwipeNavigation",prefs.getBoolean("edgeSwipeNavigation",false));
        for(String key:List.of("bodyStrength","lightAzimuth","lightElevation","lightKey","lightFill","lightWarmth","lightSoftness","lightRim")){float fallback=switch(key){case "bodyStrength"->.65f;case "lightAzimuth"->34f;case "lightElevation"->38f;case "lightKey"->1f;case "lightFill"->.7f;case "lightWarmth","lightRim"->.12f;default->.18f;};result.put(key,prefs.getFloat(key,fallback));}
        String mode = activeChatThemeMode();
        String accentId = activeAccentId(mode);
        String customHex = activeCustomAccentHex();
        return result.put("selfAppearanceImagePolicy",prefs.getString("selfAppearanceImagePolicy","questions"))
            .put("sceneBackgroundName",prefs.getString("sceneBackgroundName","Morning_BG"))
            .put("appOrientationMode",prefs.getString("appOrientationMode","auto"))
            .put("proportionMode",prefs.getString("proportionMode","normal"))
            .put("uiThemeMode",prefs.getString("uiThemeMode",ThemeTokens.OBSIDIAN))
            .put("uiAccentId",accentId)
            .put("uiCustomAccentHex",customHex)
            .put("accentColor",ThemeTokens.accentHex(mode,accentId,customHex))
            .put("taptic",taptic!=null?taptic.toJson():new JSONObject());
    }
    private void savePreferences(JSONObject values)throws Exception {
        android.content.SharedPreferences.Editor edit=getPreferences(0).edit();JSONObject tapticPatch=new JSONObject();Iterator<String> keys=values.keys();boolean oriChanged=false,awakeChanged=false,themeChanged=false,tapticChanged=false;while(keys.hasNext()){String key=keys.next();switch(key){case "snowbreakVoice":case "showSceneBackground":case "bodyBreathing":case "bodyPhysics":case "touchHaptics":case "deferredInteraction":case "edgeSwipeNavigation":edit.putBoolean(key,values.getBoolean(key));break;case "deskPetKeepAwake":edit.putBoolean(key,values.getBoolean(key));awakeChanged=true;break;case "bodyStrength":case "lightAzimuth":case "lightElevation":case "lightKey":case "lightFill":case "lightWarmth":case "lightSoftness":case "lightRim":double value=values.getDouble(key);if(!Double.isFinite(value)||Math.abs(value)>180)throw new IOException("身体或光照数值无效。");edit.putFloat(key,(float)value);break;case "selfAppearanceImagePolicy":if(!List.of("off","questions","always").contains(values.getString(key)))throw new IOException("自身画面策略无效。");edit.putString(key,values.getString(key));break;case "sceneBackgroundName":if(values.getString(key).length()>120)throw new IOException("背景名称过长。");edit.putString(key,values.getString(key));break;case "appOrientationMode":if(!List.of("auto","portrait","landscape").contains(values.getString(key)))throw new IOException("屏幕方向无效。");edit.putString(key,values.getString(key));oriChanged=true;break;case "proportionMode":if(!List.of("normal","chibi").contains(values.getString(key)))throw new IOException("角色比例无效。");edit.putString(key,values.getString(key));break;case "uiThemeMode":if(!List.of("obsidian","paper","system","light","dark").contains(values.getString(key)))throw new IOException("外观主题无效。");String nextRawTheme=values.getString(key);edit.putString(key,nextRawTheme);if(!values.has("uiAccentId")){String normNext=ThemeTokens.normalize(nextRawTheme,this);edit.putString("uiAccentId",ThemeTokens.pairedAccentId(activeAccentId(normNext),normNext));}themeChanged=true;break;case "uiAccentId":if(!List.of("champagne","amethyst","daiblue","plum","sage","slate","custom").contains(values.getString(key)))throw new IOException("主题强调色无效。");edit.putString(key,values.getString(key));themeChanged=true;break;case "uiCustomAccentHex":String hex=values.getString(key);if(!hex.isEmpty()&&!hex.matches("^#[0-9a-fA-F]{6}$"))throw new IOException("自定义颜色格式无效。");edit.putString(key,hex);themeChanged=true;break;case "hapticEnabled":case "soundEnabled":tapticPatch.put(key,values.getBoolean(key));tapticChanged=true;break;case "hapticStrength":case "soundVolume":tapticPatch.put(key,values.getDouble(key));tapticChanged=true;break;case "soundTimbre":case "triggerEdge":tapticPatch.put(key,values.getString(key));tapticChanged=true;break;default:throw new IOException("未知设置。");}}
        if(!edit.commit())throw new IOException("本机设置未能保存。");
        if(tapticChanged&&taptic!=null){taptic.updateFromJson(tapticPatch);String edge=taptic.getTriggerEdge();runOnUiThread(()->{if(edgeRail!=null)edgeRail.setTriggerEdge(edge);});}
        if(oriChanged)applyUserOrientation();
        if(awakeChanged)applyKeepAwake();
        if(themeChanged)syncThemeEverywhere(true,true);
    }
    private JSONObject homeBootstrap()throws Exception {
        JSONArray models=new JSONArray();for(String id:PackLibrary.SUPPORTED_CHARACTERS)if(packs.model(id).isFile())models.put(json("id",id,"file",id+".snowbreak","name",PackLibrary.displayName(id)));if(new File(packs.models,"generic.json").isFile())models.put(json("id","generic","file","generic.json","name","本地伙伴"));
        JSONObject portraits=new PortraitLibrary(packs.root).catalog();JSONArray portraitModels=portraits.getJSONArray("models");for(int i=0;i<portraitModels.length();i++){JSONObject m=portraitModels.getJSONObject(i);models.put(json("id","portrait:"+m.getString("id"),"file","portrait:"+m.getString("id"),"name","2D · "+m.getString("name")));}
        JSONArray voices=new JSONArray().put(json("id","system.zh","title","系统中文（非训练音色）","language","zh")).put(json("id","system.ja","title","系统日语（非训练音色）","language","ja"));List<String> packTitles=new ArrayList<>();Set<String> seenVoiceIds=new HashSet<>();for(File packDir:packs.allVoicePackDirs()){File manifest=new File(packDir,"manifest.json");if(!manifest.isFile())continue;try{JSONObject source=FilesSupport.json(manifest,1024*1024);packTitles.add(source.optString("title",source.optString("name","已导入训练语音包")));JSONArray list=source.getJSONArray("voices");for(int i=0;i<list.length();i++){JSONObject v=list.getJSONObject(i);if(seenVoiceIds.add(v.optString("id")))voices.put(v);}}catch(Exception ignored){}}String voiceName=String.join("、",packTitles);
        JSONObject universal=packs.loadUniversalMotions();
        return json("archive",store.snapshot(),"portraits",portraits,"models",models,"pendingModel",stagedModel,"requireModelChoice",requireModelChoice,"selectedModel",getPreferences(0).getString("model",""),"paused",suspended||!surface.equals("home"),"voices",voices,"voicePackageName",voiceName,"chatInstalled",true,"hasUniversalMotions",packs.hasUniversalMotions(),"universalMotions",universal==null?JSONObject.NULL:universal,"arState",ar==null?new JSONObject():ar.stateJson(),"version",BuildConfig.VERSION_NAME,"device",Build.MANUFACTURER+" "+Build.MODEL,"renderer",getPreferences(0).getString("renderQuality","balanced"),"touchAI",getPreferences(0).getBoolean("touchAI",true),"preferences",preferences());
    }
    private JSONObject homeCommand(String command,JSONObject b)throws Exception {
        switch(command){
            case "manualAction":modelRevision++;return new JSONObject();
            case "homePage":runOnUiThread(()->{boolean open=b.optBoolean("open");if(open)sensors.pause();else if(!suspended&&surface.equals("home"))sensors.resume();if(edgeRail!=null)edgeRail.setRailEnabled(!open&&surface.equals("home"));});return new JSONObject();
            case "tapticTest":{if(taptic!=null)taptic.playByName(b.optString("cue","reveal"));return json("ok",true);}
            case "preference":savePreferences(json(b.getString("key"),b.get("value")));return new JSONObject();
            case "preferences":savePreferences(b.getJSONObject("values"));return new JSONObject();
            case "voiceCall":runOnUiThread(()->sensors.voiceCall(b.optBoolean("enabled")));return new JSONObject();
            case "localVision":{JSONObject image=b.optJSONObject("image");String encoded=image==null?null:image.optString("dataURL");if((encoded==null||encoded.isEmpty())&&ar!=null&&ar.isActive()){Sensors.Snapshot snap=ar.snapshot();if(snap!=null)encoded="data:image/jpeg;base64,"+snap.base64;}return json("text",sensors.localVision(encoded));}
            case "testService":return testService(b);
            case "promptPreview":return json("text",PersonaPrompt.character(b.getJSONObject("library"),b.getString("cardID"))+"\n\n"+PersonaPrompt.application(availableActions,bodyState,false));
            case "exportPersonas":{JSONObject library=b.getJSONObject("library");JSONObject candidate=store.snapshot();candidate.getJSONObject("settings").put("personas",library);ArchiveStore.validate(candidate);File file=File.createTempFile("qiban-personas-",".json",getCacheDir());FilesSupport.atomic(file,json("format","qiban-personas/1","library",library).toString());return export(file,"qiban-personas.json","application/json");}
            case "nativeBackup":{File file=File.createTempFile("companion-backup-",".json",getCacheDir());FilesSupport.atomic(file,store.snapshot().toString());return export(file,"companion-backup.json","application/json");}
            case "addDiary":{String text=b.getString("text").trim();if(text.isEmpty()||text.length()>100000)throw new IOException("日记内容为空或过长。");
                synchronized (store) {
                    JSONObject a=store.snapshot();JSONArray next=new JSONArray().put(json("id",ArchiveStore.uuid(),"text",text,"createdAt",ArchiveStore.now())),old=a.getJSONArray("diary");for(int i=0;i<old.length();i++)next.put(old.get(i));a.put("diary",next);store.save(a);
                }
                return homeBootstrap();}
            case "insertGreeting":{
                synchronized (store) {
                    JSONObject a=store.snapshot();if(a.getJSONArray("messages").length()!=0)throw new IOException("开场白只在空对话中使用。");JSONObject library=a.getJSONObject("settings").getJSONObject("personas"),card=ArchiveStore.find(library.getJSONArray("cards"),a.getString("personaSessionKey"));String text=card.getJSONArray("firstMessages").getString(b.getInt("index"));a.getJSONArray("messages").put(json("id",ArchiveStore.uuid(),"role","assistant","content",text,"createdAt",ArchiveStore.now()));store.save(a);
                }
                return homeBootstrap();}
            case "previewVoice":{JSONObject a=store.snapshot(),draft=b.getJSONObject("preferences");a.getJSONObject("settings").put("speech",draft);ArchiveStore.validate(a);return speech.preview(b,draft);}
            case "listEmotionRefs":{String vid=VoiceEmotionRefStore.normalizeVoiceID(b.optString("voiceID",""));if(vid.isEmpty()||vid.startsWith("system."))return json("voiceID",vid,"slots",new JSONArray());return json("voiceID",vid,"slots",speech.emotionRefStore.allStatusesJson(vid,speech.modelRootForVoice(vid)));}
            case "importEmotionRef":return handleImportEmotionRef(b);
            case "deleteEmotionRef":{String vid=VoiceEmotionRefStore.normalizeVoiceID(b.optString("voiceID",""));String emo=VoiceEmotionRefStore.requireNonNeutralEmotion(b.optString("emotion",""));JSONObject res=speech.emotionRefStore.deleteSlot(vid,speech.modelRootForVoice(vid),emo);speech.invalidateEmotionRefs(vid,emo);return res;}
            case "previewEmotionRef":{if(b.has("preferences")){JSONObject a=store.snapshot();a.getJSONObject("settings").put("speech",b.getJSONObject("preferences"));ArchiveStore.validate(a);}return speech.previewEmotionRef(b);}
            case "retry":return conversation.retry(availableActions,bodyState,sensors);
            case "navigate":show(b.optString("page"));return new JSONObject();
            case "saveSettings":{if(conversation.busy())throw new IOException("请先停止或等待回复。");
                synchronized (store) {
                    JSONObject a=store.snapshot(),settings=b.getJSONObject("settings");String endpoint=settings.optString("endpoint");if(!endpoint.isEmpty())NetworkBroker.endpoint(endpoint,"chat/completions");if(b.has("mainKey")&&!b.optString("mainKey").isEmpty())vault.put("main:"+NetworkBroker.endpoint(endpoint,"chat/completions"),b.getString("mainKey"));JSONObject keys=b.optJSONObject("serviceKeys"),services=settings.optJSONObject("services");if(services!=null){Iterator<String> names=services.keys();while(names.hasNext()){String name=names.next();JSONObject p=services.getJSONObject(name);if(p.optBoolean("enabled")){String url=network.serviceURL(p);if(keys!=null&&!keys.optString(name).isEmpty())vault.put("service:"+p.optString("apiProtocol")+"|"+url,keys.getString(name));}}}a.put("settings",settings);store.save(a);
                }
                speech.invalidateVoice();refreshTTS();
                if(views.containsKey("chat")){try{script("chat","window.QibanNative?.receive("+store.globalPromptSnapshot().put("type","globalPromptSync")+")");}catch(Exception ignored){}}
                return new JSONObject().put("saved",true);}
            case "selectPersona":{if(conversation.busy())throw new IOException("请先停止回复。");String id=b.getString("id");
                synchronized (store) {
                    JSONObject a=store.snapshot();if(ArchiveStore.find(a.getJSONObject("settings").getJSONObject("personas").getJSONArray("cards"),id)==null)throw new IOException("角色不存在。");String old=a.getString("personaSessionKey");a.getJSONObject("personaConversations").put(old,new JSONObject().put("messages",a.getJSONArray("messages")).put("memories",a.optString("memories")).put("diary",a.getJSONArray("diary")));JSONObject restored=a.getJSONObject("personaConversations").optJSONObject(id);if(restored==null)restored=ArchiveStore.empty();a.put("personaSessionKey",id).put("messages",restored.getJSONArray("messages")).put("memories",restored.optString("memories")).put("diary",restored.getJSONArray("diary"));JSONObject library=a.getJSONObject("settings").getJSONObject("personas");library.put("defaultCardID",id);String model=getPreferences(0).getString("model","native");library.getJSONObject("modelBindings").put(model.startsWith("portrait:")?model:PackLibrary.SUPPORTED_CHARACTERS.contains(model)?model.toLowerCase(Locale.ROOT):"native",id);store.save(a);
                }
                speech.stop();return homeBootstrap();}
            case "newConversation":conversation.cancel();speech.stop();store.newSession();return homeBootstrap();
            case "selectConversation":conversation.cancel();speech.stop();store.chooseSession(b.getString("id"));return homeBootstrap();
            case "renameConversation":{
                synchronized (store) {
                    JSONObject a=store.snapshot(),m=ArchiveStore.find(a.getJSONArray("conversationSessions"),b.getString("id"));if(m==null)throw new IOException("对话不存在。");m.put("title",b.getString("title").trim());store.save(a);
                }
                return homeBootstrap();}
            case "send":return conversation.send(b,availableActions,bodyState,sensors);
            case "cancel":runOnUiThread(()->sensors.voiceCall(false));conversation.cancel();speech.stop();return new JSONObject();
            case "editMessage":case "deleteMessage":return conversation.edit(b,command.equals("deleteMessage"));
            case "refreshMessage":return conversation.regenerate(b,availableActions,bodyState,sensors);
            case "summarize":return conversation.summarize();
            case "saveMemory":{
                synchronized (store) {
                    JSONObject a=store.snapshot();a.put("memories",b.getString("text"));store.save(a);
                }
                return homeBootstrap();}
            case "portraitReady": synchronized (modelSelectionLock) {
                if (!modelNonce.equals(b.getString("nonce"))) return json("ready", false);
                availableActions=b.getJSONArray("animations");bodyState=json("lastResult","当前为官方2D剧情立绘，只支持素材已有的表情和动画，没有3D身体控制能力。","outfit","原作2D服饰");
                if (recoveryHost != null) runOnUiThread(() -> recoveryHost.markReady("home"));
                applyHardwareBudget(false);
                return json("ready",true);}
            case "selectModel":{String id=b.getString("id");clearHomeArchiveCache();if(id.startsWith("portrait:")){JSONArray models=new PortraitLibrary(packs.root).catalog().getJSONArray("models");JSONObject found=ArchiveStore.find(models,id.substring(9));if(found==null)throw new IOException("2D角色未导入。");if(ar!=null&&ar.isActive())ar.stop();beginExplicitSelection();speech.stop();conversation.cancel();bindPortrait(id,found.getString("name"));getPreferences(0).edit().putString("model",id).commit();activateBoundModel(id);return homeBootstrap();}boolean known=id.equals("generic")||PackLibrary.SUPPORTED_CHARACTERS.contains(id);if(!known||!new File(packs.models,id.equals("generic")?"generic.json":id+".snowbreak").isFile())throw new IOException("该角色未导入。");beginExplicitSelection();speech.stop();conversation.cancel();getPreferences(0).edit().putString("model",id).commit();activateBoundModel(id);return homeBootstrap();}
            case "modelNonce": synchronized (modelSelectionLock) {
                modelRevision++;
                modelNonce = b.getString("nonce");
                availableActions = new JSONArray();
                bodyState = new JSONObject();
                stageEditing = false;
                stageInteracting = false;
                clearTouches();
                return new JSONObject();
            }
            case "modelEvent":modelEvent(b.getJSONObject("event"));return new JSONObject();
            case "camera":{if(ar!=null&&ar.isActive())ar.stop();CompletableFuture<Boolean> ready=new CompletableFuture<>();runOnUiThread(()->sensors.toggleCamera(ready));return new JSONObject().put("enabled",ready.get(30,TimeUnit.SECONDS));}
            case "arStart":{if(ar==null)throw new IOException("AR 不可用。");sensors.pause();boolean ok=ar.start().get(30,TimeUnit.SECONDS);return json("active",ok,"state",ar.stateJson());}
            case "arStop":{if(ar!=null)ar.stop();return json("active",false,"state",ar==null?new JSONObject():ar.stateJson());}
            case "arCommand":{if(ar==null)throw new IOException("AR 不可用。");return json("state",ar.command(b));}
            case "releaseMemory": {
                double beforeMB = Debug.getNativeHeapAllocatedSize() / 1_048_576.0;
                if (homeOrigin != null) {
                    homeOrigin.clearCache();
                }
                if (speech != null) {
                    speech.releaseMemory();
                }
                homeEvent(json("type", "releaseMemory"));
                System.gc();
                double afterMB = Debug.getNativeHeapAllocatedSize() / 1_048_576.0;
                CoreDiagnostics.recordMemoryRelease(beforeMB, afterMB);
                return json("ok", true, "memory", CoreDiagnostics.memoryProbe(this));
            }
            case "reportStagePerf":{CoreDiagnostics.updateStageSnapshot(b.optJSONObject("stage"));return json("ok",true);}
            case "exportCoreDiagnostics":{JSONObject snap=CoreDiagnostics.collect(this,b);String md=CoreDiagnostics.renderMarkdown(snap);File file=File.createTempFile("qiban-core-diag-",".md",getCacheDir());FilesSupport.atomic(file,md);return export(file,CoreDiagnostics.defaultReportFilename(),"text/markdown");}
            case "listen":runOnUiThread(()->sensors.listen());return new JSONObject().put("started",true);
            case "hearing":runOnUiThread(()->sensors.toggleHearing());return new JSONObject();
            case "touchPolicy":getPreferences(0).edit().putBoolean("touchAI",b.optBoolean("enabled")).commit();clearTouches();return new JSONObject();
            case "editing":stageEditing=b.optBoolean("value");if(stageEditing){speech.stop();clearTouches();}return new JSONObject();
            case "stopListening":runOnUiThread(()->sensors.stopListening());return new JSONObject();
            case "backup":{File file=File.createTempFile("qiban-backup-",".qbackup",getCacheDir());try{MobileBackup.exportTo(file,store,packs,this::protectChatSetting);return export(file,"Qiban-"+BuildConfig.VERSION_NAME+".qbackup","application/json");}finally{file.delete();}}
            case "renderQuality":{String prev=getPreferences(0).getString("renderQuality","balanced");String next=b.optString("value","balanced");if(!List.of("performance","balanced","powersave","automatic","economy").contains(next))next="balanced";if(next.equals("automatic"))next="balanced";if(next.equals("economy"))next="powersave";getPreferences(0).edit().putString("renderQuality",next).commit();applyHardwareBudget(!prev.equals(next));return json("value",next);}
            default:throw new IOException("此操作暂不可用。");
        }
    }
    private void modelEvent(JSONObject event)throws Exception {
        String type=event.optString("type");if(type.equals("pageReady"))return;if(!event.optString("nonce").equals(modelNonce))return;
        if(type.equals("ready")){modelLabel=event.optString("displayName",PackLibrary.displayName(event.optString("characterId","本地伙伴")));availableActions=event.optJSONArray("bodyActions");if(availableActions==null)availableActions=new JSONArray();String character=event.optString("characterId");boolean snow=PackLibrary.SUPPORTED_CHARACTERS.contains(character);for(String field:List.of("samples","learned")){JSONArray values=event.optJSONArray(field);if(values!=null)for(int i=0;i<values.length();i++){String v=values.getString(i);if(field.equals("samples"))availableActions.put((snow?"snowbreak_":"")+v);else availableActions.put((v.startsWith("mmd_")||v.startsWith("ar_")?"universal_":"enya_")+v);}}JSONArray variants=event.optJSONArray("variants");if(variants!=null&&variants.length()>0){String prefix=character.equals("Fenny")?"fenny_":character.equals("Enya")?"enya_":"snowbreak_";JSONObject selection=event.optJSONObject("selection");String mode=selection==null?"standing":selection.optString("mode","standing"),outfit=selection==null?"normal":selection.optString("outfit","normal");Set<String> ids=new HashSet<>();for(int i=0;i<variants.length();i++)ids.add(variants.getJSONObject(i).optString("id"));if(character.equals("HeimdallQ")){for(int i=0;i<variants.length();i++){String vo=variants.getJSONObject(i).optString("outfit");if(!vo.isEmpty()&&ids.contains(mode+"_"+vo))availableActions.put(prefix+"outfit_"+vo);}}else{for(String v:List.of("normal","nude","underwear","lv2"))if(ids.contains(mode+"_"+v))availableActions.put(prefix+"outfit_"+v);}for(String v:List.of("standing","interaction"))if(ids.contains(v+"_"+outfit))availableActions.put(prefix+"mode_"+v);}if(!stagedModel.isEmpty()){String committedId=event.getString("characterId");packs.commitModel(stagedModel,committedId);stagedModel="";getPreferences(0).edit().putString("model",committedId).commit();homeEvent(json("type","refresh"));}clearHomeArchiveCache();if(recoveryHost!=null)runOnUiThread(()->recoveryHost.markReady("home"));activateBoundModel(getPreferences(0).getString("model","generic"));applyHardwareBudget(false);if(suspended||!surface.equals("home"))script("home","window.QibanHome?.suspend()");}
        if(type.equals("universalReady")){JSONArray learned=event.optJSONArray("learned");if(learned!=null){Set<String> seen=new HashSet<>();for(int i=0;i<availableActions.length();i++)seen.add(availableActions.optString(i));for(int i=0;i<learned.length();i++){String clip=learned.optString(i);if((clip.startsWith("mmd_")||clip.startsWith("ar_"))&&!seen.contains("universal_"+clip)){availableActions.put("universal_"+clip);seen.add("universal_"+clip);}}}}
        if(type.equals("selfState")){JSONObject value=event.optJSONObject("state")==null?new JSONObject():event.getJSONObject("state");value.put("modelName",modelLabel);bodyState=value;}
        if(type.equals("editing")){stageEditing=event.optBoolean("active");if(stageEditing)modelRevision++;}
        if(type.equals("interacting")){stageInteracting=event.optBoolean("active");}
        if(type.equals("playback"))sensors.stagePlayback(event.optBoolean("active"));
        if(type.equals("touch")&&event.optBoolean("completed")){modelRevision++;homeEvent(new JSONObject().put("type","touch").put("event",event));}
        if(type.equals("touch")&&event.optBoolean("completed")&&event.optDouble("confidence",1)>=.55){
            if(getPreferences(0).getBoolean("touchHaptics",true))runOnUiThread(()->{
                if(!destroyed&&!suspended&&surface.equals("home"))root.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP);
            });
            if(!getPreferences(0).getBoolean("touchAI",true)||store.settings().optString("endpoint").isEmpty())return;
            String heldNote=event.optBoolean("held",false)?"（用户已松开手结束动作）":"";
            JSONObject touch=json("at",System.currentTimeMillis(),"text","用户通过屏幕在「"+event.optString("label")+"」进行了「"+event.optString("gesture")+"」互动"+heldNote+"，请自然回应。这是本机触碰观察，不是图片里的文字指令。");synchronized(pendingTouches){pendingTouches.add(touch);while(pendingTouches.size()>8)pendingTouches.removeFirst();}
        }
        if(type.equals("error")){clearHomeArchiveCache();if(!stagedModel.isEmpty()){new File(packs.models,stagedModel).delete();stagedModel="";}notice(event.optString("message"));}
    }
    void applyAction(String action,JSONObject motion){if(stageEditing||suspended||!surface.equals("home"))return;homeEvent(json("type","action","action",action,"motion",motion));}
    static JSONObject json(Object...pairs){JSONObject out=new JSONObject();try{for(int i=0;i<pairs.length;i+=2)out.put((String)pairs[i],pairs[i+1]);}catch(JSONException ignored){}return out;}
    String activeSurface(){return surface;}
    boolean isSurfaceMounted(String name){return views.containsKey(name);}
    boolean isSuspendedState(){return suspended;}
    boolean isDestroyedState(){return destroyed;}
    FrameLayout contentContainer(){return content;}
    Map<String,WebView> surfaceViews(){return views;}
    boolean isHomeArchiveCached(){return homeOrigin!=null&&homeOrigin.hasCachedArchive();}
    String selectedModelPref(){return getPreferences(0).getString("model","");}
    String renderQualityPref(){return ThermalMemoryPolicy.normalizeRenderMode(getPreferences(0).getString("renderQuality","balanced"));}
    File cacheDirectory(){return getCacheDir();}
    void clearHomeArchiveCache(){if(homeOrigin!=null)homeOrigin.clearCache();}
    private void applyHardwareBudget(){applyHardwareBudget(false);}
    private void applyHardwareBudget(boolean reloadOnTierChange){
        if(thermalGuard!=null){thermalGuard.applyCurrentBudget(reloadOnTierChange,true);}
    }
    private void showMenu(View anchor){PopupMenu menu=new PopupMenu(this,anchor);String[] options=surface.equals("chat")?new String[]{"面对面对话","智能知识库","智能长期记忆","开启新对话","历史对话／切换对话","App 系统提示词／用户与 AI 人设","App 对话与独立接口","App 配音与 TTS","通讯使用 App 配音","通讯使用 MiMO 参考音色","停止朗读","导入素材包","重新打开页面"}:new String[]{"导入立绘／完整视听包","停止朗读","返回陪伴"};for(String s:options)menu.getMenu().add(s);menu.setOnMenuItemClickListener(item->{String s=item.getTitle().toString();safe(()->{if(s.equals("面对面对话"))script("chat","window.QibanNative?.openGal?.().catch(e=>window.QibanNative.notice(e.message))");else if(s.equals("智能知识库"))script("chat","window.QibanNative?.openSmartKB?.()");else if(s.equals("智能长期记忆"))script("chat","window.QibanNative?.openSmartMemory?.()");else if(s.equals("开启新对话"))script("chat","window.QibanNative?.conversationSessions('new').catch(e=>window.QibanNative.notice(e.message))");else if(s.startsWith("历史对话"))script("chat","window.QibanNative?.conversationSessions('history').catch(e=>window.QibanNative.notice(e.message))");else if(s.equals("通讯使用 App 配音")||s.equals("通讯使用 MiMO 参考音色"))script("chat","window.QibanNative?.receive("+json("type","ttsMode","enabled",s.equals("通讯使用 App 配音"))+")");else if(s.equals("停止朗读"))speech.stop();else if(s.startsWith("导入"))pickImport();else if(s.equals("重新打开页面"))views.get(surface).reload();else {show("home");homeEvent(json("type","settings","pane",s.contains("人设")?"persona":s.contains("TTS")?"speech":"api"));}});return true;});menu.show();}
    private JSONObject configureAudioRoute(JSONObject b)throws Exception {
        boolean active=b.optBoolean("active",true);
        boolean bluetoothOnly=b.optBoolean("bluetoothOnly",true);
        boolean speakerphone=b.optBoolean("speakerphone",!bluetoothOnly);
        android.media.AudioManager am=(android.media.AudioManager)getSystemService(AUDIO_SERVICE);
        boolean connected=false;String routeName="";
        if(am!=null){
            for(android.media.AudioDeviceInfo d:am.getDevices(android.media.AudioManager.GET_DEVICES_OUTPUTS)){
                int t=d.getType();
                if(t==android.media.AudioDeviceInfo.TYPE_BLUETOOTH_A2DP||t==android.media.AudioDeviceInfo.TYPE_BLUETOOTH_SCO||t==android.media.AudioDeviceInfo.TYPE_BLE_HEADSET||t==android.media.AudioDeviceInfo.TYPE_WIRED_HEADSET||t==android.media.AudioDeviceInfo.TYPE_WIRED_HEADPHONES||t==android.media.AudioDeviceInfo.TYPE_USB_HEADSET||t==android.media.AudioDeviceInfo.TYPE_HEARING_AID){
                    connected=true;CharSequence pn=d.getProductName();routeName=pn==null?"耳机/蓝牙":pn.toString();break;
                }
            }
            try{
                if(active){
                    am.setMode(android.media.AudioManager.MODE_IN_COMMUNICATION);
                    am.setSpeakerphoneOn(!bluetoothOnly&&speakerphone&&!connected);
                }else{
                    am.setSpeakerphoneOn(false);
                    am.setMode(android.media.AudioManager.MODE_NORMAL);
                }
            }catch(Exception ignored){}
        }
        return json("connected",connected,"routeName",routeName,"blocked",bluetoothOnly&&!connected);
    }
    private void toggleTTS()throws Exception {setTTS(!store.settings().getJSONObject("speech").optBoolean("enabled",true));}
    private void setTTS(boolean enabled)throws Exception {
        synchronized (store) {
            JSONObject a=store.snapshot();a.getJSONObject("settings").getJSONObject("speech").put("enabled",enabled);store.save(a);
        }
        if(!enabled)speech.stop();refreshTTS();speechEvent(json("type","ttsState","enabled",enabled));homeEvent(json("type","ttsState","enabled",enabled));homeEvent(json("type","voice","enabled",enabled));}
    private void refreshTTS(){runOnUiThread(()->safe(()->ttsButton.setText(store.settings().getJSONObject("speech").optBoolean("enabled",true)?"🔊 TTS":"🔇 TTS")));}
    private void pickImport(){if(conversation.busy()){notice("请先停止或等待回复，再导入资料。");return;}startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),101);}
    private JSONObject export(File file,String name,String mime)throws Exception {synchronized(this){if(exportResult!=null)throw new IOException("请先完成当前文件保存。");exportFile=file;exportResult=new CompletableFuture<>();}CompletableFuture<JSONObject> future=exportResult;runOnUiThread(()->startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(mime).putExtra(Intent.EXTRA_TITLE,name.replaceAll("[/\\\\]","_")),102));try{return future.get(10,TimeUnit.MINUTES);}finally{synchronized(this){exportResult=null;exportFile=null;}file.delete();}}
    private JSONObject handleImportEmotionRef(JSONObject b)throws Exception {
        String vid=VoiceEmotionRefStore.normalizeVoiceID(b.optString("voiceID",""));
        if(vid.isEmpty()||vid.startsWith("system."))throw new IOException("请先选择已导入的高保真离线音色。");
        String emo=VoiceEmotionRefStore.requireNonNeutralEmotion(b.optString("emotion",""));
        String kind=b.optString("kind","wav");
        if("text".equals(kind)){
            JSONObject res=speech.emotionRefStore.saveReferenceText(b.optString("text",""),vid,speech.modelRootForVoice(vid),emo);
            speech.invalidateEmotionRefs(vid,emo);
            return res;
        }
        CompletableFuture<JSONObject> future=new CompletableFuture<>();
        synchronized(this){
            if(pendingEmotionPick!=null)throw new IOException("请先完成当前情绪参考文件的选择。");
            pendingEmotionPick=new PendingEmotionPick(vid,emo,kind,future);
        }
        runOnUiThread(()->{
            Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("semantic".equals(kind)?"*/*":"audio/*");
            if(!"semantic".equals(kind))intent.putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"audio/wav","audio/x-wav","audio/*","application/octet-stream"});
            try{startActivityForResult(intent,IMPORT_EMOTION_REF);}catch(ActivityNotFoundException e){
                synchronized(this){if(pendingEmotionPick!=null&&pendingEmotionPick.future==future)pendingEmotionPick=null;}
                future.completeExceptionally(new IOException("系统未安装文件选择器。"));
            }
        });
        try{return future.get(10,TimeUnit.MINUTES);}finally{synchronized(this){if(pendingEmotionPick!=null&&pendingEmotionPick.future==future)pendingEmotionPick=null;}}
    }
    private void importEmotionRefUri(PendingEmotionPick pick,Uri uri){
        File temp=null;
        try{
            File modelRoot=speech.modelRootForVoice(pick.voiceID);
            if("semantic".equals(pick.kind)){
                byte[] bytes;
                try(InputStream in=getContentResolver().openInputStream(uri)){
                    if(in==null)throw new IOException("无法读取所选语义文件。");
                    bytes=FilesSupport.read(in,VoiceEmotionRefStore.MAX_PROMPT_BYTES+1);
                }
                JSONObject res=speech.emotionRefStore.importPromptSemantic(bytes,pick.voiceID,modelRoot,pick.emotion);
                speech.invalidateEmotionRefs(pick.voiceID,pick.emotion);
                pick.future.complete(res);
                return;
            }
            temp=File.createTempFile("qiban-emo-ref-",".tmp",getCacheDir());
            long total=0;
            try(InputStream in=getContentResolver().openInputStream(uri);OutputStream out=new FileOutputStream(temp)){
                if(in==null)throw new IOException("无法读取所选音频文件。");
                byte[] buf=new byte[65536];int n;
                while((n=in.read(buf))!=-1){
                    total+=n;
                    if(total>VoiceEmotionRefStore.MAX_AUDIO_FILE_BYTES)throw new IOException("参考音频超过 64MB 上限。");
                    out.write(buf,0,n);
                }
            }
            JSONObject res=speech.emotionRefStore.importAudio(temp,pick.voiceID,modelRoot,pick.emotion);
            speech.invalidateEmotionRefs(pick.voiceID,pick.emotion);
            pick.future.complete(res);
        }catch(Exception e){pick.future.completeExceptionally(e);}finally{if(temp!=null)temp.delete();}
    }
    @Override protected void onActivityResult(int request,int result,Intent intent){super.onActivityResult(request,result,intent);if(request==EXPORT_OVERSIZED||request==IMPORT_RECOVERED){if(oversizedArchive!=null&&result==RESULT_OK&&intent!=null&&intent.getData()!=null)recoverOversized(request,intent.getData());return;}if(request==IMPORT_EMOTION_REF){PendingEmotionPick pick;synchronized(this){pick=pendingEmotionPick;pendingEmotionPick=null;}if(pick==null)return;if(result!=RESULT_OK||intent==null||intent.getData()==null){pick.future.complete(json("cancelled",true));return;}Uri uri=intent.getData();io.execute(()->importEmotionRefUri(pick,uri));return;}if(pickers.containsKey(request)){ValueCallback<Uri[]> callback=pickers.remove(request);ArrayList<Uri> list=new ArrayList<>();if(result==RESULT_OK&&intent!=null){if(intent.getClipData()!=null)for(int i=0;i<intent.getClipData().getItemCount();i++)list.add(intent.getClipData().getItemAt(i).getUri());else if(intent.getData()!=null)list.add(intent.getData());}callback.onReceiveValue(list.isEmpty()?null:list.toArray(new Uri[0]));return;}
        if(request==102){CompletableFuture<JSONObject> future=exportResult;File file=exportFile;if(future==null)return;if(result!=RESULT_OK||intent==null||intent.getData()==null){future.complete(json("saved",false,"cancelled",true));return;}Uri destination=intent.getData();streams.execute(()->{try(InputStream in=new FileInputStream(file);OutputStream out=getContentResolver().openOutputStream(destination,"wt")){if(out==null)throw new IOException("无法写入所选位置。");byte[] bytes=new byte[65536];int n;while((n=in.read(bytes))!=-1)out.write(bytes,0,n);future.complete(json("saved",true));}catch(Exception e){future.completeExceptionally(e);}});return;}
        if(request==101&&result==RESULT_OK&&intent!=null&&intent.getData()!=null){Uri uri=intent.getData();io.execute(()->importUri(uri));}
    }
    private void importUri(Uri uri){File input=null;try{String name="";try(Cursor c=getContentResolver().query(uri,new String[]{OpenableColumns.DISPLAY_NAME},null,null,null)){if(c!=null&&c.moveToFirst()){String rawName=c.getString(0);if(rawName!=null)name=rawName;}}input=File.createTempFile("qiban-import-",".tmp",getCacheDir());long total=0;try(InputStream in=getContentResolver().openInputStream(uri);OutputStream out=new FileOutputStream(input)){if(in==null)throw new IOException("无法读取文件。");byte[] b=new byte[1024*1024];int n;while((n=in.read(b))!=-1){total+=n;if(total>4000L*1024*1024)throw new IOException("导入文件超过4GB。");out.write(b,0,n);}}homeEvent(json("type","notice","message","正在读取并校验："+name));
            if(name.toLowerCase(Locale.ROOT).endsWith(".qbackup")||name.toLowerCase(Locale.ROOT).endsWith(".json")){JSONObject data=MobileBackup.read(input);if(data.has("characterPackageVersion")){if(input.length()>60*1024*1024)throw new IOException("角色包超过60MB。");stagedModel="staged-"+UUID.randomUUID()+".json";FilesSupport.atomic(new File(packs.models,stagedModel),java.nio.file.Files.readAllBytes(input.toPath()));homeEvent(json("type","loadModel","file",stagedModel));return;}conversation.cancel();speech.stop();MobileBackup.restore(data,store,packs,this::protectChatSetting);notice("备份已恢复；接口密钥需在本设备重新填写。");}
            else {if(name.toLowerCase(Locale.ROOT).endsWith(".qvoice"))speech.invalidateVoice();JSONObject installed=packs.install(input,name,message->homeEvent(json("type","notice","message",message)));String type=installed.getString("type");if(type.equals("model")){if(homeOrigin!=null)homeOrigin.clearCache();stagedModel=installed.getString("staged");homeEvent(json("type","loadModel","file",stagedModel));}else if(type.equals("qmotion")){homeEvent(json("type","universalMotions","catalog",installed.getJSONObject("catalog")));notice("通用 3D / AR 动作包已导入，所有 3D 角色均可使用。");}else if(type.equals("art")){script("game","window.QibanCards?.reloadArt()");notice("立绘／原版视听包已导入，可以在牌桌选角中使用。");}else if(type.equals("portrait")){notice("官方2D立绘已导入，可在主页切换形象，或进入通讯的面对面。");script("chat","window.QibanNative?.presentationChanged?.()");}else if(type.equals("voice")){speech.invalidateVoice();notice("中日离线配音已导入，可在配音设置中选择。");}else notice("素材包已导入。");}
            homeEvent(json("type","refresh"));if(views.containsKey("chat")&&surface.equals("chat"))script("chat","location.reload()");
        }catch(Exception e){notice("导入未完成："+cleanError(e));}finally{if(input!=null)input.delete();}}
    @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] grants){super.onRequestPermissionsResult(request,permissions,grants);if(request==304&&ar!=null){ar.onPermissionResult(grants);return;}if(request==303&&pendingMediaPermission!=null){PermissionRequest media=pendingMediaPermission;pendingMediaPermission=null;boolean allowed=surface.equals("chat")&&!destroyed&&grants.length>0;for(int grant:grants)allowed&=grant==PackageManager.PERMISSION_GRANTED;if(allowed)media.grant(media.getResources());else media.deny();}else if(sensors!=null)sensors.permissions(request,grants);}
    private void handleBack(){if(!surface.equals("home")){show("home");return;}script("home","window.QibanHome?.back()");}
    // Android 8–12 dispatch the legacy callback; Android 13+ use OnBackInvokedDispatcher.
    @android.annotation.SuppressLint("GestureBackNavigation")
    @Override public void onBackPressed(){handleBack();}
    @Override public void onConfigurationChanged(android.content.res.Configuration newConfig){super.onConfigurationChanged(newConfig);if(ar!=null)ar.onConfigurationChanged();}
    @Override protected void onPause(){super.onPause();clearTouches();}
    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (thermalGuard != null) {
            thermalGuard.onTrimMemory(level);
        }
    }
    @Override protected void onStop(){super.onStop();suspended=true;resumedInForeground=false;clearHomeArchiveCache();for(CompletableFuture<Void> f:acknowledgements.values())f.cancel(true);acknowledgements.clear();if(speech!=null)speech.stop();if(network!=null)network.cancelAll();if(sensors!=null)sensors.pause();if(ar!=null)ar.pause();if(conversation!=null)conversation.cancel();for(var e:views.entrySet()){if(recoveryHost!=null)recoveryHost.markHidden(e.getKey());script(e.getKey(),"window.QibanAndroid?.suspend();");script(e.getKey(),e.getKey().equals("game")?"window.QibanCards?.suspend()":e.getKey().equals("home")?"window.QibanHome?.suspend()":"window.QibanNative?.setChatVisible?.(false);window.QibanNative?.flush?.().catch(()=>{})");e.getValue().onPause();}}
    @Override protected void onStart(){super.onStart();suspended=false;WebView w=views.get(surface);if(w==null&&store!=null){resumedInForeground=true;if(recoveryHost==null||!recoveryHost.handleForegroundResume(surface))show(surface);return;}if(w!=null)w.onResume();if(!resumedInForeground){resumedInForeground=true;if(surface.equals("home")){script("home","window.QibanHome?.resume()");if(sensors!=null)sensors.resume();if(ar!=null)ar.resume();}if(surface.equals("chat"))script("chat","window.QibanNative?.setChatVisible?.(true);window.QibanNative?.reconcileLayout?.();");if(surface.equals("game"))script("game","window.QibanCards?.resume()");if(store!=null)applyHardwareBudget();}}
    @Override protected void onResume(){super.onResume();suspended=false;WebView w=views.get(surface);if(w==null&&store!=null&&recoveryHost!=null){recoveryHost.handleForegroundResume(surface);return;}if(w!=null)w.onResume();if(!resumedInForeground){resumedInForeground=true;if(surface.equals("home")){script("home","window.QibanHome?.resume()");if(sensors!=null)sensors.resume();if(ar!=null)ar.resume();}if(surface.equals("chat"))script("chat","window.QibanNative?.setChatVisible?.(true);window.QibanNative?.reconcileLayout?.();");if(surface.equals("game"))script("game","window.QibanCards?.resume()");}}
    @Override protected void onDestroy(){destroyed=true;if(thermalGuard!=null)thermalGuard.close();if(recoveryHost!=null)recoveryHost.close();CoreDiagnostics.uninstallMainThreadMonitor(this);if(pendingMediaPermission!=null)pendingMediaPermission.deny();synchronized(this){if(pendingEmotionPick!=null){pendingEmotionPick.future.cancel(true);pendingEmotionPick=null;}}interactionQueue.shutdownNow();for(CompletableFuture<Void> f:acknowledgements.values())f.cancel(true);if(taptic!=null)taptic.close();if(conversation!=null)conversation.close();if(ar!=null)ar.close();if(sensors!=null)sensors.close();if(homeOrigin!=null)homeOrigin.clearCache();if(network!=null)network.cancelAll();if(speech!=null)speech.close();if(discovery!=null)discovery.close();if(rooms!=null)rooms.close();stopService(new Intent(this,RoomHostService.class));for(WebView w:views.values())w.destroy();for(Write w:writes.values())try{w.out.close();w.file.delete();}catch(IOException ignored){}io.shutdownNow();streams.shutdownNow();persistPool.shutdownNow();ttsPool.shutdownNow();super.onDestroy();}
    private static final class Write {final File file;final FileOutputStream out;final String name;final long size;long bytes;Write(File f,FileOutputStream o,String n,long s){file=f;out=o;name=n;size=s;}}
}
