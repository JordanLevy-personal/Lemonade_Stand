import { createSeason, offersFor, playDay, starterPlan, prepareOrder, validPlan, variants } from './season'
import type { Config, Move, Season } from './season'
import { accounts } from './insights'
import { perks } from './types'
import type { Perk, Plan } from './types'

export interface Draft {
  plan: Plan
  pick?: Perk | null
}
export interface Session {
  run: Season
  draft: Draft
  receipt: boolean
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
  if (!session || session.receipt) return book
  const { run, draft } = session
  if (offersFor(run, run.stands[0]).length && draft.pick === undefined) {
    throw new Error('Choose a perk or pass before opening.')
  }
  const after = playDay(run, { plan: draft.plan, pick: draft.pick ?? null })
  return {
    session: { run: after, draft, receipt: true },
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
    },
  })
}

export function unpack(json: string): Book {
  const { records, active } = JSON.parse(json) as {
    records: RecordSheet[]
    active: null | { config: Config; moves: Move[]; draft: Draft; receipt: boolean }
  }
  if (!Array.isArray(records)) throw new Error('Invalid scorebook.')
  for (const row of records) {
    createSeason(row.config)
    if (![row.cash, row.rep, row.sales, row.satisfaction].every(Number.isFinite) ||
      !(row.margin === null || Number.isFinite(row.margin)) || !Array.isArray(row.picks) ||
      !row.picks.every(id => perks.includes(id))) throw new Error('Invalid result.')
  }
  if (!active) return { session: null, records }
  const { moves, config, draft, receipt } = active
  const run = moves.reduce(playDay, createSeason(config))
  if (typeof receipt !== 'boolean' || (receipt && !moves.length) ||
    (!receipt && moves.length >= config.days) || !validPlan(draft.plan) ||
    (!receipt && draft.pick != null &&
      (!offersFor(run, run.stands[0]).includes(draft.pick) || run.stands[0].cash < variants[config.variant].price))) {
    throw new Error('Invalid saved morning.')
  }
  if (!receipt) prepareOrder(run, draft.plan, draft.pick ?? null)
  return { records, session: { run, draft, receipt } }
}

export function exportSheet(session: Session) {
  const balances = session.run.stands.map((_,i) => accounts(session.run,i))
  return {
    version: 1,
    ...session.run.config,
    daysPlayed: session.run.history.map(day => ({
      market: day.market,
      ...(day.announcement ? { announcement: day.announcement } : {}),
      stands: day.results.map((r, i) => ({
        balance: balances[i][day.market.day-1],
        starting: day.starting[i], offers: day.offers[i], pick: day.picks[i],
        ...r,
      })),
      visitors: day.visits,
    })),
  }
}
