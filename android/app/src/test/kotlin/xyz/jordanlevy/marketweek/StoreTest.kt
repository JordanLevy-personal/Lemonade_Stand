package xyz.jordanlevy.marketweek

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

class Quiet : Audio {
    val played = mutableListOf<String>()
    var track: Track? = null
    override fun suggest(track: Track) { this.track = track }
    override fun effect(name: String) { played += name }
}
class Memory : Settings {
    private val values = mutableMapOf<String, String>()
    override fun get(key: String) = values[key]
    override fun set(key: String, value: String?) { if (value == null) values.remove(key) else values[key] = value }
}
fun engine() = Engine(File(System.getProperty("engine")!!).readText())

class StoreTest {
    @get:Rule val folder = TemporaryFolder()
    private suspend fun CoroutineScope.store() = Store.open(folder.root, Quiet(), engine(), this)
    private suspend fun Store.day(cups: Int = 6) {
        if (game!!.offers.isNotEmpty()) choose(game!!.offers[0])
        edit { it.resized(cups).copy(price = 1.6) }
        fit(); open(); settled()
        assertNull(error)
        assertTrue(playing)
        finish()
    }

    @Test fun aWeekSurvivesClosingTheApp() = runBlocking {
        var store = store()
        assertTrue(store.home)
        store.setup = Setup(seed = 2, days = 7, rivals = listOf("bargain", "premium", "seasonal"))
        store.start(); store.settled()
        repeat(7) { i ->
            store.day()
            // Closing the app after the day opened returns to its receipt.
            val cash = store.game!!.stands[0].cash
            store = store()
            assertFalse(store.home)
            assertEquals(i + 1, store.game!!.market.day)
            assertTrue(store.game!!.receipt)
            assertEquals(cash, store.game!!.stands[0].cash, 0.0)
            if (i < 6) { store.next(); store.settled() }
        }
        assertTrue(store.game!!.completed)
        val report = store.finalReport()
        assertEquals(4, report.finish.stands.size)
        assertEquals(store.game!!.stands[0].cash, report.me.cash, 0.0)
        assertTrue(report.matches(store.snapshot!!.records.single()))
    }

    @Test fun aSaveThatCannotBeReadIsNeverReplaced() = runBlocking {
        val save = File(folder.root, "MarketWeek-v1.json").apply { writeText("{\"half\":") }
        val store = store()
        assertTrue(store.error!!.startsWith("Couldn’t load the last market"))
        store.error = null
        store.start(); store.settled()
        assertNotNull(store.game)
        store.edit { it.resized(3) }; store.settled()
        assertEquals("{\"half\":", save.readText())
        assertFalse(store.history.exists())
    }

    @Test fun quickEditsBuildOnEachOther() = runBlocking {
        val store = store()
        store.setup = Setup(seed = 5, variant = "classic")
        store.start(); store.settled()
        val cups = store.game!!.plan.cups
        repeat(60) { store.edit { it.resized(it.cups + 1) } }
        store.settled()
        assertEquals(cups + 60, store.game!!.plan.cups)
        assertEquals(cups + 60, store().game!!.plan.cups)
        // The counter's limit is the last batch the stand can pay for.
        val limit = store.game!!.board.limit.filter(Char::isDigit).toInt()
        store.edit { it.resized(limit) }; store.settled()
        assertTrue(store.game!!.bill.affordable)
        store.edit { it.resized(limit + 1) }; store.settled()
        assertFalse(store.game!!.bill.affordable)
    }

    @Test fun aNewRunKeepsTheOldLedgerOnce() = runBlocking {
        val store = store()
        store.start(); store.settled()
        // An unopened run has nothing to keep.
        store.start(); store.settled()
        assertFalse(store.history.exists())
        store.day()
        store.setup = store.setup.copy(seed = 77)
        store.start(); store.settled()
        assertEquals(1, store.history.listFiles()!!.size)
        assertEquals(77, store.game!!.config.seed)
        assertEquals(1, store.game!!.market.day)
    }

    @Test fun aRefusedOrderChangesNothing() = runBlocking {
        val store = store()
        store.setup = Setup(seed = 5, variant = "classic")
        store.start(); store.settled()
        val before = store.saveFile.readText()
        store.edit { it.copy(price = -4.0) }; store.settled()
        assertEquals("Check the batch and the upgrade.", store.error)
        assertEquals(before, store.saveFile.readText())
    }

    @Test fun archivedLedgersMatchTheirOwnScore() = runBlocking {
        val store = store()
        repeat(2) {
            store.setup = Setup(seed = 9, variant = "classic", rivals = emptyList())
            store.start(); store.settled()
            repeat(7) { i -> store.day(3 + it); if (i < 6) { store.next(); store.settled() } }
        }
        store.start(); store.settled()
        File(store.history, "partial.json").writeText("{}")
        val scores = store.snapshot!!.records
        val index = RunReport.archiveIndex(store.history, scores)
        assertEquals(setOf(0, 1), index.keys)
        assertEquals(2, index.values.toSet().size)
        for ((i, file) in index) {
            val report = RunReport.read(file.readText())
            assertTrue(report.matches(scores[i]))
            assertEquals("Market complete!", report.title)
        }
    }
}
