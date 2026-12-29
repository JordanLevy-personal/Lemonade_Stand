import { useEffect, useState } from 'react'
import { defaultBalanceConfig } from '../game/balance'
import { commitMorning, pack, planMorning, storageKey, unpack } from '../game/season/book'
import type { Book, Session } from '../game/season/book'
import { createSeason, offersFor, today, variants } from '../game/season/season'
import type { RoomPhase } from '../game/types'
import { change, fruit, money } from './ui'
import { Setup } from './Setup'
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

const duration = defaultBalanceConfig.simulationDurationMs

// Purchases and every sale are committed once, before playback. Reloading
// during service restores the receipt, without repeating a transaction.
export default function Season({ offline = false }: {offline?: boolean}) {
  const [initial] = useState(load)
  const [book, setBook] = useState(initial.book)
  const [warning, setWarning] = useState(initial.warning)
  const [home, setHome] = useState(!book.session)
  const [elapsed, setElapsed] = useState(duration)
  const [speed, setSpeed] = useState(4)
  const s = book.session
  const run = s?.run
  const last = run?.history.at(-1)
  const phase: RoomPhase = home || !s ? 'lobby' : !s.receipt ? 'planning' :
    elapsed < duration ? 'simulating' : 'results'
  const live = phase === 'simulating'
  const market = run && (s.receipt ? last!.market : today(run))
  const visits = last && s?.receipt ? last.visits.slice(0, Math.floor(last.visits.length * elapsed / duration)) : undefined
  const plans = s && (s.receipt ? last!.results.map(r => r.plan) : [s.draft.plan])
  const sold = (i: number) => visits?.filter(v => v.winner === i).length ?? 0
  const stands = run && (live ? last!.starting.map((stand, i) => {
    const result = last!.results[i]
    return { ...stand, cash: result.stand.cash - result.plan.price * (result.sold - sold(i)) }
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
    setElapsed(0)
  }

  useEffect(() => {
    if (!live) return
    const interval = window.setInterval(() => setElapsed(t => Math.min(duration, t + speed * 50)), 50)
    return () => window.clearInterval(interval)
  }, [live, speed])

  useEffect(() => {
    document.querySelector('.season')?.scrollIntoView?.({ block: 'start' })
  }, [phase])

  useEffect(() => {
    const app = window as Window & { render_game_to_text?: () => string; advanceTime?: (ms: number) => void }
    app.advanceTime = ms => {
      if (live && ms > 0) setElapsed(t => Math.min(duration, t + ms * speed))
    }
    app.render_game_to_text = () => JSON.stringify({
      phase, coordinates: 'Carts left to right in stand order. Counter below the park.',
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

  return <main className="season" data-phase={phase}>
    {warning && <p className="notice" role="status">{warning}</p>}
    {home || !s || !run || !market || !stands || !plans
      ? <Setup book={book} resume={() => setHome(false)} start={config => setSession(planMorning(createSeason(config)))}/>
      : <>
        <header>
          <button onClick={() => { setHome(true); setElapsed(duration) }}>‹ Market Week</button>
          <span>{variants[run.config.variant].name} · #{run.config.seed}</span>
        </header>
        <Park market={market} days={run.config.days} stands={stands} plans={plans}
          visits={visits} ended={phase === 'results'}/>
        {!s.receipt ? <Counter session={s} open={open} update={draft => setSession({ ...s, draft })}/> :
          live ? <>
            <div className="news"><b>Open for business</b>{visits?.length} of {market.visitors} visitors</div>
            <div className="ticket service">
              <progress value={elapsed} max={duration} aria-label="Day progress"/>
              {stands.map((stand, i) => <div key={stand.name} className="line">
                <b>{stand.name} · {fruit[plans[i].flavor]}</b>
                <span>{plans[i].cups - sold(i)} left</span>
                <b>{money(stand.cash)}</b>
              </div>)}
            </div>
            <div className="rail">
              <div>Sales<b>{change(sold(0) * plans[0].price)}</b></div>
              <button onClick={() => setSpeed(speed === 1 ? 4 : 1)}>{speed}× speed</button>
              <button className="gold" onClick={() => setElapsed(duration)}>See receipt</button>
            </div>
          </> : <Receipt session={s} records={book.records} advance={() =>
            run.history.length === run.config.days ? setHome(true) : setSession(planMorning(run))}/>}
        {!live && !!last && <Ledger session={s}/>}
      </>}
    {!offline && <a className="back" href="?">Back to classic &amp; multiplayer</a>}
  </main>
}
