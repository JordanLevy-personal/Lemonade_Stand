import { useEffect, useMemo, useState } from 'react'
import { formatBusinessClock } from '../game/daylight'
import { soundtrack } from '../game/season/soundtrack'
import { commitMorning, pack, planMorning, storageKey, unpack } from '../game/season/book'
import type { Book, Session } from '../game/season/book'
import { createSeason, offersFor, today, variants } from '../game/season/season'
import type { RoomPhase } from '../game/types'
import { Setup } from './Setup'
import { Music } from './Music'
import { Counter } from './Counter'
import { MarketDay } from './MarketDay'
import { useService } from './service'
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

// Purchases and every sale are committed once, before playback. Reloading
// during service restores the receipt, without repeating a transaction.
function Solo({ offline, online }: {offline: boolean; online?: () => void}) {
  const [initial] = useState(load)
  const [book, setBook] = useState(initial.book)
  const [warning, setWarning] = useState(initial.warning)
  const [home, setHome] = useState(!book.session)
  const [elapsed, setElapsed] = useState(Infinity)
  const [speed, setSpeed] = useState(1)
  const [paused, setPaused] = useState(false)
  const [musicOpen, setMusicOpen] = useState(false)
  const frozen = paused || musicOpen
  const s = book.session
  const run = s?.run
  const service = useService(run, !!s?.receipt, elapsed)
  const { last, duration, visits, sold, stands } = service
  const phase: RoomPhase = home || !s ? 'lobby' : !s.receipt ? 'planning' :
    elapsed < duration ? 'simulating' : 'results'
  const live = service.live && phase === 'simulating'
  const market = run && (s.receipt ? last!.market : today(run))
  const suggestion = useMemo(() => {
    const days = run?.history.map(d => d.market) ?? []
    if (run && !s?.receipt) days.push(today(run))
    return soundtrack(days)
  }, [run,s?.receipt])
  const plans = s && (s.receipt ? last!.results.map(r => r.plan) : [s.draft.plan])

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
  function open() {
    store(commitMorning(book))
    setPaused(false)
    setElapsed(0)
  }

  useEffect(() => {
    if (!live || frozen) return
    let previous = performance.now()
    const interval = window.setInterval(() => {
      const now = performance.now()
      const step = speed * (now-previous) / 1000
      previous = now
      setElapsed(t => Math.min(duration,t+step))
    }, 1000/30)
    const hide = () => { if (document.hidden) setPaused(true) }
    document.addEventListener('visibilitychange',hide)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange',hide)
    }
  }, [live, speed, frozen, duration])

  useEffect(() => {
    document.querySelector('.season')?.scrollIntoView?.({ block: 'start' })
  }, [phase])

  useEffect(() => {
    const app = window as Window & { render_game_to_text?: () => string; advanceTime?: (ms: number) => void }
    app.advanceTime = ms => {
      if (live && !frozen && ms > 0) setElapsed(t => Math.min(duration, t + ms * speed / 1000))
    }
    app.render_game_to_text = () => JSON.stringify({
      phase, coordinates: 'Carts left to right in stand order. Counter below the park.',
      playback: live ? { time: formatBusinessClock(elapsed/duration), paused:frozen, speed, seconds:elapsed, duration,
        lastSale:visits?.findLast(v => v.winner !== null)?.served } : undefined,
      market: home ? undefined : market, config: run?.config,
      stands: home ? undefined : stands?.map(({name, cash, reputation}, i) =>
        ({ name, cash: Math.round(cash * 100) / 100, reputation, plan: plans?.[i], sold: visits && sold(i) })),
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

  return <main className="season" data-phase={phase} data-paused={live && frozen}>
    <Music suggestion={suggestion} open={musicOpen} show={setMusicOpen}/>
    {warning && <p className="notice" role="status">{warning}</p>}
    {home || !s || !run
      ? <Setup book={book} online={online} resume={() => setHome(false)} start={config => setSession(planMorning(createSeason(config)))}/>
      : <>
        <MarketDay session={s} service={service} elapsed={elapsed} title={frozen ? 'Paused' : 'Open for business'}
          openMenu={() => setHome(true)} description={variants[run.config.variant].name + ' · #' + run.config.seed}
          counter={<Counter session={s} open={open} update={draft => setSession({ ...s, draft })}/>}
          transport={<>
            <button onClick={() => setPaused(!paused)}>{paused ? 'Resume' : 'Pause'}</button>
            <div className="segments">{[1,2,4].map(n =>
              <button key={n} aria-pressed={n === speed} onClick={() => setSpeed(n)}>{n}×</button>)}</div>
            <button className="gold" onClick={() => setElapsed(duration)}>See receipt</button>
          </>}
          receipt={<Receipt session={s} records={book.records} advance={() =>
            run.history.length === run.config.days ? setHome(true) : setSession(planMorning(run))}/>}/>
      </>}
    {!offline && !live && <a className="back" href="?">Back to classic &amp; multiplayer</a>}
  </main>
}
