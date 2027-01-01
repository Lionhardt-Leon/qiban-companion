package com.qiban.companion;
import android.content.Context;
import android.webkit.WebResourceResponse;
import org.json.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.net.URLConnection;
import java.util.*;
import java.util.zip.*;

final class LocalOrigin {
    private static final long MAX_DECODED_BYTES = 1536L * 1024 * 1024;
    final Context context;
    final PackLibrary packs;
    private final File modelsDir;
    private final Object zipLock = new Object();
    private String cachedPath = "";
    private long cachedMtime = -1, cachedSize = -1;
    private ZipFile cachedZip;

    LocalOrigin(Context c, PackLibrary p) {
        context = c;
        packs = p;
        modelsDir = p.models;
    }

    LocalOrigin(File modelsDir) {
        context = null;
        packs = null;
        this.modelsDir = modelsDir;
    }

    boolean hasCachedArchive() {
        synchronized (zipLock) {
            return cachedZip != null;
        }
    }

    String cachedArchiveName() {
        synchronized (zipLock) {
            return cachedZip != null ? new File(cachedPath).getName() : "";
        }
    }

    void clearCache() {
        synchronized (zipLock) {
            if (cachedZip != null) {
                try {
                    cachedZip.close();
                } catch (Exception ignored) {
                }
                cachedZip = null;
            }
            cachedPath = "";
            cachedMtime = -1;
            cachedSize = -1;
        }
    }

    private static boolean validSnowbreakName(String name) {
        if (name == null || !name.endsWith(".snowbreak")) {
            return false;
        }
        String base = name.substring(0, name.length() - 10);
        return PackLibrary.SUPPORTED_CHARACTERS.contains(base) || base.matches("staged-[a-f0-9-]+");
    }

    private ZipFile openArchive(String name) throws Exception {
        if (!validSnowbreakName(name)) {
            throw new IOException("模型路径无效");
        }
        File file = FilesSupport.child(modelsDir, name);
        if (!file.isFile()) {
            throw new FileNotFoundException(name);
        }
        long size = file.length();
        long mtime = file.lastModified();
        if (size < 22 || size > PackLibrary.MAX_SNOWBREAK_BYTES) {
            throw new IOException("角色包超过大小上限");
        }
        synchronized (zipLock) {
            if (cachedZip != null && cachedPath.equals(file.getPath()) && cachedSize == size && cachedMtime == mtime) {
                return cachedZip;
            }
            if (cachedZip != null) {
                try {
                    cachedZip.close();
                } catch (Exception ignored) {
                }
                cachedZip = null;
            }
            cachedZip = new ZipFile(file);
            cachedPath = file.getPath();
            cachedSize = size;
            cachedMtime = mtime;
            return cachedZip;
        }
    }

    byte[] readPackageIndexBytes(String name) throws Exception {
        synchronized (zipLock) {
            ZipFile zip = openArchive(name);
            JSONArray names = new JSONArray();
            long total = 0;
            Enumeration<? extends ZipEntry> rows = zip.entries();
            while (rows.hasMoreElements()) {
                ZipEntry e = rows.nextElement();
                if (e.isDirectory()) {
                    continue;
                }
                String en = e.getName();
                if (!en.equals("manifest.json") && !en.matches("assets/[a-f0-9]{64}")) {
                    throw new IOException("包内路径非法");
                }
                long sz = e.getSize();
                if (sz < 0) {
                    throw new IOException("包内文件长度无效");
                }
                names.put(en);
                total += sz;
                if (total > MAX_DECODED_BYTES) {
                    throw new IOException("解压总大小超限");
                }
            }
            ZipEntry me = zip.getEntry("manifest.json");
            if (me == null) {
                throw new FileNotFoundException("manifest.json");
            }
            byte[] mBytes;
            try (InputStream in = zip.getInputStream(me)) {
                mBytes = FilesSupportBytes.read(in, 8 * 1024 * 1024);
            }
            JSONObject manifest = new JSONObject(new String(mBytes, StandardCharsets.UTF_8));
            JSONObject out = new JSONObject().put("names", names).put("total", total).put("manifest", manifest);
            return out.toString().getBytes(StandardCharsets.UTF_8);
        }
    }

    byte[] readPackageEntryBytes(String name, String assetId) throws Exception {
        if (assetId == null || !assetId.matches("[a-f0-9]{64}")) {
            throw new IllegalArgumentException("资产标识无效");
        }
        long t0 = System.nanoTime();
        byte[] data;
        synchronized (zipLock) {
            ZipFile zip = openArchive(name);
            ZipEntry entry = zip.getEntry("assets/" + assetId);
            if (entry == null) {
                return null;
            }
            long maxLen = 128L * 1024 * 1024;
            long declared = entry.getSize();
            if (declared > maxLen) {
                throw new IOException("单个资产超过上限");
            }
            int readCap = declared >= 0 ? (int) Math.min(maxLen + 1, declared + 1) : (int) (maxLen + 1);
            try (InputStream in = zip.getInputStream(entry)) {
                data = FilesSupportBytes.read(in, readCap);
            }
            if (data.length > maxLen || (declared >= 0 && data.length != declared)) {
                throw new IOException("单个资产长度校验失败");
            }
        }
        CoreDiagnostics.recordTiming("schemeZipInflateMaxMs", (System.nanoTime() - t0) / 1_000_000.0);
        return data;
    }

    private WebResourceResponse streamIndex(String name) throws Exception {
        byte[] payload = readPackageIndexBytes(name);
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-store");
        headers.put("X-Content-Type-Options", "nosniff");
        headers.put("Referrer-Policy", "no-referrer");
        return new WebResourceResponse("application/json", "utf-8", 200, "OK", headers, new ByteArrayInputStream(payload));
    }

    private WebResourceResponse streamEntry(String name, String assetId) throws Exception {
        if (!assetId.matches("[a-f0-9]{64}")) {
            return error(403, "资产标识无效");
        }
        byte[] data = readPackageEntryBytes(name, assetId);
        if (data == null) {
            return error(404, "资产不存在");
        }
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-store");
        headers.put("X-Content-Type-Options", "nosniff");
        headers.put("Referrer-Policy", "no-referrer");
        return new WebResourceResponse("application/octet-stream", null, 200, "OK", headers, new ByteArrayInputStream(data));
    }

    WebResourceResponse open(String surface,String raw)throws Exception {
        String path=raw.startsWith("/")?raw.substring(1):raw;if(path.isEmpty())path="index.html";if(!FilesSupport.safe(path))return error(403,"路径无效");
        if ("favicon.ico".equals(path)) {
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "public, max-age=86400");
            return new WebResourceResponse(
                    "image/x-icon", null, 204, "No Content", headers, new ByteArrayInputStream(new byte[0])
            );
        }
        if(path.startsWith("pkg-index/")){if(!surface.equals("home"))return error(403,"无权访问");return streamIndex(path.substring(10));}
        if(path.startsWith("pkg-entry/")){
            if(!surface.equals("home"))return error(403,"无权访问");
            String rest=path.substring(10);int slash=rest.indexOf('/');
            if(slash<=0||slash>=rest.length()-1)return error(403,"资产路径无效");
            return streamEntry(rest.substring(0,slash),rest.substring(slash+1));
        }
        InputStream input;String filename=path;
        if(path.equals("android-bridge.js"))input=context.getAssets().open("mobile/android-bridge.js");
        else if(path.startsWith("presentation-data/")){if(!surface.equals("home")&&!surface.equals("chat"))return error(403,"无权访问");File f=FilesSupport.child(new PortraitLibrary(packs.root).root,path.substring(18));if(!PortraitLibrary.dataPath(path.substring(18)))return error(403,"2D 路径无效");input=new FileInputStream(f);}
        else if(path.startsWith("presentation/")){if(!surface.equals("home")&&!surface.equals("chat"))return error(403,"无权访问");input=context.getAssets().open("stage2d/"+path.substring(13));}
        else if(surface.equals("chat")){input=context.getAssets().open("chat-shell/"+path);}
        else if(surface.equals("game")){if(path.startsWith("tycoon/art/")){String rel=path.substring(11);if(!rel.matches("[A-Za-z0-9_-]+/(?:images/.+\\.(?:png|jpe?g|webp)|audio/.+\\.m4a)"))return error(403,"立绘路径无效");File f=FilesSupport.child(packs.art,rel);input=new FileInputStream(f);}else input=context.getAssets().open(path.startsWith("tycoon/")?path:"tycoon/"+path);}
        else if(path.startsWith("package/")){if(!surface.equals("home"))return error(403,"无权访问");String name=path.substring(8);if(!name.equals("generic.json")&&!name.matches("staged-[a-f0-9-]+\\.json")&&!validSnowbreakName(name))return error(403,"模型路径无效");input=new FileInputStream(FilesSupport.child(packs.models,name));}
        else if(path.startsWith("stage/")){if(!surface.equals("home"))return error(403,"无权访问");input=context.getAssets().open(path.substring(6));}
        else input=context.getAssets().open("mobile/"+path);
        String mime=filename.endsWith(".mjs")||filename.endsWith(".js")?"application/javascript":filename.endsWith(".html")?"text/html":filename.endsWith(".css")?"text/css":filename.endsWith(".json")?"application/json":filename.endsWith(".svg")?"image/svg+xml":filename.endsWith(".m4a")?"audio/mp4":filename.endsWith(".snowbreak")?"application/octet-stream":URLConnection.guessContentTypeFromName(filename);if(mime==null)mime="application/octet-stream";
        if(mime.equals("text/html")){try(InputStream htmlInput=input){String html=new String(FilesSupportBytes.read(htmlInput,3*1024*1024),StandardCharsets.UTF_8);String stageStyle=surface.equals("home")&&path.startsWith("stage/")?"<style>:root{color-scheme:dark}</style>":"";html=html.replace("<head>","<head>"+stageStyle+"<script src=\"/android-bridge.js\"></script>");html=html.replace("companion-snowbreak:","https:");input=new ByteArrayInputStream(html.getBytes(StandardCharsets.UTF_8));}}
        String csp=surface.equals("chat")?"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' data: blob: https:; connect-src 'self' data: blob:; worker-src 'self' blob:; object-src 'none'; frame-src 'none'; base-uri 'self'":"default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' data: blob:; connect-src 'self' data: blob:; worker-src 'self' blob:; object-src 'none'; frame-src 'self'; base-uri 'self'";
        Map<String,String> headers=new HashMap<>();headers.put("Cache-Control","no-store");headers.put("X-Content-Type-Options","nosniff");headers.put("Referrer-Policy","no-referrer");headers.put("Content-Security-Policy",csp);
        String encoding=(mime.startsWith("text/")||mime.equals("application/javascript")||mime.equals("application/json")||mime.equals("image/svg+xml"))?"utf-8":null;
        return new WebResourceResponse(mime,encoding,200,"OK",headers,input);
    }
    static WebResourceResponse error(int code,String message){return new WebResourceResponse("text/plain","utf-8",code,"Unavailable",Map.of("Cache-Control","no-store"),new ByteArrayInputStream(message.getBytes(StandardCharsets.UTF_8)));}
}
final class FilesSupportBytes {
    static byte[] read(InputStream in,int max)throws IOException {ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] b=new byte[Math.min(65536,max)];int n;while(out.size()<max&&(n=in.read(b,0,Math.min(b.length,max-out.size())))!=-1)out.write(b,0,n);return out.toByteArray();}
}
