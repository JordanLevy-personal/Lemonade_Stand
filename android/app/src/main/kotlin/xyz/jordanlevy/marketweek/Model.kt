package xyz.jordanlevy.marketweek

import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.encodeToJsonElement
import java.util.Locale
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.roundToLong
import kotlin.random.Random

// The engine reads a missing field as "not chosen", so never send null for one.
@OptIn(ExperimentalSerializationApi::class)
val json = Json { ignoreUnknownKeys = true; explicitNulls = false; encodeDefaults = true }

@Serializable
data class Setup(
    val seed: Long = Random.nextLong(1, 1_000_000),
    val variant: String = "draft",
    val days: Int = 7,
    val rivals: List<String> = listOf("premium"),
) {
    fun matches(other: Setup) = seed == other.seed && days == other.days && rivals == other.rivals
}

@Serializable
data class Ingredients(val lemons: Double = 0.0, val sugar: Double = 0.0, val ice: Double = 0.0) {
    operator fun get(part: Part) = when (part) { Part.Lemons -> lemons; Part.Sugar -> sugar; Part.Ice -> ice }
    fun with(part: Part, n: Double) = when (part) {
        Part.Lemons -> copy(lemons = n); Part.Sugar -> copy(sugar = n); Part.Ice -> copy(ice = n)
    }
}
enum class Part(val low: Double, val step: Double) { Lemons(0.1, 0.1), Sugar(0.1, 0.1), Ice(0.0, 1.0) }

@Serializable
data class Split(val flavor: String, val cups: Int)

@Serializable
data class Plan(
    val flavor: String,
    val recipe: Ingredients,
    val price: Double,
    val cups: Int,
    val extra: Ingredients? = null,
    val edition: Int? = null,
    val equipment: String? = null,
    val scout: Int? = null,
    val chill: Boolean? = null,
    val second: Split? = null,
) {
    val menu get() = listOf(Split(flavor, cups - (second?.cups ?: 0))) + listOfNotNull(second)
    val drinkNames get() = menu.joinToString(" + ") { it.flavor.title() }
    fun resized(size: Int) = copy(cups = size, second = when {
        size < 2 -> null
        second != null && second.cups >= size -> second.copy(cups = size - 1)
        else -> second
    })
    fun leading(drink: String) = copy(flavor = drink,
        second = if (second?.flavor == drink) second.copy(flavor = flavor) else second)
    fun equipped(key: String?) = copy(equipment = key,
        second = if (equipment == "pitcher" && key != equipment) null else second,
        chill = if (equipment == "cooler" && key != equipment) null else chill)
}

@Serializable
data class Visit(val id: Int, val winner: Int? = null, val satisfaction: Double, val preferred: String,
                 val served: String? = null, val outOfStock: List<Int>, val regular: Boolean)
@Serializable
data class Batch(val flavor: String, val cups: Int, val unitCost: Double)
@Serializable
data class Bill(val batches: List<Batch>? = null, val spend: Double, val unitCost: Double, val flavorCost: Double,
                val affordable: Boolean, val purchases: Ingredients, val active: List<String>)
@Serializable
data class Overnight(val weather: String, val percent: Int, val saved: Ingredients, val lost: Ingredients, val power: Double)
@Serializable
data class Report(
    val overnight: Overnight? = null, val sales: Map<String, Int>? = null, val plan: Plan,
    val sold: Int, val returning: Int, val lostToRival: Int, val tooPricey: Int, val soldOut: Int,
    val opening: Double, val revenue: Double, val satisfaction: Double, val repBefore: Double,
    val effects: Map<String, Int>, val pick: String? = null,
)

@Serializable
data class Supply(val key: String, val band: String, val trend: String, val price: Double)
@Serializable
data class Gear(val key: String, val name: String, val description: String, val price: Double, val owned: Boolean)
@Serializable
data class PastMix(val day: Int, val label: String, val recipe: Ingredients)
@Serializable
data class Combo(val a: String, val b: String, val name: String, val detail: String, val active: Boolean)
@Serializable
data class Scouting(val open: Boolean, val hint: String, val subject: String)
@Serializable
data class Board(
    val scouting: Scouting, val gear: List<Gear>, val recipes: List<PastMix>, val combos: List<Combo>,
    val supplies: List<Supply>, val cost: Double, val scoutPrice: Double, val limit: String, val limitReason: String, val breakEven: Int? = null,
    val taste: String, val intel: String, val news: String, val risk: String, val reputation: String, val protection: String,
    val wear: Map<String, Int>, val spoilage: Map<String, Int>, val power: Double, val protectedValue: Double,
    val cooler: Boolean, val pitcher: Boolean, val tasting: Boolean,
)
@Serializable
data class Balance(val profit: Double, val pantry: Double, val waste: Double, val expired: Double, val purchases: Double,
                   val power: Double? = null, val spoiled: Double? = null)

@Serializable
data class Timing(val seat: Int, val handoff: Double, val direction: Double, val speed: Double, val target: Double,
                  val lane: Double, val pause: Double, val drink: String? = null, val mood: String, val words: String,
                  val firstMiss: Double? = null)
@Serializable
data class ServiceTimeline(val walks: List<Timing>, val duration: Double, val startMinutes: Int, val endMinutes: Int)
@Serializable
data class Closed(val street: ServiceTimeline, val news: String, val feedback: List<String>,
                  val reputation: List<Double>, val visits: List<Visit>, val results: List<Report>)
@Serializable
data class Stand(val name: String, val cash: Double, val reputation: Double, val inventory: Ingredients,
                 // The character somebody chose in a room. Rivals are drawn by name.
                 val seller: String? = null) {
    val portrait get() = seller ?: name
}
@Serializable
data class Forecast(val likely: String, val odds: Map<String, Int>, val visitors: Int)
@Serializable
data class Market(val tomorrow: Forecast? = null, val day: Int, val visitors: Int, val headline: String,
                  val weather: String, val favorite: String, val demand: Map<String, Int>, val prices: Ingredients)
@Serializable
data class LightFrame(val top: Int, val base: Int, val at: Double, val shade: Double, val stars: Double)
@Serializable
data class LedgerRow(val balance: Balance, val day: Int, val sold: Int, val cups: Int, val weather: String,
                     val flavor: String, val price: Double, val cash: Double, val change: Double, val pick: String? = null)
@Serializable
data class Score(val config: Setup, val cash: Double, val margin: Double? = null, val picks: List<String>,
                 val sales: Int, val rep: Double, val satisfaction: Double)
@Serializable
data class LabelInfo(val name: String, val description: String)
@Serializable
data class Catalog(val perks: Map<String, LabelInfo>, val variants: Map<String, LabelInfo>)

@Serializable
enum class Track(val title: String) {
    @SerialName("Loose Change") Cuecraft("Loose Change"),
    @SerialName("Penny Pier") Sound("Penny Pier"),
    @SerialName("Rain Check") Rain("Rain Check"),
    @SerialName("High Tide") Heat("High Tide"),
    @SerialName("Berry Parade") Festival("Berry Parade"),
    @SerialName("Freewheel") Outing("Freewheel");
    val source get() = if (this == Cuecraft) "Cuecraft" else "Sound"
    val file get() = title.replace(' ', '-') + if (this == Sound || this == Cuecraft) ".m4a" else ".mp3"
}

@Serializable
data class Game(
    val light: List<LightFrame>, val soundtrack: Track, val board: Board, val config: Setup,
    val receipt: Boolean, val decided: Boolean, val tie: Boolean, val market: Market,
    val weathertype: String, val hint: String, val plan: Plan, val pick: String? = null,
    val offers: List<String>, val perks: List<String>, val names: List<String>,
    val fee: Double, val available: Double, val saved: Double, val bill: Bill, val stands: List<Stand>,
    val costs: Map<String, Double>, val closed: Closed? = null, val ledger: List<LedgerRow>,
) {
    val completed get() = receipt && market.day == config.days
    val left get() = available - bill.spend
    val canOpen get() = !receipt && decided && bill.affordable
}
@Serializable
data class Snapshot(val game: Game? = null, val records: List<Score>, val save: String, val waiting: String? = null)

fun draft(plan: Plan, decided: Boolean, pick: String?): JsonObject = buildJsonObject {
    put("plan", json.encodeToJsonElement(plan))
    // Passing is a decision. It is sent as an explicit null.
    if (decided) put("pick", pick?.let(::JsonPrimitive) ?: JsonNull)
}

fun String.title() = replaceFirstChar { it.uppercase() }
fun dollars(n: Double) = (if (n < -0.001) "−" else "") + String.format(Locale.US, "$%.2f", abs(n))
fun delta(n: Double) = (if (n > 0.001) "+" else "") + dollars(n)
fun amount(n: Double) = String.format(Locale.US, if (n == Math.rint(n)) "%.0f" else "%.1f", n)
fun tenth(n: Double) = (n * 10).roundToLong() / 10.0
fun cents(n: Double) = (n * 100).roundToLong() / 100.0
fun weatherName(weather: String) = if (weather == "raining") "Rainy" else weather.title()
fun atLeastZero(n: Double) = max(0.0, n)
