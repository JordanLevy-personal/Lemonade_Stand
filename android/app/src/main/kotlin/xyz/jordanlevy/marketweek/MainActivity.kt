package xyz.jordanlevy.marketweek

import android.app.Application
import android.content.Context
import android.os.Bundle
import android.os.SystemClock
import android.provider.Settings.Global
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.QueueMusic
import androidx.compose.material.icons.automirrored.rounded.VolumeOff
import androidx.compose.material.icons.automirrored.rounded.VolumeUp
import androidx.compose.material.icons.rounded.EmojiEvents
import androidx.compose.material.icons.rounded.Groups
import androidx.compose.material.icons.rounded.Warning
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.IconButton
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.TextButton
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.unit.dp
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlin.math.min

private class Preferences(context: Context, name: String) : Settings {
    private val file = context.getSharedPreferences(name, Context.MODE_PRIVATE)
    override fun get(key: String) = file.getString(key, null)
    override fun set(key: String, value: String?) = file.edit().putString(key, value).apply()
}

/** The solo market, and a room beside it. Both outlive a screen rotation. */
class Session(app: Application) : AndroidViewModel(app) {
    // The backup rules leave this file out, because it holds seat keys.
    private val seats = Preferences(app, "rooms")
    val sound = SoundDesk(app, Preferences(app, "sound"), viewModelScope)
    private lateinit var source: String
    var art by mutableStateOf<Art?>(null)
        private set
    var solo by mutableStateOf<Store?>(null)
        private set
    var online by mutableStateOf<OnlineStore?>(null)
        private set
    var classic by mutableStateOf(false)
        private set

    init {
        viewModelScope.launch {
            val pictures = async(Dispatchers.Default) { Art(app.assets) }
            source = withContext(Dispatchers.IO) { app.assets.open("engine.js").use { it.readBytes().decodeToString() } }
            val store = Store.open(app.filesDir, sound, Engine(source), viewModelScope)
            art = pictures.await()
            // Closing the app in the middle of a game reopens on that game.
            solo = store
            if (OnlineStore.seated(seats) != null) goOnline()
        }
    }
    fun goOnline() {
        val store = solo ?: return
        online = OnlineStore(store, Engine(source), viewModelScope, seats, SystemClock::elapsedRealtime) { room ->
            RoomLink(viewModelScope, RoomLink.socket(BuildConfig.ROOM_SERVER), room::arrival, room::hear) { room.connected = it }
        }
    }
    fun goSolo() {
        online?.quit()
        online = null
        solo?.game?.let { sound.suggest(it.soundtrack) }
    }
    fun openClassic(open: Boolean) {
        classic = open
        if (open) sound.suspend() else sound.start()
    }
    override fun onCleared() {
        online?.quit()
        sound.release()
    }
}

class MainActivity : ComponentActivity() {
    private val session by viewModels<Session>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(SystemBarStyle.dark(0), SystemBarStyle.dark(0))
        setContent { App(session) { wide ->
            WindowCompat.getInsetsController(window, window.decorView).apply {
                systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                if (wide) hide(WindowInsetsCompat.Type.statusBars()) else show(WindowInsetsCompat.Type.statusBars())
            }
        } }
    }
    override fun onStart() {
        super.onStart()
        if (!session.classic) session.sound.start()
        session.online?.wake()
    }
    override fun onStop() {
        super.onStop()
        if (!isChangingConfigurations) session.sound.suspend()
    }
}

@Composable
private fun App(session: Session, bars: (Boolean) -> Unit) = Themed {
    val density = LocalDensity.current
    val window = LocalWindowInfo.current.containerSize
    val wide = with(density) { window.height.toDp() < 480.dp && window.width.toDp() >= 560.dp }
    LaunchedEffect(wide) { bars(wide) }
    // Text and buttons clear the camera. The other side only needs a margin.
    val safe = WindowInsets.safeDrawing.asPaddingValues()
    val direction = LocalLayoutDirection.current
    val left = safe.calculateLeftPadding(direction)
    val right = safe.calculateRightPadding(direction)
    val resolver = androidx.compose.ui.platform.LocalContext.current.contentResolver
    val still = remember { Global.getFloat(resolver, Global.ANIMATOR_DURATION_SCALE, 1f) == 0f }
    val art = session.art
    val solo = session.solo
    Box(Modifier.fillMaxSize().background(DarkPine)) {
        if (art == null || solo == null) CircularProgressIndicator(Modifier.align(Alignment.Center), Lemon)
        else CompositionLocalProvider(
            LocalArt provides art, LocalSound provides session.sound, LocalReducedMotion provides still, LocalWide provides wide,
            LocalCamera provides Sides(left.value.toDouble(), right.value.toDouble()),
        ) {
            val online = session.online
            Box(Modifier.fillMaxSize().padding(top = safe.calculateTopPadding())) {
                if (session.classic) Box(Modifier.padding(start = left, end = right)) { Classic { session.openClassic(false) } }
                // Each store keeps its own open sheets and report.
                else if (online != null) key(online) { Market(online, session, session::goSolo) }
                else Market(solo, session, session::goOnline)
            }
        }
    }
}

@Composable
private fun Market(store: Store, session: Session, cross: () -> Unit) {
    var sheet by rememberSaveable { mutableStateOf<Sheet?>(null) }
    var viewing by remember { mutableStateOf<RunReport?>(null) }
    var receipt by rememberSaveable { mutableStateOf(false) }
    var stepping by remember { mutableStateOf(false) }
    val online = store as? OnlineStore
    val room = online?.room
    val g = store.game
    val show = { next: Sheet -> sheet = next }
    val menu = { sheet = Sheet.Menu }
    LaunchedEffect(store.home, room?.code) { if (store.home || online != null) receipt = false }

    val report = viewing
    val camera = LocalCamera.current
    val edges = if (store.playing) Modifier else Modifier.padding(start = camera.left.dp, end = camera.right.dp)
    Column(Modifier.fillMaxSize().then(edges)) {
        if (report != null) {
            BackHandler { viewing = null; sheet = Sheet.Scores }
            ReportPage(report, store.catalog, { Press("Back to runs", Modifier.weight(1f), primary = true) { viewing = null; sheet = Sheet.Scores } })
            return@Column
        }
        if (online != null) RoomStatus(online)
        if (online != null && (g == null || room == null || room.phase == "lobby")) {
            TopBar(store, session, cross, show)
            Rooms(online, cross)
        } else if (online == null && (store.home || g == null)) {
            TopBar(store, session, cross, show)
            Welcome(store)
        } else if (g != null) {
            // Back leaves a finished or solo game. A live room asks first.
            BackHandler {
                if (receipt && g.completed) receipt = false
                else if (online != null && !g.completed) stepping = true
                else if (store.playing) store.finish()
                else store.returnHome()
            }
            val day = g.closed
            if (day != null) {
                if (store.playing) Service(store, g, day, sheet != null, menu)
                else if (g.completed && !receipt) Finale(store, { receipt = true }, show)
                else key(g.market.day) { Receipt(store, g, day, menu) { receipt = false } }
            } else if (online != null && room?.order != null) Locked(online, g, room, menu)
            else key(g.market.day) { Counter(store, g, show) }
        }
    }
    sheet?.let { open -> Panel(store, open, { viewing = it; sheet = null }) { sheet = null } }
    if (stepping) Ask("Step away from this room?", "Step away", { stepping = false }, "Your seat is saved. The others wait for you to come back.", "Keep playing") { store.returnHome() }
    store.error?.let { Ask("Market Week", "OK", { store.error = null }, it, cancel = null) {} }
}

@Composable
private fun TopBar(store: Store, session: Session, cross: () -> Unit, show: (Sheet) -> Unit) = CompositionLocalProvider(LocalContentColor provides Color.White) {
    val sound = session.sound
    Row(Modifier.fillMaxWidth().background(DarkPine).padding(horizontal = 6.dp).height(48.dp), verticalAlignment = Alignment.CenterVertically) {
        if (store is OnlineStore) Words("Play online", Modifier.padding(start = 10.dp), 18, HEAVY, Lemon, title = true)
        else {
            TextButton(cross) {
                Glyph(Icons.Rounded.Groups, tint = Lemon, size = 22.dp)
                Spacer(Modifier.width(7.dp))
                Words("Play online", size = 16, weight = HEAVY, color = Lemon)
            }
            TextButton({ session.openClassic(true) }) { Words("Classic", color = Color.White) }
        }
        Gap()
        if (!store.snapshot?.records.isNullOrEmpty()) IconButton({ show(Sheet.Scores) }) { Glyph(Icons.Rounded.EmojiEvents, "Compare runs") }
        IconButton({ show(Sheet.Music) }) { Glyph(if (sound.issue == null) Icons.AutoMirrored.Rounded.QueueMusic else Icons.Rounded.Warning, "Sound and music", 23.dp) }
        IconButton({ sound.muted = !sound.muted }) {
            Glyph(if (sound.muted) Icons.AutoMirrored.Rounded.VolumeOff else Icons.AutoMirrored.Rounded.VolumeUp, if (sound.muted) "Unmute" else "Mute sound", 23.dp)
        }
    }
}
