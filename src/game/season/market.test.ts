import { describe, expect, it } from 'vitest'

import { defaultBalanceConfig } from '../balance'
import { customerCountForWeather, emptyInventory } from '../engine'
import { marketFor, perkInfo, quote, resolveDay, supplySavings } from './market'
import type { Market, Plan, Stand, Visit } from './types'

const sunny: Market = {
  day: 1, weather: 'sunny', prices: { lemons: 0.4, sugar: 0.2, ice: 0.1 },
  favorite: 'classic', demand: { classic: 50, strawberry: 30, mint: 20 },
  headline: 'Picnic', visitors: 15,
}

const stand: Stand = {
  name: 'You', cash: 20, reputation: 50, inventory: emptyInventory(), perks: [], regulars: {},
}
const plan: Plan = { recipe: { lemons: 2, sugar: 2, ice: 2 }, cups: 10, flavor: 'classic', price: 1.85 }
const customer = ({ id, preferred, budget, taste }: Visit) => ({ id, preferred, budget, taste })

describe('matched markets', () => {
  it('sizes the actual queue for each room, with no duplicate visitors', () => {
    for (const n of [1, 2, 3, 4]) {
      const stands = Array.from({ length: n }, () => stand)
      const plans = stands.map(() => plan)
      const weathers = new Set()
      const favorites = new Set()
      for (let seed = 1; seed <= 20; seed++) {
        const market = marketFor(seed, 1, n)
        weathers.add(market.weather)
        favorites.add(market.favorite)
        expect(Object.values(market.demand).reduce((sum, p) => sum + p)).toBe(100)
        expect(market.demand[market.favorite]).toBe(Math.max(...Object.values(market.demand)))
        const { visits } = resolveDay(seed, market, stands, plans)
        expect(visits).toHaveLength(customerCountForWeather(market.weather, n))
        expect(new Set(visits.map(v => v.id)).size).toBe(visits.length)
      }
      expect(weathers.size).toBe(4)
      expect(favorites.size).toBe(3)
    }
  })

  it('keeps the same customers and rolls when an upgrade, sales or stockouts change', () => {
    const paired = marketFor(2, 1, 2)
    const regular = resolveDay(2, paired, [stand, stand], [plan, plan])
    const altered = resolveDay(2, paired, [{ ...stand, perks: ['local'] }, stand],
      [{ ...plan, cups: 1 }, { ...plan, price: 99 }])
    expect(regular.visits.map(customer)).toEqual(altered.visits.map(customer))
    expect(regular).toEqual(resolveDay(2, marketFor(2, 1, 2), [stand, stand], [plan, plan]))
    expect(stand.inventory).toEqual(emptyInventory())
    expect(stand.regulars).toEqual({})
  })

  it('reroutes visitors, counting each outcome exactly once per open stand', () => {
    const two = [stand, { ...stand, cash: 40 }]
    const { visits, results } = resolveDay(3, sunny, two, [{ ...plan, cups: 1 }, { ...plan, cups: 15 }])
    expect(visits.some(v => v.outOfStock.includes(0) && v.winner === 1)).toBe(true)
    expect(results[0].sold).toBe(1)
    for (const r of results) {
      expect(r.sold + r.soldOut + r.tooPricey + r.lostToRival).toBe(visits.length)
    }
    expect(results[0].soldOut).toBe(visits.filter(v => v.outOfStock.includes(0)).length)
    expect(results[0].sold + results[1].sold).toBe(visits.length)
  })

  it('can close for a day with no cost, no perk activation and no lost sales', () => {
    const closed = { ...stand, cash: 0, perks: ['value' as const] }
    const { results } = resolveDay(1, sunny, [closed, stand], [{ ...plan, cups: 0 }, plan])
    expect(results[0]).toMatchObject({
      stand: closed, sold: 0, soldOut: 0, lostToRival: 0, tooPricey: 0, effects: {},
      quote: { spend: 0, active: [], available: 0 },
    })
    expect(results[1].sold).toBe(10)
  })
})

describe('the morning order', () => {
  it('prices only needed tenths, charges flavor at prep, and keeps leftovers', () => {
    const s = { ...stand, inventory: { lemons: 6.5, sugar: 3, ice: 4 } }
    const order: Plan = {
      ...plan, flavor: 'mint', price: 99, cups: 3,
      recipe: { lemons: 2.1, sugar: 1.7, ice: 0 },
      extra: { lemons: 0, sugar: 3, ice: 0 },
    }
    const bill = quote(s, sunny, order)
    expect(bill).toMatchObject({
      purchases: { lemons: 0, sugar: 5.1, ice: 0 }, unitCost: 1.3, flavorCost: 0.36, spend: 1.38,
    })
    const { results: [result] } = resolveDay(2, sunny, [s], [order])
    expect(result.quote).toEqual(bill)
    expect(result.stand.inventory).toEqual({ lemons: 6.5, sugar: 8.1, ice: 4 })
    expect(result.stand.cash).toBe(18.62)
    expect(result.tooPricey).toBe(15)
  })

  it('caps sales at the batch size even with a full pantry and no cash', () => {
    const s = { ...stand, inventory: { lemons: 60, sugar: 60, ice: 60 }, cash: 0 }
    expect(quote(s, sunny, plan)).toMatchObject({ available: 10, affordable: true, spend: 0 })
    const { results: [result] } = resolveDay(2, sunny, [s], [plan])
    expect(result.sold).toBe(10)
    expect(result.stand.inventory).toEqual({ lemons: 40, sugar: 40, ice: 40 })
    expect(result.stand.cash).toBe(18.5)
    expect(quote(s, sunny, { ...plan, flavor: 'mint' }).affordable).toBe(false)
  })

  it('limits discounts to eligible purchases, including the switch from a previous flavor', () => {
    const s: Stand = { ...stand, cash: 40, lastFlavor: 'classic', perks: ['press', 'freezer', 'tour'] }
    const order: Plan = {
      ...plan, recipe: { lemons: 2.5, sugar: 2, ice: 3 }, flavor: 'strawberry',
      extra: { lemons: 5, sugar: 0, ice: 10 },
    }
    const { results: [result] } = resolveDay(7, sunny, [s], [order])
    expect(result.quote).toMatchObject({ unitCost: 1.52, spend: 18.2, flavorCost: 0.9 })
    expect(result.effects).toEqual({ press: 10, freezer: 10, tour: 10 })
    expect(quote(s, sunny, plan).active).toEqual([])
    expect(quote({ ...s, lastFlavor: undefined }, sunny, order).flavorCost).toBe(1.8)
  })

  it('makes happy hour a real sugar discount, excluding extra stock, and reports actual savings', () => {
    expect(perkInfo.value.description).toContain('20% off sugar')
    const owner: Stand = { ...stand, perks: ['value', 'local'] }
    const batch = { ...plan, extra: { ...emptyInventory(), sugar: 5 } }
    const bill = quote(owner, sunny, batch)
    expect(bill.spend).toBe(14.2)
    expect(supplySavings(owner, sunny, batch, bill)).toBe(0.8)
    const pricey = { ...batch, price: 1.86 }
    expect(supplySavings(owner, sunny, pricey, quote(owner, sunny, pricey))).toBe(0)
  })

  it('rounds fractional costs only at the bill and rejects impossible orders', () => {
    const halfCent = { ...plan, cups: 1, recipe: { lemons: 0.1, sugar: 0.1, ice: 0 } }
    expect(quote(stand, { ...sunny, prices: { ...sunny.prices, lemons: 0.35 } }, halfCent).spend).toBe(0.06)
    for (const invalid of [{ cups: 15 }, { price: -2 }, { cups: -1 }, { recipe: emptyInventory() },
      { extra: { ...emptyInventory(), sugar: -1 } }]) {
      const order = { ...plan, ...invalid }
      expect(quote(stand, sunny, order).affordable).toBe(false)
      expect(() => resolveDay(1, sunny, [stand], [order])).toThrow()
    }
  })
})

describe('buyer decisions', () => {
  it('rewards quality over minimum ingredients in every weather', () => {
    let cashAdvantage = 0
    for (let seed = 1; seed <= 20; seed++) {
      const market = marketFor(seed, 1, 1)
      const good = { ...plan, cups: 5, recipe: defaultBalanceConfig.weatherProfiles[market.weather].idealRecipe }
      const thin = { ...good, recipe: { lemons: 0.1, sugar: 0.1, ice: 0 } }
      const sales = (order: Plan) => resolveDay(seed, market, [stand], [order]).results[0]
      const fullStrength = sales(good)
      const diluted = sales(thin)
      expect(fullStrength.sold).toBeGreaterThan(diluted.sold)
      cashAdvantage += fullStrength.stand.cash - diluted.stand.cash
    }
    // On an expensive supply day, a full-price mix can sell more and still lose money.
    expect(cashAdvantage).toBeGreaterThan(0)
  })

  it('lets the crowd pay more for its preferred flavor', () => {
    const festival: Market = { ...sunny, favorite: 'strawberry', demand: { classic: 0, strawberry: 100, mint: 0 } }
    const premium = { ...plan, price: 3.25 }
    expect(resolveDay(5, festival, [stand], [premium]).results[0].sold).toBe(0)
    expect(resolveDay(5, festival, [stand], [{ ...premium, flavor: 'strawberry' }]).results[0].sold).toBeGreaterThan(0)
  })

  it('reports only qualifying benefits and remembers actual buyers across days', () => {
    const s: Stand = { ...stand, cash: 60, perks: ['local', 'special', 'value', 'loyalty', 'reserve'] }
    const hot = { ...sunny, weather: 'hot' as const, visitors: 25 }
    const order = { ...plan, recipe: { ...plan.recipe, ice: 4 }, cups: 25 }
    const first = resolveDay(8, hot, [s], [order]).results[0]
    expect(first.effects).toEqual({ local: 25, value: 25 })
    const next = resolveDay(8, { ...hot, day: 2 }, [first.stand], [{ ...order, price: 2.4 }]).results[0]
    expect(next.returning).toBe(next.sold)
    expect(next.effects).toMatchObject({ special: next.sold, loyalty: next.sold, local: next.sold })
    expect(next.effects.value).toBeUndefined()
    expect(next.effects.reserve).toBeGreaterThan(0)
    expect(next.effects.reserve).toBeLessThan(next.sold)
  })
})
