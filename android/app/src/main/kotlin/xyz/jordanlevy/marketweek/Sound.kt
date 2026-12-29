package xyz.jordanlevy.marketweek

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.SoundPool
import android.os.SystemClock
import androidx.annotation.OptIn
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.min
import kotlin.math.pow

/** Music that follows the weather, plus five short effects. */
@OptIn(UnstableApi::class)
class SoundDesk(private val context: Context, private val settings: Settings, private val scope: CoroutineScope) : Audio {
    private val manager = context.getSystemService(AudioManager::class.java)
    private val gains: Map<Track, Float> = context.assets.open("mix.json").use {
        val trims = json.decodeFromString<Map<String, Float>>(it.readBytes().decodeToString())
        Track.entries.associateWith { song -> 10f.pow(trims.getValue(song.title) / 20) }
    }
    private val players = mutableMapOf<Track, ExoPlayer>()
    private val pool = SoundPool.Builder().setMaxStreams(4).setAudioAttributes(sound(AudioAttributes.CONTENT_TYPE_SONIFICATION)).build()
    private val clips = listOf("select", "coin", "pour", "pop", "paper").associateWith { name ->
        context.assets.openFd("$name.wav").use { pool.load(it, 1) }
    }
    private val streams = mutableMapOf<String, Int>()
    private var lastCoin = 0L
    private var fade: Job? = null
    private var suspended = true
    private var focused = false
    var issue by mutableStateOf<String?>(null)
        private set
    private var musicLevel by mutableStateOf(settings["music"]?.toDoubleOrNull() ?: 0.32)
    private var effectLevel by mutableStateOf(settings["effects"]?.toDoubleOrNull() ?: 0.58)
    private var silent by mutableStateOf(settings["mute"] == "true")
    var music: Double
        get() = musicLevel
        set(n) { musicLevel = n; settings["music"] = n.toString(); levels() }
    var effects: Double
        get() = effectLevel
        set(n) { effectLevel = n; settings["effects"] = n.toString() }
    var muted: Boolean
        get() = silent
        set(on) { silent = on; settings["mute"] = on.toString(); levels() }
    var favorite by mutableStateOf(Track.entries.firstOrNull { it.title == settings["song"] })
        private set
    private var suggested by mutableStateOf(Track.Sound)
    val track get() = favorite ?: suggested

    private fun sound(content: Int) = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(content).build()
    private val focus = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
        .setAudioAttributes(sound(AudioAttributes.CONTENT_TYPE_MUSIC))
        .setOnAudioFocusChangeListener { change ->
            focused = change == AudioManager.AUDIOFOCUS_GAIN
            if (focused) { if (!suspended) resume() } else players.values.forEach { it.pause() }
        }.build()

    fun start() {
        suspended = false
        if (!focused) {
            // Let somebody's own music or podcast keep playing.
            if (manager.isMusicActive) return
            focused = manager.requestAudioFocus(focus) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED
        }
        if (focused) resume()
    }
    fun suspend() {
        suspended = true
        fade?.cancel()
        players.values.forEach { it.pause() }
        manager.abandonAudioFocusRequest(focus)
        focused = false
    }
    fun release() {
        suspend()
        players.values.forEach { it.release() }
        players.clear()
        pool.release()
    }

    override fun suggest(track: Track) {
        if (suggested == track) return
        suggested = track
        if (favorite == null) change()
    }
    fun choose(next: Track?) {
        favorite = next
        settings["song"] = next?.title
        change()
    }
    private fun change() { if (!suspended) if (focused) { cue(); levels(850) } else start() }
    private fun resume() { cue(); levels() }

    private fun cue() {
        players.getOrPut(track) {
            ExoPlayer.Builder(context).build().apply {
                setMediaItem(MediaItem.fromUri("asset:///${track.file}"))
                repeatMode = Player.REPEAT_MODE_ONE
                volume = 0f
                addListener(object : Player.Listener {
                    override fun onPlayerError(error: PlaybackException) { issue = "Couldn’t play the music." }
                })
                prepare()
            }
        }.play()
    }
    // Keep only the song that is playing. The last one is released at the end
    // of the fade instead of running silently all day.
    private fun levels(ms: Long = 320) {
        fade?.cancel()
        val before = players.mapValues { it.value.volume }
        val target = if (muted) 0f else (music * gains.getValue(track)).toFloat()
        val now = track
        fade = scope.launch {
            val start = SystemClock.uptimeMillis()
            while (true) {
                val u = min(1f, (SystemClock.uptimeMillis() - start) / ms.toFloat())
                for ((song, player) in players) player.volume = (before[song] ?: 0f) * (1 - u) + if (song == now) target * u else 0f
                if (u >= 1) break
                delay(16)
            }
            players.keys.filter { it != now }.forEach { players.remove(it)?.release() }
        }
    }

    override fun effect(name: String) {
        if (muted || effects <= 0 || suspended) return
        if (name == "coin") {
            val now = SystemClock.uptimeMillis()
            if (now - lastCoin < 380) return
            lastCoin = now
        }
        streams[name]?.let(pool::stop)
        val level = effects.toFloat()
        streams[name] = pool.play(clips.getValue(name), level, level, 1, 0, 1f)
    }
}
