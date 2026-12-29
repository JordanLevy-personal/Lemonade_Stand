import { describe, expect, it } from 'vitest'
import { commitMorning, exportSheet, pack, planMorning, unpack } from './book'
import type { Book } from './book'
import { applyPick, createSeason, drawDays, offersFor, playDay, sameMarket, standings, today } from './season'
import type { Config } from './season'
import { quote } from './market'
import type { Plan } from './types'

const setup: Config = { days: 7, seed: 2, rivals: ['premium'], variant: 'draft' }
const plan: Plan = { recipe: { lemons: 2, sugar: 2, ice: 4 }, flavor: 'strawberry', price: 2.45, cups: 5 }

describe('Market Week', () => {
  it('uses matching calendars, rosters, tastes and budgets when upgrades and player decisions change', () => {
    let draft = createSeason(setup)
    let plain = createSeason({ ...setup, variant: 'classic' })
    let paid = createSeason({ ...setup, variant: 'invest' })
    expect(sameMarket(plain.config, draft.config)).toBe(true)
    expect(sameMarket({ ...setup, rivals: ['seasonal'] }, draft.config)).toBe(false)
    expect(today(createSeason({...setup, seed: 3}))).not.toEqual(today(plain))
    const offers = []
    for (let day = 1; day <= 7; day++) {
      const hand = offersFor(draft, draft.stands[0])
      expect(hand).toEqual(offersFor(paid, paid.stands[0]))
      expect(hand.length).toBe([1,4].includes(day) ? 3 : 0)
      expect(offersFor(plain, plain.stands[0])).toEqual([])
      offers.push(...hand)
      draft = playDay(draft, { plan, pick: hand[0] ?? null })
      paid = playDay(paid, { plan: { ...plan, cups: 0 }, pick: hand[0] ?? null })
      plain = playDay(plain, { plan: { ...plan, price: 99, cups: 0 }, pick: null })
      for (const run of [paid, plain]) {
        const match = run.history.at(-1)!
        const actual = draft.history.at(-1)!
        expect(match.market).toEqual(actual.market)
        expect(match.visits.map(({ id, preferred, budget, taste }) => ({ id, preferred, budget, taste })))
          .toEqual(actual.visits.map(({ id, preferred, budget, taste }) => ({ id, preferred, budget, taste })))
      }
    }
    expect(new Set(offers).size).toBe(6)
    expect(paid.stands[0].cash).toBe(16)
    expect(plain.stands[0].cash).toBe(20)
    expect(() => playDay(plain, { plan, pick: null })).toThrow(/complete/)
  })

  it('rejects unavailable picks, overdrafts, duplicate rivals and invalid orders', () => {
    const run = createSeason(setup)
    const me = run.stands[0]
    const after = applyPick(me, 'freezer', 2)
    expect(after.cash).toBe(18)
    expect(me.cash).toBe(20)
    expect(() => applyPick(after, 'freezer', 0)).toThrow()
    expect(() => applyPick(me, 'loyalty', 21)).toThrow()
    expect(() => createSeason({...setup, rivals: ['premium', 'premium']})).toThrow()
    expect(() => createSeason({...setup, seed: 0})).toThrow()
    expect(() => playDay(run, { plan, pick: 'loyalty' })).toThrow(/offered/)
    for (const patch of [{ cups: 300 }, { cups: -2 }, { price: 0.123 }, { price: NaN },
      { recipe: { lemons: 0.1, sugar: 1, ice: 2.2 } }]) {
      expect(() => playDay(run, { plan: { ...plan, ...patch }, pick: null })).toThrow()
    }
    const pending = planMorning(run)
    expect(() => commitMorning({session: pending, records: []})).toThrow(/pass/)
  })

  it.each([7, 14, 30] as const)('replays %i days from decisions, preserving the last receipt and a single final score', days => {
    const config: Config = { ...setup, days, variant: 'invest', rivals: ['bargain', 'premium', 'seasonal'] }
    let book: Book = { session: planMorning(createSeason(config)), records: [] }
    for (let day = 1; day <= days; day++) {
      const run = book.session!.run
      const hand = offersFor(run, run.stands[0])
      expect(hand.length).toBe(drawDays(days).includes(day) ? 3 : 0)
      const pick = hand.length && run.stands[0].cash >= 2 ? hand[0] : null
      const ready = applyPick(run.stands[0], pick, 2)
      const batch = quote(ready, today(run), plan).affordable ? plan : { ...plan, cups: 0 }
      book.session = { ...planMorning(run), draft: { pick, plan: batch } }
      book = commitMorning(book)
      expect(commitMorning(book)).toBe(book)
      expect(book.records.length).toBe(day === days ? 1 : 0)
    }
    const saved = pack(book)
    expect(saved).not.toContain('neighbor-')
    const restored = unpack(saved)
    expect(restored).toEqual(book)
    const sheet = exportSheet(restored.session!)
    expect(sheet.daysPlayed.length).toBe(days)
    expect(sheet.daysPlayed[0].stands).toHaveLength(4)
    expect(sheet.daysPlayed[0].visitors).toHaveLength(100)
    expect(sheet.daysPlayed[0].stands[0].pick).toBe('freezer')
    expect(new Set(restored.records[0].picks).size).toBe(restored.records[0].picks.length)
  })

  it('restores a staged morning without charging and uses reputation for cash ties', () => {
    const run = createSeason({ ...setup, variant: 'invest' })
    const book = { session: { run, draft: { plan, pick: 'freezer' as const }, receipt: false }, records: [] }
    expect(unpack(pack(book))).toEqual(book)
    expect(() => unpack(pack(book).replace('freezer', 'loyalty'))).toThrow()
    expect(() => unpack('{"records": 0}')).toThrow()
    run.stands[1].reputation++
    expect(standings(run)[0]).toBe(run.stands[1])
  })
})
