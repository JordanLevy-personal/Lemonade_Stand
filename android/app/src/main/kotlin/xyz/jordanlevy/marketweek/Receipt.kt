package xyz.jordanlevy.marketweek

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.GenericShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Campaign
import androidx.compose.material3.LocalContentColor
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import java.util.Locale
import kotlin.math.max
import kotlin.math.roundToInt

private fun summary(g: Game, me: Report) = when {
    g.completed && g.stands.size == 1 -> "Market complete"
    g.completed && g.tie -> "Tie for first"
    g.completed -> if (g.names[0] == "You") "You won the market!" else g.names[0] + " won the market"
    me.plan.cups == 0 -> "Closed for the day"
    me.soldOut > 0 -> "Sold out, and ${me.soldOut} more wanted a cup"
    me.tooPricey > g.market.visitors / 3 -> "Try a closer mix or a lower price"
    me.lostToRival > me.sold -> "Compare your price with the other stands"
    else -> "Closing time"
}

@Composable
fun Receipt(store: Store, g: Game, day: Closed, menu: () -> Unit, finale: () -> Unit) {
    val online = store as? OnlineStore
    val checkout: @Composable () -> Unit = {
        Checkout {
            MenuButton(menu)
            Column(Modifier.weight(1f).semantics(mergeDescendants = true) {}) {
                Fit(if (g.completed) "Final cash" else "Cash tomorrow")
                Fit(dollars(g.stands[0].cash), size = 21, weight = HEAVY, color = Lemon)
            }
            val ready = online?.me?.ready == true
            Action(if (g.completed) "Run report" else if (ready) "Waiting…" else "Next day", g.completed || (!ready && online?.connected != false)) {
                if (g.completed) finale() else store.next()
            }
        }
    }
    if (LocalWide.current) Row(Modifier.fillMaxSize().background(Pine)) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(vertical = 10.dp)) { Slip(store, g, day) }
        Column(Modifier.weight(1f)) {
            CompositionLocalProvider(LocalContentColor provides Color.White) {
                Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 12.dp), Arrangement.spacedBy(14.dp)) {
                    Scoreboard(store, g, day, onPine = true)
                }
            }
            checkout()
        }
    } else Column(Modifier.fillMaxSize().background(Pine)) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(bottom = 18.dp), Arrangement.spacedBy(14.dp)) {
            Park(g, Modifier.fillMaxWidth().height(112.dp))
            Slip(store, g, day)
        }
        checkout()
    }
}

@Composable
private fun Slip(store: Store, g: Game, day: Closed) {
    val wide = LocalWide.current
    val me = day.results[0]
    val change = g.stands[0].cash - me.opening
    Column(
        Modifier.padding(horizontal = if (wide) 8.dp else 14.dp).fillMaxWidth().background(Cream, tornPaper)
            .padding(horizontal = if (wide) 14.dp else 18.dp).padding(top = if (wide) 12.dp else 18.dp, bottom = 28.dp),
        Arrangement.spacedBy(if (wide) 10.dp else 16.dp),
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
            Note(weatherIcon(g.market.weather), "Day ${g.market.day} of ${g.config.days} · ${g.weathertype} · 6 PM")
            Words(summary(g, me), size = if (wide) 22 else 25, weight = HEAVY, title = true)
            g.ledger.lastOrNull()?.balance?.let {
                Pair("Profit", delta(it.profit), size = 21, weight = HEAVY, color = earningsColor(it.profit))
                Pair("Cash change", delta(change), color = earningsColor(change))
                Pair("Pantry at cost", dollars(it.pantry))
                if (it.waste > 0) Pair("Unused flavoring", dollars(it.waste))
                if ((it.spoiled ?: 0.0) > 0) Pair("Spoilage & melt", dollars(it.spoiled!!))
                if (it.expired > 0) Pair("Final stock written off", dollars(it.expired))
                Words("Profit includes the change in pantry value. All waste is already deducted.", size = 13, weight = MEDIUM)
            }
        }
        val night = me.overnight
        if (day.news.isNotEmpty() || night != null) Section("Tomorrow") {
            if (day.news.isNotEmpty()) Note(Icons.Rounded.Campaign, day.news)
            if (night != null) {
                Note(weatherIcon(night.weather), "${weatherName(night.weather)} · ${night.percent}% loss on warm lemons")
                Pair("Lost", "${amount(night.lost.lemons)} lemons · ${amount(night.lost.ice)} ice")
                if (night.power > 0) Pair("Saved by fridge", "${amount(night.saved.lemons)} lemons · ${amount(night.saved.ice)} ice")
                val stock = g.stands[0].inventory
                Words("On hand · ${amount(stock.lemons)} lemons · ${amount(stock.sugar)} sugar · ${amount(stock.ice)} ice", size = 14, weight = MEDIUM)
            }
        }
        Section("Cash") {
            val power = night?.power ?: 0.0
            Pair("Started with", dollars(me.opening))
            Pair("Sales", dollars(me.revenue))
            Pair("Supplies", dollars(-g.bill.spend))
            if (g.board.cost > power) Pair("Equipment & scouting", dollars(power - g.board.cost))
            if (power > 0) Pair("Refrigeration", dollars(-power))
            Pair("Upgrade", if (g.pick == null) "None" else dollars(-g.fee))
            Pair(if (g.completed) "Final cash" else "Closing cash", dollars(g.stands[0].cash), size = 18, weight = HEAVY)
            if (g.saved > 0) Pair("Saved on supplies", dollars(g.saved))
        }
        if (day.feedback.isNotEmpty()) Section("What worked") { for (note in day.feedback) Words(note) }
        Section("Customers") {
            Pair("Sold", "${me.sold} of ${me.plan.cups}")
            if (me.sales != null && me.plan.second != null) for (batch in me.plan.menu) Pair(batch.flavor.title(), "${me.sales[batch.flavor] ?: 0} of ${batch.cups}")
            Pair("Too pricey for the mix", "${me.tooPricey}")
            Pair("Chose another stand", "${me.lostToRival}")
            Pair("Missed after sellout", "${me.soldOut}")
            Pair("Satisfaction", if (me.sold > 0) "${(me.satisfaction * 100).roundToInt()}%" else "None served")
            Pair("Returning buyers", "${me.returning}")
            Pair("Flavor fans served", "${day.visits.count { it.winner == 0 && it.preferred == (it.served ?: me.plan.flavor) }}")
            Pair("Reputation", String.format(Locale.US, "%+d", (g.stands[0].reputation - me.repBefore).roundToInt()))
        }
        if (!wide) Scoreboard(store, g, day, onPine = false)
    }
}

@Composable
private fun Scoreboard(store: Store, g: Game, day: Closed, onPine: Boolean) {
    Section(if (g.stands.size == 1) "Your stand" else "Standings", onPine) {
        for (name in g.names) {
            val i = g.stands.indexOfFirst { it.name == name }
            if (i >= 0) CompositionLocalProvider(LocalContentColor provides if (onPine && i != 0) Color.White else DarkPine) { Standing(store, g, day.results[i], i) }
        }
    }
    if (g.perks.isNotEmpty()) Section("Perk uses · may overlap", onPine) {
        for (key in g.perks) Pair(store.catalog.perks[key]?.name ?: key, "${day.results[0].effects[key] ?: 0}")
    }
}

@Composable
private fun Section(title: String, onPine: Boolean = false, content: @Composable ColumnScope.() -> Unit) =
    Column(verticalArrangement = Arrangement.spacedBy(if (LocalWide.current) 6.dp else 8.dp)) {
        if (!onPine) Rule()
        Words(title, size = 18, weight = HEAVY, color = if (onPine) Lemon else DarkPine, title = true)
        content()
    }

@Composable
private fun Standing(store: Store, g: Game, r: Report, i: Int) = Column(
    Modifier.fillMaxWidth().background(if (i == 0) MintWash else Color.Transparent, RoundedCornerShape(10.dp))
        .semantics(mergeDescendants = true) {}.padding(horizontal = 10.dp, vertical = 6.dp),
    Arrangement.spacedBy(2.dp),
) {
    Pair(g.stands[i].name, dollars(g.stands[i].cash), size = 17, weight = HEAVY)
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
        Words(if (r.plan.cups == 0) "Closed" else r.plan.drinkNames + " at " + dollars(r.plan.price), Modifier.weight(1f), 14)
        if (r.plan.cups > 0) Words("${r.sold} of ${r.plan.cups} sold", size = 14)
    }
    r.pick?.let { Words("Picked " + (store.catalog.perks[it]?.name ?: it), size = 14) }
    g.board.gear.firstOrNull { it.key == r.plan.equipment }?.let { Words("Bought " + it.name + " · " + dollars(it.price), size = 14) }
}

/** Register paper with a serrated tear along the bottom edge. */
private val tornPaper = GenericShape { size, _ ->
    val teeth = max(1, (size.width / 40).toInt())
    val width = size.width / teeth
    val depth = width * 0.55f
    lineTo(size.width, 0f)
    lineTo(size.width, size.height - depth)
    for (n in 0 until teeth) {
        val right = size.width - n * width
        lineTo(right - width / 2, size.height)
        lineTo(right - width, size.height - depth)
    }
    close()
}
