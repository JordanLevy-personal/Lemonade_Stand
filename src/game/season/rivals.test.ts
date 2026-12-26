import { describe, expect, it } from 'vitest'

import { marketFor, quote, resolveDay } from './market'
import { choosePerk, rivalInfo, rivalPlan } from './rivals'
import type { DayResult, Market, Stand, Strategy } from './types'

const sunny: Market = {
  day: 1,
  weather: 'sunny',
  visitors: 30,
  prices: { lemons: 0.32, sugar: 0.18, ice: 0.1 },
  headline: 'Strawberry festival',
  favorite: 'strawberry',
  demand: { classic: 30, strawberry: 50, mint: 20 },
}

function stand(cash = 20): Stand {
  return {
    name: 'Rival',
    cash,
    reputation: 50,
    inventory: { lemons: 0, sugar: 0, ice: 0 },
    perks: [],
    regulars: {},
  }
}

const strategies: Strategy[] = ['bargain', 'premium', 'seasonal']

describe('computer stands', () => {
  it('uses different price, recipe, flavor and volume strategies for the same market', () => {
    const market = { ...sunny, favorite: 'classic' as const, demand: { classic: 55, strawberry: 10, mint: 35 } }
    const [cheap, premium, seasonal] = strategies.map(style => rivalPlan(style, stand(50), market))
    expect(cheap.flavor).toBe('classic')
    expect(premium.flavor).toBe('mint')
    expect(seasonal.flavor).toBe('classic')
    expect(cheap.price).toBeLessThan(seasonal.price)
    expect(seasonal.price).toBeLessThan(premium.price)
    expect(cheap.recipe.lemons).toBeLessThan(premium.recipe.lemons)
    expect(cheap.cups).toBeGreaterThan(premium.cups)
    expect(rivalPlan('seasonal', stand(), sunny).flavor).toBe('strawberry')
  })

  it('learns from lost sales and adjusts even if the market stays the same', () => {
    const player = stand(50)
    const plan = rivalPlan('seasonal', player, sunny)
    const receipt: DayResult = {
      plan,
      quote: quote(player, sunny, plan),
      sold: plan.cups,
      revenue: plan.cups * plan.price,
      satisfaction: 0.8,
      soldOut: 5,
      returning: 2,
      lostToRival: 10,
      tooPricey: 0,
      effects: {},
      stand: player,
    }
    const highDemand = rivalPlan('seasonal', player, sunny, receipt)
    const lowDemand = rivalPlan('seasonal', player, sunny, { ...receipt, sold: 5, soldOut: 0, tooPricey: 15 })
    expect(highDemand.price).toBeGreaterThan(plan.price)
    expect(highDemand.cups).toBeGreaterThan(plan.cups)
    expect(lowDemand.price).toBeLessThan(plan.price)
    expect(lowDemand.cups).toBeLessThan(plan.cups)
  })

  it('takes free offers by style but only pays for upgrades it expects to use', () => {
    expect(choosePerk('bargain', stand(), sunny, ['tour', 'reserve', 'value'], 0)).toBe('value')
    expect(choosePerk('bargain', { ...stand(), perks: ['value'] }, sunny, ['value', 'reserve'], 0)).toBeNull()
    expect(choosePerk('bargain', stand(), sunny, ['tour', 'reserve', 'value'], 2)).toBeNull()
    expect(choosePerk('bargain', stand(), sunny, ['special', 'press'], 2)).toBe('special')
    expect(choosePerk('premium', stand(), sunny, ['tour', 'reserve', 'value'], 2)).toBe('reserve')
    expect(choosePerk('seasonal', stand(), sunny, ['tour', 'reserve', 'value'], 2)).toBe('tour')
    expect(choosePerk('premium', stand(3), sunny, ['reserve'], 2)).toBeNull()
    expect(choosePerk('premium', stand(3), sunny, ['reserve'], 0)).toBe('reserve')
  })

  it('invests in equipment for the forecast and keeps a hot day profitable with Happy Hour', () => {
    const hot = { ...sunny, weather: 'hot' as const, visitors: 50 }
    const cloudy = { ...sunny, weather: 'cloudy' as const, visitors: 24 }
    for (const style of strategies) {
      expect(choosePerk(style, stand(), hot, ['press', 'freezer', 'reserve'], 2)).toBe('freezer')
      expect(choosePerk(style, stand(), cloudy, ['freezer', 'press', 'tour'], 2)).toBe('press')
    }
    const pip = stand()
    pip.perks.push('value')
    const warm = rivalPlan('bargain', pip, sunny)
    const heatWave = rivalPlan('bargain', pip, hot)
    expect(quote(pip, sunny, warm).active).toContain('value')
    expect(heatWave.price).toBeGreaterThan(1.85)
    expect(heatWave.price).toBe(rivalPlan('bargain', stand(), hot).price)
    expect(quote(pip, hot, heatWave).active).not.toContain('value')
  })

  it('rechecks funding if a price increase invalidates Happy hour', () => {
    const market: Market = { ...sunny, weather: 'raining', prices: { lemons: 0.50, sugar: 0.28, ice: 0.1 } }
    const owner: Stand = { ...stand(17), perks: ['value'] }
    const plan = rivalPlan('bargain', owner, market)
    const bill = quote(owner, market, plan)
    expect(bill.affordable).toBe(true)
    expect(plan.cups).toBe(8)
    expect(plan.price).toBeGreaterThan(bill.unitCost)
  })

  it('can reuse leftover ingredients, close when broke and avoid an unaffordable flavor', () => {
    const player = stand(0)
    const closed = rivalPlan('premium', player, sunny)
    expect(closed.cups).toBe(0)
    expect(quote(player, sunny, closed)).toMatchObject({ affordable: true, spend: 0 })
    const stocked = { ...player, inventory: { lemons: 12, sugar: 12, ice: 12 } }
    expect(rivalPlan('bargain', stocked, sunny).cups).toBe(6)
    const emergency = rivalPlan('seasonal', { ...player, inventory: { lemons: 1, sugar: 1, ice: 0 } }, sunny)
    expect(emergency).toMatchObject({ cups: 1, flavor: 'classic', recipe: { lemons: 1, sugar: 1, ice: 0 } })
    const exact = stand(1.2)
    const fallback = rivalPlan('premium', exact, sunny)
    expect(fallback).toMatchObject({ cups: 1, flavor: 'classic', recipe: { lemons: 2, sugar: 2, ice: 2 } })
    expect(quote(exact, sunny, fallback)).toMatchObject({ affordable: true, spend: 1.2 })
    const lastCup = rivalPlan('premium', stand(0.05), sunny)
    expect(lastCup.cups).toBe(1)
    expect(quote(stand(0.05), sunny, lastCup).spend).toBe(0.05)
    expect(rivalPlan('premium', stand(0.04), sunny).cups).toBe(0)
  })

  it('plays a repeatable month of legal, funded plans without reading other stands or mutating inputs', () => {
    let players = strategies.map(style => ({ ...stand(), name: rivalInfo[style].name }))
    let prior: DayResult[] = []
    for (let day = 1; day <= 30; day++) {
      const market = marketFor(853, day, players.length)
      const initial = JSON.stringify({ players, market })
      const plans = strategies.map((style, i) => rivalPlan(style, players[i], market, prior[i]))
      expect(JSON.stringify({ players, market })).toEqual(initial)
      plans.forEach((plan, i) => {
        expect(plan).toEqual(rivalPlan(strategies[i], players[i], market, prior[i]))
        expect(plan.cups).toBeGreaterThan(0)
        expect(quote(players[i], market, plan).affordable).toBe(true)
      })
      prior = resolveDay(853, market, players, plans).results
      players = prior.map(result => result.stand)
      for (const player of players) expect(player.cash).toBeGreaterThanOrEqual(0)
    }
  })
})
