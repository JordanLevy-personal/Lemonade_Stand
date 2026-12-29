package xyz.jordanlevy.marketweek

import android.content.res.AssetManager
import android.graphics.BitmapFactory
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import kotlinx.serialization.Serializable

// The iPhone scene is written in points with double precision. These helpers
// keep the same numbers here. Park scales the canvas to dp once.
val Double.f get() = toFloat()

fun DrawScope.rect(x: Double, y: Double, w: Double, h: Double, color: Color, alpha: Double = 1.0) =
    drawRect(color, Offset(x.f, y.f), Size(w.f, h.f), alpha.f)
fun DrawScope.ovalIn(x: Double, y: Double, w: Double, h: Double, color: Color, alpha: Double = 1.0) =
    drawOval(color, Offset(x.f, y.f), Size(w.f, h.f), alpha.f)
fun DrawScope.disc(x: Double, y: Double, r: Double, color: Color, alpha: Double = 1.0) =
    drawCircle(color, r.f, Offset(x.f, y.f), alpha.f)
fun DrawScope.pill(x: Double, y: Double, w: Double, h: Double, r: Double, color: Color, alpha: Double = 1.0) =
    drawRoundRect(color, Offset(x.f, y.f), Size(w.f, h.f), CornerRadius(r.f), alpha = alpha.f)
fun DrawScope.pill(b: Box, r: Double, color: Color, alpha: Double = 1.0) = pill(b.x, b.y, b.w, b.h, r, color, alpha)
fun DrawScope.pen(path: Path, color: Color, width: Double, alpha: Double = 1.0) =
    drawPath(path, color, alpha.f, Stroke(width.f, cap = StrokeCap.Round, join = StrokeJoin.Round))
fun DrawScope.image(image: ImageBitmap, x: Double, y: Double, w: Double, h: Double) = withTransform({
    translate(x.f, y.f)
    scale(w.f / image.width, h.f / image.height, Offset.Zero)
}) { drawImage(image, filterQuality = FilterQuality.Medium) }

fun Path.start(x: Double, y: Double) = moveTo(x.f, y.f)
fun Path.go(x: Double, y: Double) = lineTo(x.f, y.f)
fun Path.curve(cx: Double, cy: Double, x: Double, y: Double) = quadraticTo(cx.f, cy.f, x.f, y.f)
fun Path.oval(x: Double, y: Double, w: Double, h: Double) = addOval(Rect(x.f, y.f, (x + w).f, (y + h).f))

@Serializable
data class WalkerArt(val kind: Int, val colors: List<Int>, val size: Double, val shorts: Boolean)

/** Every drawing shared with the iPhone app, decoded once at launch. */
class Art(private val assets: AssetManager) {
    private fun picture(name: String): ImageBitmap = assets.open("$name.png").use {
        // Mipmaps keep the small carts and portraits smooth.
        BitmapFactory.decodeStream(it).apply { setHasMipMap(true) }.asImageBitmap()
    }
    val park = picture("park")
    val carts = (0..3).map { picture("cart$it") }
    private val pitchers = listOf("classic", "strawberry", "mint", "empty").associateWith { picture("pitcher-$it") }
    private val portraits = listOf("You", "Pip", "Bea", "Sol").associateWith { picture("owner-$it") }
    private val greetings = portraits.keys.associateWith { picture("owner-$it-serve") }
    val walkers = assets.open("wardrobe.json").use { json.decodeFromString<List<WalkerArt>>(it.readBytes().decodeToString()) }
    val hats = walkers.associate { it.kind to picture("hat${it.kind}") }
    val wardrobe = Outfit.all(walkers)

    fun pitcher(flavor: String) = pitchers[flavor] ?: pitchers.getValue("empty")
    fun seller(name: String, serving: Boolean = false) = (if (serving) greetings else portraits).let { it[name] ?: it.getValue("You") }
}
val LocalArt = staticCompositionLocalOf<Art> { error("No art") }
