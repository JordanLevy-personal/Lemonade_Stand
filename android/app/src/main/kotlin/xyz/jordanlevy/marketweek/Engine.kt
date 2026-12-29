package xyz.jordanlevy.marketweek

import com.dokar.quickjs.QuickJs
import com.dokar.quickjs.QuickJsException
import kotlinx.coroutines.asCoroutineDispatcher
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import java.util.concurrent.Executors

class GameError(message: String) : Exception(message)

// One thread for every market. QuickJS measures its stack from the thread
// that created it, and calls must never overlap.
private val rules = Executors.newSingleThreadExecutor { work ->
    Thread(null, work, "market-rules", 4L * 1024 * 1024).apply { isDaemon = true }
}.asCoroutineDispatcher()

/** Runs the same engine.js as the iPhone app. Each engine holds one market. */
class Engine(private val source: String) {
    private var js: QuickJs? = null

    suspend fun call(name: String, input: JsonObject? = null): String = withContext(rules) {
        val ready = js ?: QuickJs.create(rules).also {
            it.maxStackSize = 1024 * 1024
            it.evaluate<Any?>(source)
            js = it
        }
        // Encoding the text twice makes it a JavaScript string literal.
        val argument = input?.let { JsonPrimitive(it.toString()).toString() } ?: ""
        try {
            ready.evaluate<String>("MarketEngine.$name($argument)")
        } catch (e: QuickJsException) {
            throw GameError(e.message?.lineSequence()?.first()?.removePrefix("Error: ") ?: "Market data unavailable.")
        }
    }

    suspend fun close() = withContext(rules) { js?.close(); js = null }
}
