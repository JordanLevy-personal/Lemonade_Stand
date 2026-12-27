import { defaultBalanceConfig as balance } from '../balance'
import {
  _applyReputationDecay,
  _calculateReputationDelta,
  _effectiveWtp,
  calculateSatisfactionScore,
  calculateSellableCups,
  customerCountForWeather,
  emptyInventory,
  sanitizeRecipe,
} from '../engine'
import { nextFloat } from '../rng'
import type { Inventory, Recipe, Weather } from '../types'
import { flavors } from './types'
import type { DayResult, Flavor, Market, Perk, Plan, Quote, Resolution, Stand, Visit } from './types'

export const flavorInfo: Record<Flavor, { name: string; cost: number }> = {
  classic: { name: 'Classic', cost: 0 },
  strawberry: { name: 'Strawberry', cost: 0.18 },
  mint: { name: 'Mint', cost: 0.12 },
}

export const perkInfo: Record<Perk, { name: string; description: string }> = {
  press: { name: 'Citrus press', description: 'Use 2.5+ lemons per cup for 15% off lemons bought for this batch.' },
  freezer: { name: 'Ice house', description: 'Use 3+ ice per cup for 40% off ice bought for this batch.' },
  local: { name: 'Local favorite', description: 'Customers will pay up to 12¢ more for Classic.' },
  special: { name: 'House special', description: 'Repeat your last flavor and customers will pay up to 18¢ more.' },
  tour: { name: 'Fresh picks', description: 'Switch flavors to get half-price strawberry or mint.' },
  value: { name: 'Happy hour', description: 'Charge $1.85 or less for 20% off sugar bought for this batch.' },
  reserve: { name: 'Small batch', description: 'At $2.40 or more, close taste matches lift budgets by up to 24¢.' },
  loyalty: { name: 'Regulars club', description: 'Returning buyers will pay up to 30¢ more.' },
}

const ingredients = ['lemons', 'sugar', 'ice'] as const
const weatherTypes: Weather[] = ['sunny', 'hot', 'cloudy', 'raining']
const premium = { classic: 0.30, strawberry: 0.65, mint: 0.50 }
const headlines = {
  classic: ['Founders’ picnic', 'Old town fair', 'Sunday cookout'],
  strawberry: ['Berry festival', 'School carnival', 'Garden party'],
  mint: ['Park fun run', 'Bike rally', 'River walk'],
}

function money(n: number) {
  return Math.round((n + Number.EPSILON) * 100) / 100
}

function units(n: number) {
  return Math.round(n * 10) / 10
}

// Weather, foot traffic, individual tastes and offer selection use independent streams.
// Changing a price, closing or rerouting a queue cannot move tomorrow's market.
function randomStream(seed: number, day: number, salt: number) {
  let rng = { seed: seed ^ Math.imul(day, 0x9e3779b1) ^ salt }
  return () => {
    const [draw, next] = nextFloat(rng)
    rng = next
    return draw
  }
}

export function marketFor(seed: number, day: number, stands: number): Market {
  const draw = randomStream(seed, day, 1)
  const weather = weatherTypes[Math.floor(draw() * weatherTypes.length)]
  const prices = emptyInventory()
  for (const key of ingredients) {
    const { min, max } = balance.marketPriceBands[key]
    prices[key] = money(min + draw() * (max - min))
  }
  const favoriteIndex = Math.floor(draw() * flavors.length)
  const favorite = flavors[favoriteIndex]
  const leading = 49 + Math.floor(draw() * 18)
  const second = 16 + Math.floor(draw() * 12)
  const demand = { classic: 0, strawberry: 0, mint: 0 }
  demand[favorite] = leading
  demand[flavors[(favoriteIndex + 1) % 3]] = second
  demand[flavors[(favoriteIndex + 2) % 3]] = 100 - leading - second

  return {
    day, weather, prices, favorite, demand,
    headline: headlines[favorite][Math.floor(draw() * headlines[favorite].length)],
    visitors: customerCountForWeather(weather, stands),
  }
}

function activePerks(stand: Stand, plan: Plan): Perk[] {
  const { recipe, flavor, price } = plan
  return stand.perks.filter(perk => {
    switch (perk) {
      case 'press': return recipe.lemons >= 2.5
      case 'freezer': return recipe.ice >= 3
      case 'local': return flavor === 'classic'
      case 'special': return stand.lastFlavor === flavor
      case 'tour': return !!stand.lastFlavor && stand.lastFlavor !== flavor && flavor !== 'classic'
      case 'value': return price <= 1.85
      case 'reserve': return price >= 2.40
      case 'loyalty': return Object.keys(stand.regulars).length > 0
    }
  })
}

export function ratePercent(active: Perk[], key: keyof Inventory) {
  if (key === 'lemons' && active.includes('press')) return 85
  if (key === 'sugar' && active.includes('value')) return 80
  if (key === 'ice' && active.includes('freezer')) return 60
  return 100
}

export function quote(stand: Stand, market: Market, plan: Plan): Quote {
  const { cups, recipe, price, extra = emptyInventory() } = plan
  const purchases = emptyInventory()
  const empty = { purchases, spend: 0, available: 0, unitCost: 0, flavorCost: 0, active: [] }
  if (cups === 0) return { ...empty, affordable: true }
  const normalized = sanitizeRecipe(recipe)
  if (!Number.isSafeInteger(cups) || cups < 0 || !Number.isSafeInteger(Math.round(price * 100)) ||
      price < 0 || price !== money(price) || !flavors.includes(plan.flavor) ||
      ingredients.some(key => normalized[key] !== recipe[key] || !Number.isFinite(extra[key]) ||
        extra[key] < 0 || units(extra[key]) !== extra[key])) {
    return { ...empty, affordable: false }
  }

  const active = activePerks(stand, plan)
  const supplement = flavorInfo[plan.flavor].cost * (active.includes('tour') ? 0.5 : 1)
  const stock = emptyInventory()
  const flavorCost = money(supplement * cups)
  // Cents × tenths of a unit × integer percentage. Round the whole bill once.
  let spend = Math.round(flavorCost * 100) * 1000
  let unitCost = Math.round(supplement * 100) * 1000

  for (const key of ingredients) {
    const cents = Math.round(market.prices[key] * 100)
    const rate = cents * ratePercent(active, key)
    const needed = Math.max(0, units(recipe[key] * cups - stand.inventory[key]))
    purchases[key] = units(needed + extra[key])
    stock[key] = units(stand.inventory[key] + purchases[key])
    // Only the shortfall for the chosen batch earns a discount. Extra stock costs full price.
    spend += Math.round(needed * 10) * rate + Math.round(extra[key] * 10) * cents * 100
    unitCost += Math.round(recipe[key] * 10) * rate
  }

  spend = Math.round(spend / 1000) / 100
  const available = Math.min(cups, calculateSellableCups(stock, recipe))
  return {
    purchases, spend, available, active, flavorCost, unitCost: Math.round(unitCost / 1000) / 100,
    affordable: available === cups && spend <= stand.cash,
  }
}

// Compare the exact same order without equipment. A raised customer budget
// is never counted as a saving or treated as a guaranteed extra sale.
export function supplySavings(stand: Stand, market: Market, plan: Plan, bill: Quote) {
  if (!bill.active.length) return 0
  return money(quote({ ...stand, perks: [] }, market, plan).spend - bill.spend)
}

export function neighborhood(seed: number) {
  const draw = randomStream(seed, 0, 8)
  const shift = () => (Math.floor(draw() * 5) - 2) * 0.2
  return { lemons: shift(), sugar: shift(), ice: 0 }
}

function visitorsFor(seed: number, market: Market, stands: number, current: boolean): Visit[] {
  const { day, weather, demand, visitors } = market
  const profile = balance.weatherProfiles[weather]
  const bias = current ? neighborhood(seed) : emptyInventory()
  const draw = randomStream(seed, day, 2)
  const size = Math.max(visitors, ...weatherTypes.map(w => customerCountForWeather(w, stands)))
  const pool = Array.from({ length: size }, (_, i) => i)
  const visits: Visit[] = []
  for (let i = 0; i < visitors; i++) {
    const index = Math.floor(draw() * pool.length)
    const id = pool[index]
    pool[index] = pool[pool.length - 1]
    pool.pop()
    // The same neighbor has stable tastes and spending habits across changing weather and events.
    const habit = randomStream(seed, id, 3)
    const taste = emptyInventory()
    for (const key of ingredients) {
      taste[key] = profile.idealRecipe[key] + bias[key] + (Math.floor(habit() * 5) - 2) * balance.customerTastePreferenceWeight
    }
    const budget = profile.baseWillingnessToPay + 0.25 + profile.willingnessVariance * (0.7 * habit() + 0.3 * draw())
    const roll = draw() * 100
    const preferred = roll < demand.classic ? 'classic' : roll < 100 - demand.mint ? 'strawberry' : 'mint'
    visits.push({
      id: 'neighbor-' + id, preferred, budget: money(budget), taste: sanitizeRecipe(taste),
      winner: null, satisfaction: 0, outOfStock: [],
    })
  }
  return visits
}

function tasteError(recipe: Recipe, taste: Recipe) {
  return units(ingredients.reduce((sum, key) => sum + Math.abs(recipe[key] - taste[key]), 0)) / 3
}

export const pairs: { a: Perk; b: Perk; condition: string }[] = [
  { a: 'press', b: 'value', condition: 'lemon-rich cups (2.5+) at $1.85 or less' },
  { a: 'freezer', b: 'tour', condition: 'switching to mint or strawberry with 3+ ice' },
  { a: 'special', b: 'loyalty', condition: 'returning buyers of your repeated flavor' },
  { a: 'reserve', b: 'local', condition: 'close taste matches for Classic at $2.40+' },
  { a: 'reserve', b: 'special', condition: 'close matches for your repeated flavor at $2.40+' },
]
// Supply discounts count toward pair conditions, never toward demand-use counts.
function matchedPairs(active: Perk[], applied: Perk[]) {
  const qualifies = (p: Perk) => (p === 'reserve' || p === 'loyalty' ? applied : active).includes(p)
  return pairs.filter(({a,b}) => qualifies(a) && qualifies(b))
}

function offer(result: DayResult, visitor: Visit, seat: number, roll: number, current: boolean, suppressDemand: boolean) {
  const { plan, stand, quote: bill } = result
  const error = tasteError(plan.recipe, visitor.taste)
  const match = plan.flavor === visitor.preferred
  const returning = !!stand.regulars[visitor.id]
  const boosts: Partial<Record<Perk, number>> = {
    local: 0.12, special: 0.18,
    reserve: error <= 0.5 ? 0.24 : 0, loyalty: returning ? 0.30 : 0,
  }
  const applied = suppressDemand ? [] : bill.active.filter(perk => boosts[perk])
  const increase = applied.reduce((sum, perk) => sum + (boosts[perk] ?? 0), 0)
  // A good match can earn a small premium. Even a regular won't pay full price for flavored water.
  const quality = Math.max(0.04, Math.min(1.06, 1.14 - (current ? 0.44 : 0.32) * error ** 1.5))
  const base = _effectiveWtp(visitor.budget, stand.reputation)
  const matches = current && !suppressDemand ? matchedPairs(bill.active, applied) : []
  const combo = matches.length * 0.12
  const limit = money((base + (match ? premium[plan.flavor] : 0)) * quality + (increase + combo) * Math.min(1, quality))
  if (plan.price > limit) return null

  const fit = Math.max(0, 1 - error / 5)
  const appeal = 4 * (1 - plan.price / limit) + 2 * fit + (match ? 0.5 : 0) + (returning ? 0.2 : 0)
  // A weighted random ranking lets a customer try the next stand after a stockout.
  const rank = -Math.log(1 - roll) / Math.exp(appeal)
  const satisfaction = calculateSatisfactionScore(fit, plan.price, limit)
  return { seat, rank, satisfaction, returning, applied, matches }
}

function prepare(stand: Stand, market: Market, plan: Plan): DayResult {
  const bill = quote(stand, market, plan)
  if (!bill.affordable) throw new Error('Invalid or unaffordable batch for ' + stand.name)
  const inventory = emptyInventory()
  const effects: DayResult['effects'] = {}
  for (const key of ingredients) {
    inventory[key] = units(stand.inventory[key] + bill.purchases[key])
  }
  for (const [perk, key] of [['press', 'lemons'], ['freezer', 'ice'], ['value', 'sugar']] as const) {
    const needed = units(bill.purchases[key] - (plan.extra?.[key] ?? 0))
    if (bill.active.includes(perk) && needed > 0) effects[perk] = Math.ceil(Math.round(needed * 10) / Math.round(plan.recipe[key] * 10))
  }
  if (bill.active.includes('tour')) effects.tour = plan.cups
  return {
    plan, quote: bill, sold: 0, revenue: 0, satisfaction: 0, returning: 0,
    soldOut: 0, tooPricey: 0, lostToRival: 0, effects,
    stand: { ...stand, inventory, regulars: { ...stand.regulars } },
  }
}

function serve(visitor: Visit, results: DayResult[], draw: () => number, current: boolean, baseline: boolean) {
  const options = results.map((result, seat) => {
    // Always draw once per seat, including closed or unaffordable offers.
    const roll = draw()
    if (!result.plan.cups) return null
    const option = offer(result, visitor, seat, roll, current, baseline && seat === 0)
    if (!option) result.tooPricey++
    return option
  }).filter(option => option !== null).sort((a, b) => a.rank - b.rank)

  for (const option of options) {
    const result = results[option.seat]
    if (visitor.winner !== null) {
      result.lostToRival++
    } else if (result.sold >= result.quote.available) {
      result.soldOut++
      visitor.outOfStock.push(option.seat)
    } else {
      visitor.winner = option.seat
      visitor.satisfaction = option.satisfaction
      result.sold++
      result.satisfaction += option.satisfaction
      if (option.returning) result.returning++
      const buyers = result.stand.regulars
      buyers[visitor.id] = (buyers[visitor.id] ?? 0) + 1
      for (const {a,b} of option.matches) {
        const key = a + '+' + b
        const combos = result.combos ??= {}
        combos[key] = (combos[key] ?? 0) + 1
      }
      for (const perk of option.applied) result.effects[perk] = (result.effects[perk] ?? 0) + 1
    }
  }
}

// Both the receipt and the live street use the same rounding and daily decay.
export function closingReputation(opening: number, satisfaction: number, sold: number) {
  const delta = _calculateReputationDelta(satisfaction, sold)
  const reputation = _applyReputationDecay(opening + delta)
  return Math.max(balance.reputationMin, Math.min(balance.reputationMax, reputation))
}

function close(result: DayResult) {
  const { stand, sold, plan, quote: bill } = result
  if (!plan.cups) return
  result.revenue = money(sold * plan.price)
  result.satisfaction = sold ? Number((result.satisfaction / sold).toFixed(4)) : 0
  stand.cash = money(stand.cash + result.revenue - bill.spend)
  stand.lastFlavor = plan.flavor
  for (const key of ingredients) {
    stand.inventory[key] = units(stand.inventory[key] - sold * plan.recipe[key])
  }
  stand.reputation = closingReputation(stand.reputation, result.satisfaction, sold)
}

export function resolveDay(seed: number, market: Market, stands: Stand[], plans: Plan[], mode: 'normal' | 'withoutPlayerBoosts' = 'normal'): Resolution {
  if (stands.length !== plans.length || !stands.length || stands.length > 4) {
    throw new Error('Each stand needs one plan for a one to four stand market.')
  }
  const results = stands.map((stand, i) => prepare(stand, market, plans[i]))
  const current = plans[0].edition === 2
  const visits = visitorsFor(seed, market, stands.length, current)
  const draw = randomStream(seed, market.day, 4)
  for (const visitor of visits) serve(visitor, results, draw, current, mode === 'withoutPlayerBoosts')
  for (const result of results) close(result)
  return { results, visits }
}
