package xyz.jordanlevy.marketweek

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Build
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp

@Composable
fun Investments(store: Store, g: Game) {
    var scouting by remember { mutableStateOf<Int?>(null) }
    val online = store as? OnlineStore
    if (g.config.variant != "classic") {
        val current = g.board.gear.firstOrNull { it.key == g.plan.equipment }
        Fold("Equipment shop", 18, Icons.Rounded.Build, open = true) {
            Words("Choose one today. Keep it all run. Change your mind until the day opens.", size = 14, weight = MEDIUM)
            for (item in g.board.gear) {
                val chosen = item == current
                val refund = if (current?.key == "cooler" && g.plan.chill == true) g.board.power else 0.0
                val budget = g.available + (current?.price ?: 0.0) + refund
                val late = item.key == "cooler" && g.market.tomorrow == null
                Column(Modifier.padding(top = 8.dp), Arrangement.spacedBy(4.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Words(item.name, Modifier.weight(1f), 17, HEAVY)
                        Press(if (item.owned) "Owned" else if (chosen) "Remove" else if (late) "Last day" else "Buy " + dollars(item.price),
                            active = chosen, enabled = !item.owned && (chosen || (budget >= item.price && !late)),
                            label = (if (item.owned) "Owned " else if (chosen) "Remove " else "Buy ") + item.name,
                            value = if (late && !item.owned) "Last day" else dollars(item.price)) {
                            store.edit { it.equipped(if (chosen) null else item.key) }
                        }
                    }
                    Words(item.description, size = 14, weight = MEDIUM)
                }
            }
        }
        if (current != null) Words(current.name + " · " + dollars(current.price) + " in order")
        ColdStorage(store, g)
    }
    if (g.stands.size > 1) {
        if (g.board.intel.isEmpty()) {
            Words("Scout a stand · " + dollars(g.board.scoutPrice), size = 17, weight = HEAVY, title = true)
            Words(g.board.scouting.hint + if (online == null) " One report per day." else "", size = 14, weight = MEDIUM)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                for (seat in 1 until g.stands.size) Press(g.stands[seat].name, Modifier.weight(1f, fill = false),
                    enabled = g.board.scouting.open && g.available >= g.board.scoutPrice && online?.connected != false) { scouting = seat }
            }
        } else Note(Icons.Rounded.Visibility, g.board.intel)
    }
    scouting?.let { seat ->
        Ask("Scout this stand?", "Scout " + g.stands[seat].name, { scouting = null },
            dollars(g.board.scoutPrice) + " will be reserved to see " + g.board.scouting.subject + ". You can’t undo it after seeing the result.") { store.scout(seat) }
    }
}

@Composable
fun ColdStorage(store: Store, g: Game) {
    val on = g.plan.chill == true
    if (g.board.cooler && g.market.tomorrow != null) {
        val able = on || g.available >= g.board.power
        Row(Modifier.fillMaxWidth().toggleable(on, able, Role.Switch) { value -> store.edit { it.copy(chill = value) } }.heightIn(min = 48.dp),
            Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            Words("Refrigerate tonight · " + dollars(g.board.power), Modifier.weight(1f), 16, HEAVY)
            Switch(on, null, enabled = able, colors = SwitchDefaults.colors(checkedTrackColor = Pine))
        }
        Words(g.board.protection, size = 14, weight = MEDIUM)
    }
    if (g.plan.edition == 3 && (g.plan.extra?.ice ?: 0.0) > 0 && !on)
        Words("Extra ice will melt. Switch on refrigeration or clear extras.", size = 14, weight = HEAVY, color = Berry)
}
