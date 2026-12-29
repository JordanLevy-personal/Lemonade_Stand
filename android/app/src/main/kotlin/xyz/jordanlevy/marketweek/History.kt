package xyz.jordanlevy.marketweek

import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.BarChart
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import kotlin.math.abs
import kotlin.math.max

@Composable
fun History(store: Store, view: (RunReport) -> Unit) {
    val scores = store.snapshot?.records.orEmpty()
    val current = if (store.game?.completed == true) scores.lastIndex else -1
    val setup = if (store.home) store.setup else store.game?.config ?: store.setup
    val (same, other) = scores.indices.reversed().partition { scores[it].config.matches(setup) }
    var archives by remember { mutableStateOf(emptyMap<Int, File>()) }
    var preview by remember { mutableStateOf<RunReport?>(null) }
    var previewDay by remember { mutableIntStateOf(setup.days) }
    var unavailable by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    suspend fun load(i: Int) = if (i == current) store.finalReport()
        else RunReport.read(withContext(Dispatchers.IO) { archives[i]?.readText() } ?: throw GameError("No archived ledger."))

    LaunchedEffect(scores) {
        archives = RunReport.archiveIndex(store.history, if (current >= 0) scores.dropLast(1) else scores)
        if (same.size == 1) try { preview = load(same[0]) } catch (e: CancellationException) { throw e } catch (_: Exception) {}
    }
    val entry: @Composable (Int, Double?) -> Unit = { i, high ->
        Run(store, scores[i], i, high, i in same, if (i == current || i in archives) ({
            scope.launch { try { view(load(i)) } catch (e: CancellationException) { throw e } catch (_: Exception) { unavailable = true } }
        }) else null)
    }
    Words("Market #${setup.seed} · ${setup.days} days", size = 20, weight = HEAVY, title = true)
    if (same.isEmpty()) Words("No finishes with these settings yet.")
    preview?.let { run ->
        val day = run.daysPlayed[previewDay.coerceIn(1, run.days) - 1]
        Words("Cash after day ${day.market.day}", size = 17, weight = HEAVY)
        RaceChart(run, RaceMetric.Cash, day.market.day, 145.dp) { previewDay = it }
        for (row in day.stands.indices.chunked(2)) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            for (i in row) Row(Modifier.weight(1f), Arrangement.spacedBy(6.dp), androidx.compose.ui.Alignment.CenterVertically) {
                Marker(i)
                Fit("${day.stands[i].stand.name} ${dollars(day.stands[i].stand.cash)}", weight = HEAVY, color = inkOf(i))
            }
        }
        Words("Replay this market with different picks to compare your finishes.")
    }
    val high = same.maxOfOrNull { scores[it].cash }.takeIf { same.size > 1 }
    for (i in same) entry(i, high)
    if (other.isNotEmpty()) {
        Words("Other markets", Modifier.padding(top = 6.dp), 20, HEAVY, title = true)
        for (i in other) entry(i, null)
    }
    if (unavailable) Ask("This ledger couldn’t be opened.", "OK", { unavailable = false }, cancel = null) {}
}

@Composable
private fun Run(store: Store, score: Score, i: Int, high: Double?, here: Boolean, open: (() -> Unit)?) = Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
    Rule()
    if (!here) Words("Market #${score.config.seed} · ${score.config.days} days")
    Pair("Run ${i + 1} · ${store.catalog.variants[score.config.variant]?.name ?: score.config.variant}", dollars(score.cash), size = 18, weight = HEAVY)
    if (high != null && high > 0) Bar((max(0.0, score.cash) / high).toFloat(), Pine, Modifier.fillMaxWidth())
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Words("${score.sales} sold · ${score.rep.toInt()} rep", Modifier.weight(1f))
        Words(if (score.margin == null) "Solo" else if (score.margin == 0.0) "Tied on cash" else dollars(abs(score.margin)) + if (score.margin > 0) " ahead" else " behind")
    }
    if (score.picks.isNotEmpty()) Words(score.picks.joinToString(" · ") { store.catalog.perks[it]?.name ?: it }, size = 14, weight = MEDIUM)
    if (open != null) Press("View graphs and results", icon = Icons.Rounded.BarChart, act = open)
}
