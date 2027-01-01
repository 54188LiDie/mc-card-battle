package com.mccardbattle.app;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.webkit.JavascriptInterface;
import android.webkit.MimeTypeMap;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import com.getcapacitor.Bridge;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * v33.51 游戏内自动更新桥接（注入为 window.UpdateBridge）。
 *  - getAppVersion()：读取当前 APK 的 versionName
 *  - downloadApk(url)：后台线程下载 APK 到 cache/update.apk，通过 JS 回调进度
 *  - installApk()：用 FileProvider + ACTION_VIEW 拉起系统安装器
 * v34.33 增量热更新（资源对比，只下载新增/变更文件）：
 *  - getNativeRev() / getAppliedVersion()：原生层修订号、已生效补丁版本
 *  - fetchText(urls)：主线程外依次尝试候选地址拉取清单文本 → window.__hotFetch(text|null)
 *  - compare(files)：远端清单逐项与本地文件（补丁目录优先，其次安装包内置）比对 sha1
 *                  → window.__hotCompare({need,skip,total}|null)
 *  - download(need, bases, meta)：逐个下载 + sha1 校验 → 写入 filesDir/hotupdate/www，
 *                  全部成功后写 applied.json 才生效；进度 window.__hotProgress(done,total,pct)，结束 window.__hotDone(ok,msg)
 *  - intercept(request)：WebView 资源请求优先返回补丁目录文件（MainActivity 的 WebViewClient 调用）
 *  - reloadApp()：清缓存并重载页面，让补丁生效
 * 全部方法吞掉异常，保证更新失败不影响游戏本体。
 */
public class UpdateBridge {
    private final Context ctx;
    private final String jsProgress = "window.__apkDownloadProgress && window.__apkDownloadProgress(%d)";
    private final String jsDone = "window.__apkDownloadDone && window.__apkDownloadDone(%b, %s)";

    // v1.0 双安装包模式：player=玩家版（强制更新 + 热更新），author=作者工具版（不强制更新 + 禁用热更新覆盖）
    public static final String BUILD_MODE = BuildConfig.BUILD_MODE;

    // 原生层修订号：Java / WebViewClient 任一改动时 +1（与 desktop-app/hot-update.js、mobile-app/hotupdate 保持一致）
    // v1.0.5：3 —— 修复 MainActivity 在 super.load() 前取 bridge 恒为 null 导致拦截器从未生效（旧包需整包升级）
    public static final int NATIVE_REV = 3;
    private static final String HOT_DIR = "hotupdate";
    private static final long MAX_FILE_BYTES = 64L * 1024 * 1024;
    private static final int MAX_TEXT_BYTES = 8 * 1024 * 1024;

    public UpdateBridge(Context ctx) {
        this.ctx = ctx;
    }

    @JavascriptInterface
    public String getBuildMode() {
        return BUILD_MODE;
    }

    @JavascriptInterface
    public String getAppVersion() {
        try {
            PackageInfo pi = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
            return pi.versionName;
        } catch (Throwable t) {
            return "";
        }
    }

    @JavascriptInterface
    public void downloadApk(final String url) {
        new Thread(new Runnable() {
            @Override
            public void run() {
                HttpURLConnection conn = null;
                InputStream in = null;
                FileOutputStream out = null;
                try {
                    if (url == null || !url.startsWith("https://")) {
                        notifyDone(false, "下载地址无效");
                        return;
                    }
                    conn = (HttpURLConnection) new URL(url).openConnection();
                    conn.setConnectTimeout(20000);
                    conn.setReadTimeout(30000);
                    conn.setInstanceFollowRedirects(true);
                    conn.connect();
                    int code = conn.getResponseCode();
                    if (code < 200 || code >= 300) {
                        notifyDone(false, "HTTP " + code);
                        return;
                    }
                    File dir = new File(ctx.getCacheDir(), "update");
                    if (!dir.exists()) dir.mkdirs();
                    File apk = new File(dir, "update.apk");
                    in = new BufferedInputStream(conn.getInputStream());
                    out = new FileOutputStream(apk);
                    byte[] buf = new byte[8192];
                    int n, total = 0;
                    int length = conn.getContentLength();
                    while ((n = in.read(buf)) != -1) {
                        out.write(buf, 0, n);
                        total += n;
                        if (length > 0) {
                            int pct = (int) (total * 100L / length);
                            eval(String.format(jsProgress, pct));
                        }
                    }
                    out.flush();
                    notifyDone(true, apk.getAbsolutePath());
                } catch (Throwable t) {
                    notifyDone(false, String.valueOf(t.getMessage()));
                } finally {
                    try { if (out != null) out.close(); } catch (Throwable ignore) {}
                    try { if (in != null) in.close(); } catch (Throwable ignore) {}
                    try { if (conn != null) conn.disconnect(); } catch (Throwable ignore) {}
                }
            }
        }, "apk-update").start();
    }

    @JavascriptInterface
    public void installApk() {
        try {
            File apk = new File(new File(ctx.getCacheDir(), "update"), "update.apk");
            if (!apk.exists()) {
                Toast.makeText(ctx, "安装包不存在，请重新下载", Toast.LENGTH_SHORT).show();
                return;
            }
            Intent intent = new Intent(Intent.ACTION_VIEW);
            Uri uri;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", apk);
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            } else {
                uri = Uri.fromFile(apk);
            }
            intent.setDataAndType(uri, "application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
        } catch (Throwable t) {
            Toast.makeText(ctx, "安装失败：" + t.getMessage(), Toast.LENGTH_LONG).show();
        }
    }

    // ==================== v34.33 增量热更新 ====================

    @JavascriptInterface
    public int getNativeRev() {
        return NATIVE_REV;
    }

    @JavascriptInterface
    public String getAppliedVersion() {
        try {
            JSONObject a = readApplied();
            // v1.0.5：补丁版本不高于当前 APK 版本时视为过期（装上新 APK 后旧补丁失效）
            return (a == null || !appliedActive(a)) ? "" : a.optString("version", "");
        } catch (Throwable t) {
            return "";
        }
    }

    /** 已生效补丁是否仍高于当前安装包版本（升级 APK 后旧补丁自动失效，避免过期文件遮蔽内置资源） */
    private boolean appliedActive(JSONObject a) {
        if (a == null) return false;
        String hv = a.optString("version", "");
        if (hv == null || hv.isEmpty()) return false;
        return verNum(hv) > verNum(rawAppVersion());
    }

    private String cachedAppVersion = null;

    private String rawAppVersion() {
        // 安装包版本在进程生命周期内不变，缓存一次（shouldInterceptRequest 每个资源请求都会走这里）
        if (cachedAppVersion != null) return cachedAppVersion;
        try {
            PackageInfo pi = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
            cachedAppVersion = pi.versionName == null ? "" : pi.versionName;
        } catch (Throwable t) {
            cachedAppVersion = "";
        }
        return cachedAppVersion;
    }

    /** 版本号转数值（与 JS 端 verNum 同规则：主*10000 + 次*100 + 修订） */
    private static int verNum(String v) {
        if (v == null) return 0;
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("(\\d+(?:\\.\\d+)*)").matcher(v);
        if (!m.find()) return 0;
        String[] parts = m.group(1).split("\\.");
        int major = parts.length > 0 ? parseIntSafe(parts[0]) : 0;
        int minor = parts.length > 1 ? parseIntSafe(parts[1]) : 0;
        int patch = parts.length > 2 ? parseIntSafe(parts[2]) : 0;
        return major * 10000 + minor * 100 + patch;
    }

    private static int parseIntSafe(String s) {
        try {
            return Integer.parseInt(s.trim());
        } catch (Throwable t) {
            return 0;
        }
    }

    /** 清空补丁目录（旧补丁失效后清掉，避免下次热更生效时被过期文件遮蔽） */
    private void purgeHotDir() {
        try {
            deleteRecursively(hotWww());
        } catch (Throwable ignore) {}
    }

    private static void deleteRecursively(File f) {
        if (f == null || !f.exists()) return;
        if (f.isDirectory()) {
            File[] kids = f.listFiles();
            if (kids != null) {
                for (int i = 0; i < kids.length; i++) deleteRecursively(kids[i]);
            }
        }
        try {
            f.delete();
        } catch (Throwable ignore) {}
    }

    private File hotRoot() { return new File(ctx.getFilesDir(), HOT_DIR); }
    private File hotWww() { return new File(hotRoot(), "www"); }
    private File appliedFile() { return new File(hotRoot(), "applied.json"); }

    private JSONObject readApplied() {
        try {
            File f = appliedFile();
            if (!f.isFile()) return null;
            FileInputStream in = new FileInputStream(f);
            try {
                return new JSONObject(readText(in, MAX_TEXT_BYTES));
            } finally {
                in.close();
            }
        } catch (Throwable t) {
            return null;
        }
    }

    /** 清洗相对路径：禁止绝对路径 / 上跳 / 空字节；非法返回 null */
    private static String safeRel(String rel) {
        if (rel == null) return null;
        String r = rel.replace('\\', '/');
        while (r.startsWith("/")) r = r.substring(1);
        if (r.isEmpty() || r.indexOf('\0') >= 0 || r.indexOf("..") >= 0) return null;
        return r;
    }

    private static String sha1Hex(byte[] data) throws Exception {
        byte[] d = MessageDigest.getInstance("SHA-1").digest(data);
        StringBuilder sb = new StringBuilder(40);
        for (byte b : d) sb.append(String.format("%02x", b & 0xff));
        return sb.toString();
    }

    private static String sha1Hex(InputStream in) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-1");
        byte[] buf = new byte[65536];
        int n;
        while ((n = in.read(buf)) != -1) md.update(buf, 0, n);
        byte[] d = md.digest();
        StringBuilder sb = new StringBuilder(40);
        for (byte b : d) sb.append(String.format("%02x", b & 0xff));
        return sb.toString();
    }

    private static String readText(InputStream in, int max) throws IOException {
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n, total = 0;
        while ((n = in.read(buf)) != -1) {
            total += n;
            if (total > max) throw new IOException("内容过大");
            bo.write(buf, 0, n);
        }
        return bo.toString("UTF-8");
    }

    private static byte[] readBytes(InputStream in, long expect, long max) throws IOException {
        ByteArrayOutputStream bo = expect > 0 ? new ByteArrayOutputStream((int) Math.min(expect, Integer.MAX_VALUE)) : new ByteArrayOutputStream();
        byte[] buf = new byte[65536];
        int n;
        long total = 0;
        while ((n = in.read(buf)) != -1) {
            total += n;
            if (total > max) throw new IOException("文件过大");
            bo.write(buf, 0, n);
        }
        return bo.toByteArray();
    }

    private static HttpURLConnection open(String url) throws Exception {
        if (url == null || !url.startsWith("https://")) throw new IOException("下载地址无效");
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
        conn.setConnectTimeout(20000);
        conn.setReadTimeout(30000);
        conn.setInstanceFollowRedirects(true);
        conn.setRequestProperty("User-Agent", "Poxiaozhan-HotUpdate");
        conn.connect();
        int code = conn.getResponseCode();
        if (code < 200 || code >= 300) {
            conn.disconnect();
            throw new IOException("HTTP " + code);
        }
        return conn;
    }

    /** 拉取清单文本：依次尝试候选地址，全部失败回调 null */
    @JavascriptInterface
    public void fetchText(final String urlsJson) {
        new Thread(new Runnable() {
            @Override
            public void run() {
                String text = null;
                try {
                    JSONArray urls = new JSONArray(urlsJson);
                    for (int i = 0; i < urls.length() && text == null; i++) {
                        HttpURLConnection conn = null;
                        try {
                            conn = open(urls.optString(i));
                            InputStream in = new BufferedInputStream(conn.getInputStream());
                            try {
                                text = readText(in, MAX_TEXT_BYTES);
                            } finally {
                                in.close();
                            }
                        } catch (Throwable t) {
                            text = null;
                        } finally {
                            try { if (conn != null) conn.disconnect(); } catch (Throwable ignore) {}
                        }
                    }
                } catch (Throwable t) {
                    text = null;
                }
                eval("window.__hotFetch && window.__hotFetch(" + (text == null ? "null" : JSONObject.quote(text)) + ")");
            }
        }, "hot-fetch").start();
    }

    /** 资源对比：远端清单 [[rel,hash,size],...] 逐项与本地比对，只挑出新增/变更文件 */
    @JavascriptInterface
    public void compare(final String filesJson) {
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    JSONArray files = new JSONArray(filesJson);
                    JSONArray need = new JSONArray();
                    int skip = 0;
                    long total = 0;
                    // v1.0.5：升级 APK 后旧补丁过期 —— 清掉旧补丁目录，全部按安装包内置资源重新比对，
                    // 避免过期补丁文件在下次热更生效时重新遮蔽内置资源
                    boolean overlay = appliedActive(readApplied());
                    if (!overlay) purgeHotDir();
                    for (int i = 0; i < files.length(); i++) {
                        JSONArray f = files.optJSONArray(i);
                        if (f == null) continue;
                        String rel = safeRel(f.optString(0));
                        String hash = f.optString(1).toLowerCase();
                        long size = f.optLong(2);
                        if (rel == null || hash.isEmpty()) continue;
                        boolean same = false;
                        File hot = new File(hotWww(), rel);
                        if (overlay && hot.isFile()) {
                            FileInputStream in = new FileInputStream(hot);
                            try {
                                same = hash.equals(sha1Hex(in));
                            } finally {
                                in.close();
                            }
                        } else {
                            try {
                                InputStream in = ctx.getAssets().open("public/" + rel);
                                try {
                                    same = hash.equals(sha1Hex(in));
                                } finally {
                                    in.close();
                                }
                            } catch (IOException e) {
                                same = false;
                            }
                        }
                        if (same) {
                            skip++;
                        } else {
                            need.put(f);
                            total += Math.max(0, size);
                        }
                    }
                    JSONObject res = new JSONObject();
                    res.put("need", need);
                    res.put("skip", skip);
                    res.put("total", total);
                    eval("window.__hotCompare && window.__hotCompare(" + res.toString() + ")");
                } catch (Throwable t) {
                    eval("window.__hotCompare && window.__hotCompare(null)");
                }
            }
        }, "hot-compare").start();
    }

    private static String encodePath(String rel) {
        StringBuilder sb = new StringBuilder();
        for (String seg : rel.split("/")) {
            if (sb.length() > 0) sb.append('/');
            try {
                sb.append(java.net.URLEncoder.encode(seg, "UTF-8").replace("+", "%20"));
            } catch (Throwable t) {
                sb.append(seg);
            }
        }
        return sb.toString();
    }

    /** 下载补丁文件：逐个下载 + sha1 校验 → 补丁目录；全部成功才写 applied.json */
    @JavascriptInterface
    public void download(final String needJson, final String basesJson, final String metaJson) {
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    JSONArray need = new JSONArray(needJson);
                    JSONArray bases = new JSONArray(basesJson);
                    List<String> baseList = new ArrayList<String>();
                    for (int i = 0; i < bases.length(); i++) {
                        String b = bases.optString(i);
                        if (b.startsWith("https://")) baseList.add(b.endsWith("/") ? b : b + "/");
                    }
                    if (baseList.isEmpty()) throw new IOException("下载地址无效");
                    if (!hotWww().isDirectory() && !hotWww().mkdirs()) throw new IOException("无法创建补丁目录");
                    int total = need.length();
                    for (int i = 0; i < total; i++) {
                        // 兼容 [rel,hash,size] 数组与 {rel,hash,size} 对象两种格式
                        JSONArray fa = need.optJSONArray(i);
                        JSONObject fo = need.optJSONObject(i);
                        String rel = safeRel(fa != null ? fa.optString(0) : (fo != null ? fo.optString("rel") : null));
                        String hash = (fa != null ? fa.optString(1) : (fo != null ? fo.optString("hash") : "")).toLowerCase();
                        long size = fa != null ? fa.optLong(2) : (fo != null ? fo.optLong("size") : 0);
                        if (rel == null || hash.isEmpty()) throw new IOException("非法路径");
                        File target = new File(hotWww(), rel);
                        File parent = target.getParentFile();
                        if (parent != null && !parent.isDirectory() && !parent.mkdirs()) throw new IOException("无法创建目录");
                        byte[] data = null;
                        Exception last = null;
                        for (int b = 0; b < baseList.size() && data == null; b++) {
                            HttpURLConnection conn = null;
                            try {
                                conn = open(baseList.get(b) + encodePath(rel));
                                data = readBytes(conn.getInputStream(), size, MAX_FILE_BYTES);
                            } catch (Exception e) {
                                last = e;
                                data = null;
                            } finally {
                                try { if (conn != null) conn.disconnect(); } catch (Throwable ignore) {}
                            }
                        }
                        if (data == null) throw new IOException(rel + " 下载失败" + (last == null ? "" : "：" + last.getMessage()));
                        if (size > 0 && data.length != size) throw new IOException(rel + " 长度不符");
                        if (!hash.equals(sha1Hex(data))) throw new IOException(rel + " 校验失败");
                        File tmp = new File(target.getPath() + ".part");
                        FileOutputStream out = new FileOutputStream(tmp);
                        try {
                            out.write(data);
                            out.flush();
                        } finally {
                            out.close();
                        }
                        if (target.exists() && !target.delete()) throw new IOException("无法覆盖 " + rel);
                        if (!tmp.renameTo(target)) throw new IOException("无法写入 " + rel);
                        eval("window.__hotProgress && window.__hotProgress(" + (i + 1) + "," + total + "," + ((i + 1) * 100 / total) + ")");
                    }
                    JSONObject meta = new JSONObject(metaJson == null ? "{}" : metaJson);
                    JSONObject record = new JSONObject();
                    record.put("version", meta.optString("version"));
                    record.put("native", meta.optInt("native", NATIVE_REV));
                    record.put("at", System.currentTimeMillis());
                    record.put("deleted", meta.optJSONArray("deleted") == null ? new JSONArray() : meta.optJSONArray("deleted"));
                    File tmp = new File(appliedFile().getPath() + ".part");
                    FileOutputStream out = new FileOutputStream(tmp);
                    try {
                        out.write(record.toString().getBytes("UTF-8"));
                        out.flush();
                    } finally {
                        out.close();
                    }
                    if (appliedFile().exists() && !appliedFile().delete()) throw new IOException("无法写入生效记录");
                    if (!tmp.renameTo(appliedFile())) throw new IOException("无法写入生效记录");
                    eval("window.__hotDone && window.__hotDone(true, '')");
                } catch (Throwable t) {
                    String safe = String.valueOf(t.getMessage()).replace("\\", "\\\\").replace("'", "\\'").replace("\n", " ");
                    eval("window.__hotDone && window.__hotDone(false, '" + safe + "')");
                }
            }
        }, "hot-download").start();
    }

    /** 清缓存并重载页面，让补丁资源生效 */
    @JavascriptInterface
    public void reloadApp() {
        try {
            final Bridge bridge = ((MainActivity) ctx).getBridge();
            if (bridge != null && bridge.getWebView() != null) {
                bridge.getWebView().post(new Runnable() {
                    @Override
                    public void run() {
                        try {
                            bridge.getWebView().clearCache(true);
                            bridge.getWebView().reload();
                        } catch (Throwable ignore) {}
                    }
                });
            }
        } catch (Throwable ignore) {}
    }

    private static String mimeOf(String rel) {
        int dot = rel.lastIndexOf('.');
        String ext = dot >= 0 ? rel.substring(dot + 1).toLowerCase() : "";
        String known = null;
        if (ext.equals("js")) known = "application/javascript";
        else if (ext.equals("json")) known = "application/json";
        else if (ext.equals("html") || ext.equals("htm")) known = "text/html";
        else if (ext.equals("css")) known = "text/css";
        else if (ext.equals("mp4")) known = "video/mp4";
        else if (ext.equals("mp3")) known = "audio/mpeg";
        else if (ext.equals("ogg")) known = "audio/ogg";
        else if (ext.equals("wav")) known = "audio/wav";
        else if (ext.equals("webm")) known = "video/webm";
        else if (ext.equals("woff")) known = "font/woff";
        else if (ext.equals("woff2")) known = "font/woff2";
        else if (ext.equals("svg")) known = "image/svg+xml";
        if (known != null) return known;
        String fromMap = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
        return fromMap == null ? "application/octet-stream" : fromMap;
    }

    private static WebResourceResponse notFound() {
        Map<String, String> h = new HashMap<String, String>();
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", h, new java.io.ByteArrayInputStream(new byte[0]));
    }

    /**
     * WebView 资源请求拦截（由 MainActivity 的 WebViewClient 调用）：
     * 补丁目录有该文件 → 返回新文件（支持 Range，视频可拖动）；补丁标记删除 → 404；否则返回 null 交回内置资源
     */
    public WebResourceResponse intercept(WebResourceRequest request) {
        try {
            // 作者工具版不叠加玩家版热更新补丁，避免覆盖内置作者_generator
            if ("author".equals(BUILD_MODE)) return null;
            String rawPath = request.getUrl().getPath();
            // v1.0.5：入口地址是 https://localhost/（path 为 "/"），映射到 index.html 才能命中补丁版首页
            if (rawPath == null || rawPath.isEmpty() || "/".equals(rawPath)) rawPath = "/index.html";
            String rel = safeRel(rawPath);
            if (rel == null) return null;
            JSONObject a = readApplied();
            // v1.0.5：补丁版本不高于当前安装包版本时视为过期（刚升级 APK），一律走内置资源
            if (a == null || !appliedActive(a)) return null;
            JSONArray deleted = a.optJSONArray("deleted");
            if (deleted != null) {
                for (int i = 0; i < deleted.length(); i++) {
                    if (rel.equals(deleted.optString(i))) return notFound();
                }
            }
            File f = new File(hotWww(), rel);
            if (!f.isFile()) return null;
            String mime = mimeOf(rel);
            Map<String, String> headers = new HashMap<String, String>();
            headers.put("Cache-Control", "no-cache");
            headers.put("Access-Control-Allow-Origin", "*");
            long len = f.length();
            long start = 0, end = len - 1;
            boolean partial = false;
            String range = request.getRequestHeaders().get("Range");
            if (range != null && range.startsWith("bytes=") && len > 0) {
                String spec = range.substring(6).split(",")[0].trim();
                int dash = spec.indexOf('-');
                if (dash >= 0) {
                    String s = spec.substring(0, dash).trim();
                    String e = spec.substring(dash + 1).trim();
                    if (s.isEmpty()) {
                        long tail = Long.parseLong(e);
                        start = Math.max(0, len - tail);
                    } else {
                        start = Long.parseLong(s);
                        if (!e.isEmpty()) end = Math.min(len - 1, Long.parseLong(e));
                    }
                    if (start <= end && start < len) {
                        partial = true;
                    } else {
                        start = 0;
                        end = len - 1;
                    }
                }
            }
            FileInputStream in = new FileInputStream(f);
            if (start > 0) {
                long skipped = 0;
                while (skipped < start) {
                    long s = in.skip(start - skipped);
                    if (s <= 0) break;
                    skipped += s;
                }
            }
            headers.put("Content-Length", String.valueOf(end - start + 1));
            if (partial) headers.put("Content-Range", "bytes " + start + "-" + end + "/" + len);
            headers.put("Accept-Ranges", "bytes");
            return new WebResourceResponse(mime, null, partial ? 206 : 200, partial ? "Partial Content" : "OK", headers, in);
        } catch (Throwable t) {
            return null;
        }
    }

    private void notifyDone(boolean ok, String message) {
        String safe = message == null ? "" : message.replace("\\", "\\\\").replace("'", "\\'").replace("\n", " ");
        eval(String.format(jsDone, ok, "'" + safe + "'"));
    }

    private void eval(String js) {
        try {
            final com.getcapacitor.Bridge bridge = ((MainActivity) ctx).getBridge();
            if (bridge != null && bridge.getWebView() != null) {
                bridge.getWebView().post(new Runnable() {
                    @Override
                    public void run() {
                        bridge.getWebView().evaluateJavascript(js, null);
                    }
                });
            }
        } catch (Throwable ignore) {}
    }
}
