package com.qiban.companion;
import android.content.Context;
import android.media.*;
import android.os.*;
import android.speech.tts.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;
import org.json.*;

final class SpeechPlayer implements AutoCloseable {
    final Context context;private final NetworkBroker.StoreSupplier storeSupplier;private final PackLibrary packs;private final NetworkBroker network;final VoiceEmotionRefStore emotionRefStore;
    private final java.util.function.Consumer<JSONObject> events;private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final Handler main=new Handler(Looper.getMainLooper());private final AtomicInteger generation=new AtomicInteger();private volatile AtomicBoolean cancellation=new AtomicBoolean();
    private final Object playbackLock=new Object();
    private AudioTrack track;private MediaPlayer media;private final TextToSpeech system;private final CountDownLatch systemReady=new CountDownLatch(1);private volatile int systemStatus=-1;
    static final int LOCAL_POOL_LIMIT = 3;
    final VoiceEnginePool<NeuralVoice> localVoicePool = new VoiceEnginePool<>(
            LOCAL_POOL_LIMIT,
            VoiceEnginePool.DEFAULT_IDLE_TIMEOUT_MS,
            this::isBusy,
            NeuralVoice::releaseSharedBert
    );
    final Semaphore localSynthGate = new Semaphore(1, true);
    private final Set<AtomicBoolean> activeLegacySyntheses = ConcurrentHashMap.newKeySet();
    private final Map<String, String> japanese = new ConcurrentHashMap<>();
    private record VoiceTarget(File packDir,String voiceID,String language,String voiceDir){}
    private VoiceTarget resolveLocalVoice(String selId,String fallbackLanguage)throws IOException {
        List<File> packDirs=packs.allVoicePackDirs();
        if(packDirs.isEmpty())throw new IOException("尚未导入离线语音包。");
        String language=(fallbackLanguage==null||fallbackLanguage.isEmpty())?"zh":fallbackLanguage;
        String cleanSel=VoiceEmotionRefStore.normalizeVoiceID(selId);
        File chosenPack=packDirs.get(0);
        String voiceDir="voices/"+language;
        for(File packDir:packDirs){
            try{
                JSONObject m=FilesSupport.json(new File(packDir,"manifest.json"),512*1024);
                JSONArray arr=m.optJSONArray("voices");
                if(arr==null)continue;
                for(int i=0;i<arr.length();i++){
                    JSONObject v=arr.getJSONObject(i);
                    String vid=v.optString("id");
                    if(!cleanSel.isEmpty()&&cleanSel.equals(vid)){
                        String d=v.optString("directory","");
                        return new VoiceTarget(packDir,vid,v.optString("language",language),d.isEmpty()?voiceDir:d);
                    }
                }
            }catch(Exception ignored){}
        }
        try{
            JSONObject m=FilesSupport.json(new File(chosenPack,"manifest.json"),512*1024);
            JSONArray arr=m.optJSONArray("voices");
            if(arr!=null&&arr.length()>0){
                JSONObject matched=null;
                for(int i=0;i<arr.length();i++){JSONObject v=arr.getJSONObject(i);if(language.equals(v.optString("language","zh"))){matched=v;break;}}
                if(matched==null)matched=arr.getJSONObject(0);
                String d=matched.optString("directory","");
                String vid=matched.optString("id","voice."+language);
                return new VoiceTarget(chosenPack,vid,matched.optString("language",language),d.isEmpty()?voiceDir:d);
            }
        }catch(Exception ignored){}
        return new VoiceTarget(chosenPack,cleanSel.isEmpty()?("voice."+language):cleanSel,language,voiceDir);
    }
    File modelRootForVoice(String voiceID){
        try{
            VoiceTarget vt=resolveLocalVoice(voiceID,"zh");
            return new File(vt.packDir(),vt.voiceDir());
        }catch(Exception ignored){return null;}
    }
    String languageForVoice(String voiceID){
        try{return resolveLocalVoice(voiceID,"zh").language();}catch(Exception ignored){return "zh";}
    }
    private NeuralVoice acquireLocalVoice(VoiceTarget vt, String computeMode, int threads) throws Exception {
        String voiceKey = VoiceEmotionRefStore.normalizeVoiceID(vt.voiceID());
        if (voiceKey.isEmpty()) {
            voiceKey = vt.voiceDir();
        }
        String configKey = vt.packDir().getAbsolutePath()
                + "|" + vt.voiceDir()
                + "|" + new File(vt.packDir(), "manifest.json").lastModified()
                + "|" + computeMode;
        NeuralVoice eng = localVoicePool.getIfMatching(voiceKey, configKey);
        if (eng == null) {
            eng = new NeuralVoice(
                    vt.packDir(),
                    vt.voiceID(),
                    vt.language(),
                    vt.voiceDir(),
                    !"cpu".equals(computeMode),
                    threads,
                    emotionRefStore
            );
            localVoicePool.put(voiceKey, configKey, eng);
        }
        return eng;
    }

    void invalidateEmotionRefs(String voiceID, String emotion) {
        String clean = VoiceEmotionRefStore.normalizeVoiceID(voiceID);
        for (NeuralVoice eng : localVoicePool.valuesSnapshot()) {
            if (clean.isEmpty() || clean.equals(eng.getVoiceID())) {
                eng.invalidateEmotionRefCache(emotion);
            }
        }
    }
    JSONObject previewEmotionRef(JSONObject input)throws Exception {
        String rawVoice=VoiceEmotionRefStore.normalizeVoiceID(input.optString("voiceID",""));
        if(rawVoice.isEmpty()||rawVoice.startsWith("system."))throw new IOException("请先选择已导入的高保真离线音色。");
        String emo=SpokenDialogue.normalizeEmotion(input.optString("emotion","neutral"));
        String lang=languageForVoice(rawVoice);
        String line=VoiceEmotionRefStore.previewText(emo,lang);
        JSONObject global=store().settings().getJSONObject("speech");
        JSONObject draft=input.optJSONObject("preferences")!=null?new JSONObject(input.getJSONObject("preferences").toString()):new JSONObject(global.toString());
        draft.put("enabled",true).put("voiceID",rawVoice).put("language",lang);
        String acting=SpokenDialogue.normalizeActingIntensity(draft.optString("actingIntensity",global.optString("actingIntensity","delicate")));
        draft.put("actingIntensity",acting);
        int pause=SpokenDialogue.prosodyFor(emo,acting).pauseMs();
        JSONObject req=new JSONObject()
            .put("id","preview-emo-"+emo)
            .put("voiceID","hq:"+rawVoice)
            .put("emotion",emo)
            .put("actingIntensity",acting)
            .put("text",line)
            .put("spokenChinese",line)
            .put("spokenJapanese","ja".equals(lang)?line:"")
            .put("segments",new JSONArray().put(new JSONObject().put("text",line).put("lang",lang).put("emotion",emo).put("pauseMs",pause)));
        return speak(req,()->{},draft);
    }
    private volatile boolean active=false;
    volatile boolean streamingBusy = false;
    volatile Runnable streamingStopHook = null;
    volatile AndroidSpeechStreamingHost homeStreamingDelegate = null;
    final AtomicInteger synthInFlight = new AtomicInteger();

    boolean cancelAllLegacySyntheses() {
        boolean had = active;
        cancellation.set(true);
        for (AtomicBoolean token : activeLegacySyntheses) {
            token.set(true);
            had = true;
        }
        return had;
    }

    NeuralVoice acquireVoiceForStreaming(String cleanId, String language, String computeMode) throws Exception {
        return acquireLocalVoice(resolveLocalVoice(cleanId, language), computeMode, localInferenceThreads());
    }

    static int localInferenceThreads() {
        return localInferenceThreads(Runtime.getRuntime().availableProcessors());
    }

    static int localInferenceThreads(int availableProcessors) {
        return Math.min(3, Math.max(2, availableProcessors / 2));
    }

    boolean isBusy() {
        return active || streamingBusy || synthInFlight.get() > 0;
    }
    JSONObject poolSnapshot() {
        JSONObject out = new JSONObject();
        try {
            JSONArray keys = new JSONArray();
            for (String k : localVoicePool.keysSnapshot()) {
                keys.put(k);
            }
            out.put("resident", keys.length())
                    .put("limit", localVoicePool.limit())
                    .put("keys", keys);
        } catch (JSONException ignored) {
        }
        return out;
    }
    SpeechPlayer(Context context,ArchiveStore store,PackLibrary packs,NetworkBroker network,java.util.function.Consumer<JSONObject> events){
        this(context, () -> store, packs, network, events);
    }
    SpeechPlayer(Context context,NetworkBroker.StoreSupplier storeSupplier,PackLibrary packs,NetworkBroker network,java.util.function.Consumer<JSONObject> events){
        this.context=context;this.storeSupplier=storeSupplier;this.packs=packs;this.network=network;this.emotionRefStore=new VoiceEmotionRefStore(packs.emotionRefs);this.events=events;system=new TextToSpeech(context,status->{systemStatus=status;systemReady.countDown();});
    }
    ArchiveStore store() throws Exception {
        ArchiveStore s = storeSupplier == null ? null : storeSupplier.get();
        if (s == null) {
            throw new IOException("本地资料尚未就绪。");
        }
        return s;
    }
    String text(JSONObject body)throws Exception {JSONObject speech=store().settings().getJSONObject("speech");String zh=body.isNull("spokenChinese")?SpokenDialogue.dialogue(body.optString("text")):SpokenDialogue.explicit(body.optString("spokenChinese"));if(zh.isEmpty())return "";if(speech.optString("language","zh").equals("ja")){String ja=SpokenDialogue.explicit(body.optString("spokenJapanese"));if(ja.isEmpty())throw new IOException("这条消息尚无日文台词。");return ja;}return zh;}
    JSONObject speak(JSONObject input,Runnable actualStart)throws Exception {return speak(input,actualStart,null);}
    JSONObject preview(JSONObject input,JSONObject draft)throws Exception{return speak(input,()->{},draft);}
    private static List<SpokenDialogue.Segment> parseSegments(JSONArray raw,String defaultEmotion,String defaultLang){
        if(raw==null||raw.length()==0)return List.of();
        ArrayList<SpokenDialogue.Segment> out=new ArrayList<>();
        int totalChars=0,limit=Math.min(120,raw.length());
        for(int i=0;i<limit;i++){
            JSONObject item=raw.optJSONObject(i);if(item==null)continue;
            String txt=item.optString("text","").trim();
            if(!SpokenDialogue.words(txt))continue;
            totalChars+=txt.length();if(totalChars>6000)break;
            String emoRaw=item.optString("emotion","").trim();
            String emo=emoRaw.isEmpty()?defaultEmotion:SpokenDialogue.normalizeEmotion(emoRaw);
            String lang=item.optString("lang","").trim();
            if(lang.isEmpty())lang=defaultLang;
            int defPause=SpokenDialogue.prosodyFor(emo,"delicate").pauseMs();
            int pauseMs=Math.max(0,Math.min(1500,item.optInt("pauseMs",defPause)));
            out.add(new SpokenDialogue.Segment(txt,lang,emo,pauseMs));
        }
        return out;
    }
    private static float[] padPcm(float[] src, int leadMs, int trailMs) {
        return AndroidSpeechStreamingHost.padPcm(src, leadMs, trailMs);
    }
    private JSONObject speak(JSONObject input,Runnable actualStart,JSONObject draft)throws Exception {
        JSONObject global=store().settings().getJSONObject("speech"),speech=new JSONObject((draft==null?global:draft).toString());if(!global.optBoolean("enabled",true))return new JSONObject().put("skipped",true);
        String overrideRaw=input.optString("voiceID","").trim();
        boolean forceLocal=overrideRaw.startsWith("hq:")||overrideRaw.startsWith("fast:")||overrideRaw.startsWith("qwen3:");
        if(!overrideRaw.isEmpty()){
            String cleanOv=overrideRaw.startsWith("qwen3:")?overrideRaw.substring(6):overrideRaw.startsWith("hq:")?overrideRaw.substring(3):overrideRaw.startsWith("fast:")?overrideRaw.substring(5):overrideRaw;
            speech.put("voiceID",cleanOv);
            for(File pd:packs.allVoicePackDirs()){try{JSONObject mf=FilesSupport.json(new File(pd,"manifest.json"),512*1024);JSONArray arr=mf.optJSONArray("voices");if(arr!=null)for(int i=0;i<arr.length();i++){JSONObject vo=arr.getJSONObject(i);if(cleanOv.equals(vo.optString("id"))){speech.put("language",vo.optString("language",speech.optString("language","zh")));break;}}}catch(Exception ignored){}}
        }
        String actingRaw=input.optString("actingIntensity","").trim();
        String actingIntensity=SpokenDialogue.normalizeActingIntensity(actingRaw.isEmpty()?speech.optString("actingIntensity","delicate"):actingRaw);
        String emotionOverride=SpokenDialogue.normalizeEmotion(input.optString("emotion",""));
        String targetLang=speech.optString("language","zh");
        List<SpokenDialogue.Segment> incomingSegments=parseSegments(input.optJSONArray("segments"),emotionOverride,targetLang);
        if(!input.optBoolean("automatic"))stop();int ticket=generation.get();
        String explicitZh=input.isNull("spokenChinese")?"":input.optString("spokenChinese","").trim();
        String zh=explicitZh.isEmpty()?SpokenDialogue.dialogue(input.optString("text")):SpokenDialogue.explicit(explicitZh);
        if(zh.isEmpty()&&!incomingSegments.isEmpty()){StringBuilder sb=new StringBuilder();for(SpokenDialogue.Segment seg:incomingSegments){if(sb.length()>0)sb.append(' ');sb.append(seg.text());}zh=sb.toString();}
        if(zh.isEmpty())return new JSONObject().put("skipped",true).put("spokenChinese","");
        String ja=SpokenDialogue.explicit(input.optString("spokenJapanese"));
        if(targetLang.equals("ja")&&ja.isEmpty()){ja=japanese.getOrDefault(zh,"");if(ja.isEmpty()){String translated=NetworkBroker.reply(network.complete(new JSONArray().put(new JSONObject().put("role","system").put("content","只将给定中文实际台词翻译成自然日语，不添加动作、心理或解释。只输出译文。")).put(new JSONObject().put("role","user").put("content",zh.substring(0,Math.min(1500,zh.length())))),null));ja=SpokenDialogue.explicit(translated);if(ja.isEmpty())throw new IOException("接口未返回日文台词。");if(japanese.size()>=100)japanese.clear();japanese.put(zh,ja);}}
        if(ticket!=generation.get())return new JSONObject().put("skipped",true);
        String line=targetLang.equals("ja")?ja:zh,id=input.optString("id",UUID.randomUUID().toString());
        final List<SpokenDialogue.Segment> resolvedSegments;
        if(!incomingSegments.isEmpty()){
            boolean hasJa=incomingSegments.stream().anyMatch(s->"ja".equals(s.lang()));
            if(targetLang.equals("ja")&&!hasJa){
                String domEmo=!emotionOverride.equals("neutral")?emotionOverride:incomingSegments.stream().map(SpokenDialogue.Segment::emotion).filter(e->!e.equals("neutral")).findFirst().orElse("neutral");
                int pause=SpokenDialogue.prosodyFor(domEmo,actingIntensity).pauseMs();
                ArrayList<SpokenDialogue.Segment> jaSegs=new ArrayList<>();
                for(String p:SpokenDialogue.sentences(ja))jaSegs.add(new SpokenDialogue.Segment(p,"ja",domEmo,pause));
                resolvedSegments=jaSegs;
            }else resolvedSegments=incomingSegments;
        }else{
            String rawSource=(!targetLang.equals("ja")&&explicitZh.isEmpty())?input.optString("text"):line;
            List<SpokenDialogue.Segment> directed=SpokenDialogue.directSegments(rawSource,targetLang,emotionOverride);
            if(!directed.isEmpty())resolvedSegments=directed;
            else{
                String emo=!emotionOverride.equals("neutral")?emotionOverride:SpokenDialogue.extractEmotion(input.optString("text")).emotion();
                int pause=SpokenDialogue.prosodyFor(emo,actingIntensity).pauseMs();
                ArrayList<SpokenDialogue.Segment> fb=new ArrayList<>();
                for(String p:SpokenDialogue.sentences(line))fb.add(new SpokenDialogue.Segment(p,targetLang,emo,pause));
                resolvedSegments=fb;
            }
        }
        JSONObject remotePref = forceLocal ? null : network.service("tts");
        boolean useRemote = remotePref != null && remotePref.optBoolean("enabled");
        String selVoice = speech.optString("voiceID", "system.zh");
        AndroidSpeechStreamingHost homeDelegate = homeStreamingDelegate;
        if (!useRemote && !selVoice.startsWith("system.") && homeDelegate != null && !packs.allVoicePackDirs().isEmpty()
                && homeDelegate.trySpeakSegments(id, selVoice, resolvedSegments, targetLang, speech, emotionOverride, actingIntensity, actualStart)) {
            return new JSONObject().put("started", true).put("spokenChinese", zh).put("spokenJapanese", ja);
        }
        worker.execute(() -> {
            if (ticket != generation.get()) {
                return;
            }
            AtomicBoolean cancelled = new AtomicBoolean();
            cancellation = cancelled;
            active = true;
            try {
                event("speech", id, true, "正在准备语音");
                JSONObject remote = forceLocal ? null : network.service("tts");
                boolean started = false;
                for (int idx = 0; idx < resolvedSegments.size(); idx++) {
                    if (ticket != generation.get() || cancelled.get()) {
                        break;
                    }
                    SpokenDialogue.Segment seg = resolvedSegments.get(idx);
                    String part = seg.text();
                    Runnable begin = started ? () -> {} : actualStart;
                    started = true;
                    if (remote != null && remote.optBoolean("enabled")) {
                        byte[] wav = network.speech(remote, part, (float) speech.optDouble("speed", 1));
                        if (ticket != generation.get()) {
                            break;
                        }
                        playWav(wav, speech, id, cancelled, begin);
                    } else if (!speech.optString("voiceID", "system.zh").startsWith("system.")) {
                        VoiceTarget vt = resolveLocalVoice(speech.optString("voiceID", ""), targetLang);
                        String computeMode = speech.optString("computeMode", "automatic");
                        int threads = localInferenceThreads();
                        float[] rawAudio;
                        localSynthGate.acquire();
                        localVoicePool.onActivityStarted();
                        try {
                            if (ticket != generation.get() || cancelled.get()) {
                                CoreDiagnostics.recordBreadcrumb(context.getCacheDir(), vt.voiceID(), "finished", "cancelled");
                                break;
                            }
                            CoreDiagnostics.recordBreadcrumb(context.getCacheDir(), vt.voiceID(), "synthesize", "running");
                            NeuralVoice eng = acquireLocalVoice(vt, computeMode, threads);
                            rawAudio = eng.synthesize(part, (float) speech.optDouble("speed", 1), seg.emotion(), actingIntensity, cancelled);
                            CoreDiagnostics.recordBreadcrumb(context.getCacheDir(), vt.voiceID(), "finished", "complete");
                        } catch (InterruptedException ie) {
                            CoreDiagnostics.recordBreadcrumb(context.getCacheDir(), vt.voiceID(), "finished", "cancelled");
                            break;
                        } finally {
                            localVoicePool.onActivityFinished();
                            localSynthGate.release();
                        }
                        if (ticket != generation.get() || cancelled.get()) {
                            break;
                        }
                        int leadMs = idx == 0 ? 80 : 12;
                        int trailMs = idx < resolvedSegments.size() - 1 ? Math.max(0, seg.pauseMs() - 12) : 0;
                        float[] audio = padPcm(rawAudio, leadMs, trailMs);
                        playPCM(audio, speech, id, cancelled, begin);
                    } else {
                        playSystem(part, speech, id, cancelled, begin);
                    }
                }
            } catch (Exception | LinkageError e) {
                String state = (e instanceof InterruptedException || cancelled.get()) ? "cancelled" : "failed";
                CoreDiagnostics.recordBreadcrumb(context.getCacheDir(), speech.optString("voiceID", ""), "finished", state);
                if (ticket == generation.get() && !"cancelled".equals(state)) {
                    event("speech", id, false, "语音失败：" + e.getMessage());
                }
            } finally {
                active = false;
                localVoicePool.scheduleIdleCheckIfNeeded();
                if (ticket == generation.get()) {
                    event("speech", id, false, "");
                    level(0);
                }
            }
        });
        return new JSONObject().put("started",true).put("spokenChinese",zh).put("spokenJapanese",ja);
    }
    private void event(String type,String id,boolean busy,String status){try{events.accept(new JSONObject().put("type",type).put("id",id).put("busy",busy).put("status",status));}catch(JSONException ignored){}}
    private void level(float value){try{events.accept(new JSONObject().put("type","level").put("value",value));}catch(JSONException ignored){}}
    private void playPCM(float[] samples, JSONObject speech, String id,
                         AtomicBoolean cancelled, Runnable begin) throws Exception {
        int sampleRate = 32000;
        int buffer = Math.max(16384, AudioTrack.getMinBufferSize(sampleRate,
                AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_FLOAT));
        AudioTrack player = new AudioTrack.Builder()
                .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                .setAudioFormat(new AudioFormat.Builder().setSampleRate(sampleRate)
                        .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                        .setEncoding(AudioFormat.ENCODING_PCM_FLOAT).build())
                .setBufferSizeInBytes(buffer).setTransferMode(AudioTrack.MODE_STREAM).build();
        synchronized (playbackLock) {
            if (cancelled.get()) { player.release(); return; }
            track = player;
        }
        try {
            player.setVolume((float)speech.optDouble("volume", 1));
            PcmPlayback.play(samples.length, (offset, count) -> {
                int accepted = player.write(samples, offset, count, AudioTrack.WRITE_NON_BLOCKING);
                if (accepted > 0 && !cancelled.get()) {
                    double energy = 0;
                    for (int i = offset; i < offset + accepted; i++) energy += samples[i] * samples[i];
                    level((float)Math.min(1, Math.sqrt(energy / accepted) * 5));
                }
                return accepted;
            }, () -> Integer.toUnsignedLong(player.getPlaybackHeadPosition()), cancelled::get, () -> {
                player.play();
                if (!cancelled.get()) {
                    begin.run();
                    event("speech", id, true, "正在朗读");
                }
            });
        } finally {
            synchronized (playbackLock) { if (track == player) track = null; }
            player.release();
            level(0);
        }
    }
    private void playWav(byte[] wav,JSONObject speech,String id,AtomicBoolean cancelled,Runnable begin)throws Exception {if(wav.length<44||wav.length>12*1024*1024||!new String(wav,0,4,java.nio.charset.StandardCharsets.US_ASCII).equals("RIFF")||!new String(wav,8,4,java.nio.charset.StandardCharsets.US_ASCII).equals("WAVE"))throw new IOException("云端 TTS 未返回有效 WAV。");File file=File.createTempFile("qiban-speech-",".wav",context.getCacheDir());FilesSupport.atomic(file,wav);MediaPlayer player=new MediaPlayer();CountDownLatch done=new CountDownLatch(1);try{player.setDataSource(file.getPath());player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());player.setOnCompletionListener(p->done.countDown());player.setOnErrorListener((p,w,e)->{done.countDown();return true;});player.prepare();if(player.getDuration()>120000)throw new IOException("单段语音超过120秒。");float volume=(float)speech.optDouble("volume",1);player.setVolume(volume,volume);synchronized(playbackLock){if(cancelled.get())return;media=player;player.start();}begin.run();event("speech",id,true,"正在朗读");WavEnvelope envelope=WavEnvelope.parse(wav);while(!cancelled.get()&&!done.await(80,TimeUnit.MILLISECONDS)){int pos=0;synchronized(playbackLock){if(media==player)try{pos=player.getCurrentPosition();}catch(IllegalStateException ignored){}}level(envelope==null?.25f:envelope.at(pos));} }finally{synchronized(playbackLock){if(media==player)media=null;}player.release();file.delete();level(0);}}
    private void playSystem(String text,JSONObject speech,String id,AtomicBoolean cancelled,Runnable begin)throws Exception {if(!systemReady.await(10,TimeUnit.SECONDS)||systemStatus!=TextToSpeech.SUCCESS)throw new IOException("本机没有可用的系统语音服务，请安装音色或导入 .qvoice。");Locale language=speech.optString("language","zh").equals("ja")?Locale.JAPANESE:Locale.SIMPLIFIED_CHINESE;int result=system.setLanguage(language);if(result<0)throw new IOException("系统未安装所选语言音色，请在安卓语音设置中下载。");Set<Voice> voices=system.getVoices();Voice offline=null;if(voices!=null)for(Voice v:voices){Locale vl=v.getLocale();Set<String> features=v.getFeatures();if(vl!=null&&vl.getLanguage().equals(language.getLanguage())&&!v.isNetworkConnectionRequired()&&(features==null||!features.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED))){offline=v;if(v.equals(system.getVoice()))break;}}if(offline==null||system.setVoice(offline)<0)throw new IOException("系统未安装本机离线音色，请下载对应语言或导入 .qvoice。");system.setSpeechRate((float)Math.max(0.7,Math.min(1.3,speech.optDouble("speed",1))));CountDownLatch done=new CountDownLatch(1);String utterance=UUID.randomUUID().toString();system.setOnUtteranceProgressListener(new UtteranceProgressListener(){@Override public void onStart(String u){if(!u.equals(utterance)||cancelled.get())return;begin.run();event("speech",id,true,"正在朗读");level(.35f);}@Override public void onDone(String u){if(u.equals(utterance))done.countDown();}@Override public void onError(String u){if(u.equals(utterance))done.countDown();}@Override public void onError(String u,int errorCode){if(u.equals(utterance))done.countDown();}@Override public void onStop(String u,boolean interrupted){if(u.equals(utterance))done.countDown();}});Bundle params=new Bundle();params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME,(float)speech.optDouble("volume",1));main.post(()->{if(cancelled.get()||system.speak(text,TextToSpeech.QUEUE_FLUSH,params,utterance)!=TextToSpeech.SUCCESS)done.countDown();});long deadline=SystemClock.elapsedRealtime()+30_000L;while(!cancelled.get()&&SystemClock.elapsedRealtime()<deadline&&!done.await(100,TimeUnit.MILLISECONDS)){}level(0);}
    void previewWav(byte[] wav)throws Exception {stop();JSONObject preferences=store().settings().getJSONObject("speech");int ticket=generation.get();worker.execute(()->{if(ticket!=generation.get())return;AtomicBoolean cancelled=new AtomicBoolean();cancellation=cancelled;active=true;try{playWav(wav,preferences,"preview",cancelled,()->{});}catch(Exception error){if(ticket==generation.get())event("speech","preview",false,error.getMessage());}finally{active=false;if(ticket==generation.get())event("speech","preview",false,"");}});}
    void stop() {
        active = false;
        generation.incrementAndGet();
        cancelAllLegacySyntheses();
        AndroidSpeechStreamingHost homeDelegate = homeStreamingDelegate;
        if (homeDelegate != null) {
            homeDelegate.onStop();
        }
        Runnable stopHook = streamingStopHook;
        if (stopHook != null) {
            stopHook.run();
        }
        try {
            system.stop();
        } catch (Exception ignored) {
        }
        synchronized (playbackLock) {
            AudioTrack t = track;
            if (t != null) {
                try {
                    t.pause();
                    t.flush();
                } catch (IllegalStateException ignored) {
                }
            }
            MediaPlayer m = media;
            if (m != null) {
                try {
                    if (m.isPlaying()) {
                        m.pause();
                    }
                } catch (IllegalStateException ignored) {
                }
            }
        }
        localVoicePool.scheduleIdleCheckIfNeeded();
        level(0);
        event("speech", "", false, "");
    }
    JSONObject listVoices()throws Exception {
        JSONObject speech=store().settings().getJSONObject("speech"),remote=network.service("tts");
        JSONArray voices=new JSONArray();
        Set<String> seen=new HashSet<>();
        for(File packDir:packs.allVoicePackDirs()){
            File manifestFile=new File(packDir,"manifest.json");
            if(!manifestFile.isFile())continue;
            try{JSONObject m=FilesSupport.json(manifestFile,512*1024);JSONArray arr=m.optJSONArray("voices");if(arr!=null)for(int i=0;i<arr.length();i++){JSONObject v=arr.getJSONObject(i);String vid=v.optString("id");if(!seen.add(vid))continue;voices.put(new JSONObject().put("id","hq:"+vid).put("title",v.optString("title",vid)).put("language",v.optString("language","zh")));}}catch(Exception ignored){}
        }
        return new JSONObject().put("language",speech.optString("language","zh")).put("remoteEnabled",remote!=null&&remote.optBoolean("enabled")).put("remoteVoice",remote==null?"":remote.optString("voice")).put("remoteProtocol",remote==null?"":remote.optString("apiProtocol")).put("qwen3Voices",new JSONArray()).put("fastVoices",new JSONArray()).put("voices",voices);
    }
    JSONObject synthesizeWav(JSONObject input)throws Exception {
        JSONObject speech=store().settings().getJSONObject("speech");
        String lang=input.optString("language",speech.optString("language","zh"));
        String actingRaw=input.optString("actingIntensity","").trim();
        String actingIntensity=SpokenDialogue.normalizeActingIntensity(actingRaw.isEmpty()?speech.optString("actingIntensity","delicate"):actingRaw);
        String emotionOverride=SpokenDialogue.normalizeEmotion(input.optString("emotion",""));
        List<SpokenDialogue.Segment> providedSegments=parseSegments(input.optJSONArray("segments"),emotionOverride,lang);
        String explicitZh=input.isNull("spokenChinese")?"":input.optString("spokenChinese","").trim();
        String zh=explicitZh.isEmpty()?SpokenDialogue.dialogue(input.optString("text")):SpokenDialogue.explicit(explicitZh);
        if(zh.isEmpty()&&!providedSegments.isEmpty()){StringBuilder sb=new StringBuilder();for(SpokenDialogue.Segment s:providedSegments){if(sb.length()>0)sb.append(' ');sb.append(s.text());}zh=sb.toString();}
        if(zh.isEmpty())return new JSONObject().put("skipped",true);
        String line=zh.substring(0,Math.min(500,zh.length()));
        String voiceID=input.optString("voiceID","").trim();
        float speed=(float)Math.max(0.7,Math.min(1.3,input.optDouble("speed",speech.optDouble("speed",1.0))));
        boolean forceLocal=voiceID.startsWith("hq:")||voiceID.startsWith("fast:")||voiceID.startsWith("qwen3:");
        JSONObject remote=network.service("tts");
        if(!forceLocal&&remote!=null&&remote.optBoolean("enabled")){
            byte[] wav=network.speech(remote,line,speed,voiceID);
            return new JSONObject().put("audioBase64",android.util.Base64.encodeToString(wav,android.util.Base64.NO_WRAP)).put("mime","audio/wav").put("source","remote");
        }
        String cleanId=voiceID.startsWith("qwen3:")?voiceID.substring(6):voiceID.startsWith("hq:")?voiceID.substring(3):voiceID.startsWith("fast:")?voiceID.substring(5):voiceID;
        VoiceTarget vt=resolveLocalVoice(cleanId,lang);
        List<SpokenDialogue.Segment> segments;
        if(!providedSegments.isEmpty()){
            segments=providedSegments;
        }else{
            List<SpokenDialogue.Segment> directed=SpokenDialogue.directSegments(explicitZh.isEmpty()?input.optString("text"):line,lang,emotionOverride);
            if(!directed.isEmpty())segments=directed;
            else{
                int pause=SpokenDialogue.prosodyFor(emotionOverride,actingIntensity).pauseMs();
                ArrayList<SpokenDialogue.Segment> fb=new ArrayList<>();
                for(String p:SpokenDialogue.sentences(line))fb.add(new SpokenDialogue.Segment(p,lang,emotionOverride,pause));
                segments=fb;
            }
        }
        if(segments.isEmpty())return new JSONObject().put("skipped",true);
        String computeMode = speech.optString("computeMode", "automatic");
        int threads = localInferenceThreads();
        AtomicBoolean localCancel = new AtomicBoolean(false);
        activeLegacySyntheses.add(localCancel);
        boolean acquired = false;
        float[] pcm;
        try {
            if (localCancel.get() || Thread.currentThread().isInterrupted()) {
                localCancel.set(true);
                throw new InterruptedException("语音合成已取消。");
            }
            localSynthGate.acquire();
            acquired = true;
            synthInFlight.incrementAndGet();
            localVoicePool.onActivityStarted();
            if (localCancel.get() || Thread.currentThread().isInterrupted()) {
                localCancel.set(true);
                throw new InterruptedException("语音合成已取消。");
            }
            CoreDiagnostics.recordBreadcrumb(context.getCacheDir(), vt.voiceID(), "synthesize-wav", "running");
            NeuralVoice engine = acquireLocalVoice(vt, computeMode, threads);
            ArrayList<float[]> chunks = new ArrayList<>(segments.size());
            ArrayList<Integer> gaps = new ArrayList<>(segments.size());
            int leadPad = 2560; // 80ms lead-in silence at 32kHz to prevent Bluetooth first-syllable clipping
            int totalLen = leadPad;
            for (int i = 0; i < segments.size(); i++) {
                SpokenDialogue.Segment seg = segments.get(i);
                if (localCancel.get() || Thread.currentThread().isInterrupted()) {
                    localCancel.set(true);
                    throw new InterruptedException("语音合成已取消。");
                }
                float[] audioSeg = engine.synthesize(seg.text(), speed, seg.emotion(), actingIntensity, localCancel);
                int gap = (i < segments.size() - 1) ? Math.max(0, Math.min(1500, seg.pauseMs())) * 32 : 0;
                chunks.add(audioSeg);
                gaps.add(gap);
                totalLen += audioSeg.length + gap;
            }
            pcm = new float[totalLen];
            int cursor = leadPad;
            for (int i = 0; i < chunks.size(); i++) {
                float[] audioSeg = chunks.get(i);
                System.arraycopy(audioSeg, 0, pcm, cursor, audioSeg.length);
                cursor += audioSeg.length + gaps.get(i);
            }
            CoreDiagnostics.recordBreadcrumb(context.getCacheDir(), vt.voiceID(), "finished", "complete");
        } catch (Exception | LinkageError e) {
            String state = (e instanceof InterruptedException || localCancel.get()) ? "cancelled" : "failed";
            CoreDiagnostics.recordBreadcrumb(context.getCacheDir(), vt.voiceID(), "finished", state);
            throw e;
        } finally {
            activeLegacySyntheses.remove(localCancel);
            if (acquired) {
                localVoicePool.onActivityFinished();
                synthInFlight.decrementAndGet();
                localSynthGate.release();
            }
        }
        byte[] wav = AndroidSpeechStreamingHost.encodeWav16(pcm, 32000);
        return new JSONObject().put("audioBase64", android.util.Base64.encodeToString(wav, android.util.Base64.NO_WRAP)).put("mime", "audio/wav").put("source", "offline");
    }
    void releaseMemory() {
        stop();
        localVoicePool.releaseAll(NeuralVoice::releaseSharedBert);
    }

    void invalidateVoice() {
        stop();
        localVoicePool.releaseAll(NeuralVoice::invalidateSharedSessions);
    }

    @Override
    public void close() {
        stop();
        localVoicePool.shutdown(NeuralVoice::invalidateSharedSessions);
        worker.shutdownNow();
        system.shutdown();
    }
}
