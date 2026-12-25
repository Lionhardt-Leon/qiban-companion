package com.qiban.companion;
import ai.onnxruntime.*;
import java.io.*;
import java.nio.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.*;

/** Same G2P, WordPiece alignment, STFT and staged GPT-SoVITS tensors as the iOS engine. */
final class NeuralVoice implements AutoCloseable {
    private static final int STFT_NFFT = 2048, STFT_HOP = 640, STFT_HALF = 1024, STFT_PAD = 704;
    private static final float[] HANN_2048 = new float[STFT_NFFT];
    private static final int[] BIT_REV_2048 = new int[STFT_NFFT];
    private static final double[] FFT_COS = new double[STFT_HALF];
    private static final double[] FFT_SIN = new double[STFT_HALF];
    static {
        for (int i = 0; i < STFT_NFFT; i++) {
            HANN_2048[i] = (float) (0.5 * (1.0 - Math.cos(2.0 * Math.PI * i / STFT_NFFT)));
            int rev = 0, x = i;
            for (int b = 0; b < 11; b++) { rev = (rev << 1) | (x & 1); x >>>= 1; }
            BIT_REV_2048[i] = rev;
        }
        for (int k = 0; k < STFT_HALF; k++) {
            double angle = -2.0 * Math.PI * k / STFT_NFFT;
            FFT_COS[k] = Math.cos(angle);
            FFT_SIN[k] = Math.sin(angle);
        }
    }
    record Spectrogram(float[] data, long[] shape) {}
    record RefFeature(long[] phones, float[] bert, long[] prompt, long[] promptShape, float[] spectrogram, long[] spectrogramShape, String mode, String sourceTag) {}
    private record TextPhones(long[] phones, float[] features) {}

    static Spectrogram wavSpectrogram(File wavFile) throws IOException {
        return computeSpectrogram(VoiceEmotionRefStore.decodeAudioFileToMono32k(wavFile));
    }

    /** Lightweight 32kHz mono Hann STFT (nFFT=2048, hop=640, pad=704) matching iOS vDSP wavSpectrogram. */
    static Spectrogram computeSpectrogram(float[] samples) throws IOException {
        if (samples == null || samples.length < STFT_HOP) throw new IOException("参考音频过短。");
        int count = Math.min(samples.length, 480_000);
        float[] padded = new float[count + STFT_PAD * 2];
        System.arraycopy(samples, 0, padded, STFT_PAD, count);
        int frames = Math.min(1500, Math.max(1, (padded.length - STFT_NFFT) / STFT_HOP + 1));
        float[] spec = new float[1025 * frames];
        double[] re = new double[STFT_NFFT];
        double[] im = new double[STFT_NFFT];
        for (int f = 0; f < frames; f++) {
            int base = f * STFT_HOP;
            for (int i = 0; i < STFT_NFFT; i++) {
                int r = BIT_REV_2048[i];
                re[r] = padded[base + i] * HANN_2048[i];
                im[r] = 0.0;
            }
            for (int size = 2; size <= STFT_NFFT; size <<= 1) {
                int halfSize = size >>> 1;
                int step = STFT_NFFT / size;
                for (int start = 0; start < STFT_NFFT; start += size) {
                    for (int k = 0; k < halfSize; k++) {
                        int twIdx = k * step;
                        double wr = FFT_COS[twIdx], wi = FFT_SIN[twIdx];
                        int i1 = start + k, i2 = i1 + halfSize;
                        double tr = wr * re[i2] - wi * im[i2];
                        double ti = wr * im[i2] + wi * re[i2];
                        re[i2] = re[i1] - tr;
                        im[i2] = im[i1] - ti;
                        re[i1] += tr;
                        im[i1] += ti;
                    }
                }
            }
            for (int k = 0; k <= STFT_HALF; k++) {
                spec[k * frames + f] = (float) Math.sqrt(re[k] * re[k] + im[k] * im[k] + 1e-6);
            }
        }
        return new Spectrogram(spec, new long[]{1, 1025, frames});
    }

    static String refCacheKey(String voiceID, String emotion) {
        return VoiceEmotionRefStore.normalizeVoiceID(voiceID) + ":" + SpokenDialogue.normalizeEmotion(emotion);
    }
    private static final Object G2P_LOCK=new Object(),SHARED_BERT_LOCK=new Object();
    private static String lastG2PResources="",lastG2PConfig="",sharedBertKey="";
    private static OrtSession sharedBertSession=null;
    static boolean isSharedBertResident() {
        synchronized (SHARED_BERT_LOCK) {
            return sharedBertSession != null;
        }
    }

    static void releaseSharedBert() {
        synchronized (SHARED_BERT_LOCK) {
            if (sharedBertSession != null) {
                try {
                    sharedBertSession.close();
                } catch (Exception ignored) {
                }
                sharedBertSession = null;
            }
            sharedBertKey = "";
        }
    }

    static void invalidateSharedSessions() {
        synchronized (G2P_LOCK) {
            lastG2PResources = "";
            lastG2PConfig = "";
        }
        releaseSharedBert();
    }
    private void ensureG2PInitializedLocked()throws IOException {
        String res=new File(root,"resources").getAbsolutePath();
        String cfg=new File(model,"config.json").getAbsolutePath();
        if(res.equals(lastG2PResources)&&cfg.equals(lastG2PConfig))return;
        if(!NativeG2P.initialize(res.getBytes(StandardCharsets.UTF_8),cfg.getBytes(StandardCharsets.UTF_8)))throw new IOException("中日语音字典未就绪，请重新导入完整包。");
        lastG2PResources=res;lastG2PConfig=cfg;
    }
    private final OrtEnvironment env=OrtEnvironment.getEnvironment();
    private final File root,model;private final String voiceID,language;private final JSONObject condition;
    private final RefFeature defaultRef;
    private final VoiceEmotionRefStore emotionRefStore;
    private final Map<String,RefFeature> refFeatureCache=new ConcurrentHashMap<>();
    private final AtomicBoolean closed = new AtomicBoolean(false);
    private final JSONObject vocabulary;
    private final boolean accelerated;private final int threads;
    private volatile String lastRunBackend="CPU";private volatile boolean lastRunFallback=false;
    private final Random random=new java.security.SecureRandom();
    NeuralVoice(File root,String language,boolean accelerated,int threads)throws Exception {this(root,language,"voices/"+language,accelerated,threads);}
    NeuralVoice(File root,String language,String voiceDir,boolean accelerated,int threads)throws Exception {this(root,"voice."+language,language,voiceDir,accelerated,threads,null);}
    NeuralVoice(File root,String voiceID,String language,String voiceDir,boolean accelerated,int threads,VoiceEmotionRefStore emotionRefStore)throws Exception {
        this.root=root;this.voiceID=(voiceID==null||voiceID.isEmpty())?("voice."+language):VoiceEmotionRefStore.normalizeVoiceID(voiceID);this.language=language;this.accelerated=accelerated;this.threads=threads;this.emotionRefStore=emotionRefStore;
        model=new File(root,(voiceDir==null||voiceDir.isEmpty())?("voices/"+language):voiceDir);condition=FilesSupport.json(new File(model,"conditioning.json"),128*1024);
        long[] phones=longs(condition.getJSONArray("referencePhones"));long[] specShape=longs(condition.getJSONArray("spectrogramShape"));long[] pShape=longs(condition.getJSONArray("promptShape"));
        if(phones.length<1||phones.length>500||Arrays.stream(phones).anyMatch(v->v<0||v>=732)||specShape.length!=3||specShape[0]!=1||specShape[1]!=1025||specShape[2]<1||specShape[2]>1500||pShape.length!=2||pShape[0]!=1||pShape[1]<1||pShape[1]>500||condition.getInt("sampleRate")!=32000||condition.getInt("cacheLimit")!=768)throw new IOException("语音参考特征不兼容。");
        float[] baseRef=floats(new File(model,"reference_bert.bin"),phones.length*1024);long[] basePrompt=readLongs(new File(model,"prompt_semantic.bin"),(int)pShape[1]);float[] baseSpec=floats(new File(model,"refer_spec.bin"),(int)(1025*specShape[2]));
        defaultRef=new RefFeature(phones,baseRef,basePrompt,pShape,baseSpec,specShape,"full","default");
        refFeatureCache.put(refCacheKey(this.voiceID,"neutral"),defaultRef);
        synchronized(G2P_LOCK){ensureG2PInitializedLocked();}
        vocabulary=language.equals("zh")?FilesSupport.json(new File(root,"shared/tokenizer.json"),4*1024*1024).getJSONObject("model").getJSONObject("vocab"):null;
    }
    String getVoiceID(){return voiceID;}

    static String sharedBertCacheKey(File bertFile, boolean accelerated, int threads) {
        return bertFile.getAbsolutePath() + "|" + bertFile.lastModified() + "|" + accelerated + "|" + threads;
    }

    /**
     * Idempotent close helper: executes at most once, clears cached references, and safely closes
     * any owned AutoCloseable handles. (Per-stage gpt_encoder/gpt_step/sovits OrtSessions are scoped
     * via try-with-resources inside stage(); sharedBertSession is closed via releaseSharedBert().)
     */
    static boolean closeResourcesOnce(AtomicBoolean closedFlag, Map<?, ?> cache, AutoCloseable... ownedHandles) {
        if (!closedFlag.compareAndSet(false, true)) {
            return false;
        }
        if (cache != null) {
            cache.clear();
        }
        if (ownedHandles != null) {
            for (AutoCloseable handle : ownedHandles) {
                if (handle != null) {
                    try {
                        handle.close();
                    } catch (Exception ignored) {
                    }
                }
            }
        }
        return true;
    }

    boolean isClosed() {
        return closed.get();
    }

    @Override
    public void close() {
        closeResourcesOnce(closed, refFeatureCache);
    }
    void invalidateEmotionRefCache(String emotion){
        if(emotion==null||emotion.isEmpty()){
            for(String emo:VoiceEmotionRefStore.NON_NEUTRAL_EMOTIONS)refFeatureCache.remove(refCacheKey(voiceID,emo));
            return;
        }
        String norm=SpokenDialogue.normalizeEmotion(emotion);
        for(String emo:VoiceEmotionRefStore.NON_NEUTRAL_EMOTIONS){
            if(emo.equals(norm)||VoiceEmotionRefStore.fallbackChain(emo).contains(norm)){
                refFeatureCache.remove(refCacheKey(voiceID,emo));
            }
        }
    }
    private record Tensor(float[] floats,long[] longs,long[] shape){}
    private interface Stage<T>{T run(OrtSession s)throws Exception;}
    private <T>T stage(String name,AtomicBoolean cancelled,Stage<T> run)throws Exception {
        check(cancelled);
        File file=name.equals("bert")?new File(root,"shared/bert.onnx"):new File(model,name.equals("encoder")?"gpt_encoder.onnx":name.equals("step")?"gpt_step.onnx":"sovits.onnx");
        if(name.equals("bert")){
            String key=sharedBertCacheKey(file,accelerated,threads);
            synchronized(SHARED_BERT_LOCK){
                if(sharedBertSession==null||!key.equals(sharedBertKey)){
                    if(sharedBertSession!=null){try{sharedBertSession.close();}catch(Exception ignored){}sharedBertSession=null;}
                    try(OrtSession.SessionOptions options=options("bert",accelerated)){sharedBertSession=env.createSession(file.getPath(),options);sharedBertKey=key;if(accelerated)lastRunBackend="NNAPI+CPU("+threads+"T)";}
                    catch(OrtException e){if(!accelerated)throw e;check(cancelled);lastRunFallback=true;lastRunBackend="CPU("+threads+"T)";try(OrtSession.SessionOptions options=options("bert",false)){sharedBertSession=env.createSession(file.getPath(),options);sharedBertKey=key;}}
                }
                return run.run(sharedBertSession);
            }
        }
        try(OrtSession.SessionOptions options=options(name,accelerated);OrtSession session=env.createSession(file.getPath(),options)){if(accelerated&&"sovits".equals(name))lastRunBackend="NNAPI+CPU("+threads+"T)";return run.run(session);}catch(OrtException e){if(!accelerated||!List.of("bert","sovits").contains(name))throw e;check(cancelled);lastRunFallback=true;lastRunBackend="CPU("+threads+"T)";try(OrtSession.SessionOptions options=options(name,false);OrtSession session=env.createSession(file.getPath(),options)){return run.run(session);}}
    }
    private OrtSession.SessionOptions options(String stage,boolean nnapi)throws OrtException {OrtSession.SessionOptions options=new OrtSession.SessionOptions();options.setIntraOpNumThreads(threads);options.setInterOpNumThreads(1);options.setMemoryPatternOptimization(false);options.setOptimizationLevel(OrtSession.SessionOptions.OptLevel.ALL_OPT);if(nnapi&&List.of("bert","sovits").contains(stage)){try{options.addNnapi(java.util.EnumSet.of(ai.onnxruntime.providers.NNAPIFlags.CPU_DISABLED));}catch(OrtException ignored){}}return options;}
    private static void check(AtomicBoolean c)throws InterruptedException{if(c.get()||Thread.currentThread().isInterrupted())throw new InterruptedException("朗读已停止。");}
    private OnnxTensor tensor(Tensor value)throws OrtException{return value.floats!=null?OnnxTensor.createTensor(env,FloatBuffer.wrap(value.floats),value.shape):OnnxTensor.createTensor(env,LongBuffer.wrap(value.longs),value.shape);}
    private Map<String,Tensor> run(OrtSession session,Map<String,Tensor> in,Set<String> output)throws Exception {Map<String,OnnxTensor> values=new LinkedHashMap<>();try{for(var e:in.entrySet())values.put(e.getKey(),tensor(e.getValue()));try(OrtSession.Result result=session.run(values,output)){Map<String,Tensor> out=new HashMap<>();for(String key:output){OnnxTensor v=(OnnxTensor)result.get(key).orElseThrow(()->new IOException("模型输出缺失："+key));TensorInfo info=v.getInfo();if(info.type==OnnxJavaType.FLOAT){FloatBuffer b=v.getFloatBuffer();float[] f=new float[b.remaining()];b.get(f);out.put(key,new Tensor(f,null,info.getShape()));}else if(info.type==OnnxJavaType.INT64){LongBuffer b=v.getLongBuffer();long[] l=new long[b.remaining()];b.get(l);out.put(key,new Tensor(null,l,info.getShape()));}else throw new IOException("模型输出类型不兼容。");}return out;}}finally{for(OnnxTensor v:values.values())v.close();}}
    private static Tensor f(float[] values,long...shape){return new Tensor(values,null,shape);}private static Tensor l(long[] values,long...shape){return new Tensor(null,values,shape);}
    private Tensor copiedOutput(OrtSession.Result result,String name)throws Exception {OnnxTensor tensor=(OnnxTensor)result.get(name).orElseThrow(()->new IOException("模型输出缺失："+name));TensorInfo info=tensor.getInfo();if(info.type==OnnxJavaType.FLOAT){FloatBuffer buffer=tensor.getFloatBuffer();float[] values=new float[buffer.remaining()];buffer.get(values);return f(values,info.getShape());}LongBuffer buffer=tensor.getLongBuffer();long[] values=new long[buffer.remaining()];buffer.get(values);return l(values,info.getShape());}
    private long[] decode(OrtSession session,Map<String,Tensor> seed,Tensor x,Tensor y,long first,int max,SpokenDialogue.Prosody prosody,AtomicBoolean cancelled)throws Exception {
        // Keep each decoder output alive as the next step's cache. No per-token
        // Java heap copies of K/V, and the encoder's owned snapshots are released.
        try(OnnxTensor xValue=tensor(x);OnnxTensor yValue=tensor(y);OnnxTensor initialK=tensor(seed.remove("k_cache"));OnnxTensor initialV=tensor(seed.remove("v_cache"))){
            seed.clear();OnnxTensor k=initialK,v=initialV;OrtSession.Result previous=null;List<Long> tokens=new ArrayList<>();long current=first;
            try{for(int index=0;index<max;index++){check(cancelled);if(current==1024)break;tokens.add(current);
                try(OnnxTensor sample=tensor(l(new long[]{current},1,1));OnnxTensor idx=tensor(l(new long[]{index},1))){
                    OrtSession.Result next=session.run(Map.of("samples",sample,"k_cache",k,"v_cache",v,"idx",idx,"x_len",xValue,"y_len",yValue),Set.of("topk_values","topk_indices","k_cache_new","v_cache_new"));
                    try{long chosen=sample(Map.of("topk_values",copiedOutput(next,"topk_values"),"topk_indices",copiedOutput(next,"topk_indices")),tokens,tokens.size()>=5,prosody);OnnxTensor nextK=(OnnxTensor)next.get("k_cache_new").orElseThrow(()->new IOException("语义缓存输出缺失")),nextV=(OnnxTensor)next.get("v_cache_new").orElseThrow(()->new IOException("语义缓存输出缺失"));if(previous!=null)previous.close();previous=next;next=null;k=nextK;v=nextV;current=chosen;}finally{if(next!=null)next.close();}
                }
            }if(current!=1024||tokens.size()<5)throw new IOException("本句语音未正常结束，请缩短后重试。");return tokens.stream().mapToLong(z->z).toArray();}finally{if(previous!=null)previous.close();}
        }
    }
    private static long[] longs(JSONArray values)throws Exception{long[] out=new long[values.length()];for(int i=0;i<out.length;i++)out[i]=values.getLong(i);return out;}
    private static float[] floats(File file,int count)throws Exception{if(file.length()!=count*4L||count<1||count>16*1024*1024)throw new IOException("语音浮点特征长度无效。");ByteBuffer b=ByteBuffer.wrap(java.nio.file.Files.readAllBytes(file.toPath())).order(ByteOrder.LITTLE_ENDIAN);float[] out=new float[count];b.asFloatBuffer().get(out);return out;}
    private static long[] readLongs(File file,int count)throws Exception{if(file.length()!=count*8L)throw new IOException("语音整数特征长度无效。");LongBuffer b=ByteBuffer.wrap(java.nio.file.Files.readAllBytes(file.toPath())).order(ByteOrder.LITTLE_ENDIAN).asLongBuffer();long[] out=new long[count];b.get(out);return out;}
    private record Encoding(long[] ids,int[] mapping){}
    private Encoding encode(String text)throws Exception {int[] chars=text.codePoints().toArray(),mapping=new int[chars.length];ArrayList<Long> ids=new ArrayList<>();ids.add(vocabulary.getLong("[CLS]"));int index=0;while(index<chars.length){if(Character.isWhitespace(chars[index])){index++;continue;}int end=index+1;if(ascii(chars[index]))while(end<chars.length&&ascii(chars[end]))end++;String word=new String(chars,index,end-index).toLowerCase(Locale.ROOT);ArrayList<long[]> parts=new ArrayList<>();int start=0;while(start<word.length()){int stop=word.length();long[] found=null;while(stop>start){String token=(start>0?"##":"")+word.substring(start,stop);if(vocabulary.has(token)){found=new long[]{vocabulary.getLong(token),start,stop};break;}stop--;}if(found==null){parts.clear();parts.add(new long[]{vocabulary.getLong("[UNK]"),0,word.length()});break;}parts.add(found);start=(int)found[2];}for(long[] part:parts){int position=ids.size();ids.add(part[0]);for(int offset=(int)part[1];offset<part[2]&&index+offset<end;offset++)mapping[index+offset]=position;}index=end;}ids.add(vocabulary.getLong("[SEP]"));return new Encoding(ids.stream().mapToLong(x->x).toArray(),mapping);}
    private static boolean ascii(int c){return c>=65&&c<=90||c>=97&&c<=122||c>=48&&c<=57;}
    private long sample(Map<String,Tensor> result,List<Long> history,boolean allowEnd,SpokenDialogue.Prosody prosody)throws Exception {
        float[] values=result.get("topk_values").floats;long[] ids=result.get("topk_indices").longs;
        if(values.length!=ids.length||ids.length<1||ids.length>1025)throw new IOException("语义采样维度无效。");
        float rep=Math.max(1.0f,prosody.repetitionPenalty());
        double temp=Math.max(0.05,prosody.temperature());
        int topK=Math.max(1,prosody.topK());
        double topP=Math.max(0.1,Math.min(1.0,prosody.topP()));
        Set<Long> prev=new HashSet<>(history);
        ArrayList<double[]> choices=new ArrayList<>();
        for(int i=0;i<ids.length;i++){
            long id=ids[i];float value=values[i];
            if(id<0||id>1024||id==1024&&!allowEnd||!Float.isFinite(value))continue;
            if(prev.contains(id))value=value<0?value*rep:value/rep;
            choices.add(new double[]{id,value/temp});
        }
        choices.sort((a,b)->Double.compare(b[1],a[1]));
        if(choices.isEmpty())throw new IOException("语义采样没有候选。");
        if(choices.size()>topK)choices.subList(topK,choices.size()).clear();
        double totalRaw=0,max=choices.get(0)[1];
        for(double[] c:choices)totalRaw+=c[1]=Math.exp(c[1]-max);
        int kept=choices.size();
        if(topP<1.0&&totalRaw>0){
            double cum=0;
            for(int i=0;i<choices.size();i++){
                cum+=choices.get(i)[1]/totalRaw;
                if(cum>=topP){kept=i+1;break;}
            }
        }
        double keptSum=0;
        for(int i=0;i<kept;i++)keptSum+=choices.get(i)[1];
        double draw=random.nextDouble()*Math.max(keptSum,Double.MIN_VALUE);
        for(int i=0;i<kept;i++){draw-=choices.get(i)[1];if(draw<=0)return(long)choices.get(i)[0];}
        return(long)choices.get(kept-1)[0];
    }
    private TextPhones textToPhones(String text,AtomicBoolean cancelled)throws Exception {
        check(cancelled);
        byte[] rawG2P;synchronized(G2P_LOCK){ensureG2PInitializedLocked();rawG2P=NativeG2P.process(text.getBytes(StandardCharsets.UTF_8),language.getBytes(StandardCharsets.UTF_8));}
        if(rawG2P==null)throw new IOException("文字前端内存不足或未就绪。");
        JSONObject parsed=new JSONObject(new String(rawG2P,StandardCharsets.UTF_8));
        if(parsed.has("error"))throw new IOException("文字转音素："+parsed.getString("error"));
        long[] phones=longs(parsed.getJSONArray("ids"));
        if(phones.length<1||phones.length>400||Arrays.stream(phones).anyMatch(v->v<0||v>=732))throw new IOException("音素结果无效，请缩短台词。");
        int n=phones.length;float[] targetFeatures=new float[1024*n];
        if(language.equals("zh")){
            Encoding encoded=encode(parsed.getString("text"));
            long[] repeats=longs(parsed.getJSONArray("word2ph"));
            if(encoded.ids.length>512||repeats.length!=encoded.mapping.length||Arrays.stream(repeats).sum()!=n||Arrays.stream(repeats).anyMatch(v->v<0||v>12))throw new IOException("文字与音素无法对齐。");
            long[] ones=new long[encoded.ids.length];Arrays.fill(ones,1);
            Tensor hidden=stage("bert",cancelled,s->run(s,Map.of("input_ids",l(encoded.ids,1,encoded.ids.length),"attention_mask",l(ones,1,ones.length),"token_type_ids",l(new long[ones.length],1,ones.length)),Set.of("hidden_states")).get("hidden_states"));
            if(hidden.floats.length!=ones.length*1024)throw new IOException("文字语义维度不兼容。");
            int position=0;
            for(int c=0;c<repeats.length;c++){
                for(int channel=0;channel<1024;channel++)for(int off=0;off<repeats[c];off++)targetFeatures[channel*n+position+off]=hidden.floats[encoded.mapping[c]*1024+channel];
                position+=repeats[c];
            }
        }
        return new TextPhones(phones,targetFeatures);
    }
    private RefFeature refFeature(String emotion,AtomicBoolean cancelled){
        if(closed.get())return defaultRef;
        String emo=SpokenDialogue.normalizeEmotion(emotion);
        String key=refCacheKey(voiceID,emo);
        RefFeature hit=refFeatureCache.get(key);
        if(hit!=null)return hit;
        RefFeature built=buildRefFeature(emo,cancelled);
        if(!closed.get())refFeatureCache.put(key,built);
        return built;
    }
    private RefFeature buildRefFeature(String emo,AtomicBoolean cancelled){
        if("neutral".equals(emo)||emotionRefStore==null)return defaultRef;
        VoiceEmotionRefStore.ResolvedRef resolved=emotionRefStore.resolve(voiceID,model,emo);
        if(resolved==null)return defaultRef;
        Spectrogram spec;
        try{spec=wavSpectrogram(resolved.wavFile());}catch(Exception ignored){return defaultRef;}
        // Branch A (Full Mode): ref.wav + ref.txt + prompt_semantic.bin all present and aligned.
        if("full".equals(resolved.mode())&&resolved.txtFile()!=null&&resolved.promptFile()!=null){
            try{
                String rawTxt=VoiceEmotionRefStore.readOptionalText(resolved.txtFile());
                long pLen=resolved.promptFile().length();
                if(rawTxt!=null&&VoiceEmotionRefStore.isValidPromptSize(pLen)){
                    long[] pTokens=readLongs(resolved.promptFile(),(int)(pLen/8));
                    TextPhones parsed=textToPhones(rawTxt,cancelled);
                    return new RefFeature(parsed.phones,parsed.features,pTokens,new long[]{1,pTokens.length},spec.data,spec.shape,"full","full:"+resolved.source()+"/"+resolved.resolvedEmotion());
                }
            }catch(Exception ignored){}
        }
        // Branch B (Acoustic-Only Safe Mode): keep gpt_encoder strictly aligned on defaultRef.(phones, bert, prompt)
        // and replace ONLY refer_spec fed to sovits.onnx so phonemes and prompt semantics NEVER misalign.
        return new RefFeature(defaultRef.phones,defaultRef.bert,defaultRef.prompt,defaultRef.promptShape,spec.data,spec.shape,"acoustic","acoustic:"+resolved.source()+"/"+resolved.resolvedEmotion());
    }
    float[] synthesize(String text,float speed,AtomicBoolean cancelled)throws Exception {
        return synthesize(text,speed,"neutral","delicate",cancelled);
    }
    float[] synthesize(String text,float speed,String emotion,String actingIntensity,AtomicBoolean cancelled)throws Exception {
        if(closed.get())throw new InterruptedException("语音引擎已释放。");
        long t0=System.nanoTime();lastRunBackend="CPU("+threads+"T)";lastRunFallback=false;
        check(cancelled);
        SpokenDialogue.Prosody prosody=SpokenDialogue.prosodyFor(emotion,actingIntensity);
        float baseSpeed=Float.isFinite(speed)?speed:1.0f;
        float clampedSpeed=Math.max(0.7f,Math.min(1.3f,baseSpeed*prosody.speedMultiplier()));
        RefFeature refFeat=refFeature(emotion,cancelled);
        TextPhones target=textToPhones(text,cancelled);
        long[] phones=target.phones;float[] targetFeatures=target.features;int n=phones.length;
        long[] ref=refFeat.phones,all=Arrays.copyOf(ref,ref.length+n);System.arraycopy(phones,0,all,ref.length,n);float[] features=new float[1024*all.length];for(int channel=0;channel<1024;channel++){System.arraycopy(refFeat.bert,channel*ref.length,features,channel*all.length,ref.length);System.arraycopy(targetFeatures,channel*n,features,channel*all.length+ref.length,n);}
        Map<String,Tensor> seed=stage("encoder",cancelled,s->run(s,Map.of("phoneme_ids",l(all,1,all.length),"prompts",l(refFeat.prompt,refFeat.promptShape),"bert_feature",f(features,1,1024,all.length)),Set.of("topk_values","topk_indices","k_cache","v_cache","x_len","y_len")));
        Tensor x=seed.get("x_len"),y=seed.get("y_len");if(x.longs.length!=1||y.longs.length!=1||x.longs[0]<0||y.longs[0]<0||x.longs[0]>768||y.longs[0]>768)throw new IOException("语义长度输出无效。");int max=(int)Math.min(375,768-x.longs[0]-y.longs[0]-2);if(max<25)throw new IOException("台词过长，请拆成短句。");long first=sample(seed,List.of(),false,prosody);
        long[] semantic=stage("step",cancelled,s->decode(s,seed,x,y,first,max,prosody,cancelled));
        seed.clear();float[] samples=stage("sovits",cancelled,s->run(s,Map.of("pred_semantic",l(semantic,1,1,semantic.length),"text_seq",l(phones,1,n),"refer_spec",f(refFeat.spectrogram,refFeat.spectrogramShape),"speed",f(new float[]{clampedSpeed},1)),Set.of("audio")).get("audio").floats);check(cancelled);if(samples.length==0||samples.length>32000*20)throw new IOException("生成音频长度无效。");boolean audible=false;for(float v:samples){if(!Float.isFinite(v))throw new IOException("生成音频含无效数值。");audible|=Math.abs(v)>.0001;}if(!audible)throw new IOException("生成音频为空。");
        if(Math.abs(prosody.gainDb())>0.01f){
            float gain=(float)Math.pow(10.0,prosody.gainDb()/20.0);
            for(int i=0;i<samples.length;i++)samples[i]=Math.max(-1f,Math.min(1f,samples[i]*gain));
        }
        CoreDiagnostics.recordTtsSynthesis("hq",voiceID,lastRunBackend,lastRunFallback,(System.nanoTime()-t0)/1_000_000.0,samples.length/32000.0,true,null);
        return samples;
    }
}
