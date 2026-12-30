import { useEffect, useEffectEvent, useMemo, useState } from 'react'
import { formatBusinessClock } from '../game/daylight'
import { noonView } from '../game/season/insights'
import { onSale, priceCeiling } from '../game/season/market'
import { newsFor } from '../game/season/events'
import { dayProgress, promenade } from '../game/season/street'
import { soundtrack } from '../game/season/soundtrack'
import { answerNoon, closeDay, commitMorning, pack, planMorning, postedNow, reprice, storageKey, unpack } from '../game/season/book'
import type { Book, NoonAnswer, Session } from '../game/season/book'
import { createSeason, newestRules, offersFor, variants } from '../game/season/season'
import { flexible } from '../game/season/types'
import type { RoomPhase } from '../game/types'
import { Setup } from './Setup'
import { Music } from './Music'
import { Counter } from './Counter'
import { MarketDay } from './MarketDay'
import { useService } from './service'
import { Noon } from './Noon'
import { Pricing } from './Pricing'
import { money } from './ui'
import { Receipt } from './Receipt'
import { Online } from './online/Online'
import { invitation } from './online/rooms'
import './App.css'

function load() {
  const empty: Book = { records: [], session: null }
  try {
    const saved = localStorage.getItem(storageKey)
    return { book: saved ? unpack(saved) : empty, warning: '' }
  } catch {
    return { book: empty, warning: 'Couldn’t read local saves. This run will stay in this window.' }
  }
}

// A link from a friend carries the room code. The single file build has no
// server to talk to, so it stays a solo game.
export default function Season({ offline = false }: {offline?: boolean}) {
  const [online, setOnline] = useState(() => !offline && invitation() !== null)
  return online ? <Online leave={() => setOnline(false)}/> :
    <Solo offline={offline} online={offline ? undefined : () => setOnline(true)}/>
}

// The price to offer again when the page was closed while the street waited
// on a surprise. A new price would have been posted at that same moment.
function unanswered(session: Session | null) {
  const stop = session?.open && promenade(session.open).turn?.stop
  const posted = stop !== undefined && session!.clock === stop && !session!.draft.plan.prices?.some(p => p.time >= stop - 0.001)
  return posted ? postedNow(session!.open!) : null
}

// Orders are committed once, before playback. Reloading comes back to the
// moment you left the street and never repeats a transaction.
function Solo({ offline, online }: {offline: boolean; online?: () => void}) {
  const [initial] = useState(load)
  const [book, setBook] = useState(initial.book)
  const [warning, setWarning] = useState(initial.warning)
  const [home, setHome] = useState(!book.session)
  const [elapsed, setElapsed] = useState(initial.book.session?.clock ?? Infinity)
  const [speed, setSpeed] = useState(1)
  const [paused, setPaused] = useState(false)
  const [musicOpen, setMusicOpen] = useState(false)
  // A price you are still choosing. The street waits for it.
  const [asking, setAsking] = useState<number | null>(() => unanswered(initial.book.session))
  const frozen = paused || musicOpen || asking !== null
  const s = book.session
  const run = s?.run
  const open = s?.open
  const service = useService(run, !!s?.receipt, elapsed, open)
  const { last, street, duration, calling, now, visits, sold, coming, stands, market, turn, call } = service
  const phase: RoomPhase = home || !s ? 'lobby' : open ? 'simulating' : !s.receipt ? 'planning' :
    elapsed < duration ? 'simulating' : 'results'
  const live = service.live && phase === 'simulating'
  const suggestion = useMemo(() => {
    const days = run?.history.map(d => d.market) ?? []
    if (market) days[market.day-1] = market
    return soundtrack(days)
  }, [run,market])
  const plans = s && (s.receipt || open ? last!.results.map(onSale) : [s.draft.plan])
  const me = open?.results[0]
  const posted = open && postedNow(open)
  const repriced = open && flexible(s?.draft.plan.edition)

  function store(next: Book) {
    setBook(next)
    if (initial.warning) return
    try {
      localStorage.setItem(storageKey, pack(next))
      if (warning) setWarning('')
    } catch {
      setWarning('Local save unavailable. Keep this window open to continue playing.')
    }
  }
  function setSession(session: Session) {
    store({ ...book, session })
    setHome(false)
  }
  function start() {
    store(commitMorning(book))
    setPaused(false)
    setElapsed(0)
  }
  // Move the street on. When the last person has gone, close up and count. A
  // surprise is worth an answer, even to a player who is skipping ahead.
  function advance(to: number) {
    const stop = street?.turn?.stop
    if (s && open && stop !== undefined && now < stop && to >= stop) {
      setElapsed(stop)
      setPaused(false)
      setAsking(posted!)
      return store({ ...book, session:{ ...s, clock:stop } })
    }
    setElapsed(Math.min(duration, to))
    if (open && open.waiting === undefined && to >= duration) store(closeDay(book))
  }
  // The afternoon carries on from the moment the street stopped.
  function answer(call: NoonAnswer) {
    store(answerNoon(book, call))
    setPaused(false)
    setElapsed(duration)
  }
  function charge(price: number) {
    store(reprice(book, price, now))
    setAsking(null)
    setPaused(false)
  }
  // Save the moment, so coming back carries on from it.
  function keep() {
    if (s?.open) store({ ...book, session:{ ...s, clock:now } })
  }

  const tick = useEffectEvent((seconds: number) => advance(elapsed + seconds * speed))
  const hide = useEffectEvent(() => {
    if (!document.hidden || !live) return
    if (!calling && !frozen) setPaused(true)
    keep()
  })
  useEffect(() => {
    if (!live || calling || frozen) return
    let previous = performance.now()
    const interval = window.setInterval(() => {
      const now = performance.now()
      tick((now-previous) / 1000)
      previous = now
    }, 1000/30)
    return () => window.clearInterval(interval)
  }, [live, calling, frozen])
  useEffect(() => {
    const change = () => hide()
    document.addEventListener('visibilitychange',change)
    return () => document.removeEventListener('visibilitychange',change)
  }, [])

  useEffect(() => {
    document.querySelector('.season')?.scrollIntoView?.({ block: 'start' })
  }, [phase, calling])

  useEffect(() => {
    const app = window as Window & { render_game_to_text?: () => string; advanceTime?: (ms: number) => void }
    app.advanceTime = ms => {
      if (live && !calling && !frozen && ms > 0) advance(elapsed + ms * speed / 1000)
    }
    app.render_game_to_text = () => JSON.stringify({
      phase, coordinates: 'Carts left to right in stand order. Counter below the park.',
      playback: live ? { time: formatBusinessClock(dayProgress(street!,now)), paused:frozen || calling, speed, seconds:now, duration,
        lastSale:visits?.findLast(v => v.winner !== null)?.served } : undefined,
      market: home ? undefined : market, news: home || !market ? undefined : newsFor(market), callout: call?.words, config: run?.config,
      stands: home ? undefined : stands?.map(({name, cash, reputation}, i) =>
        ({ name, cash: Math.round(cash * 100) / 100, reputation, plan: plans?.[i], sold: visits && sold(i) })),
      noon: calling ? noonView(open!) : undefined,
      price: live ? asking ?? posted : undefined, coming: live ? coming : undefined,
      offers: phase === 'planning' && run ? offersFor(run, run.stands[0]) : undefined,
      draft: phase === 'planning' ? s?.draft : undefined,
      receipt: phase === 'results' ? last?.results[0] : undefined,
      controls: Array.from(document.querySelectorAll('.season button:not(:disabled)'),
        button => button.getAttribute('aria-label') || button.textContent),
    })
    function key(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey || e.altKey || e.key !== 'f') return
      if (document.fullscreenElement) void document.exitFullscreen()
      else if (document.fullscreenEnabled) void document.documentElement.requestFullscreen().catch(() => {})
    }
    window.addEventListener('keydown', key)
    return () => {
      delete app.render_game_to_text
      delete app.advanceTime
      window.removeEventListener('keydown', key)
    }
  })

  return <main className="season" data-phase={phase} data-paused={live && (frozen || calling)} data-calling={calling || undefined}>
    <Music suggestion={suggestion} open={musicOpen} show={setMusicOpen}/>
    {warning && <p className="notice" role="status">{warning}</p>}
    {home || !s || !run
      ? <Setup book={book} online={online} resume={() => setHome(false)} start={config => setSession(planMorning(createSeason({ ...config, rules:newestRules })))}/>
      : <>
        <MarketDay session={s} service={service} title={asking !== null ? 'The street is waiting' : frozen ? 'Paused' : 'Open for business'}
          openMenu={() => { keep(); setHome(true) }} description={variants[run.config.variant].name + ' · #' + run.config.seed}
          counter={<Counter session={s} open={start} update={draft => setSession({ ...s, draft })}/>}
          pricing={repriced && <Pricing price={asking ?? posted!} left={me!.quote.available - sold(0)} coming={coming}
            bus={street?.turn?.kind === 'bus' && !turn} ceiling={priceCeiling(me!)} edit={setAsking}/>}
          transport={asking !== null ? <>
            <button onClick={() => setAsking(null)}>Keep {money(posted!)}</button>
            <button className="gold" disabled={asking === posted} onClick={() => charge(asking)}>Charge {money(asking)}</button>
          </> : <>
            <button onClick={() => { if (!paused) keep(); setPaused(!paused) }}>{paused ? 'Resume' : 'Pause'}</button>
            <div className="segments">{[1,2,4].map(n =>
              <button key={n} aria-pressed={n === speed} onClick={() => setSpeed(n)}>{n}×</button>)}</div>
            <button className="gold" onClick={() => advance(duration)}>{open?.waiting !== undefined ? 'Skip to noon' : 'See receipt'}</button>
          </>}
          noon={calling && <Noon half={open!} answer={answer}/>}
          receipt={<Receipt session={s} records={book.records} advance={() =>
            run.history.length === run.config.days ? setHome(true) : setSession(planMorning(run))}/>}/>
      </>}
    {!offline && !live && <a className="back" href="?">Back to classic &amp; multiplayer</a>}
  </main>
}
