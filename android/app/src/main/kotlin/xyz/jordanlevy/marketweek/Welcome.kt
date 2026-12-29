package xyz.jordanlevy.marketweek

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.RadioButtonUnchecked
import androidx.compose.material.icons.rounded.Shuffle
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.layout
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.max
import kotlin.math.min

private val rivals = listOf(Triple("bargain", "Pip", "Low prices"), Triple("premium", "Bea", "Fine fruit"), Triple("seasonal", "Sol", "Local tastes"))

@Composable
fun Welcome(store: Store) {
    val wide = LocalWide.current
    var confirm by remember { mutableStateOf(false) }
    var number by rememberSaveable { mutableStateOf<String?>(null) }
    val actions: @Composable () -> Unit = {
        Checkout {
            store.game?.let { Press(if (it.completed) "Run report" else "Resume") { store.home = false } }
            val replay = store.game?.let { it.completed && it.config.matches(store.setup) } == true
            Press(if (replay) "Replay market" else "Start run", Modifier.weight(1f), Icons.Rounded.PlayArrow, primary = true) {
                if (store.game?.completed == false) confirm = true else store.start()
            }
        }
    }
    BoxWithConstraints(Modifier.fillMaxSize().background(Cream)) {
        val height = maxHeight
        if (wide) Row {
            Column(Modifier.weight(0.47f).fillMaxHeight()) {
                MarketTitle(Modifier.weight(1f).fillMaxWidth())
                Column(Modifier.padding(horizontal = 14.dp, vertical = 10.dp), Arrangement.spacedBy(7.dp)) { MarketOptions(store) { number = it } }
            }
            Column(Modifier.weight(0.53f).fillMaxHeight()) {
                Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 14.dp, vertical = 8.dp), Arrangement.spacedBy(7.dp)) {
                    Upgrades(store)
                    Opponents(store)
                }
                actions()
            }
        } else Column {
            Column(Modifier.weight(1f).verticalScroll(rememberScrollState())) {
                MarketTitle(Modifier.fillMaxWidth().height(max(174f, min(265f, height.value - 510)).dp))
                Column(Modifier.padding(horizontal = 16.dp, vertical = 15.dp), Arrangement.spacedBy(12.dp)) {
                    MarketOptions(store) { number = it }
                    Upgrades(store)
                    Opponents(store)
                }
            }
            actions()
        }
    }
    if (confirm) Ask("Replace your unfinished run?", "Replace run", { confirm = false },
        "You won’t be able to resume this run. Played days stay in local history.", "Keep playing") { store.start() }
    number?.let { text ->
        val seed = text.toLongOrNull()?.takeIf { it in 1..4294967295 }
        Ask("Choose a market", "Use market", { number = null },
            "Use the same number, length and rivals to replay a market. Pick a number from 1 to 4294967295.", ready = seed != null,
            content = {
                OutlinedTextField(text, { number = it.filter(Char::isDigit).take(10) }, singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), label = { Words("Market number", size = 13) })
            }) { store.setup = store.setup.copy(seed = seed!!) }
    }
}

@Composable
private fun MarketOptions(store: Store, edit: (String) -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Fit("Your run", Modifier.weight(1f), if (LocalWide.current) 18 else 22, HEAVY)
        Row(Modifier.heightIn(min = 46.dp).clickable(role = Role.Button) { edit(store.setup.seed.toString()) }
            .semantics(mergeDescendants = true) { contentDescription = "Edit market number, ${store.setup.seed}" },
            Arrangement.spacedBy(5.dp), Alignment.CenterVertically) {
            Glyph(Icons.Rounded.Edit, size = 18.dp)
            Fit("Market #${store.setup.seed}", weight = BOLD)
        }
        Press(Icons.Rounded.Shuffle, "Shuffle market") {
            store.setup = store.setup.copy(seed = Setup().seed)
            store.audio.effect("select")
        }
    }
    Options(listOf(7, 14, 30), store.setup.days, { "$it days" }) { store.setup = store.setup.copy(days = it); store.audio.effect("select") }
}

@Composable
fun <T> Options(values: List<T>, chosen: T, name: (T) -> String, pick: (T) -> Unit) = Row(horizontalArrangement = Arrangement.spacedBy(7.dp)) {
    for (value in values) Press(name(value), Modifier.weight(1f), active = value == chosen, compact = true) { pick(value) }
}

@Composable
private fun Upgrades(store: Store) {
    Words("Upgrades", size = 18, weight = HEAVY, title = true)
    Options(listOf("classic", "draft", "invest"), store.setup.variant,
        { if (it == "classic") "None" else store.catalog.variants.getValue(it).name }) {
        store.setup = store.setup.copy(variant = it); store.audio.effect("select")
    }
    Words(store.catalog.variants.getValue(store.setup.variant).description, size = 14, weight = MEDIUM)
}

@Composable
private fun Opponents(store: Store) {
    val wide = LocalWide.current
    val art = LocalArt.current
    val chosen = store.setup.rivals
    Row {
        Words("Rivals", Modifier.weight(1f).alignByBaseline(), 18, HEAVY, title = true)
        Words(if (chosen.isEmpty()) "Solo practice" else "Tap to add or remove", Modifier.alignByBaseline(), 13, MEDIUM)
    }
    Row(horizontalArrangement = Arrangement.spacedBy(9.dp)) {
        for ((key, name, specialty) in rivals) {
            val on = key in chosen
            val shape = RoundedCornerShape(14.dp)
            Box(Modifier.weight(1f).background(if (on) MintWash else Color.White, shape).border(2.dp, if (on) Pine else rgb(0xeadbb8), shape)
                .semantics(mergeDescendants = true) { selected = on; contentDescription = "$name, $specialty" }
                .clickable(remember { MutableInteractionSource() }, null, role = Role.Button) {
                    // Keep the order the rules expect.
                    store.setup = store.setup.copy(rivals = rivals.map { it.first }.filter { if (it == key) !on else it in chosen })
                    store.audio.effect("pop")
                }) {
                Column(Modifier.fillMaxWidth().padding(6.dp), Arrangement.spacedBy(2.dp), Alignment.CenterHorizontally) {
                    Image(art.seller(name), null, Modifier.height(if (wide) 42.dp else 58.dp), contentScale = ContentScale.Fit)
                    Words(name, size = 17, weight = HEAVY)
                    Fit(specialty, size = 12, weight = MEDIUM)
                }
                Glyph(if (on) Icons.Rounded.CheckCircle else Icons.Rounded.RadioButtonUnchecked, size = 19.dp,
                    modifier = Modifier.align(Alignment.TopEnd).padding(7.dp).size(19.dp))
            }
        }
    }
    Words(if (chosen.isEmpty()) "Finish with your best cash total." else "Most cash wins. Reputation breaks a tie.",
        Modifier.fillMaxWidth(), 13, align = TextAlign.Center)
}

@Composable
fun MarketTitle(modifier: Modifier = Modifier) = BoxWithConstraints(modifier) {
    val w = maxWidth
    val h = maxHeight
    Park(null, Modifier.fillMaxSize())
    val size = min(w.value * 0.13f, h.value * 0.235f)
    Box(Modifier.clearAndSetSemantics { contentDescription = "Market Week"; heading() }.layout { title, _ ->
        val p = title.measure(androidx.compose.ui.unit.Constraints())
        layout(p.width, p.height) { p.place((w.roundToPx() * 0.286f - p.width / 2f).toInt(), (h.roundToPx() * 0.285f - p.height / 2f).toInt()) }
    }.rotate(-6f)) {
        // A cream rim under a pine outline, under the yellow letters.
        for ((color, x, y) in outline) Letters(size, color, x, y)
    }
}
private val outline = listOf(-2 to 4, 0 to 7, 2 to 6).map { (x, y) -> Triple(Cream, x, y) } +
    listOf(-2 to 1, 2 to 1, 0 to -2, -2 to -1, 2 to -1, -2 to 3, 2 to 3, 0 to 4).map { (x, y) -> Triple(DarkPine, x, y) } + Triple(Lemon, 0, 0)
@Composable
private fun Letters(size: Float, color: Color, x: Int, y: Int) = Text("Market\nWeek", Modifier.offset(x.dp, y.dp), color,
    textAlign = TextAlign.Center, softWrap = false,
    // Sized to the picture, so it ignores the phone's text size.
    style = with(androidx.compose.ui.platform.LocalDensity.current) {
        TextStyle(fontSize = size.dp.toSp(), lineHeight = (size * 0.92f).dp.toSp(), letterSpacing = (-1.5).dp.toSp(),
            fontWeight = FontWeight.Black, fontFamily = Nunito)
    })
