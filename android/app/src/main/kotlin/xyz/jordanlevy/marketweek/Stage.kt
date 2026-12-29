package xyz.jordanlevy.marketweek

import kotlin.math.max
import kotlin.math.min

data class Box(val x: Double, val y: Double, val w: Double, val h: Double) {
    val right get() = x + w
    val bottom get() = y + h
    val midX get() = x + w / 2
    val midY get() = y + h / 2
    fun grown(dx: Double, dy: Double) = Box(x - dx, y - dy, w + 2 * dx, h + 2 * dy)
    fun touches(o: Box) = x < o.right && o.x < right && y < o.bottom && o.y < bottom
}

// Keep the simulation's street fractions in either orientation. A narrow
// phone can use two terraces, while a wide phone has one long promenade.
class Stage(val w: Double, val h: Double, val count: Int, val live: Boolean, landscape: Boolean, leading: Double, longestName: Int) {
    val wide = live && landscape
    val terraced = live && !wide && count > 2
    // The water and passing walkers fill the glass. Reserve just enough
    // room for the first seller and speech bubbles beside the camera.
    val inset = if (wide) leading else 0.0
    private val offset = max(0.0, inset - w * (if (count == 4) 0.045 else 0.08))
    val signHeight: Double
    val spread: Double
    val cartHeight: Double
    val front: Double
    val back: Double
    val cartWidth get() = cartHeight * 0.865
    val people get() = min(136.0, cartHeight * 0.68)
    val edge get() = back - max(8.0, cartHeight * 0.08)

    init {
        val pitch = if (count == 1) w else (w - offset) * (station(1, count) - station(0, count))
        // People's names in a room run longer than the solo rivals'. Give a
        // long name its own line above the price.
        signHeight = if ((wide && pitch < max(122, longestName * 9 + 92)) || (!live && count > 2)) 36.0 else 26.0
        if (wide) {
            // Leave room for the floating sale above the sign and a full
            // stride in front of the cart, including the foreground shadow.
            front = h * 0.71
            spread = max(0.0, h - front - 33)
            cartHeight = max(1.0, min((pitch - 8) / 0.865, front - signHeight - 48))
            back = front
        } else if (terraced) {
            spread = min(32.0, h * 0.065)
            front = h - 22 - spread
            // Top margin + sign + cart, twice, with the rear pavement between.
            val clear = front - 2 * (signHeight + 6) - 24 - spread
            cartHeight = max(56.0, min(w * (if (count == 4) 0.355 else 0.38), clear / 2))
            back = front - cartHeight - signHeight - 18 - spread
        } else if (live) {
            spread = (h * 0.27).coerceIn(30.0, 170.0)
            front = h - 24 - spread
            cartHeight = min(w * (if (count == 1) 0.56 else 0.41), front - signHeight - 14)
            back = front
        } else {
            spread = h * 0.08
            front = h * 0.86
            val spacing = if (count == 1) 0.56 else station(1, count) - station(0, count)
            cartHeight = max(30.0, min(w * spacing * 0.96 / 0.865, front - signHeight - 10))
            back = front
        }
    }

    fun rear(seat: Int) = terraced && seat % 2 == 1
    fun ground(seat: Int) = if (rear(seat)) back else front
    fun x(seat: Int) = offset + station(seat, count) * (w - offset)

    // The widest a sign can be beside equally wide neighbors in its row,
    // including the signs held inside the edges of the screen.
    fun signWidth(seat: Int): Double {
        val row = (0 until count).filter { rear(it) == rear(seat) }.map(::x).sorted()
        var width = w - 8
        row.zipWithNext { a, b -> width = min(width, b - a - 4) }
        if (row.size > 1) width = min(width, min(min(w - 8 - row[row.size - 2], row[1] - 8) * 2 / 3, (w - 12) / 2))
        return width
    }
    fun sign(seat: Int, width: Double): Box {
        val x = min(max(x(seat), width / 2 + 4), w - width / 2 - 4)
        return Box(x - width / 2, ground(seat) - cartHeight - signHeight - 4, width, signHeight)
    }
}
