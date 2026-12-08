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
    private final Context context;private final ArchiveStore store;private final PackLibrary packs;private final NetworkBroker network;
    private final java.util.function.Consumer<JSONObject> events;private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final Handler main=new Handler(Looper.getMainLooper());private final AtomicInteger generation=new AtomicInteger();private volatile AtomicBoolean cancellation=new AtomicBoolean();
    private final Object playbackLock=new Object();
    private AudioTrack track;private MediaPlayer media;private final TextToSpeech system;private final CountDownLatch systemReady=new CountDownLatch(1);private volatile int systemStatus=-1;
    private final Map<String,NeuralVoice> localVoicePool=Collections.synchronizedMap(new LinkedHashMap<String,NeuralVoice>(4,0.75f,true){@Override protected boolean removeEldestEntry(Map.Entry<String,NeuralVoice> eldest){return size()>3;}});private final Semaphore localSynthGate=new Semaphore(2);private final Map<String,String> japanese=new ConcurrentHashMap<>();
    private record VoiceTarget(File packDir,String language,String voiceDir){}
    private VoiceTarget resolveLocalVoice(String selId,String fallbackLanguage)throws IOException {
        List<File> packDirs=packs.allVoicePackDirs();
        if(packDirs.isEmpty())throw new IOException("尚未导入离线语音包。");
        String language=(fallbackLanguage==null||fallbackLanguage.isEmpty())?"zh":fallbackLanguage;
        File chosenPack=packDirs.get(0);
        String voiceDir="voices/"+language;
        for(File packDir:packDirs){
            try{
                JSONObject m=FilesSupport.json(new File(packDir,"manifest.json"),512*1024);
                JSONArray arr=m.optJSONArray("voices");
                if(arr==null)continue;
                for(int i=0;i<arr.length();i++){
                    JSONObject v=arr.getJSONObject(i);
                    if(selId!=null&&!selId.isEmpty()&&selId.equals(v.optString("id"))){
                        String d=v.optString("directory","");
                        return new VoiceTarget(packDir,v.optString("language",language),d.isEmpty()?voiceDir:d);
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
                return new VoiceTarget(chosenPack,matched.optString("language",language),d.isEmpty()?voiceDir:d);
            }
        }catch(Exception ignored){}
        return new VoiceTarget(chosenPack,language,voiceDir);
    }
    private volatile boolean active=false;
    boolean isBusy(){return active;}
    SpeechPlayer(Context context,ArchiveStore store,PackLibrary packs,NetworkBroker network,java.util.function.Consumer<JSONObject> events){this.context=context;this.store=store;this.packs=packs;this.network=network;this.events=events;system=new TextToSpeech(context,status->{systemStatus=status;systemReady.countDown();});}
    String text(JSONObject body)throws Exception {JSONObject speech=store.settings().getJSONObject("speech");String zh=body.isNull("spokenChinese")?SpokenDialogue.dialogue(body.optString("text")):SpokenDialogue.explicit(body.optString("spokenChinese"));if(zh.isEmpty())return "";if(speech.optString("language","zh").equals("ja")){String ja=SpokenDialogue.explicit(body.optString("spokenJapanese"));if(ja.isEmpty())throw new IOException("这条消息尚无日文台词。");return ja;}return zh;}
    JSONObject speak(JSONObject input,Runnable actualStart)throws Exception {return speak(input,actualStart,null);}
    JSONObject preview(JSONObject input,JSONObject draft)throws Exception{return speak(input,()->{},draft);}
    private JSONObject speak(JSONObject input,Runnable actualStart,JSONObject draft)throws Exception {
        JSONObject global=store.settings().getJSONObject("speech"),speech=new JSONObject((draft==null?global:draft).toString());if(!global.optBoolean("enabled",true))return new JSONObject().put("skipped",true);
        String overrideRaw=input.optString("voiceID","").trim();
        boolean forceLocal=overrideRaw.startsWith("hq:")||overrideRaw.startsWith("fast:")||overrideRaw.startsWith("qwen3:");
        if(!overrideRaw.isEmpty()){
            String cleanOv=overrideRaw.startsWith("qwen3:")?overrideRaw.substring(6):overrideRaw.startsWith("hq:")?overrideRaw.substring(3):overrideRaw.startsWith("fast:")?overrideRaw.substring(5):overrideRaw;
            speech.put("voiceID",cleanOv);
            for(File pd:packs.allVoicePackDirs()){try{JSONObject mf=FilesSupport.json(new File(pd,"manifest.json"),512*1024);JSONArray arr=mf.optJSONArray("voices");if(arr!=null)for(int i=0;i<arr.length();i++){JSONObject vo=arr.getJSONObject(i);if(cleanOv.equals(vo.optString("id"))){speech.put("language",vo.optString("language",speech.optString("language","zh")));break;}}}catch(Exception ignored){}}
        }
        if(!input.optBoolean("automatic"))stop();int ticket=generation.get();String zh=input.isNull("spokenChinese")?SpokenDialogue.dialogue(input.optString("text")):SpokenDialogue.explicit(input.optString("spokenChinese"));if(zh.isEmpty())return new JSONObject().put("skipped",true).put("spokenChinese","");String ja=SpokenDialogue.explicit(input.optString("spokenJapanese"));
        if(speech.optString("language","zh").equals("ja")&&ja.isEmpty()){ja=japanese.getOrDefault(zh,"");if(ja.isEmpty()){String translated=NetworkBroker.reply(network.complete(new JSONArray().put(new JSONObject().put("role","system").put("content","只将给定中文实际台词翻译成自然日语，不添加动作、心理或解释。只输出译文。")).put(new JSONObject().put("role","user").put("content",zh.substring(0,Math.min(1500,zh.length())))),null));ja=SpokenDialogue.explicit(translated);if(ja.isEmpty())throw new IOException("接口未返回日文台词。");if(japanese.size()>=100)japanese.clear();japanese.put(zh,ja);}}
        if(ticket!=generation.get())return new JSONObject().put("skipped",true);String line=speech.optString("language","zh").equals("ja")?ja:zh,id=input.optString("id",UUID.randomUUID().toString());
        worker.execute(()->{if(ticket!=generation.get())return;AtomicBoolean cancelled=new AtomicBoolean();cancellation=cancelled;active=true;try{event("speech",id,true,"正在准备语音");JSONObject remote=forceLocal?null:network.service("tts");boolean started=false;for(String part:SpokenDialogue.sentences(line)){if(ticket!=generation.get()||cancelled.get())break;Runnable begin=started?()->{}:actualStart;started=true;if(remote!=null&&remote.optBoolean("enabled")){byte[] wav=network.speech(remote,part,(float)speech.optDouble("speed",1));if(ticket!=generation.get())break;playWav(wav,speech,id,cancelled,begin);}else if(!speech.optString("voiceID","system.zh").startsWith("system.")){VoiceTarget vt=resolveLocalVoice(speech.optString("voiceID",""),speech.optString("language","zh"));String key=vt.packDir().getName()+"|"+vt.voiceDir()+"|"+new File(vt.packDir(),"manifest.json").lastModified()+"|"+speech.optString("computeMode","automatic");NeuralVoice eng=localVoicePool.get(key);if(eng==null){eng=new NeuralVoice(vt.packDir(),vt.language(),vt.voiceDir(),!speech.optString("computeMode","automatic").equals("cpu"),Math.min(4,Math.max(2,Runtime.getRuntime().availableProcessors()/2)));localVoicePool.put(key,eng);}float[] audio=eng.synthesize(part,(float)speech.optDouble("speed",1),cancelled);if(ticket!=generation.get())break;playPCM(audio,speech,id,cancelled,begin);}else playSystem(part,speech,id,cancelled,begin);}}catch(Exception|LinkageError e){if(ticket==generation.get())event("speech",id,false,"语音失败："+e.getMessage());}finally{active=false;if(ticket==generation.get()){event("speech",id,false,"");level(0);}}});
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
    void previewWav(byte[] wav)throws Exception {stop();JSONObject preferences=store.settings().getJSONObject("speech");int ticket=generation.get();worker.execute(()->{if(ticket!=generation.get())return;AtomicBoolean cancelled=new AtomicBoolean();cancellation=cancelled;active=true;try{playWav(wav,preferences,"preview",cancelled,()->{});}catch(Exception error){if(ticket==generation.get())event("speech","preview",false,error.getMessage());}finally{active=false;if(ticket==generation.get())event("speech","preview",false,"");}});}
    void stop(){active=false;generation.incrementAndGet();cancellation.set(true);try{system.stop();}catch(Exception ignored){}synchronized(playbackLock){AudioTrack t=track;if(t!=null)try{t.pause();t.flush();}catch(IllegalStateException ignored){}MediaPlayer m=media;if(m!=null)try{if(m.isPlaying())m.pause();}catch(IllegalStateException ignored){}}level(0);event("speech","",false,"");}
    JSONObject listVoices()throws Exception {
        JSONObject speech=store.settings().getJSONObject("speech"),remote=network.service("tts");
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
        JSONObject speech=store.settings().getJSONObject("speech");
        String zh=input.isNull("spokenChinese")?SpokenDialogue.dialogue(input.optString("text")):SpokenDialogue.explicit(input.optString("spokenChinese"));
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
        VoiceTarget vt=resolveLocalVoice(cleanId,input.optString("language",speech.optString("language","zh")));
        List<String> parts=SpokenDialogue.sentences(line);
        if(parts.isEmpty())return new JSONObject().put("skipped",true);
        String poolKey=vt.packDir().getName()+"|"+vt.voiceDir()+"|"+new File(vt.packDir(),"manifest.json").lastModified()+"|"+speech.optString("computeMode","automatic");
        localSynthGate.acquire();
        float[] pcm;
        try{
            NeuralVoice engine=localVoicePool.get(poolKey);
            if(engine==null){
                engine=new NeuralVoice(vt.packDir(),vt.language(),vt.voiceDir(),!speech.optString("computeMode","automatic").equals("cpu"),Math.min(3,Math.max(2,Runtime.getRuntime().availableProcessors()/3)));
                localVoicePool.put(poolKey,engine);
            }
            ArrayList<float[]> chunks=new ArrayList<>(parts.size());
            int pad=2560; // 80ms lead/inter-sentence silence at 32kHz
            int totalLen=pad;
            AtomicBoolean localCancel=new AtomicBoolean(false);
            for(String part:parts){
                if(Thread.currentThread().isInterrupted()){localCancel.set(true);throw new InterruptedException("语音合成已取消。");}
                float[] seg=engine.synthesize(part,speed,localCancel);
                chunks.add(seg);
                totalLen+=seg.length+pad;
            }
            pcm=new float[totalLen];
            int cursor=pad;
            for(float[] seg:chunks){
                System.arraycopy(seg,0,pcm,cursor,seg.length);
                cursor+=seg.length+pad;
            }
        }finally{localSynthGate.release();}
        byte[] wav=encodeWav16(pcm,32000);
        return new JSONObject().put("audioBase64",android.util.Base64.encodeToString(wav,android.util.Base64.NO_WRAP)).put("mime","audio/wav").put("source","offline");
    }
    private static byte[] encodeWav16(float[] samples,int rate){
        int dataLen=samples.length*2;byte[] out=new byte[44+dataLen];
        out[0]='R';out[1]='I';out[2]='F';out[3]='F';putIntLE(out,4,36+dataLen);out[8]='W';out[9]='A';out[10]='V';out[11]='E';
        out[12]='f';out[13]='m';out[14]='t';out[15]=' ';putIntLE(out,16,16);out[20]=1;out[22]=1;putIntLE(out,24,rate);putIntLE(out,28,rate*2);out[32]=2;out[34]=16;
        out[36]='d';out[37]='a';out[38]='t';out[39]='a';putIntLE(out,40,dataLen);
        int pos=44;for(float s:samples){float c=Float.isFinite(s)?Math.max(-1f,Math.min(1f,s)):0f;int v=(int)(c*32767f);out[pos++]=(byte)(v&0xff);out[pos++]=(byte)((v>>8)&0xff);}
        return out;
    }
    private static void putIntLE(byte[] b,int o,int v){b[o]=(byte)(v&0xff);b[o+1]=(byte)((v>>8)&0xff);b[o+2]=(byte)((v>>16)&0xff);b[o+3]=(byte)((v>>24)&0xff);}
    void invalidateVoice(){stop();localVoicePool.clear();NeuralVoice.invalidateSharedSessions();}
    public void close(){stop();localVoicePool.clear();NeuralVoice.invalidateSharedSessions();worker.shutdownNow();system.shutdown();}
}
