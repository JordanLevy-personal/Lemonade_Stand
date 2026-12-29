package xyz.jordanlevy.marketweek

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.withTransform
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.sin
import kotlin.math.sqrt

class Outfit(skin: Int, hair: Int, top: Int, bottom: Int, trim: Int, val size: Double, val shorts: Boolean = false) {
    val skin = rgb(skin)
    val hair = rgb(hair)
    val top = rgb(top)
    val bottom = rgb(bottom)
    val trim = rgb(trim)

    companion object {
        fun all(more: List<WalkerArt>) = listOf(
            Outfit(0xffb683, 0x7a3934, 0x1ab9ab, 0x406a9e, 0x5a7aea, 0.86, true),
            Outfit(0x9b5035, 0x30263d, 0xff7656, 0x554279, 0x51e0bc, 0.98, true),
            Outfit(0xce825d, 0x994626, 0x6cc7bd, 0xa55899, 0x9c4e96, 0.93, true),
            Outfit(0xde8656, 0x6d352e, 0xff9140, 0x4780a6, 0xe96a3c, 0.97),
            Outfit(0xc47147, 0x35263b, 0xf76689, 0x8d427a, 0xffc93d, 0.80, true),
            Outfit(0xffc799, 0x342943, 0x4e75bc, 0x385e88, 0xff9657, 0.96),
            Outfit(0xf2a378, 0x532940, 0xe85d66, 0x267c88, 0xffcd51, 0.93),
            Outfit(0x824129, 0x302435, 0x739af5, 0x255c65, 0xff9b53, 0.98),
        ) + more.map { Outfit(it.colors[0], it.colors[1], it.colors[2], it.colors[3], it.colors[4], it.size, it.shorts) }
    }
}

private val ink = rgb(0x432d38)
private val Milk = rgb(0xfff8e3)
private val Sun = rgb(0xffcf42)
private val Shade = ink.copy(alpha = 0.22f)

private class Spot(val x: Double, val y: Double) {
    fun towards(o: Spot, part: Double) = Spot(x + (o.x - x) * part, y + (o.y - y) * part)
    // Equal-length links between a fixed shoulder/hip and a moving wrist/ankle.
    fun joint(end: Spot, length: Double, bend: Double): Spot {
        val dx = end.x - x
        val dy = end.y - y
        val span = max(0.001, hypot(dx, dy))
        val flex = sqrt(max(0.0, length * length - span * span / 4)) * bend
        return Spot(x + dx / 2 + dy / span * flex, y + dy / 2 - dx / span * flex)
    }
}

private fun Path.start(x: Number, y: Number) = start(x.toDouble(), y.toDouble())
private fun Path.go(x: Number, y: Number) = go(x.toDouble(), y.toDouble())
private fun Path.curve(cx: Number, cy: Number, x: Number, y: Number) =
    curve(cx.toDouble(), cy.toDouble(), x.toDouble(), y.toDouble())

// Artwork faces right. The origin stays on the pavement between the feet.
// Stride is a full left/right cycle in radians, independent of frame rate.
fun DrawScope.drawWalker(art: Art, id: Int, stride: Double, walking: Double, mood: String, drink: String?, sip: Double) {
    val n = Math.floorMod(id, art.wardrobe.size)
    val look = art.wardrobe[n]
    val movement = walking.coerceIn(0.0, 1.0)
    val taste = if (drink == null) 0.0 else sip.coerceIn(0.0, 1.0)
    val swing = cos(stride) * movement
    val lift = sin(stride) * sin(stride) * movement
    val hip = Spot(0.0, -46 + 2 * movement - 2.8 * lift)
    val tilt = when (mood) { "delight" -> -0.13; "sad" -> 0.18; "unsure" -> 0.10; else -> 0.0 }
    val angle = tilt * (1 - taste) + swing * 0.026 + taste * 0.11
    withTransform({ scale(look.size.f, look.size.f, Offset.Zero) }) {
        with(WalkerPen(this, art)) {
            // Draw from the far side to the near side. The drink hand has a second
            // target so the wrist follows the drink all the way to the mouth.
            at(0.0, hip.y) { arm(look, Spot(6.0, -26.0), Spot(10 + swing * 16, -2 - abs(swing) * 4), near = false) }
            leg(look, hip, stride + PI, movement, near = false)
            leg(look, hip, stride, movement, near = true)
            at(0.0, hip.y) {
                shirt(look, n)
                at(2 + swing, -53 + 2 * tilt, angle) { face(look, n, mood, sipping = taste > 0.7) }
                if (drink != null) {
                    // Straw tip is six points behind and 20 points above the hand.
                    val mouth = Spot(2 + swing + 13 * cos(angle) - 10 * sin(angle), -53 + 2 * tilt + 13 * sin(angle) + 10 * cos(angle))
                    val wrist = Spot(21 - 1.2 * swing, -10 - 2 * lift)
                    val hand = wrist.towards(Spot(mouth.x + 6, mouth.y + 20), taste)
                    at(hand.x, hand.y) { cup(drink) }
                    arm(look, Spot(-9.0, -26.0), hand, near = true)
                } else {
                    arm(look, Spot(-9.0, -26.0), Spot(-3 - 21 * swing, 6 - 7 * abs(swing) - 3 * swing), near = true)
                }
            }
        }
    }
}

private class WalkerPen(private val on: DrawScope, private val art: Art) {
    inline fun at(x: Double, y: Double, radians: Double = 0.0, crossinline draw: () -> Unit) = on.withTransform({
        translate(x.f, y.f)
        if (radians != 0.0) rotate(Math.toDegrees(radians).f, Offset.Zero)
    }) { draw() }

    fun paint(path: Path, color: Color, width: Number) {
        on.drawPath(path, color)
        if (width.toDouble() > 0) line(path, ink, width)
    }
    fun line(path: Path, color: Color, width: Number) = on.pen(path, color, width.toDouble())
    fun oval(x: Number, y: Number, w: Number, h: Number, color: Color, border: Number = 0) {
        val path = Path()
        path.oval(x.toDouble() - w.toDouble() / 2, y.toDouble() - h.toDouble() / 2, w.toDouble(), h.toDouble())
        paint(path, color, border)
    }
    fun panel(x: Number, y: Number, w: Number, h: Number, r: Number, color: Color) {
        val path = Path()
        path.addRoundRect(androidx.compose.ui.geometry.RoundRect(x.toFloat(), y.toFloat(), x.toFloat() + w.toFloat(),
            y.toFloat() + h.toFloat(), r.toFloat(), r.toFloat()))
        paint(path, color, 1.9)
    }
    inline fun shape(color: Color, width: Number = 1.9, draw: Path.() -> Unit) {
        val path = Path()
        path.draw()
        path.close()
        paint(path, color, width)
    }
    fun arc(a: Number, b: Number, cx: Number, cy: Number, x: Number, y: Number, color: Color = ink, width: Number = 2) {
        val path = Path()
        path.start(a, b)
        path.curve(cx, cy, x, y)
        line(path, color, width)
    }
    fun limb(a: Spot, b: Spot, c: Spot, color: Color, width: Double, dark: Boolean) {
        val path = Path()
        path.start(a.x, a.y)
        path.go(b.x, b.y)
        path.go(c.x, c.y)
        line(path, ink, width + 3.6)
        line(path, color, width)
        if (dark) line(path, Shade, width)
    }

    fun leg(look: Outfit, hip: Spot, phase: Double, movement: Double, near: Boolean) {
        // One foot is always planted. During recovery the shoe rolls up
        // behind the knee, then levels out just before the next contact.
        val t = phase / PI - 2 * floor(phase / (2 * PI))
        val lift = if (t <= 1) 0.0 else -sin(t * PI)
        val reach = if (t <= 1) 1 - 2 * t else cos(t * PI)
        val rear = if (near) -1.0 else 1.0
        val root = Spot(rear * 3.5, hip.y)
        val foot = Spot(18 * movement * reach + 6 * rear * (1 - movement), -6.5 - 10 * lift * movement)
        val knee = root.joint(foot, 20 + 1.3 * movement, 1.0)
        limb(root, knee, foot, if (look.shorts) look.skin else look.bottom, if (look.shorts) 8.5 else 11.0, dark = !near)
        if (look.shorts) limb(root, root, root.towards(knee, 0.52), look.bottom, 12.0, dark = !near)
        at(foot.x, foot.y, lift * movement * (0.22 - 0.38 * reach)) {
            shape(look.trim) {
                start(-6, -2); curve(0, 0, 4, -3); go(7, 0)
                curve(14, 0, 13, 6); go(-6, 6)
            }
            arc(-5, 4, 3, 4, 12, 4, Milk, 2.2)
            arc(5, -1, 5, 0, 4, 1, Milk, 1.8)
        }
    }

    fun arm(look: Outfit, from: Spot, to: Spot, near: Boolean) {
        val elbow = from.joint(to, 17.6, -1.0)
        if (near) oval(to.x, to.y, 11.5, 11.5, ink)
        limb(from, elbow, to, look.skin, 8.0, dark = !near)
        limb(from, from, from.towards(elbow, 0.48), look.top, 12.5, dark = !near)
        if (near) oval(to.x, to.y, 8, 8, look.skin)
    }

    fun shirt(look: Outfit, kind: Int) {
        val skirt = kind == 2 || kind == 4 || kind == 10
        oval(0, -34, 16, 16, look.skin, 1.7)
        if (kind in setOf(4,7,9,12)) {
            panel(-25, -30, 14, 32, 6, look.trim)
            arc(-21, -14, -20, -13, -17, -14, Milk, 3)
        }
        shape(look.top) {
            start(-17, 0); go(-14, -23); curve(-13, -34, 1, -34)
            curve(13, -34, 15, -18); go(16, -6)
            if (skirt) {
                go(23, 13); curve(0, 21, -22, 13)
            } else {
                go(17, 1); curve(0, 6, -17, 1)
            }
        }
        if (skirt) {
            arc(-19, 10, 0, 15, 20, 10, Milk, 3)
            arc(-13, -6, 0, -3, 14, -6, look.trim, 4)
        } else if (kind == 8) {
            for (y in listOf(-21, -13, -5)) { arc(-12,y,2,y+3,14,y,look.bottom,4) }
            shape(look.trim,1) {
                start(-7,-32); go(5,-26); go(12,-31); go(6,-20)
            }
        } else if (kind == 13 || kind == 14) {
            shape(Milk) {
                start(-10,-32); go(-4,-32); go(0,-22); go(14,-22)
                go(17,2); curve(0,7,-12,3); go(-5,-21)
            }
            arc(0,-10,7,-5,13,-11,look.top,2)
            oval(6,-16,5,5,if (kind == 13) look.top else Sun)
        } else if (kind == 11) {
            shape(Sun,1.2) {
                start(6,-26); go(-2,-13); go(5,-14); go(1,-3)
                go(14,-18); go(7,-17); go(12,-26)
            }
        } else if (kind == 3) {
            shape(look.bottom) {
                start(-16, -8); go(-4, -9); go(-5, -29); go(1, -29)
                go(4, -19); go(15, -18); go(17, 3); curve(2, 8, -17, 2)
            }
            oval(2, -16, 4, 4, Sun)
            arc(5, -7, 10, -3, 13, -8, Milk, 1.7)
        } else if (kind == 5 || kind == 15) {
            arc(4, -31, 6, -25, 6, -21, Milk, 2.2)
            arc(8, -31, 12, -23, 12, -21, Milk, 2.2)
            arc(-15, -3, -1, -1, 14, -3, Shade, 3)
        } else {
            arc(-14, -14, 0, -10, 14, -14, if (kind == 1) Sun else Milk, 5)
            if (kind == 6) { arc(-14, -4, -3, -1, 14, -4, Milk, 4) }
        }
    }

    fun face(look: Outfit, kind: Int, mood: String, sipping: Boolean) {
        val smiles = mood == "delight" || mood == "happy"
        if (kind == 10) {
            for (i in 0 until 4) {
                oval(-19 - sin(i.toDouble())*6,i*8-6,15,16,look.hair,1.6)
            }
            oval(-19,20,11,6,look.trim,1.4)
        }
        if (kind == 1 || kind == 2 || kind == 4) {
            val bun = if (kind == 4) 0.0 else -13.0
            oval(-21, bun, 25, 26, look.hair, 1.9)
            if (kind == 4) { oval(-21, 11, 17, 21, look.hair, 1.8) }
            arc(-29, bun, -28, bun - 9, -20, bun - 9, Shade, 2.8)
        }
        shape(look.skin) {
            start(-17, -1); curve(-17, -22, 3, -21)
            curve(20, -20, 20, -1); curve(27, 4, 20, 5)
            curve(19, 18, 5, 18); curve(-12, 19, -17, 7)
        }
        oval(-14, 3, 10, 12, look.skin, 1.7)
        arc(-16, 2, -15, 1, -13, 4, Shade, 2)
        oval(3, 6, 9, 5.5, rgb(0xf65f54).copy(alpha = 0.58f))
        if (kind == 3) {
            shape(look.hair, 1.6) {
                start(-10, 6); curve(-1, 14, 6, 11)
                curve(14, 19, 19, 13); curve(19, 24, 6, 24); curve(-11, 24, -10, 6)
            }
        }

        if (mood == "delight" || sipping) {
            arc(6, 1, 10, -5, 14, 1, ink, 2.8)
        } else {
            oval(10, 0, 6.8, 9, ink)
            oval(11, -2, 2.7, 3.1, Color.White)
        }
        if (mood == "sad") {
            arc(5, -10, 10, -6, 14, -6)
        } else if (mood == "unsure") {
            arc(5, -6, 9, -13, 14, -9)
        } else {
            arc(6, -7, 9, -10, 13, -8)
        }
        if (sipping) {
            oval(13, 10, 4.5, 4.8, ink)
        } else if (smiles) {
            shape(Milk, 1.5) {
                start(7, 8); curve(13, 10, 18, 7); curve(14, 20, 7, 8)
            }
        } else if (mood == "sad") {
            arc(9, 13, 14, 7, 17, 12, ink, 2.1)
        } else if (mood == "unsure") {
            oval(14, 10, 4.5, 5, ink)
        } else {
            arc(9, 10, 12, 13, 16, 9, ink, 1.9)
        }

        if (kind in setOf(2,7,14)) {
            arc(-12, 0, -4, -3, 2, -1, ink, 2.4)
            oval(10, -1, 17.5, 17.5, Milk.copy(alpha = 0.12f), 2.4)
            arc(4, -4, 5, -6, 7, -6, Milk, 1.7)
        }
        shape(look.hair) {
            start(-17, -1); curve(-27, -23, -5, -24)
            curve(18, -31, 22, -12)
            curve(15, -10, 8, -15); curve(6, -9, -2, -8)
            go(-3, -13); curve(-5, -7, -10, 2); go(-13, -1)
        }

        when (kind) {
            0 -> {
            shape(look.trim) {
                start(-23, -5); curve(-25, -28, -3, -29)
                curve(13, -29, 17, -17)
            }
            shape(Milk) {
                start(-22, -8); curve(14, -24, 31, -15)
                curve(35, -11, 18, -12); curve(0, -12, -21, -4)
            }
            oval(2, -22, 8, 7, Milk)
            }
            1 -> {
            arc(-19, -8, -7, -21, 19, -15, ink, 7)
            arc(-19, -8, -7, -21, 19, -15, look.trim, 4.5)
            oval(-14, 9, 5, 5, Sun, 1)
            }
            2 -> {
            arc(-17, -9, -8, -11, -5, -18, Shade, 2.5)
            oval(-14, 8, 5.5, 5.5, Milk, 1)
            }
            3 -> {
            shape(look.trim) {
                start(-24, -12); curve(-22, -30, -3, -30)
                curve(17, -31, 20, -17)
            }
            arc(-21, -10, -4, -16, 21, -15, ink, 10)
            arc(-21, -10, -4, -16, 21, -15, Sun, 6.5)
            }
            4 -> {
            shape(look.top) {
                start(-21, -10); curve(-38, -14, -30, -25)
                go(-21, -20); curve(-13, -34, -9, -23); go(-14, -15)
            }
            oval(-20, -16, 8, 8, Sun, 1.5)
            oval(-14, 9, 5, 5, Sun, 1)
            }
            5 -> {
            arc(-14, -3, -18, -28, 4, -26, ink, 7)
            arc(-14, -3, -18, -28, 4, -26, look.trim, 3.4)
            panel(-23, -6, 15, 20, 7, look.trim)
            oval(-15, 4, 6, 9, Milk.copy(alpha = 0.7f))
            }
            6 -> {
            shape(Sun) {
                start(-19, -9); go(-15, -24)
                curve(-11, -29, 10, -27); curve(14, -27, 17, -14)
            }
            arc(-16, -13, 1, -18, 15, -17, look.top, 4)
            at(0.0, -12.0, -0.12) { oval(0, 0, 62, 8, Sun, 1.7) }
            }
            7 -> {
            for ((x, y) in listOf(-16 to -12, -13 to -19, -5 to -22, 5 to -22, 15 to -19)) {
                oval(x, y, 17, 16, look.hair)
            }
            arc(-13, -18, -9, -25, -3, -23, Milk.copy(alpha = 0.18f), 2.8)
            }
            else -> {
            art.hats[kind]?.let { on.image(it, -40.0, -42.0, 80.0, 64.0) }
            }
        }
    }

    fun cup(flavor: String) {
        val fill = if (flavor == "mint") rgb(0x47d5a2) else if (flavor == "strawberry") rgb(0xff6b8a) else Sun
        arc(-6, -20, 1, -21, 3, -3, ink, 4)
        arc(-6, -20, 1, -21, 3, -3, Milk, 1.8)
        shape(fill) {
            start(-3, -10); go(12, -10); go(10, 8); go(-1, 8)
        }
        arc(-4, -10, 4, -10, 13, -10, ink, 5)
        arc(-4, -10, 4, -10, 13, -10, Milk, 2)
        arc(8, -5, 8, -4, 7, 1, Milk, 2)
    }
}
