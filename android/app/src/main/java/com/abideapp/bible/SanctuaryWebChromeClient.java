package com.abideapp.bible;

import android.app.Activity;
import android.graphics.Color;
import android.os.Message;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;
import android.widget.FrameLayout;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebChromeClient;

final class SanctuaryWebChromeClient extends BridgeWebChromeClient {
    private final Activity activity;
    private View customView;
    private CustomViewCallback customViewCallback;
    private int previousVisibility = View.VISIBLE;

    SanctuaryWebChromeClient(Bridge bridge, Activity activity) {
        super(bridge);
        this.activity = activity;
    }

    boolean isShowingCustomView() {
        return customView != null;
    }

    boolean hideCustomViewIfShowing() {
        if (customView == null) return false;
        onHideCustomView();
        return true;
    }

    @Override
    public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, Message resultMsg) {
        WebView.HitTestResult hit = view.getHitTestResult();
        String extra = hit != null ? hit.getExtra() : null;
        if (extra != null && SanctuaryWebViewClient.keepSermonInApp(android.net.Uri.parse(extra))) {
            view.evaluateJavascript(
                "(function(){try{var frame=document.querySelector('.sanctuary-sermons-frame');if(frame&&frame.requestFullscreen){frame.requestFullscreen().catch(function(){});}}catch(e){}})()",
                null
            );
            return false;
        }
        return super.onCreateWindow(view, isDialog, isUserGesture, resultMsg);
    }

    @Override
    public void onShowCustomView(View view, CustomViewCallback callback) {
        if (customView != null) {
            callback.onCustomViewHidden();
            return;
        }
        customView = view;
        customViewCallback = callback;
        customView.setBackgroundColor(Color.BLACK);
        Log.i("AbidingAnchor", "Showing sermon fullscreen view");
        FrameLayout decor = (FrameLayout) activity.getWindow().getDecorView();
        WebView webView = activity.findViewById(com.getcapacitor.android.R.id.webview);
        if (webView != null) {
            previousVisibility = webView.getVisibility();
            webView.setVisibility(View.GONE);
        }
        decor.addView(customView, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        ));
        customView.bringToFront();
        WindowInsetsControllerCompat insets = WindowCompat.getInsetsController(activity.getWindow(), decor);
        insets.hide(WindowInsetsCompat.Type.systemBars());
        insets.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
    }

    @Override
    public void onHideCustomView() {
        if (customView == null) return;
        FrameLayout decor = (FrameLayout) activity.getWindow().getDecorView();
        decor.removeView(customView);
        customView = null;
        if (customViewCallback != null) {
            customViewCallback.onCustomViewHidden();
            customViewCallback = null;
        }
        WebView webView = activity.findViewById(com.getcapacitor.android.R.id.webview);
        if (webView != null) webView.setVisibility(previousVisibility);
        WindowInsetsControllerCompat insets = WindowCompat.getInsetsController(activity.getWindow(), decor);
        insets.show(WindowInsetsCompat.Type.systemBars());
        Log.i("AbidingAnchor", "Hid sermon fullscreen view");
    }
}
