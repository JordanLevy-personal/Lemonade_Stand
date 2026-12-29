package xyz.jordanlevy.marketweek

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.encodeToJsonElement
import java.io.File
import java.io.IOException
import java.nio.file.Files
import java.nio.file.StandardCopyOption.ATOMIC_MOVE
import java.nio.file.StandardCopyOption.REPLACE_EXISTING
import java.util.UUID

interface Audio {
    fun suggest(track: Track)
    fun effect(name: String)
}
interface Settings {
    operator fun get(key: String): String?
    operator fun set(key: String, value: String?)
}

/** Replace a file in one step, so a crash leaves the old copy or the new one. */
fun File.replaceWith(text: String) {
    parentFile?.mkdirs()
    val next = File(parentFile, "$name.next")
    next.outputStream().use { it.write(text.toByteArray()); it.fd.sync() }
    Files.move(next.toPath(), toPath(), REPLACE_EXISTING, ATOMIC_MOVE)
}

/**
 * The market on this phone. Every change waits its turn and then reads the
 * latest plan, so quick taps build on each other. OnlineStore replaces the
 * steps that a room decides.
 */
open class Store(
    val folder: File,
    val audio: Audio,
    val catalog: Catalog,
    protected val engine: Engine,
    protected val scope: CoroutineScope,
    private var saves: Boolean = true,
) {
    val saveFile = File(folder, "MarketWeek-v1.json")
    val history = File(folder, "MarketWeek-History")
    var snapshot by mutableStateOf<Snapshot?>(null)
        protected set
    var setup by mutableStateOf(Setup())
    var home by mutableStateOf(true)
    var playing by mutableStateOf(false)
        protected set
    var error by mutableStateOf<String?>(null)
    val game get() = snapshot?.game
    private val turn = Mutex()

    protected fun act(work: suspend () -> Unit) {
        scope.launch(start = CoroutineStart.UNDISPATCHED) { turn.withLock { work() } }
    }
    /** Wait until every change made so far has finished. */
    suspend fun settled() = turn.withLock { }

    private suspend fun load() {
        try {
            val saved = withContext(Dispatchers.IO) { if (saveFile.exists()) saveFile.readText() else return@withContext null } ?: return
            snapshot = ask("load", JsonPrimitive(saved))
            game?.let { setup = it.config; home = false; audio.suggest(it.soundtrack) }
        } catch (e: Exception) {
            saves = false
            error = "Couldn’t load the last market. Original save preserved. Play continues without saving.\n${e.message}"
        }
    }

    private suspend fun ask(kind: String, data: JsonElement): Snapshot {
        val text = engine.call("dispatch", buildJsonObject { put("kind", JsonPrimitive(kind)); put("data", data) })
        return withContext(Dispatchers.Default) { json.decodeFromString<Snapshot>(text) }
    }

    protected open suspend fun send(kind: String, data: JsonElement = JsonNull): Boolean {
        val next = try { ask(kind, data) } catch (e: GameError) { error = e.message; return false }
        snapshot = next
        next.game?.let { audio.suggest(it.soundtrack) }
        if (saves) try {
            withContext(Dispatchers.IO) { saveFile.replaceWith(next.save) }
        } catch (e: IOException) {
            error = "Couldn’t save this change. Keep the app open. ${e.message}"
        }
        return true
    }

    fun start() = act {
        // The active save already covers the current run. Preserve its resolved
        // days once, just before a new market would replace those decisions.
        var archived: File? = null
        if (saves && game?.ledger?.isNotEmpty() == true) try {
            val ledger = engine.call("exportRun")
            archived = File(history, "${UUID.randomUUID()}.json")
            withContext(Dispatchers.IO) { archived.replaceWith(ledger) }
        } catch (e: Exception) {
            error = "Couldn’t keep the ledger. Your current run is still available.\n${e.message}"
            return@act
        }
        if (!send("start", json.encodeToJsonElement(setup))) {
            archived?.delete()
            return@act
        }
        playing = false
        home = false
        audio.effect("pop")
    }
    open fun returnHome() {
        game?.let { setup = it.config }
        playing = false
        home = true
    }
    fun edit(change: (Plan) -> Plan) = act {
        val g = game ?: return@act
        if (!g.receipt) send("draft", draft(change(g.plan), g.decided, g.pick))
    }
    fun choose(perk: String?) = act {
        val g = game ?: return@act
        if (!g.receipt && send("draft", draft(g.plan, true, perk))) audio.effect("pop")
    }
    fun fit() = act { if (send("fit")) audio.effect("select") }
    open fun scout(seat: Int) = edit { it.copy(scout = seat) }
    open fun open() = act {
        if (game?.canOpen == true && send("open")) {
            playing = true
            audio.effect(if ((game?.plan?.cups ?: 0) > 0) "pour" else "select")
        }
    }
    open fun finish() {
        if (!playing) return
        playing = false
        audio.effect("paper")
    }
    open fun next() {
        if (game?.completed == true) returnHome()
        else act { if (send("continue")) audio.effect("select") }
    }
    suspend fun ledger(): String = turn.withLock { engine.call("exportRun") }
    suspend fun finalReport(): RunReport = RunReport.read(ledger())

    companion object {
        suspend fun open(folder: File, audio: Audio, engine: Engine, scope: CoroutineScope): Store {
            val catalog = json.decodeFromString<Catalog>(engine.call("catalogs"))
            return Store(folder, audio, catalog, engine, scope).also { it.load() }
        }
    }
}
