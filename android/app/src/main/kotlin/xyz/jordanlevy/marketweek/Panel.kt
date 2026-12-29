package xyz.jordanlevy.marketweek

import android.content.Context
import android.content.Intent
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.ModalBottomSheetProperties
import androidx.compose.material3.Switch
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.io.IOException
import kotlin.math.abs
import kotlin.math.max

enum class Sheet(val title: String) {
    Menu("Market menu"), Music("Sound"), Ledger("Daily ledger"), Scores("Compare runs"), Investments("Gear & scouting"), Shop("Shopping list")
}
val LocalSound = staticCompositionLocalOf<SoundDesk> { error("No sound") }

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun Panel(store: Store, sheet: Sheet, view: (RunReport) -> Unit, dismiss: () -> Unit) {
    val wide = LocalWide.current
    val state = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val scope = rememberCoroutineScope()
    ModalBottomSheet(dismiss, Modifier.windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Top)), state, sheetMaxWidth = 760.dp, containerColor = Cream, contentColor = DarkPine,
        properties = ModalBottomSheetProperties(isAppearanceLightStatusBars = false, isAppearanceLightNavigationBars = true),
        dragHandle = null, contentWindowInsets = { WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal) }) {
        Themed {
            CompositionLocalProvider(LocalWide provides wide) {
                Row(Modifier.padding(horizontal = 18.dp, vertical = if (wide) 8.dp else 14.dp), verticalAlignment = Alignment.CenterVertically) {
                    Words(sheet.title, Modifier.weight(1f), 24, HEAVY, title = true)
                    Press("Done") { scope.launch { state.hide(); dismiss() } }
                }
                Column(Modifier.verticalScroll(rememberScrollState()).underSystem().padding(horizontal = 18.dp).padding(bottom = 24.dp).fillMaxWidth(),
                    Arrangement.spacedBy(14.dp)) {
                    val g = store.game
                    when (sheet) {
                        Sheet.Menu -> {
                            if (g != null) MenuPage(store, g, dismiss)
                            SoundPage()
                        }
                        Sheet.Music -> SoundPage()
                        Sheet.Investments -> if (g != null) {
                            Pair("Cash after order", dollars(g.left), size = 19, weight = HEAVY, color = if (g.left < 0) Berry else Pine)
                            Investments(store, g)
                        }
                        Sheet.Shop -> if (g != null) Shopping(store, g)
                        Sheet.Ledger -> if (g != null) Ledger(store, g)
                        Sheet.Scores -> History(store, view)
                    }
                }
            }
        }
    }
}

@Composable
private fun ColumnScope.MenuPage(store: Store, g: Game, dismiss: () -> Unit) {
    val online = store as? OnlineStore
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        Words((online?.room?.let { "Room " + it.code } ?: "Market #${g.config.seed}") + " · Day ${g.market.day}", Modifier.weight(1f), 18, HEAVY)
        Press(if (online == null) "Back to setup" else "Step away") { dismiss(); store.returnHome() }
    }
    Words(if (online != null) "Your seat is saved. The others wait for you to come back."
        else if (store.playing) "Leaving ends the animation. Your receipt is saved." else "Your progress is saved on this phone.")
    if (!store.playing && g.ledger.isNotEmpty()) Fold("Daily ledger", 15) { Ledger(store, g) }
    Rule()
}

@Composable
private fun Shopping(store: Store, g: Game) {
    val wide = LocalWide.current
    val chilled = g.plan.chill == true
    Words("We buy what’s missing for your batch. Extras cost full price. Low and high mark the outer thirds of the market range. Changes are since yesterday.", weight = MEDIUM)
    if (g.board.risk.isNotEmpty()) Words(g.board.risk)
    if (g.market.day == g.config.days) Words("Last day. Unused stock has no cash value.")
    ColdStorage(store, g)
    for (part in Part.entries) {
        val name = part.name.lowercase()
        val extra = g.plan.extra?.get(part) ?: 0.0
        val price = dollars(g.market.prices[part]) + " each"
        val held = amount(g.stands[0].inventory[part]) + " in stock"
        val buying = "Buying " + amount(g.bill.purchases[part])
        val add = { n: Int -> store.edit { val now = it.extra ?: Ingredients(); it.copy(extra = now.with(part, max(0.0, now[part] + n))) } }
        val stepper: @Composable RowScope.() -> Unit = {
            Press(Icons.Rounded.Remove, "Fewer extra $name", enabled = extra > 0, repeats = true) { add(-1) }
            Box(Modifier.widthIn(min = 40.dp), Alignment.Center) { Words(amount(extra), size = 18, weight = HEAVY) }
            Press(Icons.Rounded.Add, "More extra $name", repeats = true, enabled = g.plan.edition != 3 ||
                (g.market.tomorrow != null && g.plan.cups > 0 && (part != Part.Ice || chilled))) { add(1) }
        }
        if (wide) Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) { Words(part.name, size = 19, weight = HEAVY); Words(price) }
            Column(Modifier.weight(1f)) { Words(held, size = 14, weight = MEDIUM); Words(buying, size = 14, weight = MEDIUM) }
            Words("Extra")
            stepper()
        } else Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row { Words(part.name, Modifier.weight(1f).alignByBaseline(), 19, HEAVY); Words(price, Modifier.alignByBaseline()) }
            Row { Words(held, Modifier.weight(1f), 14, MEDIUM); Words(buying, size = 14, weight = MEDIUM) }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) { Words("Extra", Modifier.weight(1f)); stepper() }
        }
        if (part == Part.Ice && g.plan.edition == 3 && g.market.tomorrow != null && !chilled)
            Words("Ice melts tonight. Refrigerate to keep extra ice.", size = 14, weight = MEDIUM)
        Rule()
    }
    Pair("Flavoring included", dollars(g.bill.flavorCost))
    Pair("Total supplies", dollars(g.bill.spend))
    Pair(if (g.left < 0) "Over budget" else "Cash left", dollars(abs(g.left)), size = 20, weight = HEAVY, color = if (g.left < 0) Berry else Pine)
    Press("Clear extras") { store.edit { it.copy(extra = Ingredients()) } }
}

fun Context.share(intent: Intent) = startActivity(Intent.createChooser(intent, null))

@Composable
private fun Ledger(store: Store, g: Game) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var failed by remember { mutableStateOf(false) }
    Press("Export run data", icon = Icons.Rounded.Share) {
        scope.launch {
            failed = try {
                val file = File(context.cacheDir, "ledgers/Market-${g.config.seed}-${g.config.variant}.json")
                val text = store.ledger()
                withContext(Dispatchers.IO) { file.replaceWith(text) }
                context.share(Intent(Intent.ACTION_SEND).setType("application/json").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    .putExtra(Intent.EXTRA_STREAM, FileProvider.getUriForFile(context, context.packageName + ".files", file)))
                false
            } catch (_: IOException) { true } catch (_: GameError) { true }
        }
    }
    if (failed) Words("Couldn’t export this run.", color = Berry)
    for (row in g.ledger.asReversed()) {
        Rule()
        Pair("Day ${row.day} · ${row.weather}", dollars(row.cash), size = 18, weight = HEAVY)
        Words("${row.sold}/${row.cups} ${row.flavor} at ${dollars(row.price)}")
        Pair("Profit", delta(row.balance.profit), color = earningsColor(row.balance.profit))
        Pair("Cash change", delta(row.change), color = earningsColor(row.change))
        Pair("Pantry", dollars(row.balance.pantry))
        row.pick?.let { store.catalog.perks[it] }?.let { Note(Icons.Rounded.Star, it.name, size = 13) }
    }
}

@Composable
private fun SoundPage() {
    val sound = LocalSound.current
    Pair("Now playing", sound.track.title, size = 16)
    Choice(sound.favorite == null, { sound.choose(null) }, Modifier.fillMaxWidth()) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Glyph(if (sound.favorite == null) Icons.Rounded.CheckCircle else Icons.Rounded.RadioButtonUnchecked)
            Column {
                Words("Automatic", size = 17, weight = HEAVY)
                Words("Follow the weather and daily event.", size = 14, weight = MEDIUM)
            }
        }
    }
    Words("Pick a favorite to keep it playing across days.", size = 14, weight = MEDIUM)
    Column(verticalArrangement = Arrangement.spacedBy(9.dp)) {
        for (row in Track.entries.chunked(if (LocalWide.current) 3 else 2)) Row(horizontalArrangement = Arrangement.spacedBy(9.dp)) {
            for (song in row) Choice(sound.favorite == song, { sound.choose(song) }, Modifier.weight(1f)) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Glyph(if (sound.favorite == song) Icons.Rounded.PushPin else Icons.Rounded.MusicNote)
                    Column {
                        Fit(song.title, size = 16, weight = HEAVY)
                        Words(song.source, size = 12, weight = MEDIUM)
                    }
                }
            }
        }
    }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        Words("Music", Modifier.width(64.dp))
        Dial(sound.music, 0.0..0.72, null, "Music", "${(sound.music / 0.72 * 100).toInt()}%", Modifier.weight(1f)) { sound.music = it }
    }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        Words("Effects", Modifier.width(64.dp))
        Dial(sound.effects, 0.0..1.0, null, "Effects", "${(sound.effects * 100).toInt()}%", Modifier.weight(1f), { sound.effect("coin") }) { sound.effects = it }
    }
    Row(Modifier.fillMaxWidth().toggleable(sound.muted, role = Role.Switch) { sound.muted = it }.heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically) {
        Words("Mute all sound", Modifier.weight(1f))
        Switch(sound.muted, null, colors = switchColors())
    }
    Words("If your own music is playing when you open the game, ours stays off.", size = 14, weight = MEDIUM)
    sound.issue?.let { Words(it, color = Berry) }
}
