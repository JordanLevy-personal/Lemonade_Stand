package xyz.jordanlevy.marketweek

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.spring
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.LocalContentColor
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.scale
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.CancellationException
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt

@Composable
fun Finale(store: Store, receipt: () -> Unit, show: (Sheet) -> Unit) {
    var report by remember { mutableStateOf<RunReport?>(null) }
    var failed by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        try { report = store.finalReport() } catch (e: CancellationException) { throw e } catch (_: Exception) { failed = true }
    }
    val several = (store.snapshot?.records?.size ?: 0) > 1
    val back = if (store is OnlineStore) "Back to rooms" else "New run"
    val ready = report
    if (ready != null) ReportPage(ready, store.catalog, actions = {
        if (several) Press("Compare runs", Modifier.weight(1f)) { show(Sheet.Scores) } else Press("Final receipt", Modifier.weight(1f), act = receipt)
        Press(back, Modifier.weight(1f), primary = true) { store.returnHome() }
    }, extras = {
        if (several) Press("Final receipt", compact = true, act = receipt)
        Press("Daily ledger", compact = true) { show(Sheet.Ledger) }
        Press("Sound", compact = true) { show(Sheet.Music) }
    }) else Column(Modifier.fillMaxSize().background(DarkPine).padding(24.dp), Arrangement.spacedBy(16.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) {
        if (failed) {
            Words("Couldn’t open the report. Your score is saved.", color = Color.White, align = TextAlign.Center)
            Press("Final receipt", act = receipt)
            Press(if (store is OnlineStore) back else "Back to setup") { store.returnHome() }
        } else CircularProgressIndicator(color = Lemon)
    }
}

@Composable
fun ReportPage(report: RunReport, catalog: Catalog, actions: @Composable RowScope.() -> Unit, extras: (@Composable RowScope.() -> Unit)? = null) {
    val buttons: @Composable () -> Unit = {
        Row(Modifier.fillMaxWidth().background(DarkPine).underSystem().padding(horizontal = 14.dp, vertical = 10.dp),
            Arrangement.spacedBy(10.dp), Alignment.CenterVertically, actions)
    }
    if (LocalWide.current) Row(Modifier.fillMaxSize().background(Pine)) {
        Column(Modifier.weight(0.425f)) {
            Column(Modifier.weight(1f).verticalScroll(rememberScrollState())) { Prize(report) }
            buttons()
        }
        Column(Modifier.weight(0.575f).fillMaxHeight().background(Cream).verticalScroll(rememberScrollState()).underSystem()) { Details(report, catalog, extras) }
    } else Column(Modifier.fillMaxSize().background(DarkPine)) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState())) {
            Prize(report)
            Column(Modifier.background(Cream)) { Details(report, catalog, extras) }
        }
        buttons()
    }
}

private val confetti = listOf(Lemon, rgb(0x63c9a0), rgb(0xff8fa6), rgb(0xff9f43))
@Composable
private fun Prize(report: RunReport) {
    val still = LocalReducedMotion.current
    val arrival = remember { Animatable(if (still) 1f else 0.65f) }
    LaunchedEffect(Unit) { arrival.animateTo(1f, spring(dampingRatio = 0.45f, stiffness = 180f)) }
    CompositionLocalProvider(LocalContentColor provides Cream) {
        Column(Modifier.fillMaxWidth().background(Pine).drawBehind {
            if (report.won) for (i in 0 until 22) {
                val x = (8 + i * 13 % 32).dp.toPx()
                val at = Offset(if (i % 2 == 0) x else size.width - x, (35 + i * 73 % 125).dp.toPx())
                rotate(i * 41f, at) {
                    drawRoundRect(confetti[i % 4], at - Offset(1.6.dp.toPx(), 4.dp.toPx()), Size(3.2.dp.toPx(), 8.dp.toPx()), CornerRadius(1.dp.toPx()))
                }
            }
        }.padding(bottom = 14.dp), Arrangement.spacedBy(5.dp), Alignment.CenterHorizontally) {
            Row(Modifier.fillMaxWidth().height(21.dp)) {
                for (i in 0 until 13) Spacer(Modifier.weight(1f).fillMaxHeight().background(if (i % 2 == 0) Lemon else Cream, RoundedCornerShape(bottomStart = 13.dp, bottomEnd = 13.dp)))
            }
            Row(Modifier.padding(horizontal = 14.dp).padding(top = 9.dp), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
                Glyph(if (report.won) Icons.Rounded.EmojiEvents else Icons.Rounded.SportsScore, null, 42.dp, Lemon, Modifier.rotate(-9f).scale(arrival.value))
                Fit(report.title, Modifier.weight(1f, fill = false), 33, BLACK, Lemon)
            }
            Fit(dollars(report.me.cash), size = 50, weight = BLACK)
            Words(report.margin, Modifier.padding(horizontal = 14.dp), 17, HEAVY, align = TextAlign.Center)
            Row(Modifier.padding(vertical = 5.dp), Arrangement.spacedBy(18.dp)) {
                Note(Icons.Rounded.LocalCafe, "${report.sold} sold", weight = HEAVY, tint = Lemon)
                Note(Icons.Rounded.Star, "${report.me.reputation.toInt()} rep", weight = HEAVY, tint = Lemon)
            }
            Words(report.highlight, Modifier.padding(horizontal = 18.dp), weight = MEDIUM, align = TextAlign.Center)
        }
    }
}

@Composable
private fun Details(report: RunReport, catalog: Catalog, extras: (@Composable RowScope.() -> Unit)?) {
    var picked by rememberSaveable { mutableIntStateOf(report.days) }
    var metric by rememberSaveable { mutableStateOf(RaceMetric.Cash) }
    val day = report.daysPlayed[picked - 1]
    Column(Modifier.padding(horizontal = 16.dp).padding(top = 14.dp, bottom = 20.dp), Arrangement.spacedBy(12.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Fit("Market #${report.seed}", Modifier.weight(1f), 19, BLACK)
            Words("${report.days} days · ${catalog.variants[report.variant]?.name ?: report.variant}", size = 14)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(5.dp)) {
            for (kind in RaceMetric.entries) {
                val label = if (kind == RaceMetric.Profit && report.finish.me.balance == null) "Cash Δ" else kind.label
                Press(label, Modifier.weight(1f), active = metric == kind, compact = true, label = if (kind == RaceMetric.Reputation) "Reputation" else label) { metric = kind }
            }
        }
        RaceChart(report, metric, picked, if (LocalWide.current) 139.dp else 165.dp) { picked = it }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Press(Icons.Rounded.ChevronLeft, "Previous day", enabled = picked > 1) { picked-- }
            Words("Day $picked · ${day.market.headline}", Modifier.weight(1f), 17, HEAVY, align = TextAlign.Center)
            Press(Icons.Rounded.ChevronRight, "Next day", enabled = picked < report.days) { picked++ }
        }
        day.stands.forEachIndexed { i, result ->
            val value = metric.value(result)
            Row(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                Marker(i)
                Words(result.stand.name, size = 16, weight = HEAVY)
                Fit(if (result.plan.cups == 0) "Closed" else "${result.sold}/${result.plan.cups} ${result.plan.drinkNames} · ${dollars(result.plan.price)}",
                    Modifier.weight(1f), 14, MEDIUM)
                Words(metric.label(value), size = 17, weight = HEAVY, color = if (metric == RaceMetric.Profit) earningsColor(value) else DarkPine)
            }
        }
        Rule()
        Breakdown(report, catalog)
        if (extras != null) Row(horizontalArrangement = Arrangement.spacedBy(8.dp), content = extras)
    }
}

@Composable
private fun Breakdown(report: RunReport, catalog: Catalog) {
    val days = report.daysPlayed
    val sales = days.sumOf { it.me.revenue }
    Words("Your ${report.days} days", size = 21, weight = BLACK, title = true)
    Pair("Sales", dollars(sales))
    Pair("Supplies, gear & fees", dollars(sales - report.profit))
    val power = days.sumOf { it.me.balance?.power ?: 0.0 }
    val spoilage = days.sumOf { it.me.balance?.spoiled ?: 0.0 }
    if (power > 0) Pair("Of that, refrigeration", dollars(power))
    if (spoilage > 0) Pair("Of that, spoiled stock", dollars(spoilage))
    Pair("Net profit", delta(report.profit), color = earningsColor(report.profit))
    Pair("Best cash day", "Day ${report.best.market.day} · ${delta(report.best.me.cashChange)}")
    Pair("Customer satisfaction", if (report.sold == 0) "No sales" else "${(report.satisfaction * 100).roundToInt()}%")
    Pair("Returning purchases", "${days.sumOf { it.me.returning }}")
    Pair("Missed after sellout", "${days.sumOf { it.me.soldOut }}")
    Pair("Chose a rival", "${days.sumOf { it.me.lostToRival }}")
    Pair("Price too high", "${days.sumOf { it.me.tooPricey }}")
    Rule()
    Words("Cups sold by flavor", size = 19, weight = HEAVY, title = true)
    for (flavor in flavors) {
        val count = days.sumOf { it.me.sold(flavor) }
        Row(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            Words(flavor.title(), Modifier.width(94.dp))
            Bar(count.toFloat() / max(1, report.sold), drinkColor(flavor), Modifier.weight(1f))
            Words("$count", Modifier.widthIn(min = 38.dp), align = TextAlign.End)
        }
    }
    if (days.any { it.me.pick != null }) {
        Rule()
        Words("Upgrades in action", size = 19, weight = HEAVY, title = true)
        for (d in days) {
            val pick = d.me.pick ?: continue
            val uses = days.sumOf { it.me.effects[pick] ?: 0 }
            Pair("Day ${d.market.day} · ${catalog.perks[pick]?.name ?: pick}",
                if (pick in listOf("freezer", "press", "value", "tour")) "$uses cups discounted" else "$uses qualifying sales")
        }
    }
}
@Composable
fun Bar(share: Float, color: Color, modifier: Modifier = Modifier) = Spacer(modifier.height(6.dp).drawBehind {
    val round = CornerRadius(size.height / 2)
    drawRoundRect(Pine, cornerRadius = round, alpha = 0.14f)
    if (share > 0) drawRoundRect(color, size = Size(size.width * share.coerceIn(0f, 1f), size.height), cornerRadius = round)
})

private val inks = listOf(0x007864, 0xcb3b58, 0x5556bb, 0xb45508).map(::rgb)
fun inkOf(seat: Int) = inks[seat % inks.size]
private fun DrawScope.marker(seat: Int, at: Offset, r: Float) = when (seat) {
    0 -> drawCircle(inkOf(0), r, at)
    1 -> drawRect(inkOf(1), at - Offset(r * 0.88f, r * 0.88f), Size(r * 1.76f, r * 1.76f))
    2 -> drawPath(Path().apply { moveTo(at.x, at.y - r * 1.25f); lineTo(at.x + r * 1.25f, at.y); lineTo(at.x, at.y + r * 1.25f); lineTo(at.x - r * 1.25f, at.y); close() }, inkOf(2))
    else -> drawPath(Path().apply { moveTo(at.x, at.y - r * 1.15f); lineTo(at.x + r * 1.15f, at.y + r * 0.9f); lineTo(at.x - r * 1.15f, at.y + r * 0.9f); close() }, inkOf(3))
}
@Composable
fun Marker(seat: Int) = Canvas(Modifier.size(14.dp)) { marker(seat, center, 5.dp.toPx()) }

/** Round numbers that cover the values with about four lines. */
fun ticks(low: Double, high: Double): List<Double> {
    val span = if (high - low < 1e-9) 1.0 else high - low
    val rough = span / 4
    val unit = 10.0.pow(floor(log10(rough)))
    val step = unit * listOf(1.0, 2.0, 2.5, 5.0, 10.0).first { it * unit >= rough - 1e-9 }
    val first = floor(low / step + 1e-9)
    val last = max(first + 1, ceil(high / step - 1e-9))
    return (first.toLong()..last.toLong()).map { it * step }
}
private fun axis(n: Double, money: Boolean) = (if (n < 0) "−" else "") + (if (money) "$" else "") +
    abs(n).let { if (it == floor(it)) "${it.toLong()}" else String.format(java.util.Locale.US, "%.2f", it) }

@Composable
fun RaceChart(report: RunReport, metric: RaceMetric, picked: Int, height: Dp, pick: (Int) -> Unit) {
    val measurer: TextMeasurer = rememberTextMeasurer()
    val latest by rememberUpdatedState(pick)
    val lines = remember(report, metric) { report.finish.stands.indices.map { seat -> report.daysPlayed.map { metric.value(it.stands[seat]) } } }
    val scale = remember(lines) {
        val low = lines.minOf { it.min() }
        val high = lines.maxOf { it.max() }
        if (metric == RaceMetric.Reputation) ticks(low, high) else ticks(min(0.0, low), max(0.0, high))
    }
    val money = metric == RaceMetric.Cash || metric == RaceMetric.Profit
    val days = report.days
    val words = "${metric.label} by day. Day $picked: " + report.daysPlayed[picked - 1].stands.joinToString { it.stand.name + " " + metric.label(metric.value(it)) }
    val style = TextStyle(fontFamily = Nunito, fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Pine)
    val labels = remember(scale, measurer, money) { scale.map { measurer.measure(axis(it, money), style) } }
    val gutter = labels.maxOf { it.size.width }.toFloat()
    Canvas(
        Modifier.fillMaxWidth().height(height).semantics { contentDescription = words }.pointerInput(days, gutter) {
            fun at(x: Float) {
                val left = gutter + 16.dp.toPx()
                latest((1 + (x - left) / (size.width - left - 10.dp.toPx()) * (days - 1)).roundToInt().coerceIn(1, days))
            }
            detectTapGestures { at(it.x) }
        }.pointerInput(days, gutter) {
            detectHorizontalDragGestures { change, _ ->
                val left = gutter + 16.dp.toPx()
                latest((1 + (change.position.x - left) / (size.width - left - 10.dp.toPx()) * (days - 1)).roundToInt().coerceIn(1, days))
            }
        },
    ) {
        val left = gutter + 16.dp.toPx()
        val right = size.width - 10.dp.toPx()
        val top = 9.dp.toPx()
        val bottom = size.height - 22.dp.toPx()
        fun x(day: Int) = left + (right - left) * (day - 1) / (days - 1)
        fun y(n: Double) = bottom - (bottom - top) * ((n - scale.first()) / (scale.last() - scale.first())).toFloat()
        scale.forEachIndexed { i, n ->
            drawLine(Pine, Offset(gutter + 6.dp.toPx(), y(n)), Offset(size.width, y(n)), 1.dp.toPx(), alpha = 0.18f)
            drawText(labels[i], topLeft = Offset(gutter - labels[i].size.width, y(n) - labels[i].size.height / 2f))
        }
        for (day in when (days) { 7 -> (1..7).toList(); 14 -> listOf(1, 3, 5, 7, 9, 11, 14); else -> listOf(1, 5, 10, 15, 20, 25, 30) }) {
            val text = measurer.measure("$day", style.copy(color = DarkPine))
            drawText(text, topLeft = Offset(x(day) - text.size.width / 2f, bottom + 6.dp.toPx()))
        }
        drawLine(Pine, Offset(x(picked), top), Offset(x(picked), bottom), 1.dp.toPx(), alpha = 0.45f,
            pathEffect = PathEffect.dashPathEffect(floatArrayOf(3.dp.toPx(), 3.dp.toPx())))
        // Draw the player last so their line stays on top.
        for (seat in lines.indices.reversed()) {
            val path = Path()
            lines[seat].forEachIndexed { i, n -> if (i == 0) path.moveTo(x(1), y(n)) else path.lineTo(x(i + 1), y(n)) }
            drawPath(path, inkOf(seat), style = Stroke((if (seat == 0) 3.5f else 2.5f).dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
            lines[seat].forEachIndexed { i, n ->
                marker(seat, Offset(x(i + 1), y(n)), (if (i + 1 == picked) 5.2f else if (days > 14) 1.8f else 3.3f).dp.toPx())
            }
        }
    }
}
