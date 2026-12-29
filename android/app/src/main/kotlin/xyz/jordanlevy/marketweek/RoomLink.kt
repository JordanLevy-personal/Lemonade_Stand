package xyz.jordanlevy.marketweek

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener

interface RoomTransport {
    fun send(message: JsonObject): Boolean
    fun wake()
    fun close()
}

/** One attempt to reach the room service. */
interface Line {
    fun send(text: String)
    fun cancel()
}
fun interface Dial {
    fun open(heard: (String) -> Unit, lost: () -> Unit): Line
}

/**
 * A connection that comes back by itself. Nothing is queued while it is down.
 * The room answers every arrival with its current state, and that is enough.
 */
class RoomLink(
    private val scope: CoroutineScope,
    private val dial: Dial,
    private val arrive: () -> JsonObject?,
    private val hear: (String) -> Unit,
    private val status: (Boolean) -> Unit,
) : RoomTransport {
    private var line: Line? = null
    // Counts attempts, so news from an abandoned one is ignored.
    private var attempt = 0
    private var live = false
    private var stopped = false
    private var failures = 0
    private var retry: Job? = null
    private var check: Job? = null
    private val ping = buildJsonObject { put("type", JsonPrimitive("ping")) }.toString()

    init { connect() }

    private fun after(ms: Long, act: () -> Unit) = scope.launch { delay(ms); act() }

    private fun connect() {
        retry?.cancel()
        if (stopped) return
        val mine = ++attempt
        val next = dial.open(
            heard = { text -> scope.launch { if (mine == attempt && !stopped) receive(text) } },
            lost = { scope.launch { if (mine == attempt && line != null) drop() } },
        )
        line = next
        // The first answer proves the connection, so always ask something.
        next.send(arrive()?.toString() ?: ping)
        check?.cancel()
        check = after(PATIENCE, ::drop)
    }
    private fun receive(text: String) {
        failures = 0
        if (!live) { live = true; status(true) }
        listen(QUIET)
        hear(text)
    }
    private fun listen(ms: Long) {
        check?.cancel()
        check = after(ms) {
            line?.send(ping)
            // A phone can hold a dead socket open for minutes after losing signal.
            check = after(PATIENCE, ::drop)
        }
    }
    private fun drop() {
        val old = line
        line = null
        attempt++
        live = false
        check?.cancel()
        old?.cancel()
        if (stopped) return
        status(false)
        retry?.cancel()
        retry = after(WAITS[minOf(failures, WAITS.lastIndex)], ::connect)
        failures++
    }

    override fun send(message: JsonObject): Boolean {
        val open = line
        if (!live || open == null) return false
        open.send(message.toString())
        return true
    }
    override fun wake() {
        if (stopped) return
        if (line == null) connect() else listen(0)
    }
    override fun close() {
        stopped = true
        retry?.cancel()
        drop()
    }

    companion object {
        const val QUIET = 20_000L
        const val PATIENCE = 8_000L
        private val WAITS = longArrayOf(500, 1000, 2000, 4000, 8000)
        private val http by lazy { OkHttpClient() }

        fun socket(url: String) = Dial { heard, lost ->
            val socket = http.newWebSocket(Request.Builder().url(url).build(), object : WebSocketListener() {
                override fun onMessage(webSocket: WebSocket, text: String) = heard(text)
                override fun onClosing(webSocket: WebSocket, code: Int, reason: String) { webSocket.close(1000, null); lost() }
                override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) = lost()
            })
            object : Line {
                override fun send(text: String) { socket.send(text) }
                override fun cancel() = socket.cancel()
            }
        }
    }
}
