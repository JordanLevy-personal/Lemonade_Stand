package xyz.jordanlevy.marketweek

import androidx.compose.ui.geometry.toRect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.graphics.ClipOp
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.DirectionsBike
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.SliderState
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.IntrinsicMeasurable
import androidx.compose.ui.layout.IntrinsicMeasureScope
import androidx.compose.ui.layout.LayoutModifier
import androidx.compose.ui.layout.Measurable
import androidx.compose.ui.layout.MeasureResult
import androidx.compose.ui.layout.MeasureScope
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Density
import kotlin.math.min
import kotlinx.coroutines.delay
import kotlin.math.max
import kotlin.math.roundToInt

fun rgb(hex: Int) = Color(0xff000000L or hex.toLong())
val Pine = rgb(0x114a40)
val DarkPine = rgb(0x073932)
val Lemon = rgb(0xffd04a)
val Cream = rgb(0xfffae9)
val MintWash = rgb(0xdbf2da)
val Berry = rgb(0xcf424e)
val Sand = rgb(0xe8dcb7)

@OptIn(ExperimentalTextApi::class)
val Nunito = FontFamily(listOf(500, 600, 700, 800, 900).map {
    Font(R.font.nunito, FontWeight(it), variationSettings = FontVariation.Settings(FontVariation.weight(it)))
})

/** Camera and gesture areas beside a landscape screen, in dp. */
class Sides(val left: Double = 0.0, val right: Double = 0.0)
val LocalCamera = staticCompositionLocalOf { Sides() }
val LocalWide = staticCompositionLocalOf { false }
val LocalReducedMotion = staticCompositionLocalOf { false }

fun earningsColor(n: Double) = if (n < -0.004) rgb(0xb02b43) else if (n > 0.004) rgb(0x007443) else DarkPine
fun drinkColor(flavor: String) = when (flavor) { "mint" -> rgb(0x33976d); "strawberry" -> rgb(0xec526d); else -> rgb(0xe99b06) }

fun weatherIcon(weather: String) = when (weather) {
    "hot" -> Icons.Rounded.LocalFireDepartment
    "cloudy" -> Icons.Rounded.Cloud
    "raining" -> Icons.Rounded.Umbrella
    else -> Icons.Rounded.WbSunny
}
fun perkIcon(key: String) = when (key) {
    "press" -> Icons.Rounded.WaterDrop
    "freezer" -> Icons.Rounded.AcUnit
    "tour" -> Icons.AutoMirrored.Rounded.DirectionsBike
    "value" -> Icons.Rounded.Sell
    "reserve" -> Icons.Rounded.Verified
    "loyalty" -> Icons.Rounded.Favorite
    "local" -> Icons.Rounded.Home
    else -> Icons.Rounded.Star
}

const val MEDIUM = 500
const val BOLD = 700
const val HEAVY = 800
const val BLACK = 900

@Composable
private fun lettering(size: Int, weight: Int, leading: Double) = LocalTextStyle.current.merge(TextStyle(
    fontFamily = Nunito, fontSize = size.sp, lineHeight = (size * leading).sp, fontWeight = FontWeight(weight),
    letterSpacing = 0.sp, fontFeatureSettings = "tnum"))

@Composable
fun Words(text: String, modifier: Modifier = Modifier, size: Int = 15, weight: Int = 600, color: Color = Color.Unspecified,
          align: TextAlign? = null, title: Boolean = false) = Text(
    text, if (title) modifier.semantics { heading() } else modifier, color = color, textAlign = align,
    style = lettering(size, weight, 1.24))

/** One line that shrinks to the space it has. */
@Composable
fun Fit(text: String, modifier: Modifier = Modifier, size: Int = 15, weight: Int = 600, color: Color = Color.Unspecified) =
    Text(text, modifier.then(Shrink), color = color, softWrap = false, maxLines = 1, style = lettering(size, weight, 1.2))

private const val SMALLEST = 0.6f
private object Shrink : LayoutModifier {
    override fun MeasureScope.measure(measurable: Measurable, constraints: Constraints): MeasureResult {
        val whole = measurable.measure(Constraints())
        val scale = if (constraints.hasBoundedWidth && whole.width > constraints.maxWidth) max(SMALLEST, constraints.maxWidth.toFloat() / whole.width) else 1f
        val width = (whole.width * scale).roundToInt().coerceIn(constraints.minWidth, constraints.maxWidth)
        val height = (whole.height * scale).roundToInt().coerceIn(constraints.minHeight, constraints.maxHeight)
        return layout(width, height) {
            whole.placeWithLayer(0, 0) { scaleX = scale; scaleY = scale; transformOrigin = TransformOrigin(0f, 0f) }
        }
    }
    // The height never depends on the width, because the line never wraps.
    override fun IntrinsicMeasureScope.minIntrinsicWidth(measurable: IntrinsicMeasurable, height: Int) = (measurable.maxIntrinsicWidth(height) * SMALLEST).roundToInt()
    override fun IntrinsicMeasureScope.maxIntrinsicWidth(measurable: IntrinsicMeasurable, height: Int) = measurable.maxIntrinsicWidth(height)
    override fun IntrinsicMeasureScope.minIntrinsicHeight(measurable: IntrinsicMeasurable, width: Int) = measurable.maxIntrinsicHeight(Constraints.Infinity)
    override fun IntrinsicMeasureScope.maxIntrinsicHeight(measurable: IntrinsicMeasurable, width: Int) = measurable.maxIntrinsicHeight(Constraints.Infinity)
}

@Composable
fun Glyph(icon: ImageVector, label: String? = null, size: Dp = 20.dp, tint: Color = LocalContentColor.current, modifier: Modifier = Modifier) =
    Icon(icon, label, modifier.size(size), tint)

@Composable
fun WeatherGlyph(weather: String, size: Dp = 19.dp) = Glyph(weatherIcon(weather), null, size,
    when (weather) { "hot" -> rgb(0xff902a); "cloudy" -> rgb(0xcad9e6); "raining" -> rgb(0x8fc3f5); else -> Lemon })

/** An icon with words that wrap beside it. */
@Composable
fun Note(icon: ImageVector, text: String, modifier: Modifier = Modifier, size: Int = 15, weight: Int = 600, tint: Color = LocalContentColor.current) =
    Row(modifier, Arrangement.spacedBy(7.dp), Alignment.CenterVertically) {
        Glyph(icon, null, (size + 4).dp, tint)
        Words(text, size = size, weight = weight)
    }

/** Fade each color instead of a flattened copy, which would crop the raised edge. */
fun Modifier.faded(amount: Float) = graphicsLayer { alpha = amount; compositingStrategy = CompositingStrategy.ModulateAlpha }

/** The raised edge below a face. Nothing is drawn behind the face, where a faded one would let it show. */
private fun DrawScope.lip(color: Color, depth: Float, round: CornerRadius) =
    clipPath(Path().apply { addRoundRect(RoundRect(size.toRect(), round)) }, ClipOp.Difference) { drawRoundRect(color, Offset(0f, depth), size, round) }

/** The chunky button used everywhere. Holding a repeating button keeps going. */
@Composable
fun Press(act: () -> Unit, modifier: Modifier = Modifier, primary: Boolean = false, active: Boolean? = null, compact: Boolean = false,
          enabled: Boolean = true, repeats: Boolean = false, label: String? = null, value: String? = null,
          content: @Composable RowScope.() -> Unit) {
    val touch = remember { MutableInteractionSource() }
    val down by touch.collectIsPressedAsState()
    val latest by rememberUpdatedState(act)
    val able by rememberUpdatedState(enabled)
    var repeated by remember { mutableStateOf(false) }
    if (repeats) LaunchedEffect(down) {
        if (!down) return@LaunchedEffect
        repeated = false
        delay(420)
        while (able) { repeated = true; latest(); delay(95) }
    }
    val on = active == true
    val fill = if (primary) Lemon else if (on) Pine else MintWash
    val edge = if (primary) rgb(0xc37c18) else if (on) DarkPine else rgb(0x99c6af)
    val ink = if (on && !primary) Color.White else DarkPine
    val depth = if (primary) 4.dp else 2.dp
    Row(
        modifier.semantics(mergeDescendants = true) {
            if (label != null) contentDescription = label
            if (value != null) stateDescription = value
            if (active != null) selected = active
        }.clickable(touch, null, enabled, role = Role.Button) { if (repeated) repeated = false else act() }
            .faded(if (enabled) 1f else 0.5f)
            .offset(y = if (down) 2.dp else 0.dp)
            .drawBehind {
                val round = CornerRadius((if (primary) 14.dp else 10.dp).toPx())
                if (!down) lip(edge, depth.toPx(), round)
                drawRoundRect(fill, cornerRadius = round)
            }
            .heightIn(min = if (primary) 50.dp else 46.dp).padding(horizontal = if (compact) 7.dp else 12.dp),
        Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally), Alignment.CenterVertically,
    ) {
        CompositionLocalProvider(LocalContentColor provides ink,
            LocalTextStyle provides LocalTextStyle.current.copy(color = ink)) { content() }
    }
}
@Composable
fun Press(text: String, modifier: Modifier = Modifier, icon: ImageVector? = null, primary: Boolean = false, active: Boolean? = null,
          compact: Boolean = false, enabled: Boolean = true, repeats: Boolean = false, label: String? = null, value: String? = null, act: () -> Unit) =
    Press(act, modifier, primary, active, compact, enabled, repeats, label, value) {
        if (icon != null) Glyph(icon)
        Fit(text, Modifier.weight(1f, fill = false), if (primary) 18 else 15, HEAVY)
    }
@Composable
fun Press(icon: ImageVector, label: String, modifier: Modifier = Modifier, active: Boolean? = null, enabled: Boolean = true,
          repeats: Boolean = false, act: () -> Unit) =
    Press(act, modifier.defaultMinSize(minWidth = 46.dp), active = active, enabled = enabled, repeats = repeats, label = label) { Glyph(icon) }

/** A card that can be picked. */
@Composable
fun Choice(chosen: Boolean, act: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true, label: String? = null,
           value: String? = null, content: @Composable ColumnScope.() -> Unit) {
    val shape = RoundedCornerShape(14.dp)
    Column(
        modifier.semantics(mergeDescendants = true) {
            if (label != null) contentDescription = label
            if (value != null) stateDescription = value
            selected = chosen
        }.faded(if (enabled) 1f else 0.6f)
            .drawBehind {
                lip((if (chosen) Pine else rgb(0xc8ae70)).copy(alpha = 0.35f), 2.dp.toPx(), CornerRadius(14.dp.toPx()))
            }
            .background(if (chosen) MintWash else rgb(0xfffef6), shape)
            .border(2.dp, if (chosen) rgb(0x188064) else Sand, shape)
            .clickable(remember { MutableInteractionSource() }, null, enabled, role = Role.Button, onClick = act)
            .padding(horizontal = 11.dp, vertical = 9.dp),
        content = content,
    )
}

@Composable
fun switchColors() = SwitchDefaults.colors(checkedTrackColor = Pine, checkedThumbColor = Cream,
    uncheckedTrackColor = rgb(0xd9d2b8), uncheckedThumbColor = Cream, uncheckedBorderColor = rgb(0xb9b092))

@Composable
fun MenuButton(show: () -> Unit) = Box(
    Modifier.size(46.dp).background(DarkPine, CircleShape).clickable(onClickLabel = null, role = Role.Button, onClick = show)
        .semantics { contentDescription = "Market menu" }, Alignment.Center,
) { Glyph(Icons.Rounded.Menu, tint = Cream, size = 24.dp) }

@Composable
fun Paper(modifier: Modifier = Modifier, gap: Dp? = null, content: @Composable ColumnScope.() -> Unit) {
    val wide = LocalWide.current
    Column(
        modifier.padding(horizontal = if (wide) 7.dp else 12.dp).fillMaxWidth().background(Cream, RoundedCornerShape(18.dp))
            .padding(if (wide) 10.dp else 14.dp),
        Arrangement.spacedBy(gap ?: if (wide) 6.dp else 10.dp), content = content,
    )
}
/** The bar at the bottom that moves the day along. */
@Composable
fun Checkout(above: String? = null, content: @Composable RowScope.() -> Unit) {
    val wide = LocalWide.current
    CompositionLocalProvider(LocalContentColor provides Color.White) {
        Column(
            Modifier.fillMaxWidth().background(DarkPine).underSystem().padding(horizontal = if (wide) 14.dp else 18.dp)
                .padding(top = if (wide) 6.dp else 10.dp, bottom = if (wide) 9.dp else 14.dp),
            Arrangement.spacedBy(8.dp),
        ) {
            if (above != null) Words(above, size = 14)
            Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(if (wide) 8.dp else 12.dp), Alignment.CenterVertically, content)
        }
    }
}
/** Room for the gesture bar or the keyboard. */
@Composable
fun Modifier.underSystem() = windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Bottom))
@Composable
fun RowScope.Gap() = Spacer(Modifier.weight(1f))

// Dialogs and sheets are separate windows, so each one needs the theme again.
@Composable
fun Themed(content: @Composable () -> Unit) {
    val density = LocalDensity.current
    MaterialTheme(lightColorScheme(primary = Pine, onPrimary = Color.White, surface = Cream, onSurface = DarkPine,
        background = Cream, onBackground = DarkPine, onSurfaceVariant = DarkPine, outline = Sand)) {
        CompositionLocalProvider(
            LocalContentColor provides DarkPine,
            // Larger text helps until the counter no longer fits beside itself.
            LocalDensity provides Density(density.density, min(density.fontScale, 1.3f)),
            content = content,
        )
    }
}
@Composable
fun Pair(label: String, value: String, modifier: Modifier = Modifier, size: Int = 15, weight: Int = 600, color: Color = Color.Unspecified) =
    Row(modifier.fillMaxWidth().semantics(mergeDescendants = true) {}, Arrangement.spacedBy(12.dp)) {
        Words(label, Modifier.weight(1f).alignByBaseline(), size, weight, color)
        Words(value, Modifier.alignByBaseline(), size, HEAVY, color)
    }
@Composable
fun Rule() = Box(Modifier.fillMaxWidth().heightIn(1.dp, 1.dp).background(Pine.copy(alpha = 0.22f)))

/** A heading that opens and closes what is under it. */
@Composable
fun Fold(title: String, size: Int = 14, icon: ImageVector? = null, open: Boolean = false, content: @Composable ColumnScope.() -> Unit) {
    var shown by rememberSaveable { mutableStateOf(open) }
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(
            Modifier.fillMaxWidth().clickable(remember { MutableInteractionSource() }, null, role = Role.Button) { shown = !shown }
                .semantics { stateDescription = if (shown) "Expanded" else "Collapsed" }.heightIn(min = 44.dp),
            Arrangement.spacedBy(7.dp), Alignment.CenterVertically,
        ) {
            if (icon != null) Glyph(icon)
            Words(title, Modifier.weight(1f), size, HEAVY)
            Glyph(if (shown) Icons.Rounded.KeyboardArrowDown else Icons.Rounded.ChevronRight)
        }
        if (shown) content()
    }
}

/** Follows the finger at once while the rules catch up. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun Dial(value: Double, range: ClosedFloatingPointRange<Double>, step: Double?, label: String, words: String, modifier: Modifier = Modifier,
         done: () -> Unit = {}, change: (Double) -> Unit) {
    var held by remember { mutableStateOf<Double?>(null) }
    var dragging by remember { mutableStateOf(false) }
    LaunchedEffect(value, dragging) {
        if (dragging) return@LaunchedEffect
        if (value != held) delay(400)
        held = null
    }
    val colors = SliderDefaults.colors(thumbColor = Pine, activeTrackColor = Pine, inactiveTrackColor = rgb(0xd9d2b8),
        activeTickColor = Color.Transparent, inactiveTickColor = Color.Transparent)
    val state = remember(range, step) {
        SliderState(value.toFloat(), step?.let { ((range.endInclusive - range.start) / it).roundToInt() - 1 }?.coerceAtLeast(0) ?: 0,
            range.start.toFloat()..range.endInclusive.toFloat())
    }
    state.value = (held ?: value).toFloat()
    Slider(
        state, { n ->
            val next = if (step == null) n.toDouble() else tenth(n.toDouble())
            dragging = true
            if (next != (held ?: value)) { held = next; change(next) }
        },
        modifier.semantics { contentDescription = label; stateDescription = words },
        onValueChangeFinished = { dragging = false; done() },
        colors = colors,
        thumb = { Box(Modifier.size(26.dp).background(Cream, CircleShape).padding(2.dp).background(Pine, CircleShape)) },
        track = { SliderDefaults.Track(it, Modifier.height(8.dp), colors = colors, thumbTrackGapSize = 0.dp, drawStopIndicator = null, trackInsideCornerSize = 0.dp) },
    )
}

@Composable
fun Ask(title: String, confirm: String, dismiss: () -> Unit, message: String = "", cancel: String? = "Cancel", ready: Boolean = true,
        content: (@Composable () -> Unit)? = null, act: () -> Unit) = AlertDialog(
    onDismissRequest = dismiss, containerColor = Cream, titleContentColor = DarkPine, textContentColor = DarkPine,
    title = { Themed { Words(title, size = 20, weight = HEAVY) } },
    text = { Themed { Column(verticalArrangement = Arrangement.spacedBy(12.dp)) { if (message.isNotEmpty()) Words(message); content?.invoke() } } },
    confirmButton = { Themed { Press(confirm, enabled = ready) { dismiss(); act() } } },
    dismissButton = cancel?.let { { Themed { Press(it, act = dismiss) } } },
)
