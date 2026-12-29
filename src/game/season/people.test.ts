import { describe, expect, it } from 'vitest'
import { feedback, morning } from './insights'
import { checkMove, createSeason, offersFor, openDay, playDay, today } from './season'
import type { Config, Person } from './season'
import type { Plan } from './types'

const config: Config = { seed: 2, days: 7, variant: 'draft', rivals: [] }
const jo: Person = { name: 'Jo', seller: 'Bea' }
const sam: Person = { name: 'Sam', seller: 'Pip' }
const plan: Plan = { edition: 3, recipe: { lemons: 2, sugar: 2, ice: 3 }, flavor: 'classic', price: 2, cups: 5 }

describe('stands run by people', () => {
  it('resolves a week from an order per person, keeping their own picks, purchases and cash', () => {
    let run = createSeason(config, [jo, sam])
    expect(run.stands.map(s => [s.name, s.seller])).toEqual([['Jo', 'Bea'], ['Sam', 'Pip']])
    for (let day = 1; day <= 7; day++) {
      const [a, b] = run.stands.map(s => offersFor(run, s))
      run = openDay(run, [
        { plan: { ...plan, ...(day === 1 ? { equipment: 'pitcher' as const } : {}) }, pick: a[0] ?? null },
        { plan: { ...plan, flavor: 'mint', price: 2.2, ...(day === 2 ? { equipment: 'tasting' as const } : {}) }, pick: b[1] ?? null },
      ])
      const last = run.history.at(-1)!
      expect(last.results).toHaveLength(2)
      expect(last.announcement).toBeUndefined()
      expect(last.visits.filter(v => v.winner === 1)).toHaveLength(last.results[1].sold)
      expect(feedback(run, last, 1).some(note => note.startsWith('Jo · '))).toBe(last.results[0].sold > 0)
    }
    const [first, second] = run.stands
    expect([first.pitcher, first.tasting, second.pitcher, second.tasting]).toEqual([true, undefined, undefined, true])
    expect(first.perks).not.toEqual(second.perks)
    expect(run.history[0].starting.map(s => s.cash)).toEqual([20, 20])
    expect(() => openDay(run, [{ plan, pick: null }, { plan, pick: null }])).toThrow(/complete/)
  })

  it('gives no seat an advantage for the same order', () => {
    const sold = [0, 0, 0, 0]
    for (let seed = 1; seed <= 300; seed++) {
      const run = createSeason({ ...config, seed }, [jo, sam, { name: 'Ada', seller: 'Sol' }, { name: 'Lee', seller: 'Lou' }])
      const order = { plan: { ...plan, recipe: { lemons: 1, sugar: 1, ice: 2 }, cups: 10 }, pick: null }
      openDay(run, [order, order, order, order]).history[0].results.forEach((r, i) => { sold[i] += r.sold })
    }
    const mean = sold.reduce((a, b) => a + b) / 4
    for (const n of sold) expect(Math.abs(n / mean - 1)).toBeLessThan(0.03)
  })

  it('checks each order against its own stand', () => {
    const run = createSeason(config, [jo, sam])
    const hand = offersFor(run, run.stands[1])
    expect(checkMove(run, { plan, pick: hand[0] }, 1).perks).toEqual([hand[0]])
    expect(run.stands[1].perks).toEqual([])
    const missing = (['press', 'freezer', 'local', 'special', 'tour', 'value', 'reserve', 'loyalty'] as const).find(p => !hand.includes(p))!
    expect(() => checkMove(run, { plan, pick: missing }, 1)).toThrow(/offered/)
    expect(() => checkMove(run, { plan: { ...plan, cups: 90 }, pick: null }, 1)).toThrow(/available cash/)
    expect(() => checkMove(run, { plan: { ...plan, scout: 1 }, pick: null }, 1)).toThrow(/rival/)
    expect(() => checkMove(run, { plan: { ...plan, scout: 0 }, pick: null }, 1)).toThrow(/first day/)
    expect(() => openDay(run, [{ plan, pick: null }])).toThrow(/every stand/)
  })

  it('reports a person’s order from yesterday and charges for it', () => {
    const start = createSeason(config, [jo, sam])
    expect(morning(start, plan, null).scouting.open).toBe(false)
    const run = openDay(start, [{ plan, pick: null },
      { plan: { ...plan, recipe: { lemons: 1.5, sugar: 2.5, ice: 1 }, flavor: 'mint', price: 2.35, cups: 4 }, pick: null }])
    const board = morning(run, { ...plan, scout: 1 }, null)
    expect(board.scouting.open).toBe(true)
    expect(board.scouting.hint).toMatch(/yesterday/)
    expect(board.intel).toBe('Yesterday Sam stocked mint · 4 cups at $2.35. Mix 1.5 / 2.5 / 1 (lemons / sugar / ice).')
    expect(run.stands[1].cash - checkMove(run, { plan: { ...plan, scout: 0 }, pick: null }, 1).cash).toBeCloseTo(0.5)
  })

  it('refuses a room of the wrong size, a shared name, a shared seller or a mix of people and computers', () => {
    const crowd = (['Lou', 'Pip', 'Bea', 'Sol'] as const).map(seller => ({ name: seller + '1', seller }))
    expect(createSeason(config, crowd).stands).toHaveLength(4)
    for (const people of [[jo], [...crowd, jo], [jo, { ...sam, name: 'jo' }], [jo, { ...sam, seller: 'Bea' as const }]]) {
      expect(() => createSeason(config, people)).toThrow()
    }
    expect(() => createSeason({ ...config, rivals: ['premium'] }, [jo, sam])).toThrow()
  })

  it('uses what the room revealed instead of the hidden market number', () => {
    const run = createSeason({ ...config, variant: 'draft' }, [jo, sam])
    const market = today(run)
    const sealed = { ...run, config: { ...config, seed: 0 },
      sealed: { market, offers: offersFor(run, run.stands[0]), panel: [], notes: ['From the room'] } }
    expect(today(sealed)).toBe(market)
    expect(offersFor(sealed, sealed.stands[0])).toEqual(offersFor(run, run.stands[0]))
    expect(feedback(sealed, openDay(run, [{ plan, pick: null }, { plan, pick: null }]).history[0])).toEqual(['From the room'])
    expect(() => playDay(sealed, { plan, pick: null })).toThrow()
  })
})
