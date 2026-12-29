package xyz.jordanlevy.marketweek

import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class StageTest {
    @get:Rule val folder = TemporaryFolder()

    @Test fun signsNeverCoverEachOther() {
        for ((w, h) in listOf(360.0 to 420.0, 412.0 to 560.0, 578.0 to 360.0, 700.0 to 412.0)) for (count in 1..4)
            for (live in listOf(true, false)) for (name in listOf(3, 12)) {
                val stage = Stage(w, if (live) h else 124.0, count, live, landscape = w > h, leading = 30.0, longestName = name)
                assertTrue(stage.cartHeight > 0)
                // Every sign as wide as it is ever allowed to be.
                val signs = (0 until count).map { stage.sign(it, stage.signWidth(it)) }
                for (a in signs) {
                    assertTrue(a.x >= 3.9 && a.right <= w - 3.9)
                    assertTrue("$w x $h with $count: ${a.y}", a.y >= -0.1)
                    for (b in signs) if (a !== b) assertFalse("$w x $h with $count", a.touches(b))
                }
            }
    }

    @Test fun aDayRunsFromEightToSix() = runBlocking {
        val store = Store.open(folder.root, Quiet(), engine(), this)
        store.setup = Setup(seed = 8, variant = "classic", rivals = listOf("bargain", "premium", "seasonal"))
        store.start(); store.open(); store.settled()
        val day = store.game!!.closed!!
        val street = Promenade(day)
        assertEquals("8:00 AM", street.clock(-1.0))
        assertEquals("6:00 PM", street.clock(street.duration + 5))
        day.results.forEachIndexed { seat, r ->
            assertEquals(0, street.sold(-60.0, seat))
            assertEquals(r.sold, street.sold(street.duration, seat))
        }
        assertEquals(street.walks.size, street.served(street.duration))
        for (walk in street.walks) assertEquals(walk.plan.drink, walk.at(walk.handoff + 0.1)!!.cup)
    }
}
