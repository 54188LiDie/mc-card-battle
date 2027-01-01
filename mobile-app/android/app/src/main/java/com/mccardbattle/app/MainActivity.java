package com.mccardbattle.app;

import android.content.pm.ActivityInfo;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;

/**
 * v32.52 手机端自动横屏 / v32.54 横屏沉浸式全屏
 *  - 默认启动：portrait（大厅/菜单竖屏更自然）
 *  - 进入对局：JS 调 AndroidBridge.setBattleLandscape(true) → 立即切横屏
 *              同时进入沉浸式全屏（隐藏状态栏 + 导航栏），地图可用高度最大化
 *  - 离开对局：setBattleLandscape(false) → 恢复竖屏 + 系统栏
 *  - 对局中保持屏幕常亮（FLAG_KEEP_SCREEN_ON），下拉通知栏收起后自动恢复全屏
 * 横屏用 sensorLandscape（允许左右翻转），避免玩家握反方向时画面倒着。
 */
public class MainActivity extends BridgeActivity {

    private boolean battleLandscape = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        try {
            WebView web = getBridge().getWebView();
            if (web != null) {
                web.addJavascriptInterface(new BattleOrientationBridge(), "AndroidBridge");
                // v33.51 游戏内自动更新桥接
                web.addJavascriptInterface(new UpdateBridge(this), "UpdateBridge");
            }
        } catch (Throwable t) {
            // 桥接失败不影响游戏本体（JS 侧另有 screen.orientation.lock 兜底）
        }
    }

    /**
     * v34.33 增量热更新：补丁目录（filesDir/hotupdate/www）里的文件优先于安装包内置资源。
     * v1.0.5 修复：Capacitor 的 Bridge 是在 BridgeActivity.load() 里（即 super.load() 内）才 new 出来的，
     * 之前写在 super.load() 之前调 getBridge() 恒为 null，setWebViewClient 抛 NPE 被 catch 吞掉，
     * 拦截器从未装上 —— 热更文件能下载成功但永远不生效。
     * 现在：先 super.load() 建好 Bridge 与默认 WebViewClient，再换上带补丁拦截的客户端；
     * 由于首屏 index.html 已在 super.load() 内按默认资源开始加载，随后停掉并按同一入口地址重载一次，
     * 保证首页本身也走补丁拦截。
     */
    @Override
    protected void load() {
        super.load();
        try {
            final com.getcapacitor.Bridge bridge = getBridge();
            if (bridge == null || bridge.getWebView() == null) return;
            final UpdateBridge updateBridge = new UpdateBridge(this);
            bridge.setWebViewClient(new com.getcapacitor.BridgeWebViewClient(bridge) {
                @Override
                public android.webkit.WebResourceResponse shouldInterceptRequest(WebView view, android.webkit.WebResourceRequest request) {
                    android.webkit.WebResourceResponse patched = updateBridge.intercept(request);
                    return patched != null ? patched : super.shouldInterceptRequest(view, request);
                }
            });
            final WebView web = bridge.getWebView();
            final String appUrl = bridge.getAppUrl();
            if (appUrl != null && !appUrl.isEmpty()) {
                web.stopLoading();
                web.loadUrl(appUrl);
            }
        } catch (Throwable t) {
            // 接管失败时按安装包内置资源加载
        }
    }

    private void applyOrientation(boolean landscape) {
        battleLandscape = landscape;
        try {
            setRequestedOrientation(landscape
                    ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                    : ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
        } catch (Throwable t) {
            // 某些系统/多窗口模式下会抛异常，忽略即可
        }
        applyImmersive(landscape);
    }

    /**
     * v32.54 沉浸式全屏：对局（横屏）隐藏状态栏与导航栏。
     * targetSdk 34 下 legacy setSystemUiVisibility 仍完全有效；
     * IMMERSIVE_STICKY = 从屏幕边缘滑动呼出系统栏后数秒自动缩回，不打断对局。
     */
    @SuppressWarnings("deprecation")
    private void applyImmersive(boolean on) {
        try {
            View decor = getWindow().getDecorView();
            if (on) {
                decor.setSystemUiVisibility(
                        View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                                | View.SYSTEM_UI_FLAG_FULLSCREEN
                                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
                getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            } else {
                decor.setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
                getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            }
        } catch (Throwable t) {
            // 系统栏控制失败只影响观感，不影响游戏
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        // 下拉通知栏 / 弹窗抢焦点后收回：重新进入沉浸式，保证对局全程全屏
        if (hasFocus && battleLandscape) {
            applyImmersive(true);
        }
    }

    public class BattleOrientationBridge {
        @JavascriptInterface
        public void setBattleLandscape(final boolean on) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    applyOrientation(on);
                }
            });
        }

        @JavascriptInterface
        public boolean isBattleLandscape() {
            return battleLandscape;
        }
    }
}
