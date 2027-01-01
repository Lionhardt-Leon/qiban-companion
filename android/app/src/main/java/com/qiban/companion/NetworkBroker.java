package com.qiban.companion;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;

final class NetworkBroker {
    interface Events { void send(JSONObject event)throws Exception; }
    interface ConnectionOpener { HttpURLConnection open(URI uri)throws IOException; }
    interface StoreSupplier { ArchiveStore get() throws Exception; }
    private final StoreSupplier storeSupplier;private final SecretVault vault;private final ConnectionOpener opener;
    private final ConcurrentMap<String,HttpURLConnection> connections=new ConcurrentHashMap<>();
    NetworkBroker(ArchiveStore s,SecretVault v){this(()->s,v,u->(HttpURLConnection)u.toURL().openConnection(),true);}
    NetworkBroker(ArchiveStore s,SecretVault v,ConnectionOpener o){this(()->s,v,o,true);}
    static NetworkBroker withStoreSupplier(StoreSupplier s,SecretVault v){return new NetworkBroker(s,v,u->(HttpURLConnection)u.toURL().openConnection(),true);}
    private NetworkBroker(StoreSupplier s,SecretVault v,ConnectionOpener o,boolean internal){storeSupplier=s;vault=v;opener=o;}
    private ArchiveStore store() throws Exception {
        ArchiveStore s = storeSupplier == null ? null : storeSupplier.get();
        if (s == null) {
            throw new IOException("本地资料尚未就绪。");
        }
        return s;
    }
    private static URI parseURI(String raw)throws IOException {try{return URI.create(raw);}catch(IllegalArgumentException e){throw new IOException("网络地址格式无效。");}}
    private static boolean isBlockedHost(String host) {
        if (host == null) return true;
        String h = host.trim().toLowerCase(Locale.ROOT);
        if (h.startsWith("[") && h.endsWith("]")) {
            h = h.substring(1, h.length() - 1);
        }
        int zone = h.indexOf('%');
        if (zone >= 0) h = h.substring(0, zone);
        while (h.endsWith(".")) {
            h = h.substring(0, h.length() - 1);
        }
        if (h.isEmpty() || h.equals("localhost") || h.endsWith(".localhost")
                || h.equals("metadata.google.internal") || h.equals("metadata.goog")
                || h.equals("0.0.0.0") || h.equals("::1") || h.equals("::")
                || h.startsWith("127.") || h.startsWith("169.254.")
                || h.startsWith("fe80:") || h.startsWith("0:")) {
            return true;
        }
        if (h.startsWith("::ffff:") && isBlockedHost(h.substring(7))) {
            return true;
        }
        boolean numericLike = h.matches("^(?:0x[0-9a-f]+|\\d+)(?:\\.(?:0x[0-9a-f]+|\\d+)){0,3}$");
        boolean canonicalIpv4 = h.matches("^([1-9]\\d?|1\\d\\d|2[0-4]\\d|25[0-5]|0)(\\.([1-9]\\d?|1\\d\\d|2[0-4]\\d|25[0-5]|0)){3}$");
        return numericLike && !canonicalIpv4;
    }
    private static Map<String,String> jsonAuthHeaders(String key){Map<String,String> out=new LinkedHashMap<>();out.put("Content-Type","application/json");if(key!=null&&!key.isEmpty())out.put("Authorization","Bearer "+key);return out;}
    static String endpoint(String address,String path)throws Exception {String trimmed=address==null?"":address.trim();String value=trimmed.replaceAll("/+$","");URI u=parseURI(value);if(!"https".equalsIgnoreCase(u.getScheme())||u.getHost()==null||isBlockedHost(u.getHost())||u.getUserInfo()!=null||u.getQuery()!=null||u.getFragment()!=null)throw new IOException("接口请使用有效 HTTPS 地址，密钥单独填写。");String p=u.getPath()==null?"":u.getPath();if(p.isEmpty())return value+"/v1/"+path;if(p.equals("/v1")||p.endsWith("/v1"))return value+"/"+path;return value;}
    String mainURL()throws Exception{return endpoint(store().settings().getString("endpoint"),"chat/completions");}
    JSONObject service(String name)throws Exception{JSONObject all=store().settings().optJSONObject("services");return all==null?null:all.optJSONObject(name);}
    String serviceURL(JSONObject profile)throws Exception {String proto=profile.optString("apiProtocol"),path=switch(proto){case "deepSeekSearch"->"tools/search";case "deepSeekTTS"->"tools/tts";case "openAISpeech"->"audio/speech";case "deepSeekASR"->"tools/asr";case "openAITranscription"->"audio/transcriptions";default->"chat/completions";};return endpoint(profile.optString("endpoint"),path);}
    String key(JSONObject service)throws Exception{return vault.get("service:"+service.optString("apiProtocol")+"|"+serviceURL(service));}
    JSONObject complete(JSONArray messages,JSONObject service)throws Exception {JSONObject settings=store().settings();String url=service==null?mainURL():serviceURL(service),key=service==null?vault.get("main:"+url):key(service);String model=service==null?settings.optString("model"):service.optString("model");if(model.isEmpty())throw new IOException("请先填写模型名称。");JSONObject body=new JSONObject().put("model",model).put("stream",false).put("temperature",settings.optDouble("temperature",.7)).put("messages",messages);return new JSONObject(new String(exchange(url,jsonAuthHeaders(key),body.toString().getBytes(StandardCharsets.UTF_8),"POST",2*1024*1024),StandardCharsets.UTF_8));}
    JSONObject supplement(JSONArray messages,int tokens)throws Exception {JSONObject settings=store().settings();String url=mainURL();JSONObject body=new JSONObject().put("model",settings.getString("model")).put("temperature",.2).put("max_tokens",tokens).put("stream",false).put("messages",messages);return new JSONObject(new String(exchange(url,jsonAuthHeaders(vault.get("main:"+url)),body.toString().getBytes(StandardCharsets.UTF_8),"POST",2*1024*1024,15000),StandardCharsets.UTF_8));}
    static String reply(JSONObject response)throws Exception {JSONArray choices=response.optJSONArray("choices");if(choices==null||choices.length()==0)throw new IOException("接口没有返回回复。");Object content=choices.getJSONObject(0).getJSONObject("message").get("content");if(content instanceof String)return(String)content;if(content instanceof JSONArray){StringBuilder result=new StringBuilder();JSONArray a=(JSONArray)content;for(int i=0;i<a.length();i++)result.append(a.getJSONObject(i).optString("text"));return result.toString();}throw new IOException("回复格式不支持。");}
    JSONArray search(String query)throws Exception {JSONObject p=service("search");if(p==null||!p.optBoolean("enabled"))throw new IOException("请先在独立接口里启用搜索。");String q=query.substring(0,Math.min(128,query.length()));byte[] result=exchange(serviceURL(p),jsonAuthHeaders(key(p)),new JSONObject().put("query",q).toString().getBytes(StandardCharsets.UTF_8),"POST",512*1024);JSONObject object=new JSONObject(new String(result,StandardCharsets.UTF_8));JSONArray rows=object.optJSONArray("results");if(rows==null&&object.optJSONObject("data")!=null)rows=object.getJSONObject("data").optJSONArray("results");if(rows==null)throw new IOException("搜索接口返回格式无效。");JSONArray out=new JSONArray();for(int i=0;i<Math.min(rows.length(),5);i++){JSONObject r=rows.getJSONObject(i);String address=r.optString("url");URI u;try{u=URI.create(address);}catch(IllegalArgumentException ignored){continue;}String scheme=u.getScheme();if(!("http".equalsIgnoreCase(scheme)||"https".equalsIgnoreCase(scheme))||u.getHost()==null||u.getUserInfo()!=null)continue;out.put(new JSONObject().put("title",r.optString("title")).put("url",address).put("summary",r.optString("summary",r.optString("snippet"))));}return out;}
    byte[] speech(JSONObject p,String text,float speed)throws Exception {return speech(p,text,speed,"");}
    byte[] speech(JSONObject p,String text,float speed,String voiceOverride)throws Exception {boolean deep=p.optString("apiProtocol").equals("deepSeekTTS");String voice=(voiceOverride!=null&&!voiceOverride.trim().isEmpty()&&!"auto".equals(voiceOverride.trim()))?voiceOverride.trim():p.optString("voice");JSONObject body=deep?new JSONObject().put("text",text).put("voice_id",voice).put("format","wav").put("filter_markdown",true):new JSONObject().put("model",p.optString("model")).put("input",text).put("voice",voice).put("response_format","wav").put("speed",Math.max(0.7f,Math.min(1.3f,speed)));return exchange(serviceURL(p),jsonAuthHeaders(key(p)),body.toString().getBytes(StandardCharsets.UTF_8),"POST",12*1024*1024);}
    private HttpURLConnection connection(String address,String method,Map<String,String> headers)throws Exception {URI u=parseURI(address);String scheme=u.getScheme();if(!("http".equalsIgnoreCase(scheme)||"https".equalsIgnoreCase(scheme))||u.getHost()==null||isBlockedHost(u.getHost())||u.getUserInfo()!=null||u.getFragment()!=null||address.length()>4096)throw new IOException("网络地址无效。");HttpURLConnection c=opener.open(u);c.setConnectTimeout(15000);c.setReadTimeout(120000);c.setUseCaches(false);c.setInstanceFollowRedirects(false);c.setRequestMethod(method);for(var e:headers.entrySet()){String k=e.getKey(),lk=k.toLowerCase(Locale.ROOT);if(List.of("host","connection","content-length","accept-encoding","cookie","origin","referer","x-qiban-api-key").contains(lk))continue;String v=vault.header(e.getValue(),address);if(k.contains("\r")||k.contains("\n")||v.contains("\r")||v.contains("\n"))throw new IOException("请求头无效。");c.setRequestProperty(k,v);}return c;}
    byte[] exchange(String address,Map<String,String> headers,byte[] body,String method,int max)throws Exception {return exchange(address,headers,body,method,max,120000);}
    byte[] exchange(String address,Map<String,String> headers,byte[] body,String method,int max,int timeout)throws Exception {
        HttpURLConnection c=connection(address,method,headers);c.setReadTimeout(timeout);if(connections.size()>=12)throw new IOException("当前网络任务过多。");
        String ticket="native-"+UUID.randomUUID();connections.put(ticket,c);
        boolean keepAlive=false;
        try{
            write(c,body);int status=c.getResponseCode();if(status>=300&&status<400)throw new IOException("接口发生重定向，请填写最终地址。");
            InputStream input=status<400?c.getInputStream():c.getErrorStream();if(input==null)throw new IOException("接口没有返回数据。");
            byte[] data;
            try(input){data=FilesSupportBytes.read(input,max+1);}
            if(data.length>max)throw new IOException("接口响应超过大小上限。");
            // Stream completely drained and closed: keep underlying OkHttp HTTP/2 Keep-Alive connection pooled.
            keepAlive=!Thread.currentThread().isInterrupted()&&connections.get(ticket)==c;
            if(status>=400){String detail=new String(data,StandardCharsets.UTF_8).replaceAll("(?i)(Bearer\\s+|Basic\\s+|sk-|rk-|AIza|qiban-vault:)[A-Za-z0-9._~+/=-]+","$1***");throw new IOException("接口返回 HTTP "+status+"："+detail.substring(0,Math.min(200,detail.length())));}
            return data;
        }finally{connections.remove(ticket,c);if(!keepAlive)c.disconnect();}
    }
    private static void write(HttpURLConnection c,byte[] body)throws Exception {if(body!=null&&body.length>0){if(body.length>32*1024*1024)throw new IOException("单次上传超过32MB。");c.setDoOutput(true);c.setFixedLengthStreamingMode(body.length);try(OutputStream out=c.getOutputStream()){out.write(body);}}}
    static JSONObject resolveManagedPayload(JSONObject data,String fallbackModel,double fallbackTemperature)throws JSONException {
        String reqModel=data.optString("model","").trim();
        if(reqModel.isEmpty()||"qiban-chat".equals(reqModel)||"qiban-vision".equals(reqModel))data.put("model",fallbackModel);
        else data.put("model",reqModel);
        if(!data.has("temperature")||data.isNull("temperature"))data.put("temperature",fallbackTemperature);
        return data;
    }
    void fetch(JSONObject input,Events events)throws Exception {
        String id=input.getString("id"),url=input.getString("url"),method=input.optString("method","GET");Map<String,String> headers=new HashMap<>();JSONObject h=input.optJSONObject("headers");if(h!=null){Iterator<String> keys=h.keys();while(keys.hasNext()){String k=keys.next();headers.put(k,h.getString(k));}}String rawBody=input.optString("body","");if(rawBody.length()>44*1024*1024)throw new IOException("单次上传超过32MB。");byte[] body=rawBody.isEmpty()?new byte[0]:Base64.getMimeDecoder().decode(rawBody);URI uri=parseURI(url);
        if("https".equalsIgnoreCase(uri.getScheme())&&"qiban.app".equalsIgnoreCase(uri.getHost())){
            String reqPath=uri.getPath()==null?"":uri.getPath();
            if(reqPath.endsWith("/tools/search")){byte[] data=new JSONObject().put("results",search(new JSONObject(new String(body,StandardCharsets.UTF_8)).optString("query"))).toString().getBytes(StandardCharsets.UTF_8);events.send(new JSONObject().put("type","fetchHeaders").put("id",id).put("status",200).put("headers",new JSONObject().put("content-type","application/json")));events.send(new JSONObject().put("type","fetchChunk").put("id",id).put("data",Base64.getEncoder().encodeToString(data)));events.send(new JSONObject().put("type","fetchEnd").put("id",id));return;}
            if(!reqPath.endsWith("/chat/completions"))throw new IOException("此功能请配置对应的远程接口。");JSONObject p=reqPath.startsWith("/vision/")?service("vision"):null;if(p!=null&&!p.optBoolean("enabled"))p=null;JSONObject st=store().settings();String managedTargetUrl=url;url=p==null?mainURL():serviceURL(p);JSONObject data=resolveManagedPayload(new JSONObject(new String(body,StandardCharsets.UTF_8)),p==null?st.optString("model"):p.optString("model"),st.optDouble("temperature",0.7));body=data.toString().getBytes(StandardCharsets.UTF_8);String overrideKey="";for(var it=headers.entrySet().iterator();it.hasNext();){var e=it.next();String lk=e.getKey().toLowerCase(Locale.ROOT);if("x-qiban-api-key".equals(lk)){overrideKey=e.getValue()==null?"":e.getValue().trim();it.remove();}else if(List.of("authorization","api-key").contains(lk))it.remove();}            if (!overrideKey.isEmpty() && overrideKey.startsWith("qiban-vault:")) {
                URI tUri = parseURI(url);
                boolean targetManaged = "qiban.app".equalsIgnoreCase(tUri.getHost())
                        && "https".equalsIgnoreCase(tUri.getScheme());
                overrideKey = targetManaged ? vault.resolve(overrideKey, managedTargetUrl) : "";
            }String authKey=(p==null&&!overrideKey.isEmpty())?overrideKey:(p==null?vault.get("main:"+url):key(p));if(!authKey.isEmpty())headers.put("Authorization","Bearer "+authKey);
        }
        if(connections.size()>=16)throw new IOException("当前网络任务过多。");HttpURLConnection c=connection(url,method,headers);if(connections.putIfAbsent(id,c)!=null){c.disconnect();throw new IOException("请求标识冲突。");}
        boolean keepAlive=false;
        try{
            write(c,body);int status=c.getResponseCode();if(status>=300&&status<400)throw new IOException("接口发生重定向，请填写最终地址。");
            JSONObject responseHeaders=new JSONObject();for(var e:c.getHeaderFields().entrySet()){if(e.getKey()==null)continue;String k=e.getKey().toLowerCase(Locale.ROOT);if(!List.of("set-cookie","connection","content-length","content-encoding").contains(k))responseHeaders.put(k,String.join(",",e.getValue()));}
            boolean sse=responseHeaders.optString("content-type").contains("text/event-stream");
            events.send(new JSONObject().put("type","fetchHeaders").put("id",id).put("status",status).put("headers",responseHeaders));
            InputStream stream=status<400?c.getInputStream():c.getErrorStream();
            boolean hasRealStream=stream!=null;
            if(stream==null)stream=new ByteArrayInputStream(new byte[0]);
            int total=0,max=sse?64*1024*1024:32*1024*1024;
            try(InputStream in=new BufferedInputStream(stream,16384)){
                ByteArrayOutputStream chunk=new ByteArrayOutputStream(sse?8192:65536);byte[] buf=new byte[8192];int n;long lastFlush=System.nanoTime();
                while((n=in.read(buf))!=-1){
                    if(Thread.currentThread().isInterrupted()||connections.get(id)!=c)throw new InterruptedException();
                    total+=n;if(total>max)throw new IOException("接口响应达到大小上限。");
                    chunk.write(buf,0,n);long now=System.nanoTime();
                    boolean shouldFlush=chunk.size()>=65536||(sse&&(chunk.size()>=4096||now-lastFlush>=35_000_000L));
                    if(shouldFlush){events.send(new JSONObject().put("type","fetchChunk").put("id",id).put("data",Base64.getEncoder().encodeToString(chunk.toByteArray())));chunk.reset();lastFlush=now;}
                }
                if(chunk.size()>0)events.send(new JSONObject().put("type","fetchChunk").put("id",id).put("data",Base64.getEncoder().encodeToString(chunk.toByteArray())));
            }
            // Stream reached EOF and closed cleanly without abort, exception, or oversize break: preserve Keep-Alive pool.
            keepAlive=!Thread.currentThread().isInterrupted()&&connections.get(id)==c&&(hasRealStream||status==204||status==205||status==304||"HEAD".equalsIgnoreCase(method));
            events.send(new JSONObject().put("type","fetchEnd").put("id",id));
        }finally{connections.remove(id,c);if(!keepAlive)c.disconnect();}
    }
    void abort(String id){HttpURLConnection c=connections.remove(id);if(c!=null)c.disconnect();}
    void cancelAll(){for(String id:connections.keySet())abort(id);}
}
