package xyz.jordanlevy.marketweek

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material3.LocalContentColor
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlin.math.max
import kotlin.math.min

/**
 * The day being played. A room plays every day on shared time. Alone, the
 * clock banks real time while it runs, so slow frames never slow the market
 * and time away from the app never counts.
 */
@Stable
private class Playback(val street: Promenade, val day: Closed, private val room: OnlineStore?) {
    var time by mutableDoubleStateOf(room?.let { min(street.duration, max(0.0, it.elapsed())) } ?: 0.0)
        private set
    var paused by mutableStateOf(false)
    var speed by mutableIntStateOf(1)
    val served by derivedStateOf { street.served(time) }
    // Match the sip rather than crediting a sale on approach.
    val rated by derivedStateOf { street.served(time - 0.65) }
    val clock by derivedStateOf { street.clock(time) }
    val over by derivedStateOf { time >= street.duration }
    val emptied by derivedStateOf {
        day.results.any { it.plan.cups > 0 } && day.results.indices.all { street.soldTo(served, it) == day.results[it].plan.cups }
    }
    fun move(seconds: Double) { time = min(street.duration, room?.let { max(0.0, it.elapsed()) } ?: (time + seconds * speed)) }
}

@Composable
fun Service(store: Store, g: Game, day: Closed, covered: Boolean, menu: () -> Unit) {
    val room = store as? OnlineStore
    val play = remember(day) { Playback(Promenade(day), day, room) }
    val running = room != null || (!play.paused && !covered)
    val life = LocalLifecycleOwner.current
    val view = LocalView.current
    LaunchedEffect(play, running) {
        if (running) life.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            var last = 0L
            while (!play.over) withFrameNanos { now ->
                if (last != 0L) play.move((now - last) / 1e9)
                last = now
            }
            store.finish()
        }
    }
    DisposableEffect(running) {
        view.keepScreenOn = running
        onDispose { view.keepScreenOn = false }
    }
    LaunchedEffect(play) {
        var before = play.served
        snapshotFlow { play.served }.collect { after ->
            if (before < after && day.visits.subList(before, after).any { it.winner == 0 }) store.audio.effect("coin")
            before = after
        }
    }
    val street: @Composable (Modifier) -> Unit = { modifier ->
        Park(g, modifier.semantics { contentDescription = if (play.paused) "Market street, paused" else "Market street, customers visiting" }, play.street) { play.time }
    }
    val receipt: @Composable (Modifier) -> Unit = { Press(if (g.completed) "See results" else "See receipt", it, primary = true) { store.finish() } }
    CompositionLocalProvider(LocalContentColor provides Color.White) {
        // Turning the phone only moves these pieces. The clock stays with the day.
        if (LocalWide.current) Row(Modifier.fillMaxSize().background(Pine)) {
            street(Modifier.weight(1f).fillMaxHeight())
            Column(
                Modifier.padding(end = LocalCamera.current.right.dp).underSystem().width(222.dp).fillMaxHeight()
                    .padding(horizontal = 10.dp).padding(top = 6.dp, bottom = 10.dp),
                Arrangement.spacedBy(5.dp),
            ) {
                val four = g.stands.size == 4
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { MenuButton(menu); Reputation(play, Modifier.weight(1f)) }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Words("Day ${g.market.day}", Modifier.weight(1f), 16, HEAVY, Lemon)
                    Weather(g, 16)
                }
                Row(verticalAlignment = Alignment.CenterVertically) { Sales(play, Modifier.weight(1f), 14); Clock(play) }
                Meter(play)
                Column(Modifier.weight(1f).verticalScroll(rememberScrollState())) {
                    Column(Modifier.background(Cream, RoundedCornerShape(14.dp)).padding(horizontal = 10.dp, vertical = if (four) 4.dp else 8.dp),
                        Arrangement.spacedBy(if (four) 2.dp else 8.dp)) { g.stands.indices.forEach { Takings(g, play, it) } }
                }
                if (room == null) Transport(play)
                receipt(Modifier.fillMaxWidth())
            }
        } else Column(Modifier.fillMaxSize().background(Pine).underSystem()) {
            Row(Modifier.padding(horizontal = 10.dp, vertical = 6.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                MenuButton(menu)
                Column(Modifier.weight(1f), Arrangement.spacedBy(5.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Words("Day ${g.market.day}", Modifier.weight(1f), 16, HEAVY, Lemon)
                        Weather(g, 16)
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) { Sales(play, Modifier.weight(1f), 13); Clock(play) }
                    Meter(play)
                }
                Reputation(play, Modifier.width(118.dp))
            }
            street(Modifier.weight(1f).fillMaxWidth())
            // Give the player the full first line when three stands trade.
            val rows = when (g.stands.size) { 3 -> listOf(listOf(0), listOf(1, 2)); 4 -> listOf(listOf(0, 1), listOf(2, 3)); else -> listOf(g.stands.indices.toList()) }
            Column(Modifier.padding(horizontal = 10.dp).padding(top = 8.dp).background(Cream, RoundedCornerShape(16.dp)).padding(horizontal = 14.dp, vertical = 10.dp),
                Arrangement.spacedBy(8.dp)) {
                for (row in rows) Row(horizontalArrangement = Arrangement.spacedBy(22.dp)) { for (i in row) Takings(g, play, i, Modifier.weight(1f)) }
            }
            Row(Modifier.padding(horizontal = 14.dp).padding(top = 12.dp, bottom = 12.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                if (room == null) Transport(play)
                receipt(Modifier.weight(1f))
            }
        }
    }
}

@Composable
private fun Reputation(play: Playback, modifier: Modifier) {
    val opening = play.day.results[0].repBefore.toInt()
    val score = if (play.rated == 0) opening else play.day.reputation[play.rated - 1].toInt()
    val change = score - opening
    Row(modifier.clearAndSetSemantics { contentDescription = "Reputation $score, change today $change" }.heightIn(min = 46.dp)
        .background(DarkPine, RoundedCornerShape(14.dp)).padding(horizontal = 10.dp), Arrangement.spacedBy(7.dp), Alignment.CenterVertically) {
        Glyph(Icons.Rounded.Star, tint = Lemon)
        Column {
            Fit("Reputation", size = 12, weight = HEAVY)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                Words("$score", size = 20, weight = BLACK)
                if (change != 0) Words((if (change > 0) "+" else "−") + kotlin.math.abs(change), size = 15, weight = HEAVY, color = if (change > 0) MintWash else rgb(0xffab99))
            }
        }
    }
}
@Composable
private fun Weather(g: Game, size: Int) = Row(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(5.dp), Alignment.CenterVertically) {
    WeatherGlyph(g.market.weather)
    Words(g.weathertype, size = size, weight = HEAVY)
}
@Composable
private fun Sales(play: Playback, modifier: Modifier, size: Int) =
    Fit("Sales " + dollars(play.street.soldTo(play.served, 0) * play.day.results[0].plan.price), modifier, size, color = Lemon)
@Composable
private fun Clock(play: Playback) = Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
    if (play.paused) Glyph(Icons.Rounded.Pause, "Paused", 16.dp) else if (play.emptied) Glyph(Icons.Rounded.CheckCircle, "All stock sold", 16.dp)
    Words(play.clock, size = 14, weight = HEAVY)
}
@Composable
private fun Meter(play: Playback) = Spacer(Modifier.fillMaxWidth().height(5.dp).drawBehind {
    val round = CornerRadius(size.height / 2)
    drawRoundRect(Color.White, cornerRadius = round, alpha = 0.2f)
    drawRoundRect(Lemon, size = Size(size.width * play.street.progress(play.time).toFloat(), size.height), cornerRadius = round)
})

@Composable
private fun Takings(g: Game, play: Playback, seat: Int, modifier: Modifier = Modifier) {
    val result = play.day.results[seat]
    val sold = play.street.soldTo(play.served, seat)
    // The saved close already holds the day's takings. Remove later sales.
    val cash = g.stands[seat].cash - (result.sold - sold) * result.plan.price
    val compact = LocalWide.current && g.stands.size == 4
    Column(modifier.semantics(mergeDescendants = true) {}) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Fit(g.stands[seat].name, Modifier.weight(1f), if (compact) 14 else 16, HEAVY, DarkPine)
            Words(dollars(cash), size = if (compact) 14 else 16, weight = HEAVY, color = DarkPine)
        }
        for (drink in result.plan.menu) {
            val count = play.street.soldTo(play.served, seat, drink.flavor)
            val gone = result.plan.cups > 0 && (sold == result.plan.cups || count == drink.cups)
            val size = if (compact) 12 else 13
            Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
                Spacer(Modifier.size(9.dp).background(drinkColor(drink.flavor), CircleShape))
                Fit(drink.flavor.title(), Modifier.weight(1f), size, color = Pine)
                Words(if (drink.cups == 0) "Closed" else if (gone) "Sold out" else "$count/${drink.cups} sold", size = size, color = if (gone) Berry else Pine)
            }
        }
    }
}

@Composable
private fun Transport(play: Playback) = Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
    Press(if (play.paused) Icons.Rounded.PlayArrow else Icons.Rounded.Pause, if (play.paused) "Resume" else "Pause", active = play.paused) { play.paused = !play.paused }
    for (rate in listOf(1, 2, 4)) Press("$rate×", Modifier.widthIn(min = 46.dp).then(if (play.speed == rate) Modifier.border(2.dp, Lemon, RoundedCornerShape(10.dp)) else Modifier),
        active = play.speed == rate, compact = true, label = "$rate times speed") { play.speed = rate }
}
