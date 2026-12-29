package xyz.jordanlevy.marketweek

import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathOperation
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.RoundRect
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

// Sample the shared palette using market time. Motion settings affect the
// drifting clouds and heat shimmer, never the clock or the weather itself.
class Daylight(game: Game?, private val progress: Double) {
    private var shade = 0.0
    private var stars = 0.0
    private var top = rgb(0x6dd3f7)
    private var base = rgb(0xddfff7)
    val weather = game?.market?.weather ?: "sunny"

    init {
        val keys = game?.light.orEmpty()
        val i = keys.indexOfFirst { it.at >= progress }
        if (i >= 0) {
            val a = keys[max(0, i - 1)]
            val b = keys[i]
            val t = if (i == 0) 0.0 else (progress - a.at) / (b.at - a.at)
            fun mix(x: Double, y: Double) = x + (y - x) * t
            fun color(x: Int, y: Int): Color {
                fun channel(shift: Int) = (mix((x shr shift and 255).toDouble(), (y shr shift and 255).toDouble()) / 255).f
                return Color(channel(16), channel(8), channel(0))
            }
            top = color(a.top, b.top)
            base = color(a.base, b.base)
            shade = mix(a.shade, b.shade)
            stars = mix(a.stars, b.stars)
        }
    }

    fun sky(on: DrawScope, w: Double, height: Double, horizon: Double, time: Double) = with(on) {
        val h = max(1.0, horizon)
        drawRect(Brush.verticalGradient(listOf(top, base), 0f, h.f), size = androidx.compose.ui.geometry.Size(w.f, height.f))
        val storm = weather == "raining"
        val cloudy = weather == "cloudy" || storm
        if (!cloudy) {
            val hot = weather == "hot"
            val r = min(min(w * 0.067, h * 0.23), if (hot) 46.0 else 38.0)
            val x = w * (0.22 + 0.56 * progress)
            val y = h * (0.62 - 0.385 * sin(progress * PI) + max(0.0, progress - 0.75) * 1.9)
            val sun = 1 - stars
            disc(x, y, r * 1.65, Color.White, 0.2 * sun)
            disc(x, y, r * 1.24, Color.White, 0.36 * sun)
            disc(x, y, r, rgb(if (hot) 0xff902a else 0xffdf66), sun)
            disc(x, y, r * (if (hot) 0.64 else 0.82), rgb(0xfff399), sun)
            if (hot) {
                val rays = Path()
                for (i in 0 until 12) {
                    val angle = i * PI / 6
                    rays.start(x + cos(angle) * r * 1.26, y + sin(angle) * r * 1.26)
                    rays.go(x + cos(angle) * r * 1.62, y + sin(angle) * r * 1.62)
                }
                pen(rays, rgb(0xffbe56), r * 0.17, sun)
            }
        }
        if (stars > 0) {
            for (i in 0 until 32) {
                disc(w * ((17 + i * 293) % 800) / 800, h * ((9 + i * 71) % 140) / 150, if (i % 4 == 0) 2.1 else 1.25, Cream, stars)
            }
            val r = min(w * 0.05, h * 0.15)
            fun round(x: Double, y: Double) = Path().apply { oval(x - r, y - r, 2 * r, 2 * r) }
            val moon = Path.combine(PathOperation.Difference, round(w * 0.32, h * 0.29), round(w * 0.32 + r * 0.6, h * 0.29 - r * 0.33))
            drawPath(moon, Cream, stars.f)
        }
        if (cloudy) {
            val gap = min(116.0, w / 4)
            val tall = min(gap * 0.29, h * 0.28)
            for (i in 0 until (w / gap).toInt() + 3) {
                val x = (i - 1) * gap + (time * 5) % (gap * 2) - gap
                val y = h * (if (i % 2 == 1) 0.25 else 0.44)
                val cloud = Path().apply {
                    addRoundRect(RoundRect(Rect(x.f, (y - tall).f, (x + gap * 1.2).f, y.f), CornerRadius((tall / 2).f)))
                    fun puff(cx: Double, cy: Double, r: Double) = oval(cx - r, cy - r, 2 * r, 2 * r)
                    puff(x + gap * 0.34, y - tall, tall * 0.85)
                    puff(x + gap * 0.71, y - tall * 1.15, tall)
                }
                drawPath(cloud, rgb(if (storm) 0x60769c else 0xcad9e6), 0.94f)
            }
        }
    }

    // Tint the distant shore, then paint the lights, before any customers,
    // carts, price signs or bubbles are drawn.
    fun finish(on: DrawScope, w: Double, h: Double, edge: Double, time: Double) = with(on) {
        if (weather == "hot") {
            rect(0.0, 0.0, w, h, rgb(0xffb325), 0.18 * (1 - stars))
            val waves = Path()
            for (i in 0 until 3) for (j in 0 until 3) {
                val x = w * doubleArrayOf(0.16, 0.49, 0.82)[i] + (j - 1) * 12
                val y = edge * 0.66 + sin(time * 3 + i + j) * 3
                val scale = min(1.0, edge / 160) * (if (j == 1) 1.2 else 0.9)
                waves.start(x, y)
                waves.cubicTo((x - 10).f, (y - 12 * scale).f, (x + 9).f, (y - 18 * scale).f, x.f, (y - 30 * scale).f)
            }
            pen(waves, Cream, 2.5, 0.8 * (1 - stars))
        }
        if (shade > 0) {
            rect(0.0, 0.0, w, h, rgb(0x241e52), shade)
            if (stars > 0) {
                val glow = min(1.0, 2 * stars)
                val y = min(62.0, edge * 0.22)
                val sag = min(30.0, edge * 0.13)
                for (span in 0..1) {
                    val start = span * w / 2
                    pen(Path().apply { start(start, y); curve(start + w / 4, y + 2 * sag, start + w / 2, y) }, rgb(0x3d2e4b), 1.5, glow)
                    val count = max(5, (w / 67).toInt())
                    for (i in 0 until count) {
                        val t = (i + 0.5) / count
                        val x = start + t * w / 2
                        val cy = y + 4 * sag * t * (1 - t) + 3
                        disc(x, cy, 9.0, Lemon, 0.24 * glow)
                        disc(x, cy, 4.0, Lemon, glow)
                        disc(x, cy, 2.2, Cream, glow)
                    }
                }
            }
        }
    }
}
