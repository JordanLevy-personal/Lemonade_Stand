package xyz.jordanlevy.marketweek

import android.annotation.SuppressLint
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.WifiOff
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.LocalContentColor
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView

private const val PAGE = "https://jordanlevy.xyz/games/lemonade-stand/play/"

// The original game runs from the website and keeps its own storage. The page
// has no way to reach this app's files or decisions.
@Composable
fun Classic(close: () -> Unit) {
    var leaving by remember { mutableStateOf(false) }
    var loading by remember { mutableStateOf(true) }
    var failed by remember { mutableStateOf(false) }
    BackHandler { leaving = true }
    Column(Modifier.fillMaxSize().background(Cream)) {
        CompositionLocalProvider(LocalContentColor provides Color.White) {
            Row(Modifier.fillMaxWidth().background(DarkPine).padding(horizontal = 12.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                Press("Close") { leaving = true }
                Words("Classic · Online", Modifier.weight(1f), 16, HEAVY, align = TextAlign.Center)
                Box(Modifier.width(64.dp), Alignment.Center) { if (loading) CircularProgressIndicator(Modifier.size(22.dp), Color.White, 3.dp) }
            }
        }
        if (failed) Column(Modifier.fillMaxSize().padding(24.dp), Arrangement.spacedBy(12.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) {
            Glyph(Icons.Rounded.WifiOff, size = 44.dp)
            Words("Couldn’t reach the market", size = 21, weight = HEAVY)
            Words("Classic needs a connection. Your offline run is safe.", align = TextAlign.Center)
            Press("Try again") { loading = true; failed = false }
            Press("Back to Market Week", act = close)
        } else Page(Modifier.weight(1f).fillMaxWidth().underSystem().clipToBounds(), { loading = false }) { failed = true; loading = false }
    }
    if (leaving) Ask("Leave Classic?", "Leave Classic", { leaving = false }, "This disconnects any live room.", "Stay", act = close)
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
private fun Page(modifier: Modifier, ready: () -> Unit, fail: () -> Unit) = AndroidView({ context ->
    WebView(context).apply {
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.mediaPlaybackRequiresUserGesture = false
        settings.allowFileAccess = false
        settings.allowContentAccess = false
        webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView, url: String) = ready()
            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) { if (request.isForMainFrame) fail() }
            override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, response: WebResourceResponse) { if (request.isForMainFrame) fail() }
            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean { fail(); return true }
        }
        loadUrl(PAGE)
    }
}, modifier, onRelease = { it.destroy() })
