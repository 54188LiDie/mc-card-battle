package com.mccardbattle.app;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.webkit.JavascriptInterface;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * v33.51 游戏内自动更新桥接（注入为 window.UpdateBridge）。
 *  - getAppVersion()：读取当前 APK 的 versionName
 *  - downloadApk(url)：后台线程下载 APK 到 cache/update.apk，通过 JS 回调进度
 *  - installApk()：用 FileProvider + ACTION_VIEW 拉起系统安装器
 * 全部方法吞掉异常，保证更新失败不影响游戏本体。
 */
public class UpdateBridge {
    private final Context ctx;
    private final String jsProgress = "window.__apkDownloadProgress && window.__apkDownloadProgress(%d)";
    private final String jsDone = "window.__apkDownloadDone && window.__apkDownloadDone(%b, %s)";

    public UpdateBridge(Context ctx) {
        this.ctx = ctx;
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
