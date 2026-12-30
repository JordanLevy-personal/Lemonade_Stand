import { createSeason, offersFor, openMorning, playDay, starterPlan, prepareOrder, validPlan, variants } from './season'
import type { Config, Day, Move, Season } from './season'
import { dayName } from './events'
import { accounts } from './insights'
import { levered, onSale } from './market'
import { review } from './review'
import { nextArrival, promenade } from './street'
import { flexible, perks } from './types'
import type { Flavor, NoonCall, Perk, Plan } from './types'

export interface Draft {
  plan: Plan
  pick?: Perk | null
}
export interface Session {
  run: Season
  draft: Draft
  receipt: boolean
  // The day while the stand is open. The order is committed, and nothing is on
  // the books until closing. With people still `waiting` it stops at noon.
  open?: Day
  // Seconds into the street when somebody last changed or left it.
  clock?: number
}
export interface RecordSheet {
  config: Config
  cash: number
  rep: number
  margin: number | null
  sales: number
  satisfaction: number
  picks: Perk[]
}
export interface Book {
  session: Session | null
  records: RecordSheet[]
}
export const storageKey = 'lemonade.market-week.v1'

export function planMorning(run: Season): Session {
  return { run, draft: { plan: starterPlan(run) }, receipt: false }
}

export function recordRun(run: Season): RecordSheet {
  const [me, ...others] = run.stands
  const sales = run.history.reduce((n, day) => n + day.results[0].sold, 0)
  const weighted = run.history.reduce((n, day) => n + day.results[0].satisfaction * day.results[0].sold, 0)
  return {
    config: run.config, cash: me.cash, rep: me.reputation, picks: me.perks, sales,
    margin: others.length ? Math.round((me.cash - Math.max(...others.map(s => s.cash))) * 100) / 100 : null,
    satisfaction: sales ? weighted / sales : 0,
  }
}

export function commitMorning(book: Book): Book {
  const session = book.session
  if (!session || session.receipt || session.open) return book
  const { run, draft } = session
  if (offersFor(run, run.stands[0]).length && draft.pick === undefined) {
    throw new Error('Choose a perk or pass before opening.')
  }
  const move = { plan: draft.plan, pick: draft.pick ?? null }
  if (levered(draft.plan) && draft.plan.cups) return { ...book, session: { ...session, open: openMorning(run, move), clock: 0 } }
  return settle(book, session, move)
}

// The day as it would end if nothing else changed.
const afternoon = (run: Season, plan: Plan, pick: Draft['pick']) => playDay(run, { plan, pick: pick ?? null }).history.at(-1)!

// Edition 4 made its one decision here, so its day closes at once. Since then
// the afternoon stays open for new prices.
export function callNoon(book: Book, noon: NoonCall): Book {
  const { session } = book
  if (session?.open?.waiting === undefined) throw new Error('There is no noon call to make.')
  const { run, draft } = session
  const plan = { ...draft.plan, noon }
  if (plan.edition === 4) return settle(book, session, { plan, pick: draft.pick ?? null })
  return { ...book, session: { ...session, draft: { ...draft, plan }, open: afternoon(run, plan, draft.pick), clock: promenade(session.open).duration } }
}

export interface NoonAnswer { price: number; more?: { flavor: Flavor; cups: number } }

// What the noon panel sends. Edition 4 takes a new price or extra cups, and
// since then it can be both.
export function answerNoon(book: Book, { price, more }: NoonAnswer): Book {
  const { session } = book
  const open = session?.open
  if (open?.waiting === undefined) throw new Error('There is no noon call to make.')
  const changed = price !== postedNow(open)
  const call: NoonCall = more ? { kind: 'more', ...more } : { kind: 'hold' }
  if (session!.draft.plan.edition === 4) {
    if (changed && more) throw new Error('Choose a new price or extra cups.')
    return callNoon(book, changed ? { kind: 'price', price } : call)
  }
  return callNoon(changed ? reprice(book, price, promenade(open).duration) : book, call)
}

// Post a new price `clock` seconds into the street. Changing your mind before
// anybody new turns up replaces the last one.
export function reprice(book: Book, price: number, clock: number): Book {
  const { session } = book
  if (!session?.open || !flexible(session.draft.plan.edition)) throw new Error('The stand is not open for a new price.')
  const { run, draft, open } = session
  const at = nextArrival(promenade(open), clock)
  if (at >= open.visits.length && open.waiting === undefined) throw new Error('Nobody else is coming today.')
  const earlier = (draft.plan.prices ?? []).filter(p => p.at < at)
  const same = (earlier.at(-1)?.price ?? draft.plan.price) === price
  const plan = { ...draft.plan, prices: same ? earlier : [...earlier, { at, price, time: Math.round(clock * 1000) / 1000 }] }
  if (!validPlan(plan)) throw new Error('Check the price.')
  const next = open.waiting === undefined ? afternoon(run, plan, draft.pick) : openMorning(run, { plan, pick: draft.pick ?? null })
  return { ...book, session: { ...session, draft: { ...draft, plan }, open: next, clock } }
}

export function closeDay(book: Book): Book {
  const { session } = book
  if (!session?.open || session.open.waiting !== undefined) throw new Error('The stand is not ready to close.')
  return settle(book, session, { plan: session.draft.plan, pick: session.draft.pick ?? null })
}

// The price on your cart now.
export const postedNow = (open: Day) => onSale(open.results[0]).price

// Whether somebody left while the street was waiting on a surprise. They get
// the same question when they come back.
export function unanswered({ open, clock }: Session) {
  const stop = open && promenade(open).turn?.stop
  return stop !== undefined && clock !== undefined && Math.abs(clock - stop) < 0.001
}

function settle(book: Book, { run }: Session, move: Move): Book {
  const after = playDay(run, move)
  return {
    session: { run: after, draft: move, receipt: true },
    records: after.history.length === run.config.days ? [...book.records, recordRun(after)] : book.records,
  }
}

// Store only decisions. Replay regenerates market data without duplicating
// the customer roster in localStorage or adding anything to room telemetry.
export function pack(book: Book): string {
  const s = book.session
  return JSON.stringify({
    records: book.records,
    active: s && {
      config: s.run.config, moves: s.run.history.map(day => ({ plan: day.results[0].plan, pick: day.picks[0] })),
      draft: s.draft, receipt: s.receipt,
      ...(s.open ? { open: s.open.waiting === undefined ? 'afternoon' : 'morning', clock: s.clock } : {}),
    },
  })
}

export function unpack(json: string): Book {
  const { records, active } = JSON.parse(json) as {
    records: RecordSheet[]
    // Edition 4 saved a morning that was waiting for its call as `noon`.
    active: null | { config: Config; moves: Move[]; draft: Draft; receipt: boolean; noon?: true; open?: 'morning' | 'afternoon'; clock?: number }
  }
  if (!Array.isArray(records)) throw new Error('Invalid scorebook.')
  for (const row of records) {
    createSeason(row.config)
    if (![row.cash, row.rep, row.sales, row.satisfaction].every(Number.isFinite) ||
      !(row.margin === null || Number.isFinite(row.margin)) || !Array.isArray(row.picks) ||
      !row.picks.every(id => perks.includes(id))) throw new Error('Invalid result.')
  }
  if (!active) return { session: null, records }
  const { moves, config, draft, receipt, clock } = active
  const stage = active.open ?? (active.noon ? 'morning' : undefined)
  const run = moves.reduce(playDay, createSeason(config))
  if (typeof receipt !== 'boolean' || (receipt && !moves.length) ||
    (!receipt && moves.length >= config.days) || !validPlan(draft.plan) ||
    (!receipt && draft.pick != null &&
      (!offersFor(run, run.stands[0]).includes(draft.pick) || run.stands[0].cash < variants[config.variant].price))) {
    throw new Error('Invalid saved morning.')
  }
  if (!receipt) prepareOrder(run, draft.plan, draft.pick ?? null)
  if (stage) {
    if (receipt || !draft.plan.cups || (stage === 'afternoon' && !flexible(draft.plan.edition))) throw new Error('Invalid saved morning.')
    const open = stage === 'morning' ? openMorning(run, { plan: draft.plan, pick: draft.pick ?? null }) : afternoon(run, draft.plan, draft.pick)
    return { records, session: { run, draft, receipt, open, ...(Number.isFinite(clock) ? { clock } : {}) } }
  }
  return { records, session: { run, draft, receipt } }
}

export function exportSheet(session: Session) {
  const balances = session.run.stands.map((_,i) => accounts(session.run,i))
  return {
    version: 1,
    ...session.run.config,
    ...(session.run.history.length === session.run.config.days ? { review: review(session.run) } : {}),
    daysPlayed: session.run.history.map(day => ({
      market: { ...day.market, headline: dayName(day.market) },
      ...(day.announcement ? { announcement: day.announcement } : {}),
      ...(day.turn ? { turn: day.turn } : {}),
      stands: day.results.map((r, i) => ({
        balance: balances[i][day.market.day-1],
        starting: day.starting[i], offers: day.offers[i], pick: day.picks[i],
        ...r,
      })),
      visitors: day.visits,
    })),
  }
}
