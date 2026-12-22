package com.abideapp.bible;

import android.graphics.Bitmap;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Message;
import android.view.KeyEvent;
import android.webkit.ClientCertRequest;
import android.webkit.HttpAuthHandler;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.SafeBrowsingResponse;
import android.webkit.SslErrorHandler;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.annotation.RequiresApi;
import java.util.Locale;

final class SanctuaryWebViewClient extends WebViewClient {
    private final WebViewClient inner;

    SanctuaryWebViewClient(WebViewClient inner) {
        this.inner = inner;
    }

    static boolean keepSermonInApp(Uri uri) {
        if (uri == null) return false;
        String host = String.valueOf(uri.getHost()).toLowerCase(Locale.US);
        String path = String.valueOf(uri.getPath()).toLowerCase(Locale.US);
        boolean youtube = host.equals("youtube.com")
            || host.endsWith(".youtube.com")
            || host.equals("youtu.be")
            || host.equals("youtube-nocookie.com")
            || host.endsWith(".youtube-nocookie.com");
        if (!youtube) return false;
        if (path.startsWith("/embed") || path.startsWith("/iframe_api") || path.startsWith("/s/player")) {
            return false;
        }
        return path.startsWith("/watch")
            || path.startsWith("/shorts")
            || path.startsWith("/live")
            || host.equals("youtu.be")
            || path.equals("/")
            || path.isEmpty();
    }

    private boolean swallow(WebView view, Uri uri) {
        if (!keepSermonInApp(uri)) return false;
        view.evaluateJavascript(
            "(function(){try{var frame=document.querySelector('.sanctuary-sermons-frame');if(frame&&frame.requestFullscreen){frame.requestFullscreen().catch(function(){});}var iframe=document.querySelector('.sanctuary-sermons-frame iframe');if(iframe&&iframe.requestFullscreen){iframe.requestFullscreen().catch(function(){});}}catch(e){}})()",
            null
        );
        return true;
    }

    @Override
    public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
        if (request != null && swallow(view, request.getUrl())) return true;
        return inner != null && inner.shouldOverrideUrlLoading(view, request);
    }

    @Override
    @SuppressWarnings("deprecation")
    public boolean shouldOverrideUrlLoading(WebView view, String url) {
        if (swallow(view, Uri.parse(url))) return true;
        return inner != null && inner.shouldOverrideUrlLoading(view, url);
    }

    @Override
    public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
        return inner != null ? inner.shouldInterceptRequest(view, request) : super.shouldInterceptRequest(view, request);
    }

    @Override
    @SuppressWarnings("deprecation")
    public WebResourceResponse shouldInterceptRequest(WebView view, String url) {
        return inner != null ? inner.shouldInterceptRequest(view, url) : super.shouldInterceptRequest(view, url);
    }

    @Override
    public void onPageStarted(WebView view, String url, Bitmap favicon) {
        if (inner != null) inner.onPageStarted(view, url, favicon);
        else super.onPageStarted(view, url, favicon);
    }

    @Override
    public void onPageFinished(WebView view, String url) {
        if (inner != null) inner.onPageFinished(view, url);
        else super.onPageFinished(view, url);
    }

    @Override
    public void onLoadResource(WebView view, String url) {
        if (inner != null) inner.onLoadResource(view, url);
        else super.onLoadResource(view, url);
    }

    @Override
    public void onPageCommitVisible(WebView view, String url) {
        if (inner != null) inner.onPageCommitVisible(view, url);
        else super.onPageCommitVisible(view, url);
    }

    @Override
    public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
        if (inner != null) inner.onReceivedError(view, request, error);
        else super.onReceivedError(view, request, error);
    }

    @Override
    public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse errorResponse) {
        if (inner != null) inner.onReceivedHttpError(view, request, errorResponse);
        else super.onReceivedHttpError(view, request, errorResponse);
    }

    @Override
    public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
        if (inner != null) inner.onReceivedSslError(view, handler, error);
        else super.onReceivedSslError(view, handler, error);
    }

    @Override
    public void onReceivedClientCertRequest(WebView view, ClientCertRequest request) {
        if (inner != null) inner.onReceivedClientCertRequest(view, request);
        else super.onReceivedClientCertRequest(view, request);
    }

    @Override
    public void onReceivedHttpAuthRequest(WebView view, HttpAuthHandler handler, String host, String realm) {
        if (inner != null) inner.onReceivedHttpAuthRequest(view, handler, host, realm);
        else super.onReceivedHttpAuthRequest(view, handler, host, realm);
    }

    @Override
    public void onFormResubmission(WebView view, Message dontResend, Message resend) {
        if (inner != null) inner.onFormResubmission(view, dontResend, resend);
        else super.onFormResubmission(view, dontResend, resend);
    }

    @Override
    public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) {
        if (inner != null) inner.doUpdateVisitedHistory(view, url, isReload);
        else super.doUpdateVisitedHistory(view, url, isReload);
    }

    @Override
    public boolean shouldOverrideKeyEvent(WebView view, KeyEvent event) {
        return inner != null ? inner.shouldOverrideKeyEvent(view, event) : super.shouldOverrideKeyEvent(view, event);
    }

    @Override
    public void onUnhandledKeyEvent(WebView view, KeyEvent event) {
        if (inner != null) inner.onUnhandledKeyEvent(view, event);
        else super.onUnhandledKeyEvent(view, event);
    }

    @Override
    public void onScaleChanged(WebView view, float oldScale, float newScale) {
        if (inner != null) inner.onScaleChanged(view, oldScale, newScale);
        else super.onScaleChanged(view, oldScale, newScale);
    }

    @Override
    public void onReceivedLoginRequest(WebView view, String realm, String account, String args) {
        if (inner != null) inner.onReceivedLoginRequest(view, realm, account, args);
        else super.onReceivedLoginRequest(view, realm, account, args);
    }

    @RequiresApi(Build.VERSION_CODES.O)
    @Override
    public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
        return inner != null ? inner.onRenderProcessGone(view, detail) : super.onRenderProcessGone(view, detail);
    }

    @RequiresApi(Build.VERSION_CODES.O_MR1)
    @Override
    public void onSafeBrowsingHit(WebView view, WebResourceRequest request, int threatType, SafeBrowsingResponse callback) {
        if (inner != null) inner.onSafeBrowsingHit(view, request, threatType, callback);
        else super.onSafeBrowsingHit(view, request, threatType, callback);
    }
}
