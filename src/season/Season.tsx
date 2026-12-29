import { useEffect, useMemo, useState } from 'react'
import { formatBusinessClock } from '../game/daylight'
import { reputationTrail } from '../game/season/insights'
import { promenade } from '../game/season/street'
import { soundtrack } from '../game/season/soundtrack'
import { commitMorning, pack, planMorning, storageKey, unpack } from '../game/season/book'
import type { Book, Session } from '../game/season/book'
import { createSeason, offersFor, today, variants } from '../game/season/season'
import type { RoomPhase } from '../game/types'
import { change, fruit, money } from './ui'
import { Setup } from './Setup'
import { Music } from './Music'
import { Counter } from './Counter'
import { Park } from './Park'
import { Ledger, Receipt } from './Receipt'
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

// Purchases and every sale are committed once, before playback. Reloading
// during service restores the receipt, without repeating a transaction.
export default function Season({ offline = false }: {offline?: boolean}) {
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
  const last = run?.history.at(-1)
  const street = useMemo(() => last && promenade(last),[last])
  const reputations = useMemo(() => last && last.results.map((_,i) => reputationTrail(last,i)),[last])
  const duration = street?.duration ?? 0
  const phase: RoomPhase = home || !s ? 'lobby' : !s.receipt ? 'planning' :
    elapsed < duration ? 'simulating' : 'results'
  const live = phase === 'simulating'
  const market = run && (s.receipt ? last!.market : today(run))
  const suggestion = useMemo(() => {
    const days = run?.history.map(d => d.market) ?? []
    if (run && !s?.receipt) days.push(today(run))
    return soundtrack(days)
  }, [run,s?.receipt])
  const count = street?.walks.filter(w => w.handoff <= elapsed).length ?? 0
  const rated = street?.walks.filter(w => w.handoff+0.65 <= elapsed).length ?? 0
  const visits = last && s?.receipt ? last.visits.slice(0, count) : undefined
  const plans = s && (s.receipt ? last!.results.map(r => r.plan) : [s.draft.plan])
  const sold = (i: number) => visits?.filter(v => v.winner === i).length ?? 0
  const stands = run && (live ? last!.starting.map((stand, i) => {
    const result = last!.results[i]
    return { ...stand, cash: result.stand.cash - result.plan.price * (result.sold - sold(i)),
      reputation: reputations?.[i][rated-1] ?? stand.reputation }
  }) : run.stands)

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
    {home || !s || !run || !market || !stands || !plans
      ? <Setup book={book} resume={() => setHome(false)} start={config => setSession(planMorning(createSeason(config)))}/>
      : <>
        <Park market={market} days={run.config.days} stands={stands} plans={plans}
          openMenu={() => setHome(true)} description={variants[run.config.variant].name + ' · #' + run.config.seed}
          visits={visits} ended={phase === 'results'} now={elapsed} street={live ? street : undefined}/>
        {!s.receipt ? <Counter session={s} open={open} update={draft => setSession({ ...s, draft })}/> :
          live ? <>
            <div className="news"><b>{frozen ? 'Paused' : 'Open for business'}</b><span>Closing at 6 PM</span></div>
            <div className="ticket service">
              <progress value={elapsed} max={duration} aria-label="Day progress"/>
              {stands.map((stand, i) => <div key={stand.name} className="line">
                <b>{stand.name}</b>
                <span className="pour-count">{last!.results[i].quote.batches?.map(b =>
                  <span key={b.flavor} className={b.flavor}>{fruit[b.flavor]} · {b.cups - visits!.filter(v =>
                    v.winner === i && v.served === b.flavor).length} left</span>) ??
                    (plans[i].cups ? fruit[plans[i].flavor] + ' · ' + (plans[i].cups - sold(i)) + ' left' : 'Closed')}</span>
                <b>{money(stand.cash)}</b>
              </div>)}
            </div>
            <div className="rail">
              <div>Sales<b>{change(sold(0) * plans[0].price)}</b></div>
              <button onClick={() => setPaused(!paused)}>{paused ? 'Resume' : 'Pause'}</button>
              <div className="segments">{[1,2,4].map(n =>
                <button key={n} aria-pressed={n === speed} onClick={() => setSpeed(n)}>{n}×</button>)}</div>
              <button className="gold" onClick={() => setElapsed(duration)}>See receipt</button>
            </div>
          </> : <Receipt session={s} records={book.records} advance={() =>
            run.history.length === run.config.days ? setHome(true) : setSession(planMorning(run))}/>}
        {!live && !!last && <Ledger session={s}/>}
      </>}
    {!offline && !live && <a className="back" href="?">Back to classic &amp; multiplayer</a>}
  </main>
}
