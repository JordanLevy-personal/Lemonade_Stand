package xyz.jordanlevy.marketweek

import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class ReportTest {
    @get:Rule val folder = TemporaryFolder()

    private suspend fun week(store: Store) {
        store.start()
        repeat(7) {
            store.choose(null); store.open(); store.settled()
            assertNull(store.error)
            if (!store.game!!.completed) { store.next(); store.settled() }
        }
    }

    @Test fun theReportAddsUpTheLedger() = runBlocking {
        val store = Store.open(folder.root, Quiet(), engine(), this)
        store.setup = Setup(seed = 8)
        week(store)
        val report = store.finalReport()
        val g = store.game!!
        assertEquals(g.stands[0].cash, report.me.cash, 0.0)
        assertEquals(g.ledger.sumOf { it.sold }, report.sold)
        assertEquals(g.ledger.sumOf { it.change }, report.profit, 0.005)
        assertTrue(report.matches(store.snapshot!!.records.last()))
        try { RunReport.read(store.ledger().replaceFirst(Regex("\"days\":\\s*7"), "\"days\": 14")); fail() } catch (_: GameError) {}
    }

    @Test fun oldScoresFindTheirOwnLedgers() = runBlocking {
        val store = Store.open(folder.root, Quiet(), engine(), this)
        for (seed in listOf(8L, 9L, 8L)) { store.setup = Setup(seed = seed); week(store) }
        store.start(); store.settled()
        java.io.File(store.history, "broken.json").writeText("{")
        val scores = store.snapshot!!.records
        val found = RunReport.archiveIndex(store.history, scores)
        assertEquals(setOf(0, 1, 2), found.keys)
        assertEquals(3, found.values.toSet().size)
        for ((i, file) in found) assertTrue(RunReport.read(file.readText()).matches(scores[i]))
    }

    @Test fun chartLinesAreRoundAndCoverTheValues() {
        for ((low, high) in listOf(0.0 to 0.0, 0.0 to 143.27, -18.4 to 61.0, 48.0 to 53.0, 50.0 to 50.0, 0.0 to 7.0)) {
            val lines = ticks(low, high)
            assertTrue("$low $high $lines", lines.first() <= low && lines.last() >= high && lines.size in 2..7)
        }
    }
}
