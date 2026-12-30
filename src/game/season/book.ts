import { createSeason, offersFor, openMorning, playDay, starterPlan, prepareOrder, validPlan, variants } from './season'
import type { Config, Day, Move, Season } from './season'
import { dayName } from './events'
import { accounts } from './insights'
import { levered, onSale } from './market'
import { review } from './review'
import { arrived, promenade, served } from './street'
import { arriving, flexible, perks } from './types'
import type { NoonCall, Perk, Plan, PriceChange } from './types'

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

// The one time of day you can make more. Edition 4 made its last decision
// here, so its day closes at once. Since then the afternoon stays open for new
// prices.
export function callNoon(book: Book, noon: NoonCall): Book {
  const { session } = book
  if (session?.open?.waiting === undefined) throw new Error('There is no noon call to make.')
  const { run, draft } = session
  const plan = { ...draft.plan, noon }
  if (plan.edition === 4) return settle(book, session, { plan, pick: draft.pick ?? null })
  return { ...book, session: { ...session, draft: { ...draft, plan }, open: afternoon(run, plan, draft.pick), clock: promenade(session.open).duration } }
}

// Put a new price on the cart `clock` seconds into the street. Everybody who
// hasn't been served by then pays it.
export function reprice(book: Book, price: number, clock: number): Book {
  const { session } = book
  if (!session?.open || !flexible(session.draft.plan.edition)) throw new Error('The stand is not open for a new price.')
  const { run, draft, open } = session
  // The street only moves on, whatever the caller's clock says.
  clock = Math.max(clock, session.clock ?? 0)
  const street = promenade(open)
  const at = served(street, clock), next = arrived(street, clock)
  if (at >= open.visits.length && open.waiting === undefined) throw new Error('Nobody else is coming today.')
  const underway = street.walks.slice(at, next).map(({ seat, direction }) => ({ seat, direction }))
  // The next person sets out a moment later, so a second tap finds the same street.
  const change: PriceChange = { at, price, time: (Math.floor(clock * 1000) + 1) / 1000, ...(underway.length ? { underway } : {}) }
  // Nobody has seen the last price if nobody was served or turned up since.
  const seen = (draft.plan.prices ?? []).filter(c => c.at < at || arriving(c) < next)
  const plan = { ...draft.plan, prices: [...seen, change] }
  if (!validPlan(plan)) throw new Error('Check the price.')
  const after = open.waiting === undefined ? afternoon(run, plan, draft.pick) : openMorning(run, { plan, pick: draft.pick ?? null })
  return { ...book, session: { ...session, draft: { ...draft, plan }, open: after, clock } }
}

export function closeDay(book: Book): Book {
  const { session } = book
  if (!session?.open || session.open.waiting !== undefined) throw new Error('The stand is not ready to close.')
  return settle(book, session, { plan: session.draft.plan, pick: session.draft.pick ?? null })
}

// The price on your cart now.
export const postedNow = (open: Day) => onSale(open.results[0]).price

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
