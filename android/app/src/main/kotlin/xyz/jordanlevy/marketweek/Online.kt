package xyz.jordanlevy.marketweek

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.CoroutineScope
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonObjectBuilder
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

@Serializable
data class Person(val seat: Int, val name: String, val seller: String,
                  val host: Boolean, val here: Boolean, val locked: Boolean, val ready: Boolean)

/** What the screens need from a room. The engine reads the season inside it. */
@Serializable
data class Room(val code: String, val phase: String, val variant: String, val days: Int, val people: List<Person>,
                val order: JsonObject? = null, val elapsed: Double? = null)

/** A seat this phone holds. The key is the only proof of it. */
@Serializable
data class Ticket(val code: String, val key: String, val label: String = "", val finished: Boolean = false,
                  val edits: Edits? = null) {
    @Serializable
    data class Edits(val day: Int, val plan: Plan, val decided: Boolean, val pick: String? = null) {
        val data get() = buildJsonObject {
            put("day", JsonPrimitive(day))
            put("draft", draft(plan, decided, pick))
        }
    }
    override fun toString() = "Ticket($code)"
}

private const val LETTERS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"
const val CODE_LENGTH = 6
/** Reads a typed code, or the code inside a pasted invitation. */
fun roomCode(text: String) = text.uppercase().let { it.substringAfter("ROOM=", it) }.filter { it in LETTERS }.take(CODE_LENGTH)
fun roomLink(code: String) = "https://jordanlevy.xyz/games/lemonade-stand/play/?play=market&room=$code"

/**
 * One person's place in a room. The room decides every day. This prices the
 * counter, plays the day on shared time and remembers unfinished orders.
 */
class OnlineStore(
    solo: Store,
    engine: Engine,
    scope: CoroutineScope,
    private val settings: Settings,
    /** Milliseconds that keep counting while the phone sleeps. */
    private val now: () -> Long,
    private val connect: (OnlineStore) -> RoomTransport,
) : Store(solo.folder, solo.audio, solo.catalog, engine, scope, saves = false) {
    var room by mutableStateOf<Room?>(null)
        private set
    var door by mutableStateOf<Room?>(null)
        private set
    var ticket by mutableStateOf<Ticket?>(null)
        private set
    var tickets by mutableStateOf(emptyList<Ticket>())
        private set
    var connected by mutableStateOf(false)
    /** Another device took over, or this app is out of date. */
    var stopped by mutableStateOf(false)
        private set
    var waiting by mutableStateOf("")
        private set
    var notice by mutableStateOf("")
    /** When the latest day opened, on this phone's own clock. */
    var opened = LONG_AGO
        private set
    private var link: RoomTransport? = null
    private var pending: JsonObject? = null
    // Arrivals clear the count, so a new connection always sets the clock.
    private var day = -1
    private var skipped = ""

    var name: String
        get() = settings["playerName"] ?: ""
        set(value) { settings["playerName"] = value }
    val me get() = room?.people?.firstOrNull()

    init {
        tickets = settings["rooms"]?.let { runCatching { json.decodeFromString(ListSerializer(Ticket.serializer()), it) }.getOrNull() }.orEmpty()
        ticket = tickets.firstOrNull { it.code == seated(settings) }
        link = connect(this)
    }

    /** Seconds since the day opened. */
    fun elapsed() = (now() - opened) / 1000.0

    fun arrival(): JsonObject? {
        day = -1
        val seat = ticket ?: return pending
        return buildJsonObject {
            text("type", "resume"); put("protocol", JsonPrimitive(PROTOCOL)); text("code", seat.code); text("key", seat.key)
        }
    }

    fun hear(text: String) {
        val heard = now()
        connected = true
        val said = runCatching { json.parseToJsonElement(text).jsonObject }.getOrNull() ?: return
        fun word(key: String) = (said[key] as? JsonPrimitive)?.contentOrNull
        when (word("type")) {
            "door" -> {
                pending = null
                door = runCatching { json.decodeFromJsonElement<Room>(said.getValue("door")) }.getOrNull()
            }
            "seated" -> {
                pending = null
                val code = word("code") ?: return
                val key = word("key") ?: return
                val old = tickets.firstOrNull { it.code == code }
                sit(Ticket(code, key, old?.label ?: "", edits = old?.edits))
            }
            "room" -> {
                val raw = said["room"] as? JsonObject
                val next = runCatching { json.decodeFromJsonElement<Room>(raw!!) }.getOrNull()
                if (raw == null || next == null) { notice = OLD; return }
                act { if (next.code == ticket?.code) show(next, raw, heard) }
            }
            "error" -> {
                pending = null
                notice = word("message") ?: "The room couldn’t do that."
                when (word("code")) {
                    "gone", "moved" -> { ticket?.let { forget(it.code) }; sit(null) }
                    "replaced", "update", "limit" -> {
                        stopped = true
                        connected = false
                        link?.close()
                        link = null
                    }
                }
            }
        }
    }

    private suspend fun show(next: Room, raw: JsonObject, heard: Long) {
        if ("run" in raw) {
            val data = buildJsonObject {
                put("view", raw)
                ticket?.edits?.let { put("saved", it.data) }
            }
            if (!super.send("room", data)) return
            // Somebody may have stepped away while this was being worked out.
            if (next.code != ticket?.code) { snapshot = null; return }
            val game = game ?: return
            waiting = snapshot?.waiting ?: ""
            val played = if (game.receipt) game.market.day else game.market.day - 1
            if (played != day) {
                day = played
                opened = next.elapsed?.let { heard - it.toLong() } ?: LONG_AGO
            }
            val running = game.closed != null && skipped != place(next.code, game) && elapsed() < game.closed.street.duration
            if (running && !playing) audio.effect(if (game.plan.cups > 0) "pour" else "select")
            playing = running
        }
        room = next
        update { it.copy(label = describe(next), finished = next.phase == "finished") }
        if (next.phase == "finished") settings["room"] = null
    }
    private fun place(code: String, game: Game) = "$code ${game.market.day}"

    private fun describe(room: Room): String {
        val others = room.people.drop(1).joinToString(", ") { it.name }
        val state = when (room.phase) {
            "lobby" -> ""
            "finished" -> " · Finished"
            else -> " · Day ${game?.market?.day ?: 1} of ${room.days}"
        }
        return (if (others.isEmpty()) "Waiting for friends" else "With $others") + state
    }

    // Tickets
    private fun keep() { settings["rooms"] = json.encodeToString(ListSerializer(Ticket.serializer()), tickets.take(12)) }
    private fun forget(code: String) {
        tickets = tickets.filter { it.code != code }
        keep()
    }
    private fun update(change: (Ticket) -> Ticket) {
        val next = change(ticket ?: return)
        ticket = next
        tickets = listOf(next) + tickets.filter { it.code != next.code }
        keep()
    }
    private fun sit(next: Ticket?) {
        ticket = next
        settings["room"] = next?.code
        day = -1
        playing = false
        if (next == null) {
            room = null
            door = null
            snapshot = null
            waiting = ""
        } else update { it }
    }
    private fun remember() {
        val g = game ?: return
        if (!g.receipt) update { it.copy(edits = Ticket.Edits(g.market.day, g.plan, g.decided, g.pick)) }
    }

    // Requests
    private fun ask(type: String, fill: JsonObjectBuilder.() -> Unit) {
        notice = ""
        val message = buildJsonObject { text("type", type); put("protocol", JsonPrimitive(PROTOCOL)); fill() }
        pending = message
        link?.send(message)
    }
    fun look(code: String) = ask("look") { text("code", code) }
    fun create(name: String, seller: String, days: Int, variant: String) = ask("create") {
        text("name", name); text("seller", seller); put("days", JsonPrimitive(days)); text("variant", variant)
    }
    fun join(name: String, seller: String) {
        val code = door?.code ?: return
        ask("join") { text("code", code); text("name", name); text("seller", seller) }
    }
    fun take(seat: Int) {
        val code = door?.code ?: return
        ask("join") { text("code", code); put("seat", JsonPrimitive(seat)) }
    }
    fun resume(next: Ticket) {
        notice = ""
        sit(next)
        arrival()?.let { link?.send(it) }
    }
    fun closeDoor() {
        door = null
        notice = ""
    }
    private fun tell(type: String, fill: JsonObjectBuilder.() -> Unit = {}) {
        notice = ""
        link?.send(buildJsonObject { text("type", type); fill() })
    }
    fun startGame() = tell("start")
    fun unlock() {
        val today = game?.market?.day ?: return
        // Keep working on the same order.
        remember()
        tell("unlock") { put("day", JsonPrimitive(today)) }
    }
    /** Step away. The seat and its ticket stay, except in the lobby. */
    fun leave() {
        room?.let { if (it.phase == "lobby") forget(it.code) }
        tell("leave")
        sit(null)
    }
    fun wake() { link?.wake() }
    fun again() {
        notice = ""
        stopped = false
        link = connect(this)
    }
    /** Close the connection. The store is finished after this. */
    fun quit() {
        link?.close()
        link = null
        settings["room"] = null
    }

    // The steps of a day
    override suspend fun send(kind: String, data: JsonElement): Boolean {
        val seat = ticket?.code
        val done = super.send(kind, data)
        if (done && seat != null && seat == ticket?.code) remember()
        return done
    }
    override fun scout(seat: Int) {
        val today = game?.market?.day ?: return
        val person = room?.people?.getOrNull(seat) ?: return
        tell("scout") { put("day", JsonPrimitive(today)); put("seat", JsonPrimitive(person.seat)) }
    }
    // Locking waits its turn, so the last edit is always part of the order.
    override fun open() = act {
        val g = game ?: return@act
        if (!g.canOpen || !connected) return@act
        audio.effect("select")
        tell("lock") { put("day", JsonPrimitive(g.market.day)); put("move", draft(g.plan, true, g.pick)) }
    }
    override fun finish() {
        val g = game
        room?.let { if (g != null) skipped = place(it.code, g) }
        super.finish()
    }
    override fun next() {
        val g = game ?: return
        if (g.completed) leave() else tell("ready") { put("day", JsonPrimitive(g.market.day)) }
    }
    override fun returnHome() = leave()

    companion object {
        const val PROTOCOL = 1
        private const val LONG_AGO = Long.MIN_VALUE / 4
        private const val OLD = "This room needs a newer version of Market Week."
        /** The room this phone was in when the app closed, if the game is not over. */
        fun seated(settings: Settings) = settings["room"]
        private fun JsonObjectBuilder.text(key: String, value: String) = put(key, JsonPrimitive(value))
    }
}
