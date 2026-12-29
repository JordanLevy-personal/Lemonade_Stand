package xyz.jordanlevy.marketweek

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.*
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

private class Wire : RoomTransport {
    val sent = mutableListOf<JsonObject>()
    override fun send(message: JsonObject): Boolean { sent += message; return true }
    override fun wake() {}
    override fun close() {}
    fun last(type: String) = sent.last { it["type"]!!.jsonPrimitive.content == type }
}

// rooms.json holds what the room service sends one person. The web tests
// write it, so a change to the contract shows up here and on iPhone.
class OnlineTest {
    @get:Rule val folder = TemporaryFolder()
    private val settings = Memory()
    private val wire = Wire()
    private val views = json.parseToJsonElement(File(System.getProperty("rooms")!!).readText()).jsonObject
    private var clock = 5_000_000L

    private suspend fun CoroutineScope.solo() = Store.open(folder.root, Quiet(), engine(), this)
    private fun CoroutineScope.online(solo: Store) = OnlineStore(solo, engine(), this, settings, { clock }) { wire }
    private suspend fun CoroutineScope.seated() = online(solo()).also {
        it.hear("""{"type":"seated","code":"KMNPQR","key":"secret"}""")
    }
    private suspend fun OnlineStore.show(name: String, elapsed: Double? = null) {
        var view = views.getValue(name).jsonObject
        if (elapsed != null) view = JsonObject(view + ("elapsed" to JsonPrimitive(elapsed)))
        hear(buildJsonObject { put("type", JsonPrimitive("room")); put("room", view) }.toString())
        settled()
    }

    @Test fun plansLocksAndScoutsWithoutTouchingTheSoloSave() = runBlocking {
        val solo = solo()
        solo.setup = Setup(seed = 2)
        solo.start(); solo.settled()
        val save = solo.saveFile.readText()
        val store = online(solo)
        store.hear("""{"type":"seated","code":"KMNPQR","key":"secret"}""")
        store.show("morning")
        assertFalse(store.game!!.board.scouting.open)
        store.show("planning")
        assertEquals(listOf("You", "Sam"), store.game!!.stands.map { it.name })
        assertEquals(listOf("Lou", "Pip"), store.game!!.stands.map { it.portrait })
        assertEquals(3, store.game!!.offers.size)
        assertFalse(store.game!!.canOpen)
        assertEquals("Sam is still planning.", store.waiting)
        store.scout(1)
        assertEquals(0, wire.last("scout")["seat"]!!.jsonPrimitive.int)
        // Locking right after an edit must include that edit.
        store.choose(null)
        store.edit { it.resized(3).copy(price = 2.1) }
        store.open()
        store.settled()
        assertFalse(store.playing)
        val order = wire.last("lock")
        assertEquals(4, order["day"]!!.jsonPrimitive.int)
        val move = order["move"]!!.jsonObject
        assertEquals(JsonNull, move["pick"])
        assertEquals(3, move["plan"]!!.jsonObject["cups"]!!.jsonPrimitive.int)
        assertEquals(save, solo.saveFile.readText())
        assertNull(store.error)
    }

    @Test fun editsSurviveClosingTheAppAndUpdatesFromTheRoom() = runBlocking {
        val first = seated()
        first.show("planning")
        first.choose(null)
        first.edit { it.resized(2) }
        first.show("planning")
        assertEquals(2, first.game!!.plan.cups)
        assertEquals("KMNPQR", OnlineStore.seated(settings))
        val second = online(solo())
        assertEquals("resume", second.arrival()!!["type"]!!.jsonPrimitive.content)
        assertEquals("secret", second.arrival()!!["key"]!!.jsonPrimitive.content)
        second.show("planning")
        assertEquals(2, second.game!!.plan.cups)
        assertTrue(second.game!!.decided)
        // The locked order wins, and taking it back keeps its numbers.
        second.show("locked")
        assertNotNull(second.room!!.order)
        assertEquals(4, second.game!!.plan.cups)
        second.unlock()
        second.show("planning")
        assertEquals(4, second.game!!.plan.cups)
    }

    @Test fun serviceFollowsSharedTimeAndNeverReplays() = runBlocking {
        val store = seated()
        store.show("receipt")
        assertTrue(store.playing)
        assertEquals(4.0, store.elapsed(), 0.01)
        // Somebody else pressing Ready must not restart the clock.
        clock += 1000
        store.show("receipt", 9000.0)
        assertEquals(5.0, store.elapsed(), 0.01)
        // Coming back after a lost connection lands on the current minute.
        store.arrival()
        store.show("receipt", 9000.0)
        assertEquals(9.0, store.elapsed(), 0.01)
        assertTrue(store.playing)
        store.finish()
        store.arrival()
        store.show("receipt")
        assertFalse(store.playing)
        store.next()
        assertEquals(3, wire.last("ready")["day"]!!.jsonPrimitive.int)
        val late = seated()
        late.show("receipt", 600_000.0)
        assertFalse(late.playing)
    }

    @Test fun finalReportComesFromThisSideOfTheRoom() = runBlocking {
        val store = seated()
        store.show("finished", 600_000.0)
        assertTrue(store.game!!.completed)
        val report = store.finalReport()
        assertEquals(7, report.daysPlayed.size)
        assertEquals(listOf("You", "Sam"), report.finish.stands.map { it.stand.name })
        assertEquals(store.game!!.stands[0].cash, report.me.cash, 0.0)
        assertEquals(4242, report.seed)
        assertNull(OnlineStore.seated(settings))
        store.next()
        assertNull(store.game)
        assertTrue(store.tickets.first().finished)
        assertEquals("With Sam · Finished", store.tickets.first().label)
    }

    @Test fun losingASeatAndReadingInvitations() = runBlocking {
        val store = seated()
        store.show("planning")
        store.hear("""{"type":"error","code":"moved","message":"Playing elsewhere."}""")
        assertNull(store.room)
        assertNull(store.game)
        assertTrue(store.tickets.isEmpty())
        assertEquals("Playing elsewhere.", store.notice)
        val other = seated()
        other.show("planning")
        other.hear("""{"type":"error","code":"replaced","message":"Open in another window."}""")
        assertTrue(other.stopped)
        assertEquals(1, other.tickets.size)
        assertEquals("KMNPQR", roomCode("km npqr"))
        assertEquals("KMNPQR", roomCode(roomLink("KMNPQR")))
        assertEquals("KMNPQR", roomCode("Play Market Week with me. Room KMNPQR " + roomLink("KMNPQR")))
    }

    @Test fun steppingAwayDuringAnUpdateStaysAway() = runBlocking {
        val store = seated()
        val view = views.getValue("planning")
        store.hear("""{"type":"room","room":$view}""")
        store.leave()
        store.settled()
        assertNull(store.game)
        assertNull(store.room)
    }

    @OptIn(ExperimentalCoroutinesApi::class)
    @Test fun aSilentConnectionIsReplaced() = runTest {
        class Call(val heard: (String) -> Unit) : Line {
            val said = mutableListOf<String>()
            var cancelled = false
            override fun send(text: String) { said += text }
            override fun cancel() { cancelled = true }
        }
        val calls = mutableListOf<Call>()
        val news = mutableListOf<Boolean>()
        val heard = mutableListOf<String>()
        val link = RoomLink(backgroundScope, { h, _ -> Call(h).also { calls += it } }, { null }, { heard += it }, { news += it })
        runCurrent()
        calls[0].heard("hello"); runCurrent()
        assertEquals(listOf(true), news)
        // Twenty quiet seconds bring a ping. Eight more without an answer end it.
        advanceTimeBy(RoomLink.QUIET + 1); runCurrent()
        assertEquals(2, calls[0].said.size)
        advanceTimeBy(RoomLink.PATIENCE); runCurrent()
        assertTrue(calls[0].cancelled)
        assertEquals(listOf(true, false), news)
        assertFalse(link.send(JsonObject(emptyMap())))
        advanceTimeBy(501); runCurrent()
        assertEquals(2, calls.size)
        // A late word from the old connection means nothing.
        calls[0].heard("stale"); runCurrent()
        assertEquals(listOf("hello"), heard)
        calls[1].heard("back"); runCurrent()
        assertEquals(listOf(true, false, true), news)
        link.close()
        advanceTimeBy(60_000); runCurrent()
        assertEquals(2, calls.size)
    }
}
