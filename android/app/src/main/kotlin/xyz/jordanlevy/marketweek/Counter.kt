package xyz.jordanlevy.marketweek

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.LocalContentColor
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

val flavors = listOf("classic", "strawberry", "mint")

@Composable
fun Counter(store: Store, g: Game, show: (Sheet) -> Unit) {
    val wide = LocalWide.current
    var reconsider by rememberSaveable { mutableStateOf(false) }
    val choosing = g.offers.isNotEmpty() && (!g.decided || reconsider)
    val upgrade = remember { BringIntoViewRequester() }
    val morning = rememberScrollState()
    val scope = rememberCoroutineScope()
    LaunchedEffect(choosing) { if (wide) if (choosing) upgrade.bringIntoView() else morning.animateScrollTo(0) }

    val market: @Composable ColumnScope.() -> Unit = {
        Morning(g, show)
        if (g.plan.edition == 3) News(store, g)
        if (choosing) Offers(store, g, Modifier.bringIntoViewRequester(upgrade)) { reconsider = false }
        val change = if (!choosing && g.offers.isNotEmpty()) ({ reconsider = true }) else null
        if (wide) Flavors(store, g, change)
        if (!choosing && (g.perks.isNotEmpty() || g.offers.isNotEmpty())) Owned(store, g, change)
        if (!wide) Flavors(store, g, null)
    }
    Column(Modifier.fillMaxSize().background(Pine)) {
        if (wide) Row(Modifier.weight(1f)) {
            Column(Modifier.weight(1f).verticalScroll(morning).padding(vertical = 10.dp), Arrangement.spacedBy(10.dp), content = market)
            Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(vertical = 10.dp), Arrangement.spacedBy(10.dp)) {
                Shop(store, g, show)
                Mix(store, g)
            }
        } else Column(Modifier.weight(1f).verticalScroll(morning).padding(bottom = 16.dp), Arrangement.spacedBy(12.dp)) {
            Park(g, Modifier.fillMaxWidth().height(124.dp))
            market()
            Mix(store, g)
            Shop(store, g, show)
        }
        Till(store, g, choosing, { scope.launch { upgrade.bringIntoView() } }) { show(Sheet.Shop) }
    }
}

@Composable
private fun Morning(g: Game, show: (Sheet) -> Unit) = Row(
    Modifier.padding(horizontal = if (LocalWide.current) 14.dp else 20.dp), Arrangement.spacedBy(10.dp), Alignment.CenterVertically,
) {
    MenuButton { show(Sheet.Menu) }
    CompositionLocalProvider(LocalContentColor provides Color.White) {
        Column(Modifier.weight(1f), Arrangement.spacedBy(3.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Fit("Day ${g.market.day} of ${g.config.days}", Modifier.weight(1f), 24, HEAVY, Lemon)
                Words(dollars(g.stands[0].cash), Modifier.semantics { contentDescription = "Cash " + dollars(g.stands[0].cash) }, 24, HEAVY, Lemon)
            }
            Fit(g.board.reputation, size = 14, weight = HEAVY, color = MintWash)
            Words(g.market.headline, size = 17, weight = HEAVY)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                WeatherGlyph(g.market.weather)
                Fit("${g.weathertype} · ${g.market.visitors} visitors", Modifier.weight(1f))
                if (g.config.variant != "classic" || g.stands.size > 1)
                    Press(if (g.config.variant == "classic") "Scout" else "Gear & scouting", compact = true) { show(Sheet.Investments) }
            }
            if (g.plan.edition != 3 && g.board.intel.isNotEmpty()) Words(g.board.intel)
            g.board.gear.firstOrNull { it.key == g.plan.equipment }?.let { Words(it.name + " · " + dollars(it.price) + " in order") }
        }
    }
}

@Composable
private fun News(store: Store, g: Game) = CompositionLocalProvider(LocalContentColor provides Color.White) {
    Column(Modifier.fillMaxWidth().padding(horizontal = if (LocalWide.current) 16.dp else 24.dp), Arrangement.spacedBy(5.dp)) {
        val tomorrow = g.market.tomorrow
        if (tomorrow != null) Outlook(tomorrow, g.board.spoilage)
        else if (g.stands.size > 1 && store !is OnlineStore) Words("Last day. Rivals may try a small premium batch or a volume sale.", size = 14, weight = BOLD)
        if (g.board.news.isNotEmpty()) Note(Icons.Rounded.Campaign, g.board.news, size = 14, weight = BOLD)
        if (g.board.intel.isNotEmpty()) Note(Icons.Rounded.Visibility, g.board.intel, size = 14, weight = BOLD)
    }
}

@Composable
private fun Outlook(report: Forecast, loss: Map<String, Int>) {
    var open by rememberSaveable { mutableStateOf(false) }
    val likely = weatherName(report.likely).lowercase()
    Row(
        Modifier.fillMaxWidth().clickable(remember { MutableInteractionSource() }, null, role = Role.Button) { open = !open }
            .semantics { stateDescription = if (open) "Expanded" else "Collapsed" }.heightIn(min = 46.dp),
        Arrangement.spacedBy(7.dp), Alignment.CenterVertically,
    ) {
        WeatherGlyph(report.likely)
        Words("Tomorrow · ${report.odds[report.likely] ?: 0}% $likely", Modifier.weight(1f), 14, BOLD)
        Glyph(if (open) Icons.Rounded.KeyboardArrowDown else Icons.Rounded.ChevronRight, tint = Lemon)
    }
    if (open) Column(Modifier.padding(bottom = 8.dp), Arrangement.spacedBy(6.dp)) {
        Words("${report.visitors} visitors if $likely. Heat spoils more lemons overnight.", size = 14, weight = BOLD)
        for ((key, odds) in report.odds.entries.sortedWith(compareByDescending<Map.Entry<String, Int>> { it.value }.thenBy { it.key }))
            Row(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(7.dp), Alignment.CenterVertically) {
                WeatherGlyph(key)
                Fit(weatherName(key), Modifier.weight(1f), 14, BOLD)
                Fit("$odds%", Modifier.weight(0.6f), 14, BOLD, Lemon)
                Words("${loss[key] ?: 0}% lemon loss", size = 14, weight = BOLD)
            }
    }
}

@Composable
private fun Offers(store: Store, g: Game, modifier: Modifier, done: () -> Unit) = Paper(modifier, 10.dp) {
    val settle = { key: String? -> store.choose(key); done() }
    val short = g.stands[0].cash - g.board.cost < g.fee
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Words("Pick an upgrade", size = 20, weight = HEAVY, title = true)
            Words((if (g.fee > 0) dollars(g.fee) else "Free") + ", lasts the whole run", size = 14)
        }
        Press("Pass", label = "Pass on upgrades today") { settle(null) }
    }
    for (key in g.offers) {
        val perk = store.catalog.perks[key] ?: continue
        Choice(g.pick == key, { settle(key) }, Modifier.fillMaxWidth(), !short && g.plan.equipment != key) {
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                Glyph(perkIcon(key), size = 26.dp)
                Column(Modifier.weight(1f), Arrangement.spacedBy(3.dp)) {
                    Words(perk.name, size = 17, weight = HEAVY)
                    for (combo in g.board.combos) {
                        val other = if (combo.a == key) combo.b else if (combo.b == key) combo.a else continue
                        if (other in g.perks && g.pick != other) Words(combo.name + " · " + combo.detail, size = 13, weight = HEAVY)
                    }
                    Words(perk.description, size = 14)
                }
                if (g.pick == key) Glyph(Icons.Rounded.CheckCircle)
            }
        }
    }
    if (short) Words("Not enough cash for a pick today. Pass to keep going.", color = Berry)
}

@Composable
private fun Owned(store: Store, g: Game, change: (() -> Unit)?) = Paper(gap = 8.dp) {
    val wide = LocalWide.current
    var explained by rememberSaveable { mutableStateOf<String?>(null) }
    if (!wide) Row(verticalAlignment = Alignment.CenterVertically) {
        Words("Your upgrades", Modifier.weight(1f), 18, HEAVY, title = true)
        if (change != null) Press("Change pick", act = change)
    }
    if (g.perks.isNotEmpty()) Row(Modifier.horizontalScroll(rememberScrollState()).padding(bottom = 4.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
        if (wide) Words("Upgrades", size = 16, weight = HEAVY)
        for (key in g.perks) {
            val used = key in g.bill.active
            Press({ explained = if (explained == key) null else key }, active = explained == key,
                value = if (used) "Working with this batch" else "Not working with this batch") {
                Glyph(perkIcon(key))
                Words(store.catalog.perks[key]?.name ?: key, weight = HEAVY)
                if (used) Glyph(Icons.Rounded.Check, size = 18.dp)
            }
        }
    }
    explained?.takeIf { it in g.perks }?.let { store.catalog.perks[it] }?.let { Words(it.description) }
    if (g.offers.isNotEmpty() && g.pick == null) Words("You passed on today’s pick.")
    for (combo in g.board.combos) if (combo.a in g.perks && combo.b in g.perks) {
        Words((if (combo.active) "Ready · " else "Idle · ") + combo.name, weight = HEAVY)
        Words(combo.detail)
    }
    if (g.saved > 0) Words("Saving " + dollars(g.saved) + " on supplies", weight = HEAVY)
}

@Composable
private fun Flavors(store: Store, g: Game, change: (() -> Unit)?) = Paper {
    val wide = LocalWide.current
    val art = LocalArt.current
    Row(verticalAlignment = Alignment.CenterVertically) {
        Fit(if (g.plan.second == null) "Today’s lemonade" else "Lead pitcher", Modifier.weight(1f), 20, HEAVY)
        if (change != null) Press("Change pick", compact = true, act = change)
    }
    Row(Modifier.height(IntrinsicSize.Max), Arrangement.spacedBy(if (wide) 6.dp else 8.dp)) {
        for (f in flavors) {
            val chosen = f == g.plan.flavor
            val fans = g.market.demand[f] ?: 0
            val wear = g.board.wear[f] ?: 0
            val cost = dollars(g.costs[f] ?: 0.0)
            Choice(chosen, { store.edit { it.leading(f) }; store.audio.effect("select") }, Modifier.weight(1f).fillMaxHeight(),
                label = "${f.title()}, $fans percent fans, " + if (f == "classic") "base cost" else "$cost extra per cup",
                value = if (wear > 0) "Fatigue, minus $wear cents" else null) {
                Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
                    Image(art.pitcher(f), null, Modifier.height(30.dp))
                    if (chosen) Glyph(Icons.Rounded.CheckCircle, size = 19.dp)
                }
                Fit(f.title(), size = if (wide) 15 else 16, weight = HEAVY)
                Fit("$fans% fans", size = 14)
                Fit(if (f == "classic") "Base" else "+$cost", size = 14)
                if (wear > 0) Fit("Fatigue −$wear¢", size = 13, weight = HEAVY, color = Berry)
            }
        }
    }
    Words(if (g.plan.edition != 3 || g.market.day == 1) "Fans pay more for their favorite. Flavoring expires at close."
        else if ("special" in g.bill.active) "House special protects yesterday’s lead flavor."
        else "After two days of the same drink, budgets fall. Rest it for a day to reset.", size = 14, weight = MEDIUM)
    if (g.board.pitcher) SplitPitcher(store, g)
}

@Composable
private fun SplitPitcher(store: Store, g: Game) {
    val art = LocalArt.current
    val second = g.plan.second
    val options = flavors.filter { it != g.plan.flavor }
    Rule()
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        Fit("Second pitcher", Modifier.weight(1f), 17, HEAVY)
        Press(if (second != null) "Use one flavor" else if (g.plan.cups < 2) "Stock 2+ cups" else "Split batch", compact = true, enabled = g.plan.cups >= 2) {
            store.edit { plan ->
                val flavor = flavors.filter { it != plan.flavor }.maxBy { g.market.demand[it] ?: 0 }
                plan.copy(second = if (plan.second == null) Split(flavor, max(1, Math.round(plan.cups / 3f))) else null)
            }
        }
    }
    if (second == null) return
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        for (flavor in options) Press({ store.edit { it.copy(second = it.second?.copy(flavor = flavor)) } }, Modifier.weight(1f),
            active = second.flavor == flavor, label = "Second pitcher $flavor") {
            Image(art.pitcher(flavor), null, Modifier.height(26.dp))
            Fit(flavor.title(), weight = HEAVY)
        }
    }
    Words("Same mix and price", size = 14, weight = MEDIUM)
    Pair("${g.plan.cups - second.cups} ${g.plan.flavor}", "${second.cups} ${second.flavor}")
    if (g.plan.cups > 2) Dial(second.cups.toDouble(), 1.0..(g.plan.cups - 1.0), 1.0, "Second pitcher cups", "${second.cups} of ${g.plan.cups}") { n ->
        store.edit { it.copy(second = it.second?.copy(cups = n.toInt().coerceIn(1, max(1, it.cups - 1)))) }
    }
}

@Composable
private fun Mix(store: Store, g: Game) = Paper(gap = 8.dp) {
    var past by remember { mutableStateOf(false) }
    Row(verticalAlignment = Alignment.CenterVertically) {
        Words("Mix per cup", Modifier.weight(1f), 20, HEAVY, title = true)
        if (g.board.recipes.isNotEmpty()) Box {
            Press("Past mixes") { past = true }
            DropdownMenu(past, { past = false }, containerColor = Cream) {
                Themed { Column { for (old in g.board.recipes) DropdownMenuItem({ Words(old.label) }, {
                    past = false
                    store.edit { it.copy(recipe = old.recipe) }
                }) } }
            }
        }
    }
    Words(g.hint)
    if (g.board.taste.isNotEmpty() || g.board.recipes.isNotEmpty()) {
        Words("Lemons / sugar / ice · " + g.weathertype.lowercase() + " days")
        if (g.board.taste.isNotEmpty()) Words(g.board.taste, size = 14, weight = HEAVY)
        g.board.recipes.firstOrNull()?.let { Words(it.label, size = 14, weight = MEDIUM) }
    } else Words("After today, reuse a mix that worked in this weather.", size = 14, weight = MEDIUM)
    for (part in Part.entries) {
        val value = g.plan.recipe[part]
        val pour = { by: Double ->
            store.edit { it.copy(recipe = it.recipe.with(part, tenth(it.recipe[part] + by).coerceIn(part.low, 5.0))) }
        }
        val name = part.name.lowercase()
        Row(Modifier.heightIn(min = 50.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            Column(Modifier.width(58.dp).clearAndSetSemantics {}) {
                Fit(part.name, size = 14)
                Fit(amount(value), size = 20, weight = HEAVY)
            }
            Press(Icons.Rounded.Remove, "Less $name", enabled = value > part.low, repeats = true) { pour(-part.step) }
            Dial(value, part.low..5.0, part.step, part.name + " per cup", amount(value), Modifier.weight(1f)) { n ->
                store.edit { it.copy(recipe = it.recipe.with(part, n)) }
            }
            Press(Icons.Rounded.Add, "More $name", enabled = value < 5, repeats = true) { pour(part.step) }
        }
    }
}

private fun margin(g: Game) = if (g.plan.cups > 0) delta(g.plan.price - g.bill.unitCost) + (if (g.plan.second == null) " per cup" else " avg / cup") else "Closed"
private fun unitCost(g: Game) = "Costs " + dollars(g.bill.unitCost) + " a cup"

@Composable
private fun Shop(store: Store, g: Game, show: (Sheet) -> Unit) = Paper(gap = if (LocalWide.current) 6.dp else 12.dp) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Words("Set up shop", Modifier.weight(1f), 20, HEAVY, title = true)
        Press("Stock up") { show(Sheet.Shop) }
    }
    Row(Modifier.clickable(remember { MutableInteractionSource() }, null, role = Role.Button) { show(Sheet.Shop) }, Arrangement.spacedBy(4.dp)) {
        for (supply in g.board.supplies) Column(
            Modifier.weight(1f).background(if (supply.band == "Low") MintWash else Color.White, RoundedCornerShape(10.dp)).padding(vertical = 5.dp),
            Arrangement.spacedBy(2.dp), Alignment.CenterHorizontally,
        ) {
            Words(supply.key.title(), size = 13, weight = BOLD)
            Words(dollars(supply.price), size = 19, weight = HEAVY)
            Fit(supply.band + supply.trend, size = 12, weight = BOLD)
        }
    }
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Words("${g.stands.size} stand${if (g.stands.size == 1) "" else "s"} sharing ${g.market.visitors} visitors", size = 14)
        Words(g.board.limit, size = 14, weight = HEAVY)
        if (g.board.limitReason.isNotEmpty()) Words(g.board.limitReason, size = 14, weight = MEDIUM)
    }
    Adjuster("Cups to stock", g.plan.cups.toString(), listOf("−10" to -10, "−1" to -1, "+1" to 1, "+10" to 10), "cups", g.plan.cups == 0) { n ->
        store.edit { it.resized(max(0, it.cups + n)) }
    }
    Adjuster("Price per cup", dollars(g.plan.price), listOf("−25¢" to -25, "−5¢" to -5, "+5¢" to 5, "+25¢" to 25), "cents", g.plan.price <= 0) { n ->
        store.edit { it.copy(price = max(0.0, cents(it.price + n / 100.0))) }
    }
    if (!LocalWide.current) Words(unitCost(g), size = 14)
    if (g.plan.edition == 3) Fold(g.board.reputation) {
        Words("At 50 reputation, aim above 75% satisfaction to grow. More ratings carry more weight. Higher scores take better ratings to keep.", size = 14, weight = MEDIUM)
    }
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        val n = g.board.breakEven
        Fit(if (n == null) "Free cups won’t cover spend" else if (n == 0) "No spend to recover" else "Recover spend at $n ${if (n == 1) "sale" else "sales"}",
            Modifier.weight(1f), weight = HEAVY, color = if (n == null || n > g.plan.cups) Berry else Pine)
        Words(margin(g), Modifier.semantics { contentDescription = "Margin " + margin(g) }, weight = HEAVY, color = earningsColor(g.plan.price - g.bill.unitCost))
    }
    g.bill.batches?.takeIf { it.size > 1 }?.forEach {
        Pair("${it.cups} ${it.flavor}", delta(g.plan.price - it.unitCost) + " per cup", size = 14, weight = BOLD, color = earningsColor(g.plan.price - it.unitCost))
    }
    if (g.board.risk.isNotEmpty()) Words(g.board.risk, size = 14, weight = MEDIUM)
    ColdStorage(store, g)
}

@Composable
private fun Adjuster(label: String, value: String, steps: kotlin.collections.List<kotlin.Pair<String, Int>>, unit: String, empty: Boolean, commit: (Int) -> Unit) {
    val wide = LocalWide.current
    val buttons: @Composable (Modifier) -> Unit = { modifier ->
        Row(modifier, Arrangement.spacedBy(if (wide) 5.dp else 8.dp)) {
            for ((text, n) in steps) Press({ commit(n) }, Modifier.weight(1f), compact = true, enabled = n > 0 || !empty, repeats = true, value = value,
                label = (if (n < 0) "Decrease" else "Increase") + " by ${abs(n)} " + if (abs(n) == 1) unit.dropLast(1) else unit) {
                Fit(text, size = if (wide) 14 else 16, weight = HEAVY)
            }
        }
    }
    BoxWithConstraints {
        if (wide && maxWidth >= 320.dp) Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.width(84.dp).semantics(mergeDescendants = true) {}) {
                Fit(label, size = 14)
                Fit(value, size = 20, weight = HEAVY)
            }
            buttons(Modifier.weight(1f))
        } else Column(verticalArrangement = Arrangement.spacedBy(if (wide) 2.dp else 6.dp)) {
            Row(Modifier.semantics(mergeDescendants = true) {}) {
                Words(label, Modifier.weight(1f).alignByBaseline(), 16)
                Words(value, Modifier.alignByBaseline(), if (wide) 21 else 24, HEAVY)
            }
            buttons(Modifier.fillMaxWidth())
        }
    }
}

private fun notice(g: Game) = when {
    !g.bill.affordable && g.plan.cups == 0 -> "The extras cost more than you have. Clear some in the shopping list."
    !g.bill.affordable -> "This batch costs more than you have."
    g.plan.cups == 0 -> "No sales today. Gear, scouting and power still cost cash."
    g.plan.price < g.bill.unitCost -> "This price is below today’s cost per cup."
    g.market.day == g.config.days -> "Final day. Unsold stock has no cash value."
    g.plan.cups > g.market.visitors -> "More cups than visitors. Leftovers may spoil."
    else -> null
}

@Composable
private fun Till(store: Store, g: Game, choosing: Boolean, offers: () -> Unit, shop: () -> Unit) {
    val wide = LocalWide.current
    val notice = notice(g)
    val online = store as? OnlineStore
    Checkout(if (wide) null else notice) {
        Column(Modifier.weight(1f)) {
            Fit("Spend " + dollars(g.board.cost + g.bill.spend + if (g.pick == null) 0.0 else g.fee))
            Fit(if (g.left < 0) "Over by " + dollars(-g.left) else dollars(g.left) + " left", size = 19, weight = HEAVY, color = Lemon)
        }
        if (wide) {
            Column(Modifier.weight(1f)) {
                Fit(unitCost(g))
                Fit(margin(g), size = 19, weight = HEAVY, color = rgb(if (g.plan.price < g.bill.unitCost) 0xffa7ad else 0x85efaa))
            }
            Box(Modifier.weight(1.3f)) { if (notice != null) Words(notice, size = 14) }
        }
        if (choosing) Action("Pick or pass", act = offers)
        else if (!g.bill.affordable) if (g.plan.cups == 0) Action("Shopping list", act = shop) else Action("Fit budget") { store.fit() }
        else Action(if (online != null) "Lock in order" else if (g.plan.cups > 0) "Open stand" else "Stay closed",
            g.canOpen && online?.connected != false) { store.open() }
    }
}
/** The anchored button that moves the day along. */
@Composable
fun Action(title: String, enabled: Boolean = true, act: () -> Unit) =
    Press(title, Modifier.widthIn(min = 150.dp), primary = true, enabled = enabled, act = act)
