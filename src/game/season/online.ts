import { emptyInventory } from '../engine'
import { planMorning } from './book'
import type { Draft, Session } from './book'
import { feedback } from './insights'
import { quote, splitBatch, tastePanel } from './market'
import { fitPlan, offersFor, prepareOrder, today, validPlan } from './season'
import type { Config, Day, Move, Season } from './season'
import { flavors, perks } from './types'
import type { DayResult, Plan, Seller, Stand, Visit } from './types'

// Raise this when an older app could no longer follow a room.
export const PROTOCOL = 1
export const codeLetters = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
export const codeLength = 6

export type Phase = 'lobby' | 'planning' | 'receipt' | 'finished'
export interface RoomSeat {
  seat: number
  name: string
  seller: Seller
  host: boolean
  here: boolean
  locked: boolean
  ready: boolean
}
// The whole room as one person may see it. People are listed viewer first,
// in the same order as the stands in the season.
export interface RoomView {
  version: number
  code: string
  phase: Phase
  days: Config['days']
  variant: Config['variant']
  people: RoomSeat[]
  run?: Season
  order?: Move
  scout?: number
  elapsed?: number
}
export type Door = Pick<RoomView, 'code' | 'phase' | 'days' | 'variant' | 'people'>

interface Hello { protocol: number }
export type ClientMessage =
  | Hello & { type: 'look'; code: string }
  | Hello & { type: 'create'; name: string; seller: Seller; days: Config['days']; variant: Config['variant'] }
  | Hello & { type: 'join'; code: string; name: string; seller: Seller }
  | Hello & { type: 'join'; code: string; seat: number }
  | Hello & { type: 'resume'; code: string; key: string }
  | { type: 'start' } | { type: 'leave' } | { type: 'ping' }
  | { type: 'lock'; day: number; move: Move }
  | { type: 'unlock' | 'ready'; day: number }
  | { type: 'scout'; day: number; seat: number }

// 'moved' is a seat now played from another device. 'replaced' is the same
// device opening the room twice. A client stops reconnecting after either.
export type ErrorCode = 'update' | 'gone' | 'moved' | 'replaced' | 'limit' | 'invalid'
export type ServerMessage =
  | { type: 'door'; door: Door }
  | { type: 'seated'; code: string; key: string }
  | { type: 'room'; room: RoomView }
  | { type: 'error'; code: ErrorCode; message: string }
  | { type: 'pong' }

const blank = emptyInventory
const hiddenStand = (stand: Stand): Stand => ({ ...stand, inventory: blank() })

function hiddenResult(result: DayResult, scouted: boolean): DayResult {
  const { plan, quote: bill } = result
  const { edition, flavor, cups, price, second, equipment } = plan
  return {
    plan: { edition, flavor, cups, price, recipe: scouted ? plan.recipe : blank(),
      ...(second ? { second } : {}), ...(equipment ? { equipment } : {}) },
    quote: { purchases: blank(), spend: 0, available: bill.available, unitCost: 0, flavorCost: 0, affordable: true, active: [],
      ...(bill.batches ? { batches: bill.batches.map(b => ({ flavor: b.flavor, cups: b.cups, unitCost: 0, flavorCost: 0, fatigue: 0, active: [] })) } : {}) },
    sold: result.sold, revenue: result.revenue, sales: result.sales,
    satisfaction: 0, returning: 0, soldOut: 0, tooPricey: 0, lostToRival: 0, effects: {},
    stand: hiddenStand(result.stand),
  }
}

// Turn the room's season into one person's. Their stand comes first and is
// called You, so every screen built for a solo run can show it. This is for
// display. The room always resolves days from its own copy.
export function sealSeason(run: Season, viewer: number, open: boolean, scout?: number): Season {
  const order = [viewer, ...run.stands.keys()].filter((seat, i) => i === 0 || seat !== viewer)
  const seen = new Map(order.map((seat, i) => [seat, i]))
  const finished = run.history.length === run.config.days
  const arrange = <T>(list: T[]) => order.map(seat => list[seat])
  const you = (stand: Stand, i: number): Stand => i ? stand : { ...stand, name: 'You' }

  const history = run.history.map((day, index): Day => {
    const latest = index === run.history.length - 1
    // Yesterday's order opens up on the morning somebody pays to see it.
    const seenLater = latest ? scout : run.history[index + 1].results[viewer].plan.scout
    const measured = !!day.results[viewer].stand.tasting
    const visit = (v: Visit): Visit => ({
      ...v, budget: finished ? v.budget : 0, taste: finished || measured ? v.taste : blank(),
      winner: v.winner === null ? null : seen.get(v.winner)!, outOfStock: v.outOfStock.map(seat => seen.get(seat)!),
    })
    // Only the latest day is ever replayed. Earlier crowds matter for their
    // tastes alone, which keeps a month long room small enough to resend.
    const slim = (stand: Stand): Stand => latest ? stand : { ...stand, regulars: {} }
    return {
      market: day.market,
      starting: arrange(day.starting).map((s, i) => slim(you(i && !finished ? hiddenStand(s) : s, i))),
      offers: arrange(day.offers).map((hand, i) => i && !finished ? [] : hand),
      picks: arrange(day.picks),
      visits: latest || measured ? day.visits.map(visit) : [],
      results: order.map((seat, i) => {
        const result = day.results[seat]
        const shown = i && !finished ? hiddenResult(result, seenLater === seat) : { ...result, plan: aimed(result.plan) }
        return { ...shown, stand: slim(you(shown.stand, i)) }
      }),
    }
  })
  function aimed(plan: Plan): Plan {
    return plan.scout === undefined ? plan : { ...plan, scout: seen.get(plan.scout)! }
  }

  const { seed, days } = run.config
  const last = history.at(-1)
  const market = open ? today(run) : last!.market
  return {
    config: { ...run.config, seed: finished ? seed : 0, days },
    history,
    stands: arrange(run.stands).map((s, i) => you(i && !finished ? hiddenStand(s) : s, i)),
    sealed: {
      market,
      offers: open ? offersFor(run, run.stands[viewer]) : last!.offers[0],
      panel: open && run.stands[viewer].tasting ? tastePanel(seed, market, run.stands.length) : [],
      notes: open ? [] : feedback(run, run.history.at(-1)!, viewer),
    },
  }
}

// Copy only known fields of the right type. The rules decide whether the
// numbers make sense. This decides whether they are numbers.
export function readMove(input: unknown): Move {
  const fail = () => Error('That order could not be read.')
  const object = (value: unknown) => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) throw fail()
    return value as Record<string, unknown>
  }
  const number = (value: unknown) => {
    if (typeof value !== 'number' || !Number.isFinite(value)) throw fail()
    return value
  }
  const supplies = (value: unknown) => {
    const { lemons, sugar, ice } = object(value)
    return { lemons: number(lemons), sugar: number(sugar), ice: number(ice) }
  }
  const choice = <T extends string>(value: unknown, options: readonly T[]) => {
    const match = options.find(o => o === value)
    if (match === undefined) throw fail()
    return match
  }
  const { plan: raw, pick } = object(input)
  const p = object(raw)
  const plan: Plan = {
    edition: 3, flavor: choice(p.flavor, flavors), recipe: supplies(p.recipe), price: number(p.price), cups: number(p.cups),
  }
  if (p.extra != null) plan.extra = supplies(p.extra)
  if (p.equipment != null) plan.equipment = choice(p.equipment, ['cooler', 'pitcher', 'tasting'] as const)
  if (p.chill === true) plan.chill = true
  if (p.second != null) {
    const { flavor, cups } = object(p.second)
    plan.second = { flavor: choice(flavor, flavors), cups: number(cups) }
  }
  return { plan, pick: pick === null ? null : choice(pick, perks) }
}

// Rebuild the counter from the room. Edits live on the device, tagged with
// their day, so yesterday's half finished order never turns up this morning.
export function seatSession(view: RoomView, saved?: { day: number; draft: Draft } | null): Session {
  const run = view.run!
  const last = run.history.at(-1)
  if (view.phase !== 'planning') {
    return { run, draft: { plan: last!.results[0].plan, pick: last!.picks[0] }, receipt: true }
  }
  const fresh = planMorning(run)
  const mine = view.order ? { plan: view.order.plan, pick: view.order.pick } :
    saved?.day === run.history.length + 1 ? saved.draft : fresh.draft
  const draft: Draft = { ...mine, plan: { ...mine.plan, scout: view.scout } }
  if (view.scout === undefined) delete draft.plan.scout
  try {
    if (draft.pick && !offersFor(run, run.stands[0]).includes(draft.pick)) throw Error('Stale pick.')
    if (draft.plan.edition !== 3 || !validPlan(draft.plan)) throw Error('Stale order.')
    // An order over budget is still a draft the player can fix. One the
    // counter cannot even price is replaced.
    prepareOrder(run, draft.plan, draft.pick ?? null)
    return { ...fresh, draft }
  } catch {
    const plan = { ...fresh.draft.plan, ...(view.scout === undefined ? {} : { scout: view.scout }) }
    const ready = prepareOrder(run, plan, null)
    return { ...fresh, draft: { plan: quote(ready, today(run), plan).affordable ? plan : fitPlan(ready, today(run), splitBatch(plan, plan.cups)) } }
  }
}

const list = (names: string[]) => names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names.at(-1)

// What the viewer is waiting for, or nothing if the next step is theirs.
export function waitingOn(view: RoomView): string {
  const others = view.people.slice(1)
  const away = others.filter(p => !p.here).map(p => p.name)
  const done = (p: RoomSeat) => view.phase === 'planning' ? p.locked : p.ready
  const busy = others.filter(p => p.here && !done(p)).map(p => p.name)
  const verb = (names: string[]) => names.length > 1 ? ' are ' : ' is '
  const notes = []
  if (busy.length) notes.push(list(busy) + verb(busy) + (view.phase === 'planning' ? 'still planning.' : 'still looking at the receipt.'))
  if (away.length) notes.push(list(away) + verb(away) + 'away. The game waits for ' + (away.length > 1 ? 'everyone.' : 'them.'))
  return notes.join(' ')
}
