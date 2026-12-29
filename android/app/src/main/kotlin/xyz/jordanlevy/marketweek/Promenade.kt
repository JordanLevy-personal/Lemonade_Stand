package xyz.jordanlevy.marketweek

import java.util.Locale
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

private val spreads = doubleArrayOf(0.0, 0.0, 0.38, 0.56, 0.68)
fun station(seat: Int, count: Int): Double {
    if (count < 2) return 0.5
    val width = spreads[count]
    return 0.5 - width / 2 + width * seat / (count - 1)
}

data class Pedestrian(
    val id: Int, val x: Double, val depth: Double, val direction: Double, val walking: Double, val mood: String,
    val cup: String? = null, val sip: Double = 0.0, val words: String? = null,
)

class Walk(val visit: Visit, val plan: Timing) {
    val seat get() = plan.seat
    val handoff get() = plan.handoff
    val direction get() = plan.direction
    val pause get() = plan.pause
    private val start = plan.handoff - (0.59 + plan.direction * (plan.target - 0.5)) / plan.speed
    private val end = plan.handoff + plan.pause + (0.59 - plan.direction * (plan.target - 0.5)) / plan.speed

    // Positions are fractions of the street width. A customer starts and ends
    // beyond the frame. Their feet stop while the cup travels to their mouth.
    fun at(time: Double): Pedestrian? {
        if (time < start || time > end) return null
        val age = time - handoff
        val moving = age < 0 || age > pause
        val distance = min(age, 0.0) + max(age - pause, 0.0)
        val x = plan.target + direction * distance * plan.speed
        // Slow drift towards the counter along the pavement, separate from
        // the short stride wind-down. Don't make a customer jump lanes.
        val approach = (1 + min(age, pause - age) / 1.1).coerceIn(0.0, 1.0)
        val depth = 0.83 + plan.lane * 0.14 - approach * approach * (3 - 2 * approach) * (0.05 + plan.lane * 0.09)
        val stop = (1 + min(age, pause - age) / 0.18).coerceIn(0.0, 1.0)
        val disappointed = plan.firstMiss != null && age < -0.42 && abs(x - plan.firstMiss) < 0.045
        return Pedestrian(
            id = visit.id, x = x, depth = depth, direction = direction, walking = if (moving) 1 - stop else 0.0,
            mood = if (age >= 0) plan.mood else if (disappointed) "sad" else if (age > -0.45) "unsure" else "neutral",
            cup = if (age >= 0) plan.drink else null,
            sip = min(age / 0.32, (1.04 - age) / 0.34).coerceIn(0.0, 1.0),
            words = if (disappointed) "Sold out?"
                else if (age > (if (plan.drink == null) 0.04 else 0.65) && age < pause + 1.06) plan.words else null,
        )
    }
}

// The engine schedules every sip once. Both layouts use the same timing and
// the actual drink sold, including substitutions when a pitcher runs dry.
class Promenade(close: Closed) {
    val walks = close.visits.zip(close.street.walks, ::Walk)
    val duration = close.street.duration
    private val startMinutes = close.street.startMinutes
    private val endMinutes = close.street.endMinutes

    fun progress(time: Double) = (time / duration).coerceIn(0.0, 1.0)
    fun clock(time: Double): String {
        val minutes = startMinutes + (progress(time) * (endMinutes - startMinutes)).toInt()
        val hour = minutes / 60
        return String.format(Locale.US, "%d:%02d %s", (hour + 11) % 12 + 1, minutes % 60, if (hour < 12) "AM" else "PM")
    }
    fun serving(time: Double, seat: Int) = walks.any { it.visit.winner == seat && time - it.handoff in -0.34..0.38 }
    fun served(time: Double) = walks.indexOfFirst { it.handoff > time }.let { if (it < 0) walks.size else it }
    fun sold(time: Double, seat: Int, flavor: String? = null) = soldTo(served(time), seat, flavor)
    /** Cups one stand sold to the first few customers. */
    fun soldTo(served: Int, seat: Int, flavor: String? = null): Int {
        var count = 0
        for (i in 0 until served) {
            val w = walks[i]
            if (w.visit.winner == seat && (flavor == null || w.plan.drink == flavor)) count++
        }
        return count
    }
}
