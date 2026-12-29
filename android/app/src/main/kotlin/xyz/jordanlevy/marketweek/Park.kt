package xyz.jordanlevy.marketweek

import androidx.compose.foundation.Canvas
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.platform.LocalFontFamilyResolver
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.sp
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/**
 * The boardwalk. A resting park moves by itself. During service, `time` is the
 * market's own clock and is read only while drawing.
 */
@Composable
fun Park(game: Game?, modifier: Modifier = Modifier, street: Promenade? = null, time: (() -> Double)? = null) {
    val art = LocalArt.current
    val reduced = LocalReducedMotion.current
    val landscape = LocalWide.current
    val leading = LocalCamera.current.left
    val resolver = LocalFontFamilyResolver.current
    val painter = remember(game, street, art, reduced, landscape, leading, resolver) {
        // One unit is one dp here, because the whole canvas is scaled once.
        ParkPainter(game, street, art, reduced, landscape, leading,
            TextMeasurer(resolver, Density(1f), LayoutDirection.Ltr, 48))
    }
    val idle = remember { mutableDoubleStateOf(5.0) }
    if (time == null && !reduced) LaunchedEffect(Unit) {
        var last = 0L
        while (true) withFrameNanos { now ->
            // Thirty frames a second is plenty for people strolling by.
            if (now - last > 30_000_000) {
                if (last != 0L) idle.doubleValue += min(0.1, (now - last) / 1e9)
                last = now
            }
        }
    }
    Canvas(modifier.clipToBounds()) {
        val dp = density
        val w = (size.width / dp).toDouble()
        val h = (size.height / dp).toDouble()
        if (w > 1 && h > 1) withTransform({ scale(dp, dp, Offset.Zero) }) {
            painter.run { paint(w, h, time?.invoke() ?: idle.doubleValue) }
        }
    }
}

private class Figure(val person: Pedestrian, val x: Double, val y: Double, val scale: Double, val rear: Boolean = false)

// Nearest free positions first. Cart signs and older remarks keep their place.
private val bubbleSpots = (-96..24 step 6).flatMap { y -> (-84..84 step 12).map { x -> x.toDouble() to y.toDouble() } }
    .sortedBy { (x, y) -> hypot(x, y * 1.2) }

private val tree = listOf(
    "M-9 0l5-75-27-31 6-4 22 20 1-47 8 3 1 37 26-25 5 6-30 37L14 0Z" to 0x845435,
    "M-4-24l4-42 4 48Z" to 0xac6e39,
    "M-60-77c-32-3-43-51-15-67-3-28 17-45 43-44 6-21 49-34 71-6 34-10 48 19 47 41 35 23 16 62-10 65-11 24-45 30-68 15-31 24-62 14-68-4Z" to 0x328858,
    "M-71-106c-33-10-18-54 1-55-1-18 15-32 39-27 7-33 55-35 71-6 40-9 59 45 32 58 2 30-31 46-55 34-23 17-42 11-50-3-12 15-32 14-38-1Z" to 0x74b93e,
    "M-70-155q2-39 38-33c9-28 51-39 71-6 13-6 34 3 34 21-25-6-29 8-38 11-8-15-27-12-37 1-20-9-29-3-38 13-2-15-22-13-30-7Z" to 0xaed64c,
).map { (outline, color) -> PathParser().parsePathString(outline).toPath() to rgb(color) }

private class ParkPainter(
    private val game: Game?, private val street: Promenade?, private val art: Art, private val reduced: Boolean,
    private val landscape: Boolean, private val leading: Double, private val measurer: TextMeasurer,
) {
    private val longest = game?.stands?.maxOf { it.name.length } ?: 0

    fun DrawScope.paint(w: Double, h: Double, t: Double) {
        val motion = if (reduced) 0.0 else t
        val light = Daylight(game, street?.progress(t) ?: if (game == null) 0.62 else if (game.receipt) 1.0 else 0.0)
        if (game == null) {
            val ground = h * 0.88
            val height = min(w * 0.44, ground - 8)
            val edge = ground - 16
            shore(w, h, edge, motion, light)
            tree(w * 0.12, edge + 2, h * 0.0017)
            boards(w, edge, h)
            cart(w - height * 0.5 - 6, ground, height, 0, "You", motion)
            strollers(w, h, t, min(104.0, h * 0.45))
            return
        }
        val stage = Stage(w, h, game.stands.size, street != null, landscape, leading, longest)
        shore(w, h, stage.edge, motion, light)
        trees(stage)
        if (stage.terraced) {
            val pavement = stage.back + 18 + stage.spread
            val lower = stage.front - max(8.0, stage.cartHeight * 0.08)
            boards(w, stage.edge, pavement)
            garden(w, pavement, lower, w * station(1, stage.count))
            boards(w, lower, h)
        } else boards(w, stage.edge, h)
        light.finish(this, w, h, stage.edge, motion)
        if (street != null) service(stage, game, street, t)
        else {
            for (i in game.stands.indices) {
                cart(stage.x(i), stage.front, stage.cartHeight, i, game.stands[i].portrait, motion, drinks = drinks(game, i, t))
            }
            strollers(w, h, t, min(110.0, h * 0.42))
            if (light.weather == "raining") rain(w, h, motion)
            for (i in game.stands.indices) sign(stage, game, i, t)
        }
    }

    private fun drinks(game: Game, seat: Int, t: Double): List<String> {
        val result = game.closed?.results?.get(seat)
        val plan = result?.plan ?: if (seat == 0) game.plan else return emptyList()
        return plan.menu.map { batch ->
            val sold = street?.sold(t, seat, batch.flavor)
                ?: result?.let { it.sales?.get(batch.flavor) ?: if (plan.second == null) it.sold else 0 } ?: 0
            if (sold >= batch.cups) "empty" else batch.flavor
        }
    }

    private fun DrawScope.shore(w: Double, h: Double, edge: Double, time: Double, light: Daylight) {
        // Keep the original 215...600 horizontal crop between the baked trees.
        // Anchor the path to the terrace without cropping the sky in landscape.
        val unit = w / 385
        val vertical = min(unit, edge / 235)
        val top = edge - 264 * vertical
        light.sky(this, w, h, top + 177 * vertical, time)
        image(art.park, -215 * unit, top, 800 * unit, 320 * vertical)
        val water = top + 187 * vertical
        for (i in 0 until 8) {
            pill(i * w / 8 + 7 * sin(time * 0.82 + i), water + i % 3 * 4, 10.0 + i % 4 * 5, 2.0, 1.0, Color.White, 0.5)
        }
        val boat = (time * 8) % (w + 80) - 40
        drawPath(Path().apply { start(boat - 16, water - 5); go(boat - 2, water - 29); go(boat - 2, water - 5); close() }, Cream)
        pill(boat - 20, water - 3, 32.0, 5.0, 3.0, Berry)
    }

    private fun DrawScope.rain(w: Double, h: Double, time: Double) {
        rect(0.0, 0.0, w, h, rgb(0x223c6a), 0.19)
        val drops = Path()
        for (i in 0 until 160) {
            val y = (i * 137 + time * 300) % (h + 20)
            val x = (i * 73) % (w + 100) - y * 0.15
            drops.start(x, y)
            drops.go(x + 2, y - 11)
        }
        drawPath(drops, Color.White, 0.47f, Stroke(1.4f))
    }

    private fun DrawScope.tree(x: Double, ground: Double, scale: Double, flip: Boolean = false) = withTransform({
        translate(x.f, ground.f)
        scale(if (flip) -scale.f else scale.f, scale.f, Offset.Zero)
    }) {
        ovalIn(-52.0, -6.0, 104.0, 13.0, DarkPine, 0.18)
        for ((path, color) in tree) drawPath(path, color)
        for ((fx, fy) in listOf(-53.0 to -128.0, 11.0 to -147.0, 56.0 to -116.0, 11.0 to -96.0)) {
            val fruit = Path().apply { oval(fx - 6, fy - 8, 12.0, 16.0) }
            drawPath(fruit, rgb(0xffdc34))
            pen(fruit, rgb(0xdf9b20), 1.5)
        }
    }
    private fun DrawScope.trees(stage: Stage) {
        // Tree art is about 210 units wide and 214 high. Fit all of it.
        val width = if (stage.wide) 0.23 else if (stage.terraced) 0.29 else if (stage.live) 0.36 else 0.42
        val scale = min(stage.w * width / 210, (stage.edge - 6) / 216)
        val inset = 107 * scale + 3
        tree(inset, stage.edge + 2, scale)
        if (!(stage.terraced && stage.count == 4)) tree(stage.w - inset, stage.edge + 2, scale * 0.92, flip = true)
    }

    private fun DrawScope.boards(w: Double, top: Double, bottom: Double) {
        rect(0.0, top, w, bottom - top, rgb(0xf2cc93))
        var y = top
        var gap = 14.0
        var row = 0
        val seam = rgb(0xe2b075)
        while (y < bottom) {
            val next = min(bottom, y + gap)
            rect(0.0, y, w, 1.5, seam)
            for (j in 0..4) rect((j + if (row % 2 == 0) 0.18 else 0.67) * w / 4, y, 1.5, next - y, seam)
            y = next
            gap *= 1.22
            row++
        }
        rect(0.0, top - 2, w, 5.0, rgb(0xffe8b5))
    }

    private fun DrawScope.garden(w: Double, top: Double, bottom: Double, center: Double) {
        drawRect(Brush.verticalGradient(listOf(rgb(0x79b93b), rgb(0xa8d949)), top.f, bottom.f), Offset(0f, top.f), Size(w.f, (bottom - top).f))
        rect(0.0, top, w, 5.0, rgb(0xc08c56))
        val walk = Path().apply { start(center - 17, top); go(center + 17, top); go(center + 30, bottom); go(center - 30, bottom); close() }
        drawPath(walk, rgb(0xf2cc93))
        pen(walk, rgb(0xffe8b5), 3.0)
        for (i in 0 until 26) {
            val x = i * 0.618 % 1 * w
            val y = top + 16 + i * i * 0.377 % 1 * (bottom - top - 28)
            if (abs(x - center) < 38) continue
            for (k in 0 until 3) disc(x + cos(k * 2.1) * 2.6, y + sin(k * 2.1) * 2.6, 2.2, if (i % 3 == 0) Lemon else Cream)
            disc(x, y, 1.5, rgb(0xfc9e36))
        }
    }

    // Keep the pose attached to the original 445 × 514 cart coordinates. The
    // transparent window masks the seller behind the cups, awning and register.
    private fun DrawScope.cart(x: Double, ground: Double, height: Double, seat: Int, name: String, time: Double,
                               serving: Boolean = false, drinks: List<String> = emptyList()) {
        val width = height * 0.865
        val left = x - width / 2
        val top = ground - height
        ovalIn(x - width * 0.56, ground - height * 0.054, width * 1.12, height * 0.08, rgb(0xa2845e), 0.26)
        val unit = height / 514
        val lift = sin(time * 2.6 + seat * 2) * 2.2
        image(art.seller(name, serving), left + 162 * unit, top + (106 + lift) * unit, 180 * unit, 180 * unit)
        image(art.carts[seat], left, top, width, height)
        drinks.forEachIndexed { i, drink ->
            image(art.pitcher(drink), left + (130 - 78 * (drinks.size - 1 - i)) * unit, top + 176 * unit, 92 * unit, 102 * unit)
        }
    }

    private fun words(text: String, size: Double, color: Color): TextLayoutResult =
        measurer.measure(text, TextStyle(color, size.sp, FontWeight.ExtraBold, fontFamily = Nunito), softWrap = false)
    private fun DrawScope.write(text: TextLayoutResult, x: Double, y: Double, alpha: Double = 1.0) =
        drawText(text, topLeft = Offset((x - text.size.width / 2.0).f, (y - text.size.height / 2.0).f), alpha = alpha.f)

    private fun DrawScope.sign(stage: Stage, game: Game, seat: Int, t: Double): Box {
        val result = game.closed?.results?.get(seat)
        val plan = result?.plan ?: if (seat == 0) game.plan else null
        val depleted = plan != null && plan.cups > 0 && (street?.sold(t, seat) ?: result?.sold) == plan.cups
        val status = if (depleted) "Sold out" else if (plan == null) "Setting up" else if (plan.cups > 0) dollars(plan.price) else "Closed"
        val name = game.stands[seat].name
        val color = if (!depleted && seat == 0) Lemon else Color.White
        val stacked = stage.signHeight > 30
        val padding = if (stacked) 12 else 18
        val lines = if (stacked) listOf(name, status) else listOf("$name  $status")
        var size = if (stacked) 12.0 else 14.0
        var text = lines.map { words(it, size, color) }
        val room = stage.signWidth(seat) - padding
        val natural = text.maxOf { it.size.width }
        if (natural > room) {
            size *= room / natural
            text = lines.map { words(it, size, color) }
        }
        val box = stage.sign(seat, text.maxOf { it.size.width }.toDouble() + padding)
        pill(box.copy(y = box.y + 2), 8.0, Color.Black, 0.18)
        pill(box, 8.0, if (depleted) Berry else DarkPine)
        text.forEachIndexed { i, line -> write(line, box.midX, if (stacked) box.y + 11 + i * 14 else box.midY) }
        return box
    }

    private fun DrawScope.bubbles(stage: Stage, figures: List<Figure>, signs: List<Box>) {
        val taken = signs.toMutableList()
        for (seat in 0 until stage.count) {
            val h = stage.cartHeight
            taken += Box(stage.x(seat) - h * 0.31, stage.ground(seat) - h * 0.8, h * 0.55, h * 0.34)
        }
        // On one boardwalk a passing customer's head can be directly under
        // somebody else's remark. Keep faces clear as the two lanes cross.
        if (stage.wide) for (f in figures) taken += Box(f.x - 34 * f.scale, f.y - 133 * f.scale, 68 * f.scale, 137 * f.scale)
        for (f in figures) {
            val p = f.person
            if (p.words == null || f.x <= 8 || f.x >= stage.w - 8) continue
            val happy = p.mood == "happy" || p.mood == "delight"
            val color = if (happy) DarkPine else rgb(0x823228)
            val text = words(p.words, if (stage.wide) 13.0 else 14.0, color)
            val width = text.size.width + if (stage.wide) 16.0 else 20.0
            val height = if (stage.wide) 24.0 else 28.0
            val headX = f.x + p.direction * 6
            val headY = f.y - (if (stage.wide) 133 else 118) * f.scale
            fun box(dx: Double, dy: Double): Box {
                val x = min(max(headX + dx, stage.inset + width / 2 + 4), stage.w - width / 2 - 4)
                return Box(x - width / 2, max(4.0, headY + dy - height - 7), width, height)
            }
            val free = bubbleSpots.firstNotNullOfOrNull { (dx, dy) -> box(dx, dy).takeIf { spot -> taken.none { it.grown(3.0, 3.0).touches(spot) } } }
            if (stage.wide && free == null) continue
            val spot = free ?: box(0.0, 0.0)
            taken += if (stage.wide) spot.grown(0.0, 5.0) else spot
            val shape = Path().apply {
                addRoundRect(RoundRect(Rect(spot.x.f, spot.y.f, spot.right.f, spot.bottom.f), CornerRadius(12f)))
                if (headY > spot.bottom) {
                    val root = min(max(headX, spot.x + 16), spot.right - 16)
                    start(root - 6, spot.bottom - 2)
                    go(root + (headX - root).coerceIn(-8.0, 8.0), min(headY, spot.bottom + 9))
                    go(root + 6, spot.bottom - 2)
                    close()
                }
            }
            translate(0f, 2f) { drawPath(shape, color, 0.35f) }
            drawPath(shape, if (happy) Color.White else rgb(0xffedcf))
            write(text, spot.midX, spot.midY)
        }
    }

    private fun DrawScope.figure(f: Figure) = withTransform({
        translate(f.x.f, f.y.f)
        scale((f.scale * f.person.direction).f, f.scale.f, Offset.Zero)
    }) {
        val p = f.person
        ovalIn(-35.0, -5.0, 70.0, 9.0, rgb(0x773719), 0.19)
        drawWalker(art, p.id, f.x * p.direction * PI * 2 / (72 * f.scale), if (reduced) 0.0 else p.walking, p.mood, p.cup, p.sip)
    }

    private fun DrawScope.service(stage: Stage, game: Game, street: Promenade, t: Double) {
        val figures = mutableListOf<Figure>()
        val visible = if (reduced) listOfNotNull(street.walks.lastOrNull { it.handoff <= t }) else street.walks
        for (walk in visible) {
            var p = walk.at(if (reduced) walk.handoff + 0.8 else t) ?: continue
            val seat = walk.seat
            // A cart on the other boardwalk isn't next to this customer.
            // Keep the disappointed glance, but reserve the speech bubble for
            // the stand they can visibly walk past.
            val missed = walk.visit.outOfStock.firstOrNull()
            if (!reduced && t < walk.handoff && missed != null && stage.rear(missed) != stage.rear(seat)) p = p.copy(words = null)
            // Buyers stop beside a phone cart, instead of covering its middle.
            // Ease in and out with the same approach used by Walk's depth.
            val age = if (reduced) 0.8 else t - walk.handoff
            val near = (1 + min(age, walk.pause - age) / 1.1).coerceIn(0.0, 1.0)
            val shift = max(0.0, min(stage.w * 0.07, stage.cartWidth * 0.32 - stage.w * 0.048))
            val dock = stage.x(seat) - station(seat, stage.count) * stage.w
            val x = p.x * stage.w + (dock - walk.direction * shift) * near * near * (3 - 2 * near)
            if (reduced) p = p.copy(words = walk.plan.words)
            val depth = ((p.depth - 0.78) / 0.19).coerceIn(0.0, 1.0)
            figures += Figure(p, x, stage.ground(seat) + 12 + depth * stage.spread, stage.people / 128 * (0.92 + depth * 0.13), stage.rear(seat))
        }
        for (rear in listOf(true, false)) {
            for (i in game.stands.indices) if (stage.rear(i) == rear) {
                cart(stage.x(i), stage.ground(i), stage.cartHeight, i, game.stands[i].portrait, if (reduced) 0.0 else t,
                    !reduced && street.serving(t, i), drinks(game, i, t))
            }
            figures.filter { it.rear == rear }.sortedBy { it.y }.forEach { figure(it) }
        }
        if (game.market.weather == "raining") rain(stage.w, stage.h, if (reduced) 0.0 else t)
        // Signs and speech stay above the rain and every walker.
        val signs = game.stands.indices.map { sign(stage, game, it, t) }.toMutableList()
        val top = signs[0].y
        if (stage.wide && !reduced) signs += Box(stage.x(0) - 34, top - 44, 68.0, 44.0)
        bubbles(stage, figures, signs)
        if (reduced) return
        for (walk in street.walks) {
            val age = t - walk.handoff
            if (walk.visit.winner != 0 || age < 0 || age > 0.9) continue
            val x = if (stage.wide) stage.x(0) else (stage.x(0) + walk.direction * stage.cartWidth * 0.3).coerceIn(40.0, stage.w - 40)
            val y = if (stage.wide) top - 19 - age * 8 else stage.ground(0) - stage.cartHeight * 0.42 - age * 40
            val alpha = min(1.0, (0.9 - age) * 4)
            pill(x - 34, y - 14, 68.0, 28.0, 14.0, Pine, alpha)
            write(words("+" + dollars(game.closed?.results?.get(0)?.plan?.price ?: game.plan.price), 15.0, Lemon), x, y, alpha)
        }
    }

    private fun DrawScope.strollers(w: Double, h: Double, t: Double, height: Double) {
        for (k in 0 until 4) {
            val direction = if (k % 2 == 0) 1.0 else -1.0
            val travel = (t * 0.077 + doubleArrayOf(0.0, 0.34, 0.57, 0.93)[k]) % 1.3 - 0.15
            val person = Pedestrian((game?.market?.day ?: 0) + intArrayOf(8, 13, 5, 10)[k], if (direction == 1.0) travel else 1 - travel,
                0.9 + 0.022 * k, direction, 1.0, "happy", if (k == 1) "strawberry" else null)
            figure(Figure(person, person.x * w, person.depth * h, height / 128 * (0.94 + 0.04 * k)))
        }
    }
}
