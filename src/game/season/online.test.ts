import { describe, expect, it } from 'vitest'
import { accounts, morning, reputationTrail } from './insights'
import { quote } from './market'
import { readMove, sealSeason, seatSession } from './online'
import type { RoomView } from './online'
import { createSeason, offersFor, openDay, prepareOrder, today } from './season'
import type { Move, Season } from './season'
import { promenade } from './street'
import type { Plan } from './types'

const seed = 987654
const blank = { lemons: 0, sugar: 0, ice: 0 }
const base: Plan = { edition: 3, recipe: { lemons: 2.3, sugar: 2.1, ice: 2 }, flavor: 'classic', price: 1.9, cups: 6 }
const recipes = [{ lemons: 2.3, sugar: 2.1, ice: 2 }, { lemons: 1.7, sugar: 2.9, ice: 1 }, { lemons: 3.1, sugar: 1.3, ice: 3 }]

// Three people. Seat 1 owns a tasting kit from day two and scouts seat 0 on
// day three. Seat 2 scouts seat 1 on day two.
function game(days: number) {
  let run = createSeason({ seed, days: 7, variant: 'draft', rivals: [] },
    [{ name: 'Jo', seller: 'Bea' }, { name: 'Sam', seller: 'Pip' }, { name: 'Ada', seller: 'Lou' }])
  for (let day = 1; day <= days; day++) {
    run = openDay(run, recipes.map((recipe, seat): Move => ({ pick: offersFor(run, run.stands[seat])[seat] ?? null, plan: {
      ...base, recipe, price: 1.9 + seat * 0.1, flavor: (['classic', 'mint', 'strawberry'] as const)[seat], cups: 4 + seat,
      ...(seat === 0 && day === 1 ? { extra: { lemons: 3, sugar: 0, ice: 0 } } : {}),
      ...(seat === 1 && day === 2 ? { equipment: 'tasting' as const } : {}),
      ...(seat === 1 && day === 3 ? { scout: 0 } : {}), ...(seat === 2 && day === 2 ? { scout: 1 } : {}),
    } })))
  }
  return run
}
const view = (run: Season, patch: Partial<RoomView> = {}): RoomView => ({
  version: 1, code: 'ABCDEF', phase: 'planning', days: 7, variant: 'draft', people: [], run, ...patch,
})

describe('one person’s view of a room', () => {
  it('puts the viewer first and points every seat at the same person', () => {
    const run = game(4)
    const mine = sealSeason(run, 1, false)
    const names = ['Sam', 'Jo', 'Ada']
    expect(mine.stands.map(s => s.name)).toEqual(['You', 'Jo', 'Ada'])
    expect(mine.stands.map(s => s.seller)).toEqual(['Pip', 'Bea', 'Lou'])
    const [real, seen] = [run.history[3], mine.history[3]]
    expect(seen.visits.map(v => v.winner === null ? null : names[v.winner]))
      .toEqual(real.visits.map(v => v.winner === null ? null : run.stands[v.winner].name))
    expect(seen.visits.map(v => v.outOfStock.map(i => names[i])))
      .toEqual(real.visits.map(v => v.outOfStock.map(i => run.stands[i].name)))
    expect(seen.results.map(r => r.sold)).toEqual([1, 0, 2].map(i => real.results[i].sold))
    expect(mine.history[2].results[0].plan.scout).toBe(1)
    expect(run.history[2].results[1].plan.scout).toBe(0)
    expect(run.stands.map(s => s.name)).toEqual(['Jo', 'Sam', 'Ada'])
  })

  it('keeps the market number, rival mixes, supplies and unmeasured tastes in the room', () => {
    const run = game(4)
    for (const open of [true, false]) {
      const mine = sealSeason(run, 0, open)
      expect(JSON.stringify(mine)).not.toContain(String(seed))
      for (const day of mine.history) {
        for (const r of day.results.slice(1)) {
          expect(r.plan.recipe).toEqual(blank)
          expect([r.plan.extra, r.plan.scout, r.plan.chill, r.quote.spend, r.quote.unitCost, r.overnight]).toEqual([undefined, undefined, undefined, 0, 0, undefined])
          expect(r.stand.inventory).toEqual(blank)
        }
        expect(day.starting.slice(1).every(s => s.inventory.sugar === 0)).toBe(true)
        expect(day.visits.every(v => v.budget === 0 && v.taste.sugar === 0)).toBe(true)
      }
    }
    const measured = sealSeason(run, 1, true)
    expect(measured.history.map(d => d.visits.length > 0)).toEqual([false, true, true, true])
    expect(measured.history[1].visits.map(v => v.taste)).toEqual(run.history[1].visits.map(v => v.taste))
    expect(measured.sealed!.panel).toHaveLength(8)
    expect(sealSeason(run, 0, true).sealed!.panel).toEqual([])
  })

  it('opens only the order that was scouted, and keeps it open afterwards', () => {
    const run = game(4)
    const mixes = (viewer: number, scout?: number) => sealSeason(run, viewer, true, scout).history.map(d => d.results.slice(1).map(r => r.plan.recipe))
    // Sam paid on day three to see Jo's day two.
    expect(mixes(1)).toEqual([[blank, blank], [recipes[0], blank], [blank, blank], [blank, blank]])
    expect(mixes(2)[0]).toEqual([blank, recipes[1]])
    expect(mixes(0, 2)[3]).toEqual([blank, recipes[2]])
    const seen = sealSeason(run, 0, true, 2)
    expect(morning(seen, { ...base, scout: 2 }, null).intel)
      .toBe('Yesterday Ada stocked strawberry · 6 cups at $2.10. Mix 3.1 / 1.3 / 3 (lemons / sugar / ice).')
  })

  it('reveals the whole market after the last day', () => {
    const run = game(7)
    const mine = sealSeason(run, 2, false)
    expect(mine.config.seed).toBe(seed)
    expect(mine.history[6].results.map(r => r.plan.recipe)).toEqual([recipes[2], recipes[0], recipes[1]])
    expect(accounts(mine, 1)).toEqual(accounts(run, 0))
  })

  it('gives the counter, receipt and street the same numbers the room has', () => {
    const run = game(4)
    const [mine, closed] = [sealSeason(run, 1, true), sealSeason(run, 1, false)]
    expect(today(mine)).toEqual(today(run))
    expect(offersFor(mine, mine.stands[0])).toEqual(offersFor(run, run.stands[1]))
    const ready = (r: Season, seat: number) => prepareOrder(r, { ...base, equipment: 'cooler' }, null, seat)
    expect(quote(ready(mine, 0), today(mine), base)).toEqual(quote(ready(run, 1), today(run), base))
    expect(morning(mine, base, null).taste).toMatch(/^Morning sample \(8\)/)
    expect(accounts(mine)).toEqual(accounts(run, 1))
    expect(reputationTrail(closed.history[3])).toEqual(reputationTrail(run.history[3], 1))
    expect(closed.sealed!.notes.join()).toContain('You mixed 1.7 / 2.9 / 1')
    const sales = promenade(closed.history[3]).walks.filter(w => w.drink)
    expect(sales).toHaveLength(run.history[3].results.reduce((n, r) => n + r.sold, 0))
  })
})

describe('orders from a device', () => {
  it('copies known fields and refuses anything that is not the right type', () => {
    const plan = { ...base, second: { flavor: 'mint', cups: 2, junk: 1 }, extra: { ...blank, junk: 'x' }, scout: 2, junk: 'x' }
    expect(readMove({ plan, pick: null, junk: 1 })).toEqual({ pick: null, plan: { ...base, second: { flavor: 'mint', cups: 2 }, extra: blank } })
    for (const bad of [null, [], 'x', {}, { plan: base }, { plan: base, pick: 'gold' }, { plan: { ...base, cups: '6' }, pick: null },
      { plan: { ...base, price: NaN }, pick: null }, { plan: { ...base, recipe: undefined }, pick: null },
      { plan: { ...base, recipe: { lemons: '2', sugar: 2, ice: 2 } }, pick: null }, { plan: { ...base, equipment: 'press' }, pick: null },
      { plan: { ...base, second: [] }, pick: null }]) {
      expect(() => readMove(bad)).toThrow(/could not be read/)
    }
  })
})

describe('returning to the counter', () => {
  const mine = () => sealSeason(game(2), 0, true)

  it('restores today’s edits and ignores yesterday’s', () => {
    const draft = { plan: { ...base, cups: 3 }, pick: null }
    expect(seatSession(view(mine()), { day: 3, draft }).draft).toEqual(draft)
    expect(seatSession(view(mine()), { day: 2, draft }).draft).toEqual(seatSession(view(mine())).draft)
    expect(seatSession(view(mine())).draft.pick).toBeUndefined()
  })

  it('prefers the locked order, carries the scouting fee and survives unusable edits', () => {
    const order: Move = { plan: { ...base, cups: 2 }, pick: null }
    expect(seatSession(view(mine(), { order }), { day: 3, draft: { plan: { ...base, cups: 4 } } }).draft.plan.cups).toBe(2)
    expect(seatSession(view(mine(), { scout: 1 }), { day: 3, draft: { plan: base } }).draft.plan.scout).toBe(1)
    expect(seatSession(view(mine()), { day: 3, draft: { plan: { ...base, scout: 1 } } }).draft.plan.scout).toBeUndefined()
    const over = seatSession(view(mine()), { day: 3, draft: { plan: { ...base, cups: 80 } } })
    expect(over.draft.plan.cups).toBe(80)
    for (const plan of [{ ...base, cups: -1 }, { ...base, chill: true }, { ...base, recipe: undefined }, null]) {
      const fixed = seatSession(view(mine()), { day: 3, draft: { plan: plan as Plan } })
      expect(quote(prepareOrder(fixed.run, fixed.draft.plan, null), today(fixed.run), fixed.draft.plan).affordable).toBe(true)
    }
  })

  it('shows the resolved order as a receipt', () => {
    const session = seatSession(view(sealSeason(game(2), 1, false), { phase: 'receipt' }), { day: 3, draft: { plan: base } })
    expect(session.receipt).toBe(true)
    expect(session.draft.plan.recipe).toEqual(recipes[1])
  })
})
