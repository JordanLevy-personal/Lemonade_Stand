package xyz.jordanlevy.marketweek

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import java.io.File
import kotlin.math.abs

// Read the same resolved ledger the player can export. A report never
// advances a day or re-simulates a historical market using newer rules.
@Serializable
data class RunReport(val version: Int, val seed: Long, val days: Int, val variant: String,
                     val rivals: List<String>, val daysPlayed: List<Day>) {
    @Serializable
    data class Result(
        val balance: Balance? = null, val starting: Stand, val stand: Stand, val plan: Plan, val pick: String? = null,
        val sold: Int, val soldOut: Int, val tooPricey: Int, val returning: Int, val lostToRival: Int,
        val revenue: Double, val satisfaction: Double, val effects: Map<String, Int>, val sales: Map<String, Int>? = null,
    ) {
        fun sold(flavor: String) = if (sales != null) sales[flavor] ?: 0 else if (plan.flavor == flavor) sold else 0
        val cashChange get() = stand.cash - starting.cash
    }
    @Serializable
    data class Day(val market: Market, val stands: List<Result>) { val me get() = stands[0] }

    val setup get() = Setup(seed, variant, days, rivals)
    val finish get() = daysPlayed.last()
    val standings get() = finish.stands.map { it.stand }
        .sortedWith(compareByDescending<Stand> { it.cash }.thenByDescending { it.reputation })
    val me get() = finish.me.stand
    val bestRival get() = standings.firstOrNull { it.name != me.name }
    val sold get() = daysPlayed.sumOf { it.me.sold }
    val satisfaction get() = if (sold == 0) 0.0 else daysPlayed.sumOf { it.me.satisfaction * it.me.sold } / sold
    val profit get() = me.cash - daysPlayed[0].me.starting.cash
    val best get() = daysPlayed.maxBy { it.me.cashChange }
    val won get() = bestRival?.let { me.cash > it.cash || (me.cash == it.cash && me.reputation > it.reputation) } ?: false
    val title: String get() {
        val rival = bestRival ?: return "Market complete!"
        if (won) return "You won!"
        if (standings[0].cash == standings[1].cash && standings[0].reputation == standings[1].reputation) return "Tie for first!"
        return "${rival.name} won"
    }
    val margin: String get() {
        val rival = bestRival ?: return "${delta(profit)} over $days days"
        if (me.cash == rival.cash) {
            if (me.reputation == rival.reputation) return "Level with ${rival.name} on cash and reputation"
            return "${if (won) "Won" else "Lost"} on reputation, ${me.reputation.toInt()} to ${rival.reputation.toInt()}"
        }
        return "${dollars(abs(me.cash - rival.cash))} ${if (won) "ahead of" else "behind"} ${rival.name}"
    }
    val highlight: String get() {
        val rival = bestRival
        val other = finish.stands.firstOrNull { it.stand.name == rival?.name }
        if (rival != null && other != null) {
            val gap = finish.me.starting.cash - other.starting.cash
            if (gap < 0 && won) return "You started the last day ${dollars(-gap)} behind ${rival.name} and sold ${finish.me.sold} cups to take the lead."
            if (gap > 0 && !won && rival.cash > me.cash) return "${rival.name} overtook you on day $days with ${delta(other.cashChange)} in net cash."
        }
        if (sold == 0) return "No cups sold. Check your stock and price against the daily demand."
        return "Best day for cash was day ${best.market.day}. You sold ${best.me.sold} cups from your ${best.me.plan.drinkNames} menu for ${delta(best.me.cashChange)} net."
    }

    fun matches(score: Score) = setup == score.config && me.cash == score.cash && me.reputation == score.rep &&
        sold == score.sales && daysPlayed.mapNotNull { it.me.pick } == score.picks &&
        abs(satisfaction - score.satisfaction) < 0.000001 && bestRival?.let { cents(me.cash - it.cash) } == score.margin

    companion object {
        suspend fun read(text: String): RunReport = withContext(Dispatchers.Default) {
            val report = json.decodeFromString<RunReport>(text)
            // People in a room are not listed as rivals, so a room has more stands.
            val stands = report.daysPlayed.firstOrNull()?.stands?.size ?: 0
            val whole = report.version == 1 && report.days in listOf(7, 14, 30) && report.daysPlayed.size == report.days &&
                stands in 1..4 && (report.rivals.isEmpty() || stands == report.rivals.size + 1) &&
                report.daysPlayed.withIndex().all { (i, day) -> day.market.day == i + 1 && day.stands.size == stands }
            if (!whole) throw GameError("This ledger is incomplete.")
            report
        }

        // Scores have no file ID. Work backwards in save order, using each
        // complete matching ledger once. Leave summary-only scores intact.
        suspend fun archiveIndex(folder: File, scores: List<Score>): Map<Int, File> = withContext(Dispatchers.IO) {
            val matches = mutableMapOf<Int, File>()
            val files = folder.listFiles { f -> f.extension == "json" }.orEmpty().sortedByDescending { it.lastModified() }
            for (file in files) {
                ensureActive()
                if (matches.size == scores.size) break
                val report = try { read(file.readText()) } catch (_: Exception) { continue }
                scores.indices.lastOrNull { it !in matches && report.matches(scores[it]) }?.let { matches[it] = file }
            }
            matches
        }
    }
}

enum class RaceMetric(val label: String) {
    Cash("Cash"), Profit("Profit"), Cups("Cups"), Reputation("Rep");
    fun value(row: RunReport.Result) = when (this) {
        Cash -> row.stand.cash
        Profit -> row.balance?.profit ?: cents(row.cashChange)
        Cups -> row.sold.toDouble()
        Reputation -> row.stand.reputation
    }
    fun label(n: Double) = when (this) { Cash -> dollars(n); Profit -> delta(n); else -> n.toInt().toString() }
}
