package com.abideapp.bible;

import android.graphics.Color;
import android.os.Bundle;
import android.webkit.CookieManager;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.core.view.WindowCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private SanctuaryWebChromeClient chromeClient;
    private SanctuaryWebViewClient viewClient;
    /** Same bands as the web clock: day 06:00–18:00, evening 18:00–20:00, otherwise night. */
    private static int sanctuaryBootColor() {
        int hour = java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY);
        if (hour >= 6 && hour < 18) return Color.parseColor("#f6efe3");
        if (hour >= 18 && hour < 20) return Color.parseColor("#3a3028");
        return Color.parseColor("#17131c");
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Allow content to draw behind status bar and navigation bar (edge-to-edge).
        // Do NOT call EdgeToEdge.enable() — it applies root-view inset padding that
        // pushes the Capacitor WebView down, causing a white gap on Android 15.
        int boot = sanctuaryBootColor();
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(boot);
        getWindow().setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(boot));
        super.onCreate(savedInstanceState);
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                handleAndroidBack();
            }
        });
    }

    private void handleAndroidBack() {
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView == null) {
            finish();
            return;
        }
        if (chromeClient != null && chromeClient.hideCustomViewIfShowing()) {
            return;
        }
        webView.evaluateJavascript(
            "(function(){try{return window.__abidingAnchorHandleBack?window.__abidingAnchorHandleBack():'exit'}catch(e){return 'exit'}})()",
            value -> {
                String result = value == null ? "exit" : value.replace("\"", "");
                if (!"handled".equals(result)) {
                    finish();
                }
            }
        );
    }

    @Override
    public void onStart() {
        super.onStart();
        // YouTube's embedded player needs cookies and DOM storage inside the
        // WebView. Third-party cookies stay off by default and the player then
        // fails. This does not change sermon access or hide YouTube's controls.
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView == null) return;
        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(webView, true);
        webView.getSettings().setDomStorageEnabled(true);
        webView.getSettings().setMediaPlaybackRequiresUserGesture(true);
        if (getApplicationInfo() != null && (getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            webView.getSettings().setMixedContentMode(android.webkit.WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        }
        webView.setBackgroundColor(sanctuaryBootColor());
        webView.getSettings().setSupportMultipleWindows(true);
        webView.getSettings().setJavaScriptCanOpenWindowsAutomatically(true);
        installSermonFullscreen(webView);
    }

    @Override
    public void onResume() {
        super.onResume();
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) installSermonFullscreen(webView);
    }

    private void installSermonFullscreen(WebView webView) {
        if (getBridge() == null) return;
        if (chromeClient == null) chromeClient = new SanctuaryWebChromeClient(getBridge(), this);
        if (android.os.Build.VERSION.SDK_INT < 26 || webView.getWebChromeClient() != chromeClient) {
            webView.setWebChromeClient(chromeClient);
        }
        if (viewClient == null) {
            viewClient = new SanctuaryWebViewClient(getBridge().getWebViewClient());
        }
        if (android.os.Build.VERSION.SDK_INT < 26 || webView.getWebViewClient() != viewClient) {
            webView.setWebViewClient(viewClient);
        }
    }
}
