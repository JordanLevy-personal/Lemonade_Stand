package xyz.jordanlevy.marketweek

import android.content.Intent
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material3.LocalContentColor
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.max
import kotlin.math.min

private val sellers = listOf("Lou", "Pip", "Bea", "Sol")

/** What somebody has typed on the way into a room. */
@Stable
private class Desk(start: String) {
    var code by mutableStateOf("")
    var making by mutableStateOf(false)
    var name by mutableStateOf(start)
    var seller by mutableStateOf("Lou")
    var days by mutableIntStateOf(7)
    var variant by mutableStateOf("draft")
    val plain get() = name.trim()
    fun usable(door: Room?) = plain.isNotEmpty() && plain.lowercase() != "you" && door?.people.orEmpty().none { it.name.equals(plain, ignoreCase = true) }
}
private val Room.joinable get() = phase == "lobby" && people.size < 4

/**
 * Rooms, invitations and the lobby. Once a game starts, the solo screens take
 * over and read the same store.
 */
@Composable
fun Rooms(store: OnlineStore, exit: () -> Unit) {
    val desk = remember { Desk(store.name) }
    val door = store.door
    LaunchedEffect(door?.code) {
        // Start on a character nobody has.
        if (door != null) desk.seller = sellers.firstOrNull { key -> door.people.none { it.seller == key } } ?: "Lou"
    }
    LaunchedEffect(store.ticket?.code) { desk.making = false; desk.code = "" }
    val back = {
        if (store.ticket != null) store.leave() else if (store.door != null) store.closeDoor() else if (desk.making) desk.making = false else exit()
    }
    BackHandler(onBack = back)
    val page: @Composable () -> Unit = {
        Column(Modifier.padding(16.dp).fillMaxWidth(), Arrangement.spacedBy(12.dp)) {
            val room = store.room
            val ticket = store.ticket
            if (room != null) Lobby(store, room)
            else if (ticket != null) Words("Finding room ${ticket.code}…")
            else if (door != null) Doorway(store, desk, door)
            else if (desk.making) Rules(store, desk)
            else Entrance(store, desk)
        }
    }
    BoxWithConstraints(Modifier.fillMaxSize().background(Cream)) {
        val height = maxHeight
        if (LocalWide.current) Row {
            MarketTitle(Modifier.weight(0.42f).fillMaxHeight())
            Column(Modifier.weight(0.58f)) {
                Column(Modifier.weight(1f).verticalScroll(rememberScrollState())) { page() }
                Steps(store, desk, back)
            }
        } else Column {
            Column(Modifier.weight(1f).verticalScroll(rememberScrollState())) {
                MarketTitle(Modifier.fillMaxWidth().height(max(150f, min(230f, height.value - 470)).dp))
                page()
            }
            Steps(store, desk, back)
        }
    }
}

@Composable
private fun Heading(text: String, modifier: Modifier = Modifier) = Words(text, modifier, 18, HEAVY, title = true)

@Composable
private fun Field(text: String, hint: String, label: String, modifier: Modifier, capitals: KeyboardCapitalization, action: ImeAction, go: () -> Unit, change: (String) -> Unit) =
    BasicTextField(text, change, modifier.semantics { contentDescription = label }, singleLine = true, cursorBrush = SolidColor(Pine),
        textStyle = TextStyle(fontFamily = Nunito, fontSize = 17.sp, fontWeight = FontWeight.ExtraBold, color = DarkPine),
        keyboardOptions = KeyboardOptions(capitals, autoCorrectEnabled = false, imeAction = action), keyboardActions = KeyboardActions { go() },
        decorationBox = { inner ->
            Box(Modifier.heightIn(min = 46.dp).background(Color.White, RoundedCornerShape(10.dp)).border(2.dp, Sand, RoundedCornerShape(10.dp)).padding(horizontal = 12.dp),
                Alignment.CenterStart) {
                if (text.isEmpty()) Fit(hint, size = 17, color = DarkPine.copy(alpha = 0.6f))
                inner()
            }
        })

@Composable
private fun Entrance(store: OnlineStore, desk: Desk) {
    if (store.tickets.isNotEmpty()) {
        Heading("Your rooms")
        for (ticket in store.tickets) Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f).semantics(mergeDescendants = true) {}) {
                Words(ticket.code, size = 17, weight = HEAVY)
                Words(ticket.label, size = 14, weight = MEDIUM)
            }
            Press(if (ticket.finished) "Results" else "Resume", enabled = store.connected,
                label = (if (ticket.finished) "See results for room " else "Resume room ") + ticket.code) { store.resume(ticket) }
        }
    }
    Heading("Join a friend")
    val keyboard = LocalSoftwareKeyboardController.current
    val find = {
        if (store.connected && desk.code.length == CODE_LENGTH) { keyboard?.hide(); store.look(desk.code) }
    }
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
        Field(desk.code, "Code or link", "Room code", Modifier.weight(1f), KeyboardCapitalization.Characters, ImeAction.Go, find) { desk.code = roomCode(it) }
        Press("Find room", enabled = store.connected && desk.code.length == CODE_LENGTH, act = find)
    }
    Heading("Start a new game")
    Words("You’ll get a code and a link to send. Two to four people can play, on any phone or computer.", weight = MEDIUM)
}

@Composable
private fun Player(store: OnlineStore, desk: Desk, taken: List<String>) {
    val art = LocalArt.current
    val keyboard = LocalSoftwareKeyboardController.current
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
        Heading("Your name", Modifier.weight(1f))
        Field(desk.name, "Shown to friends", "Your name", Modifier.weight(1.3f), KeyboardCapitalization.Words, ImeAction.Done, { keyboard?.hide() }) { desk.name = it.take(12) }
    }
    Heading("Your character")
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        for (key in sellers) {
            val gone = key in taken
            Choice(desk.seller == key && !gone, { desk.seller = key; store.audio.effect("pop") }, Modifier.weight(1f), !gone, key + if (gone) ", taken" else "") {
                Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(2.dp), Alignment.CenterHorizontally) {
                    Image(art.seller(key), null, Modifier.height(if (LocalWide.current) 44.dp else 56.dp))
                    Fit(if (gone) "Taken" else key, weight = HEAVY)
                }
            }
        }
    }
}

@Composable
private fun Rules(store: OnlineStore, desk: Desk) {
    Player(store, desk, emptyList())
    Heading("Rules for the room")
    Options(listOf(7, 14, 30), desk.days, { "$it days" }) { desk.days = it; store.audio.effect("select") }
    Options(listOf("classic", "draft", "invest"), desk.variant, { if (it == "classic") "No upgrades" else store.catalog.variants[it]?.name ?: it }) {
        desk.variant = it; store.audio.effect("select")
    }
    Words(store.catalog.variants[desk.variant]?.description ?: "", size = 14, weight = MEDIUM)
}

private fun about(store: Store, room: Room) = "${room.days} days · " + (store.catalog.variants[room.variant]?.name ?: room.variant)

@Composable
private fun Doorway(store: OnlineStore, desk: Desk, door: Room) {
    val away = door.people.filter { !it.here }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Words("Room " + door.code, Modifier.weight(1f).alignByBaseline(), 22, HEAVY, title = true)
        Words(about(store, door), Modifier.alignByBaseline(), 14, MEDIUM)
    }
    if (away.isNotEmpty()) {
        Words("Already playing? Take your seat back on this phone.")
        for (person in away) Press("I’m " + person.name, enabled = store.connected) { store.take(person.seat) }
    }
    if (door.joinable) Player(store, desk, door.people.map { it.seller })
    else if (away.isEmpty()) Words(if (door.phase == "lobby") "This room is full." else "This game has started and every seat is in use.")
}

@Composable
private fun Lobby(store: OnlineStore, room: Room) {
    val context = LocalContext.current
    val missing = room.people.filter { !it.here }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Words("Room code", size = 14, weight = MEDIUM)
            Fit(room.code.toCharArray().joinToString("\u200A"), Modifier.semantics { contentDescription = "Room code " + room.code.toCharArray().joinToString(" ") }, 38, BLACK)
        }
        Press("Invite", icon = Icons.Rounded.Share) {
            context.share(Intent(Intent.ACTION_SEND).setType("text/plain")
                .putExtra(Intent.EXTRA_TEXT, "Play Market Week with me. Room ${room.code}\n${roomLink(room.code)}"))
        }
    }
    Row { Heading("Players", Modifier.weight(1f)); Words(about(store, room), size = 14, weight = MEDIUM) }
    Seats(room.people) { if (!it.here) "Away" else if (it.host) "Host" else "Ready" }
    Words(if (room.people.size < 2) "Waiting for a friend to join."
        else if (missing.isNotEmpty()) missing.joinToString(", ") { it.name } + " stepped away. Wait for them, or have them rejoin with the code."
        else if (store.me?.host == true) "Everyone here? Start when you’re ready." else "Waiting for the host to start.")
}

@Composable
private fun Steps(store: OnlineStore, desk: Desk, back: () -> Unit) = Checkout {
    val room = store.room
    val door = store.door
    if (room != null) {
        Press("Leave room") { store.leave() }
        Gap()
        if (store.me?.host == true) Action("Start game", store.connected && room.people.size > 1 && room.people.all { it.here }) { store.startGame() }
    } else {
        Press("Back", act = back)
        Gap()
        if (store.ticket != null) return@Checkout
        if (door != null) {
            if (door.joinable) Action("Join room", store.connected && desk.usable(door) && door.people.none { it.seller == desk.seller }) {
                store.name = desk.plain
                store.join(desk.plain, desk.seller)
            }
        } else Action("Create a room", !desk.making || (store.connected && desk.usable(null))) {
            if (!desk.making) desk.making = true
            else {
                store.name = desk.plain
                store.create(desk.plain, desk.seller, desk.days, desk.variant)
            }
        }
    }
}

@Composable
fun Seats(people: List<Person>, status: (Person) -> String) {
    val art = LocalArt.current
    Column(verticalArrangement = Arrangement.spacedBy(9.dp)) {
        for (row in people.chunked(2)) Row(horizontalArrangement = Arrangement.spacedBy(9.dp)) {
            for (person in row) Row(
                Modifier.weight(1f).alpha(if (person.here) 1f else 0.6f).background(MintWash, RoundedCornerShape(12.dp)).semantics(mergeDescendants = true) {}.padding(8.dp),
                Arrangement.spacedBy(8.dp), Alignment.CenterVertically,
            ) {
                Image(art.seller(person.seller), null, Modifier.height(42.dp))
                Column {
                    Fit(person.name + if (person === people[0]) " (you)" else "", weight = HEAVY)
                    Fit(status(person), size = 13, weight = MEDIUM)
                }
            }
            if (row.size == 1) Spacer(Modifier.weight(1f))
        }
    }
}

/** The counter after locking in, while the others finish. */
@Composable
fun Locked(store: OnlineStore, g: Game, room: Room, menu: () -> Unit) = Column(Modifier.fillMaxSize().background(Pine)) {
    if (LocalWide.current) Row(Modifier.weight(1f)) {
        Park(g, Modifier.weight(1f).fillMaxHeight())
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(vertical = 10.dp)) { Order(store, g, room) }
    } else Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(bottom = 16.dp), Arrangement.spacedBy(14.dp)) {
        Park(g, Modifier.fillMaxWidth().height(220.dp))
        Order(store, g, room)
    }
    Checkout {
        MenuButton(menu)
        Words("The day opens when everyone locks in.", Modifier.weight(1f), 14)
        Press("Change order", enabled = store.connected) { store.unlock() }
    }
}
@Composable
private fun Order(store: OnlineStore, g: Game, room: Room) = Paper(gap = 10.dp) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Note(Icons.Rounded.Lock, "Order locked in", Modifier.weight(1f), weight = HEAVY)
        Words("Day ${g.market.day} of ${g.config.days}")
    }
    Words(if (g.plan.cups > 0) "${g.plan.cups} cups at " + dollars(g.plan.price) else "Closed today", size = 25, weight = HEAVY)
    if (g.plan.cups > 0) Words(g.plan.drinkNames + " · " + dollars(g.bill.spend) + " in supplies")
    Seats(room.people) { if (!it.here) "Away" else if (it.locked) "Locked in" else "Planning" }
    if (store.waiting.isNotEmpty()) Words(store.waiting)
    Words("Only you can see this order.", size = 14, weight = MEDIUM)
}

/** Connection trouble, and who the room is waiting for. */
@Composable
fun RoomStatus(store: OnlineStore) {
    if (store.notice.isNotEmpty()) {
        CompositionLocalProvider(LocalContentColor provides DarkPine) {
            Row(Modifier.fillMaxWidth().background(Lemon).padding(horizontal = 16.dp, vertical = 7.dp), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
                Words(store.notice, Modifier.weight(1f), weight = HEAVY)
                if (store.stopped) Press("Try again here") { store.again() } else Press(Icons.Rounded.Close, "Dismiss") { store.notice = "" }
            }
        }
        return
    }
    val me = store.me
    val line = when {
        store.stopped -> ""
        !store.connected -> if (store.ticket == null) "Connecting…" else "Reconnecting. Everything you locked in is safe."
        me == null || store.playing -> ""
        // The locked order already lists who is left.
        store.room?.phase == "planning" -> if (me.locked) "" else store.waiting.ifEmpty { "Everyone else is locked in." }
        store.room?.phase == "receipt" && me.ready -> store.waiting
        else -> ""
    }
    if (line.isNotEmpty()) Words(line, Modifier.fillMaxWidth().background(DarkPine).padding(horizontal = 14.dp, vertical = 5.dp), 14, HEAVY, Lemon, TextAlign.Center)
}
