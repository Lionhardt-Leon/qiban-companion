package com.qiban.companion;
import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.*;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.*;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import org.json.*;

/** Device-bound AES/GCM. Keys and provider credentials never enter a backup. */
final class SecretVault {
    private final SharedPreferences prefs;private final javax.crypto.SecretKey key;
    SecretVault(Context c)throws Exception {prefs=c.getSharedPreferences("private-vault",0);KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);if(!ks.containsAlias("qiban-secrets")){KeyGenerator g=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");g.init(new KeyGenParameterSpec.Builder("qiban-secrets",KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setRandomizedEncryptionRequired(true).build());g.generateKey();}key=(javax.crypto.SecretKey)ks.getKey("qiban-secrets",null);}
    synchronized void put(String identity,String value)throws Exception {if(value.isEmpty()){prefs.edit().remove(identity).commit();return;}Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,key);String record=Base64.encodeToString(c.getIV(),Base64.NO_WRAP)+":"+Base64.encodeToString(c.doFinal(value.getBytes(StandardCharsets.UTF_8)),Base64.NO_WRAP);if(!prefs.edit().putString(identity,record).commit())throw new java.io.IOException("密钥保存失败。");}
    synchronized String get(String identity)throws Exception {String record=prefs.getString(identity,"");if(record.isEmpty())return "";String[] p=record.split(":",2);Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.DECRYPT_MODE,key,new GCMParameterSpec(128,Base64.decode(p[0],Base64.NO_WRAP)));return new String(c.doFinal(Base64.decode(p[1],Base64.NO_WRAP)),StandardCharsets.UTF_8);}
    private static final String DEFAULT_MANAGED_BASE = "https://qiban.app/v1";
    private static final String SERPER_CANONICAL_BASE = "https://google.serper.dev";
    private static final Set<String> SENSITIVE=Set.of("apikey","api_key","api-key","x-api-key","password","authorization","webdavpassword");
    // Keys used by the shipped Fritia module, followed by older mobile aliases and group pools.
    static final Set<String> SETTING_KEYS = QibanBackupPolicy.PROTECTED_VAULT_KEYS;
    static final Set<String> BACKUP_EXCLUDED_KEYS = Set.of("fritia_qiban_group_pool_v1", "fritia_qiban_group_tts_v1", "fritia_qiban_native_archive");
    static boolean isExcludedFromBackup(String key) { return key != null && BACKUP_EXCLUDED_KEYS.contains(key); }
    static Set<String> protectedKeys() { return SETTING_KEYS; }
    interface Settings { String apply(String key,String value)throws Exception; }
    interface WriteSecret { void put(String identity,String value)throws Exception; }

    String setting(String key,String value)throws Exception {
        return setting(key,value,"",this::put);
    }

    String setting(String key,String value,String defaultBase)throws Exception {
        return setting(key,value,defaultBase,this::put);
    }

    static String setting(String key,String value,WriteSecret write)throws Exception {
        return setting(key,value,"",write);
    }

    static String setting(String key,String value,String defaultBase,WriteSecret write)throws Exception {
        if(value==null||value.isEmpty()||!SETTING_KEYS.contains(key))return value;
        JSONTokener json=new JSONTokener(value);
        Object settings=json.nextValue();
        if(!(settings instanceof JSONObject || settings instanceof JSONArray)||json.nextClean()!=0)
            throw new java.io.IOException("通讯设置格式无效，原配置已保留。");
        return protect(settings,"",defaultBase==null?"":defaultBase,write,false).toString();
    }

    static String resolveDefaultBase(Map<String,String> storage) {
        if(storage==null)return DEFAULT_MANAGED_BASE;
        for(String key:List.of("fritia_settings","fritia-settings")) {
            String raw=storage.get(key);
            if(raw==null||raw.isEmpty())continue;
            try{
                JSONObject obj=new JSONObject(raw);
                JSONArray providers=obj.optJSONArray("chatProviders");
                if(providers!=null&&providers.length()>0) {
                    String defId=obj.optString("defaultChatProviderId","").trim();
                    JSONObject chosen=null;
                    for(int i=0;i<providers.length();i++) {
                        JSONObject p=providers.optJSONObject(i);
                        if(p!=null&&defId.equals(p.optString("id",""))){chosen=p;break;}
                    }
                    if(chosen==null)chosen=providers.optJSONObject(0);
                    if(chosen!=null) {
                        String u=chosen.optString("baseUrl","").trim();
                        if(isValidHttpBase(u))return u;
                    }
                }
                String u=obj.optString("baseUrl","").trim();
                if(isValidHttpBase(u))return u;
            }catch(Exception ignored){}
        }
        return DEFAULT_MANAGED_BASE;
    }

    private static boolean isValidHttpBase(String raw) {
        if(raw==null||raw.trim().isEmpty())return false;
        try{
            java.net.URI endpoint=java.net.URI.create(raw.trim());
            return endpoint.getHost()!=null&&endpoint.getUserInfo()==null&&endpoint.getFragment()==null
                &&("https".equalsIgnoreCase(endpoint.getScheme())||"http".equalsIgnoreCase(endpoint.getScheme()));
        }catch(IllegalArgumentException e){return false;}
    }

    private static String tokenizeSecret(String secret, String base, WriteSecret write) throws Exception {
        if (secret==null||secret.isEmpty()||secret.startsWith("qiban-vault:")) return secret;
        java.net.URI endpoint;
        try { endpoint=java.net.URI.create(base==null?"":base.trim()); }
        catch (IllegalArgumentException error) { throw new java.io.IOException("保存接口凭据需要有效的服务地址。"); }
        if (endpoint.getHost()==null || endpoint.getUserInfo()!=null || endpoint.getFragment()!=null || !("https".equalsIgnoreCase(endpoint.getScheme()) || "http".equalsIgnoreCase(endpoint.getScheme())))
            throw new java.io.IOException("保存接口凭据需要有效的服务地址。");
        if ("qiban-app-managed".equals(secret) && "qiban.app".equalsIgnoreCase(endpoint.getHost())) return secret;
        String reference=RoomEngine.hex(java.security.MessageDigest.getInstance("SHA-256")
                .digest((base.trim()+"\n"+secret).getBytes(StandardCharsets.UTF_8)));
        write.put("ref:"+reference,new JSONObject().put("base",base.trim()).put("value",secret).toString());
        return "qiban-vault:"+reference;
    }

    private static String protectExtraTtsEndpointsText(String raw, WriteSecret write) throws Exception {
        String[] lines=raw.split("\r?\n",-1);
        StringBuilder out=new StringBuilder(raw.length());
        for(int i=0;i<lines.length;i++) {
            if(i>0)out.append('\n');
            String line=lines[i],trimmed=line.trim();
            if(trimmed.isEmpty()||trimmed.startsWith("#")||trimmed.startsWith("//")){out.append(line);continue;}
            String[] parts=trimmed.split("\\s*[|｜]\\s*",-1);
            if(parts.length>=2) {
                String url=parts[0].trim().replaceAll("/+$","");
                String secret=parts[1].trim();
                if(!secret.isEmpty())parts[1]=tokenizeSecret(secret,url,write);
                out.append(String.join(" | ",parts));
            } else if(trimmed.matches(".*(?:sk-|rk-|AIza|Bearer\\s).*")) {
                throw new java.io.IOException("保存接口凭据需要有效的服务地址。");
            } else {
                out.append(line);
            }
        }
        return out.toString();
    }

    private static String protectExtraKeysText(String raw, String defaultBase, WriteSecret write) throws Exception {
        String fallback=isValidHttpBase(defaultBase)?defaultBase.trim():DEFAULT_MANAGED_BASE;
        String[] lines=raw.split("\r?\n",-1);
        StringBuilder out=new StringBuilder(raw.length());
        for(int i=0;i<lines.length;i++) {
            if(i>0)out.append('\n');
            String line=lines[i],trimmed=line.trim();
            if(trimmed.isEmpty()||trimmed.startsWith("#")||trimmed.startsWith("//")){out.append(line);continue;}
            String[] parts=trimmed.split("\\s*[|｜,，]\\s*",-1);
            String rawKey=parts.length>0?parts[0].trim():"";
            if(rawKey.isEmpty()){out.append(line);continue;}
            String rawUrl=parts.length>=2?parts[1].trim().replaceAll("/+$",""):"";
            String lineBase=(rawUrl.toLowerCase(Locale.ROOT).startsWith("http://")||rawUrl.toLowerCase(Locale.ROOT).startsWith("https://"))?rawUrl:fallback;
            parts[0]=tokenizeSecret(rawKey,lineBase,write);
            out.append(String.join(" | ",parts));
        }
        return out.toString();
    }

    static boolean hasPlaintextSecret(String key, String raw) {
        if(raw==null||raw.isEmpty()||key==null||!SETTING_KEYS.contains(key))return false;
        try{
            Object parsed=new JSONTokener(raw).nextValue();
            return scanPlaintext(parsed,false);
        }catch(Exception e){
            return raw.matches("(?s).*\\b(?:sk-[A-Za-z0-9._-]{6,}|rk-[A-Za-z0-9._-]{8,}|AIza[0-9A-Za-z_-]{20,})\\b.*");
        }
    }

    private static boolean scanPlaintext(Object node, boolean headers) {
        if(node instanceof JSONArray arr) {
            for(int i=0;i<arr.length();i++) if(scanPlaintext(arr.opt(i),false)) return true;
            return false;
        }
        if(!(node instanceof JSONObject obj)) return false;
        String base=firstNonEmpty(obj,"","baseUrl","url","serverUrl");
        if (base.isEmpty()) {
            String h = FilesSupport.string(obj, "host").trim();
            String hl = h.toLowerCase(Locale.ROOT);
            if (hl.startsWith("http://") || hl.startsWith("https://")) {
                base = h;
            }
        }
        for(Iterator<String> keys=obj.keys();keys.hasNext();) {
            String k=keys.next(),lk=k.toLowerCase(Locale.ROOT);
            Object item=obj.opt(k);
            if("extrattsendpointstext".equals(lk)&&item instanceof String text) {
                for(String line:text.split("\r?\n")) {
                    String t=line.trim();if(t.isEmpty()||t.startsWith("#")||t.startsWith("//"))continue;
                    String[] p=t.split("\\s*[|｜]\\s*",-1);
                    if(p.length>=2){if(!p[1].trim().isEmpty()&&!p[1].trim().startsWith("qiban-vault:"))return true;}
                    else if(t.matches(".*(?:sk-|rk-|AIza|Bearer\\s).*"))return true;
                }
            } else if("extrakeystext".equals(lk)&&item instanceof String text) {
                for(String line:text.split("\r?\n")) {
                    String t=line.trim();if(t.isEmpty()||t.startsWith("#")||t.startsWith("//"))continue;
                    String[] p=t.split("\\s*[|｜,，]\\s*",-1);
                    if(p.length>=1&&!p[0].trim().isEmpty()&&!p[0].trim().startsWith("qiban-vault:")&&!"qiban-app-managed".equals(p[0].trim()))return true;
                }
            } else if(("serperapikey".equals(lk)||"serper_api_key".equals(lk))&&item instanceof String s) {
                String trimmed=s.trim();
                if(!trimmed.isEmpty()&&!trimmed.startsWith("qiban-vault:"))return true;
            } else if((headers||SENSITIVE.contains(lk))&&item instanceof String s) {
                String trimmed=s.trim();
                if(!trimmed.isEmpty()&&!trimmed.startsWith("qiban-vault:")&&!trimmed.startsWith("Bearer qiban-vault:")) {
                    boolean managed = false;
                    if ("qiban-app-managed".equals(trimmed) && isValidHttpBase(base)) {
                        try {
                            String host = java.net.URI.create(base.trim()).getHost();
                            managed = "qiban.app".equalsIgnoreCase(host);
                        } catch (Exception ignored) {
                        }
                    }
                    if(!managed)return true;
                }
            } else if(item instanceof String s&&(s.trim().startsWith("{")||s.trim().startsWith("["))) {
                try{if(scanPlaintext(new JSONTokener(s).nextValue(),false))return true;}catch(Exception ignored){}
            } else if(scanPlaintext(item,"headers".equals(lk))) return true;
        }
        return false;
    }

    private static Object protect(Object value, String owner, String defaultBase, WriteSecret write, boolean headers) throws Exception {
        if (value instanceof JSONArray) {
            JSONArray input=(JSONArray)value, out=new JSONArray();
            for (int i=0;i<input.length();i++) out.put(protect(input.get(i),owner,defaultBase,write,false));
            return out;
        }
        if (!(value instanceof JSONObject)) return value;
        JSONObject input=(JSONObject)value,out=new JSONObject();
        String base=headers ? owner : firstNonEmpty(input,owner,"baseUrl","url","serverUrl");
        if (!headers && base.equals(owner)) {
            String h = FilesSupport.string(input, "host").trim();
            String hl = h.toLowerCase(Locale.ROOT);
            if (hl.startsWith("http://") || hl.startsWith("https://")) {
                base = h;
            }
        }
        for (Iterator<String> keys=input.keys();keys.hasNext();) {
            String key=keys.next();
            String lower=key.toLowerCase(Locale.ROOT);
            Object item=input.get(key);
            if ("extrattsendpointstext".equals(lower) && item instanceof String) {
                item=protectExtraTtsEndpointsText((String)item,write);
            } else if ("extrakeystext".equals(lower) && item instanceof String) {
                item=protectExtraKeysText((String)item,defaultBase.isEmpty()?base:defaultBase,write);
            } else if (("serperapikey".equals(lower)||"serper_api_key".equals(lower)) && item instanceof String) {
                item=tokenizeSecret((String)item,SERPER_CANONICAL_BASE,write);
            } else if ((headers || SENSITIVE.contains(lower)) && item instanceof String) {
                item=tokenizeSecret((String)item,base,write);
            } else if (item instanceof String && (((String)item).trim().startsWith("{") || ((String)item).trim().startsWith("["))) {
                Object nested;
                try {
                    JSONTokener tok=new JSONTokener((String)item);
                    nested=tok.nextValue();
                    if (!(nested instanceof JSONObject || nested instanceof JSONArray) || tok.nextClean()!=0) throw new JSONException("trailing");
                } catch(JSONException error) {
                    if ("configJson".equals(key)) throw new java.io.IOException("通讯工具配置格式无效。");
                    out.put(key,item);
                    continue;
                }
                item=protect(nested,base,defaultBase,write,false).toString();
            } else {
                item=protect(item,base,defaultBase,write,"headers".equalsIgnoreCase(key));
            }
            out.put(key,item);
        }
        return out;
    }
    private static String firstNonEmpty(JSONObject input,String fallback,String...keys){for(String k:keys){String v=FilesSupport.string(input,k).trim();if(!v.isEmpty())return v;}return fallback;}
    private static boolean uriMatchesBase(String targetRaw,String baseRaw){
        try{
            java.net.URI b=java.net.URI.create(baseRaw.trim()).normalize(),t=java.net.URI.create(targetRaw.trim()).normalize();
            String bs=b.getScheme()==null?"":b.getScheme().toLowerCase(Locale.ROOT),ts=t.getScheme()==null?"":t.getScheme().toLowerCase(Locale.ROOT);
            if(!bs.equals(ts)||(!bs.equals("http")&&!bs.equals("https")))return false;
            if(b.getHost()==null||t.getHost()==null||!b.getHost().equalsIgnoreCase(t.getHost()))return false;
            int bp=b.getPort()==-1?(bs.equals("https")?443:80):b.getPort(),tp=t.getPort()==-1?(ts.equals("https")?443:80):t.getPort();
            if(bp!=tp)return false;
            String bpth=(b.getPath()==null?"":b.getPath()).replaceAll("/+$",""),tpth=(t.getPath()==null?"":t.getPath()).replaceAll("/+$","");
            if(bpth.contains("..")||tpth.contains(".."))return false;
            return bpth.isEmpty()||tpth.equals(bpth)||tpth.startsWith(bpth+"/");
        }catch(IllegalArgumentException e){return false;}
    }
    String resolve(String value,String target)throws Exception {if(!value.startsWith("qiban-vault:"))return value;String raw=get("ref:"+value.substring(12));if(raw.isEmpty())throw new java.io.IOException("该接口密钥不在本设备，请重新填写。");JSONObject record=new JSONObject(raw);String base=record.getString("base");if(!uriMatchesBase(target,base))throw new java.io.IOException("密钥与目标地址不匹配，请重新填写该地址的密钥。");return record.getString("value");}
    String header(String value,String target)throws Exception {if(value.startsWith("Bearer qiban-vault:"))return "Bearer "+resolve(value.substring(7),target);if(value.startsWith("Basic ")){String decoded=new String(Base64.decode(value.substring(6),Base64.DEFAULT),StandardCharsets.UTF_8);int split=decoded.indexOf(':');if(split>=0&&decoded.substring(split+1).startsWith("qiban-vault:"))return "Basic "+Base64.encodeToString((decoded.substring(0,split+1)+resolve(decoded.substring(split+1),target)).getBytes(StandardCharsets.UTF_8),Base64.NO_WRAP);}return resolve(value,target);}
}
