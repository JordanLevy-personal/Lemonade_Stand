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
import { arriving, flavors, flexible } from './types'
import { crowdOf, events, noonLimit, passengers, turnout } from './events'
import { antRisk, roomFor, storeOvernight } from './storage'
import type { Batch, DayResult, Flavor, Forecast, Market, NoonCall, Perk, Plan, Quote, Resolution, Stand, Visit } from './types'

export const flavorInfo: Record<Flavor, { name: string; cost: number }> = {
  classic: { name: 'Classic', cost: 0 },
  strawberry: { name: 'Strawberry', cost: 0.18 },
  mint: { name: 'Mint', cost: 0.12 },
}

export const perkInfo: Record<Perk, { name: string; description: string }> = {
  press: { name: 'Citrus press', description: 'Use 2.5+ lemons per cup for 15% off lemons bought for this batch.' },
  freezer: { name: 'Ice house', description: 'Use 3+ ice per cup for 40% off ice bought for this batch.' },
  local: { name: 'Local favorite', description: 'Customers will pay up to 12¢ more for Classic.' },
  special: { name: 'House special', description: 'Repeat your lead flavor to avoid fatigue and earn up to 18¢ more.' },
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

// Share of the crowd that comes by before noon, and the noon markup.
export const morningShare = 0.4
export const noonMarkup = 1.25

export function modern(plan: Plan) {
  return (plan.edition ?? 0) >= 3
}

// Noon calls, flyers and ants.
export function levered(plan: Plan) {
  return (plan.edition ?? 0) >= 4
}

function money(n: number) {
  return Math.round((n + Number.EPSILON) * 100) / 100
}

function units(n: number) {
  return Math.round(n * 10) / 10
}

// Weather, foot traffic, individual tastes and offer selection use independent streams.
// Changing a price, closing or rerouting a queue cannot move tomorrow's market.
export function randomStream(seed: number, day: number, salt: number) {
  let rng = { seed: seed ^ Math.imul(day, 0x9e3779b1) ^ salt }
  return () => {
    const [draw, next] = nextFloat(rng)
    rng = next
    return draw
  }
}

// The original calendar is uniform. A symmetric noisy signal preserves it:
// with probability p we show the actual weather, otherwise each other
// weather is equally likely. Conditional on the signal, its accuracy is p.
export function forecast(seed: number, day: number, stands: number): Forecast {
  const actual = marketFor(seed, day + 1, stands).weather
  const draw = randomStream(seed, day, 0x6b4192d3)
  const chance = [55, 70, 85][Math.floor(draw() * 3)]
  const likely = draw() * 100 < chance ? actual :
    weatherTypes.filter(w => w !== actual)[Math.floor(draw() * 3)]
  const other = (100 - chance) / 3
  const odds = { sunny: other, hot: other, cloudy: other, raining: other, [likely]: chance }
  return { likely, odds, visitors: customerCountForWeather(likely, stands) }
}

export function fatigue(stand: Stand, flavor: Flavor) {
  const streak = stand.streaks?.[flavor] ?? 0
  if (stand.perks.includes('special') && stand.lastFlavor === flavor) return 0
  return money(Math.min(3, Math.max(0, streak - 1)) * 0.15)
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

export function splitBatch(plan: Plan, cups: number): Plan {
  const second = plan.second && cups >= 2 ? { ...plan.second, cups: Math.min(plan.second.cups, cups - 1) } : undefined
  return { ...plan, cups, second }
}

export function validSplit(plan: Plan) {
  const b = plan.second
  return b === undefined || (modern(plan) && b && flavors.includes(b.flavor) && b.flavor !== plan.flavor &&
    Number.isSafeInteger(b.cups) && b.cups > 0 && b.cups < plan.cups)
}

function batchFor(stand: Stand, plan: Plan, flavor: Flavor, cups: number): Batch {
  const active = activePerks(stand, { ...plan, flavor })
  const supplement = flavorInfo[flavor].cost * (active.includes('tour') ? 0.5 : 1)
  return { flavor, cups, active, unitCost: supplement, flavorCost: money(supplement * cups),
    fatigue: modern(plan) ? fatigue(stand, flavor) : 0 }
}

export function quote(stand: Stand, market: Market, plan: Plan): Quote {
  const { cups, recipe, price, extra = emptyInventory() } = plan
  const purchases = emptyInventory()
  const empty = { purchases, spend: 0, available: 0, unitCost: 0, flavorCost: 0, active: [] }
  if (!validSplit(plan) || (plan.second && !stand.pitcher)) return { ...empty, affordable: false }
  if (cups === 0) return { ...empty, affordable: true }
  const normalized = sanitizeRecipe(recipe)
  if (!Number.isSafeInteger(cups) || cups < 0 || !Number.isSafeInteger(Math.round(price * 100)) ||
      price < 0 || price !== money(price) || !flavors.includes(plan.flavor) ||
      ingredients.some(key => normalized[key] !== recipe[key] || !Number.isFinite(extra[key]) ||
        extra[key] < 0 || units(extra[key]) !== extra[key])) {
    return { ...empty, affordable: false }
  }

  const batches = [batchFor(stand, plan, plan.flavor, cups - (plan.second?.cups ?? 0))]
  if (plan.second) batches.push(batchFor(stand, plan, plan.second.flavor, plan.second.cups))
  const active = batches.length === 1 ? batches[0].active : stand.perks.filter(p => batches.some(b => b.active.includes(p)))
  const stock = emptyInventory()
  const flavorCost = money(batches.reduce((total, b) => total + b.flavorCost, 0))
  // Cents × tenths of a unit × integer percentage. Round the whole bill once.
  let spend = Math.round(flavorCost * 100) * 1000
  let baseCost = 0

  for (const key of ingredients) {
    const cents = Math.round(market.prices[key] * 100)
    const rate = cents * ratePercent(active, key)
    const needed = Math.max(0, units(recipe[key] * cups - stand.inventory[key]))
    purchases[key] = units(needed + extra[key])
    stock[key] = units(stand.inventory[key] + purchases[key])
    // Only the shortfall for the chosen batch earns a discount. Extra stock costs full price.
    spend += Math.round(needed * 10) * rate + Math.round(extra[key] * 10) * cents * 100
    baseCost += Math.round(recipe[key] * 10) * rate
  }

  spend = Math.round(spend / 1000) / 100
  for (const b of batches) b.unitCost = Math.round((baseCost + Math.round(b.unitCost * 100) * 1000) / 1000) / 100
  const unitCost = Math.round((baseCost + Math.round(flavorCost * 100) * 1000 / cups) / 1000) / 100
  const available = Math.min(cups, calculateSellableCups(stock, recipe))
  return {
    purchases, spend, available, active, flavorCost, unitCost,
    ...(modern(plan) ? { batches } : {}),
    affordable: available === cups && spend <= stand.cash,
  }
}

// Compare the exact same order without equipment. A raised customer budget
// is never counted as a saving or treated as a guaranteed extra sale.
export function supplySavings(stand: Stand, market: Market, plan: Plan, bill: Quote) {
  if (!bill.active.length) return 0
  return money(quote({ ...stand, pitcher: stand.pitcher || plan.equipment === 'pitcher', perks: [] }, market, plan).spend - bill.spend)
}

export function neighborhood(seed: number) {
  const draw = randomStream(seed, 0, 8)
  const shift = () => (Math.floor(draw() * 5) - 2) * 0.2
  return { lemons: shift(), sugar: shift(), ice: 0 }
}

function visitorsFor(seed: number, market: Market, stands: number, current: boolean, count = turnout(market)): Visit[] {
  const { day, weather, demand } = market
  const news = crowdOf(market)
  const profile = balance.weatherProfiles[weather]
  const bias = current ? neighborhood(seed) : emptyInventory()
  const draw = randomStream(seed, day, 2)
  const size = Math.max(turnout(market), ...weatherTypes.map(w => customerCountForWeather(w, stands)))
  const pool = Array.from({ length: size }, (_, i) => i)
  const visits: Visit[] = []
  for (let i = 0; i < count; i++) {
    const index = Math.floor(draw() * pool.length)
    const id = pool[index]
    pool[index] = pool[pool.length - 1]
    pool.pop()
    // The same neighbor has stable tastes and spending habits across changing weather and events.
    const habit = randomStream(seed, id, 3)
    const taste = emptyInventory()
    for (const key of ingredients) {
      taste[key] = profile.idealRecipe[key] + bias[key] + news.taste[key] + (Math.floor(habit() * 5) - 2) * balance.customerTastePreferenceWeight
    }
    const budget = profile.baseWillingnessToPay + 0.25 + profile.willingnessVariance * (0.7 * habit() + 0.3 * draw()) + news.budget
    const roll = draw() * 100
    const preferred = roll < demand.classic ? 'classic' : roll < 100 - demand.mint ? 'strawberry' : 'mint'
    visits.push({
      id: 'neighbor-' + id, preferred, budget: money(budget), taste: sanitizeRecipe(taste),
      winner: null, satisfaction: 0, outOfStock: [],
    })
  }
  return visits
}

export function tastePanel(seed: number, market: Market, stands: number) {
  return visitorsFor(seed, market, stands, true, Math.min(8, turnout(market))).map(v => v.taste)
}

// Between 15% and 45% of what one stand usually sees in this weather.
export function guestRange(crowd: number) {
  const low = Math.max(1, Math.round(crowd * 0.15))
  return { low, high: Math.max(low, Math.round(crowd * 0.45)) }
}

// Guests join the usual line at random places. They have their own streams,
// so handing out flyers never changes who else comes or what they choose.
function invite(seed: number, market: Market, stands: Stand[], usual: Visit[]) {
  const line = [...usual]
  stands.forEach(({ invited }, seat) => {
    if (!invited) return
    const draw = randomStream(seed, market.day, 0x3f1ae500 + seat)
    const count = invited.low + Math.floor(draw() * (invited.high - invited.low + 1))
    for (let i = 0; i < count; i++) {
      const { budget, taste } = usual[Math.floor(draw() * usual.length)]
      line.splice(Math.floor(draw() * (line.length + 1)), 0, {
        id: 'neighbor-' + (1000 * (seat + 1) + i), preferred: invited.flavor, budget, taste, flyer: seat,
        winner: null, satisfaction: 0, outOfStock: [],
      })
    }
  })
  return line
}

// A surprise changes the line from one place on. Everybody ahead of it comes
// by exactly as they would have, so nothing about the morning gives it away.
function surprise(seed: number, market: Market, stands: number, usual: Visit[], line: Visit[]) {
  const { event, day } = market
  if (event !== 'bus' && event !== 'shower') return { line }
  const draw = randomStream(seed, day, 0x2b7e1516)
  const pay = (budget: number) => money(Math.max(0.05, budget + events[event].budget))
  // The bus is due around two. Rain starts between half past twelve and two.
  const share = event === 'bus' ? 0.6 : 0.45 + 0.15 * draw()
  const at = Math.max(Math.floor(line.length * morningShare) + 1, Math.floor(line.length * share))
  const turn = { at, expected: line.length }
  const later = line.slice(at)
  if (event === 'shower') {
    // Every second person goes home.
    return { turn, line: [...line.slice(0, at), ...later.filter((_, i) => i % 2 === 0).map(v => ({ ...v, budget: pay(v.budget) }))] }
  }
  // Visitors like the neighbors, with a holiday budget. Nobody rides twice.
  const bus = Array.from({ length: passengers(stands) }, (_, i): Visit => {
    const { preferred, budget, taste } = usual[Math.floor(draw() * usual.length)]
    return { id: 'neighbor-' + (5000 + 20 * day + i), preferred, budget: pay(budget), taste, bus: true,
      winner: null, satisfaction: 0, outOfStock: [] }
  })
  return { turn, line: [...line.slice(0, at), ...bus, ...later] }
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

// The price on the cart right now.
const signOf = ({ plan, noon, prices }: DayResult) => (prices?.at(-1) ?? noon)?.price ?? plan.price

// The same cart with another price on it.
function signed(result: DayResult, price: number): DayResult {
  const { plan, stand, quote: bill } = result
  return { ...result, prices: [{ at: 0, sold: 0, price }], quote: { ...bill,
    batches: bill.batches?.map(batch => ({ ...batch, active: activePerks(stand, { ...plan, price, flavor: batch.flavor }) })) } }
}

// Where somebody who wants nothing walks past.
export function passing({ id }: Visit, results: DayResult[]) {
  const n = Number(id.substring(9))
  const trading = results.flatMap((r, seat) => r.plan.cups ? [seat] : [])
  return trading.length ? trading[n % trading.length] : n % results.length
}

function offer(result: DayResult, visitor: Visit, seat: number, roll: number, current: boolean, suppressDemand: boolean, batch?: Batch) {
  const { plan, stand, quote: bill } = result
  const error = tasteError(plan.recipe, visitor.taste)
  const flavor = batch?.flavor ?? plan.flavor
  const active = batch?.active ?? bill.active
  const match = flavor === visitor.preferred
  const returning = !!stand.regulars[visitor.id]
  const boosts: Partial<Record<Perk, number>> = {
    local: 0.12, special: 0.18,
    reserve: error <= 0.5 ? 0.24 : 0, loyalty: returning ? 0.30 : 0,
  }
  const applied = suppressDemand ? [] : active.filter(perk => boosts[perk])
  const increase = applied.reduce((sum, perk) => sum + (boosts[perk] ?? 0), 0)
  // A good match can earn a small premium. Even a regular won't pay full price for flavored water.
  const quality = Math.max(0.04, Math.min(1.06, 1.14 - (current ? 0.44 : 0.32) * error ** 1.5))
  const base = _effectiveWtp(visitor.budget, stand.reputation)
  const matches = current && !suppressDemand ? matchedPairs(active, applied) : []
  const combo = matches.length * 0.12
  const penalty = suppressDemand && batch ? fatigue({ ...stand, perks: [] }, flavor) : batch?.fatigue ?? 0
  const limit = money((base + (match ? premium[flavor] : 0)) * quality + (increase + combo) * Math.min(1, quality) - penalty)
  if (limit <= 0) return null
  const price = signOf(result)
  if (price > limit) return null

  const fit = Math.max(0, 1 - error / 5)
  const appeal = 4 * (1 - price / limit) + 2 * fit + (match ? 0.5 : 0) + (returning ? 0.2 : 0)
  // A weighted random ranking lets a customer try the next stand after a stockout.
  const rank = -Math.log(1 - roll) / Math.exp(appeal)
  const satisfaction = calculateSatisfactionScore(fit, price, limit)
  return { seat, rank, satisfaction, returning, applied, matches, flavor,
    inStock: batch ? (result.sales?.[flavor] ?? 0) < batch.cups : result.sold < bill.available }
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
  if (bill.active.includes('tour')) effects.tour = bill.batches ?
    bill.batches.filter(b => b.active.includes('tour')).reduce((n,b) => n + b.cups, 0) : plan.cups
  return {
    plan, quote: bill, sold: 0, revenue: 0, satisfaction: 0, returning: 0,
    soldOut: 0, tooPricey: 0, lostToRival: 0, effects,
    ...(modern(plan) ? { sales: {} } : {}),
    ...(flexible(plan.edition) && plan.cups ? { prices: [] } : {}),
    stand: { ...stand, inventory, regulars: { ...stand.regulars } },
  }
}

// Somebody who came into view before a price changed: what each cart said
// then, and the stand they were walking to. A replay of a different order works
// that out from the prices they saw.
interface Approach { seen: DayResult[]; heading?: number }

function serve(visitor: Visit, results: DayResult[], draw: () => number, current: boolean, baseline: number | null, approach?: Approach) {
  // Always draw once per seat, including closed or unaffordable offers.
  const rolls = results.map(() => draw())
  // A stand gets one draw. Choose the best affordable in-stock drink at that
  // stand. If all acceptable drinks are gone, keep its stockout rank.
  const consider = (result: DayResult, seat: number) => {
    if (!result.plan.cups) return null
    const [lead, second] = result.quote.batches ?? []
    let option = offer(result, visitor, seat, rolls[seat], current, baseline === seat, lead)
    if (second) {
      const other = offer(result, visitor, seat, rolls[seat], current, baseline === seat, second)
      if (other && (!option || (option.inStock === other.inStock ? other.rank < option.rank : other.inStock))) option = other
    }
    return option
  }
  const host = visitor.flyer
  type Option = NonNullable<ReturnType<typeof offer>>
  const order = (a: Option, b: Option) => Number(b.seat === host) - Number(a.seat === host) || a.rank - b.rank
  const offers = (approach?.seen ?? results).map(consider)
  const options = offers.filter(option => option !== null).sort(order)
  let heading: number | undefined
  if (approach) {
    // They have picked a stand, and read its sign when they get there. Going
    // up never wins anybody who would sooner have gone elsewhere.
    heading = approach.heading ?? (options.find(option => option.inStock) ?? options[0])?.seat ?? passing(visitor, results)
    const now = consider(results[heading], heading)
    const raised = signOf(results[heading]) > signOf(approach.seen[heading])
    const place = options.findIndex(option => option.seat === heading)
    const [, ...rest] = place < 0 ? [] : options.splice(place)
    const outbid = raised && now?.inStock && [...options, ...rest].some(option => option.inStock && order(option, now) < 0)
    offers[heading] = outbid ? null : now
    if (now && !outbid) options.push(now, ...rest)
    else for (const { seat } of rest) results[seat].lostToRival++
  }
  offers.forEach((option, seat) => {
    if (!option && results[seat].plan.cups) results[seat].tooPricey++
  })

  for (const option of options) {
    const result = results[option.seat]
    if (visitor.winner !== null || (option.inStock && option.seat !== (heading ?? option.seat))) {
      result.lostToRival++
    } else if (!option.inStock) {
      result.soldOut++
      visitor.outOfStock.push(option.seat)
      if (option.seat === host) result.letDown = (result.letDown ?? 0) + 1
    } else {
      visitor.winner = option.seat
      if (result.sales) {
        visitor.served = option.flavor
        result.sales[option.flavor] = (result.sales[option.flavor] ?? 0) + 1
      }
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
export function closingReputation(opening: number, satisfaction: number, sold: number, edition?: Plan['edition']) {
  if (edition && edition >= 3) {
    // Ratings have diminishing returns as the sample grows. A busy street
    // cannot send a stand straight to 100, and one sip has little weight.
    const change = sold ? Math.round(30 * (satisfaction - 0.75) * sold / (sold + 5) - 0.05 * (opening - 50)) : -1
    return Math.max(balance.reputationMin, Math.min(balance.reputationMax, opening + change))
  }
  const delta = _calculateReputationDelta(satisfaction, sold)
  const reputation = _applyReputationDecay(opening + delta)
  return Math.max(balance.reputationMin, Math.min(balance.reputationMax, reputation))
}

// Make extra cups at noon. Anything already in the pantry goes in first. The
// corner store charges a quarter more for the rest and honors no upgrades.
export function restock(result: DayResult, market: Market, flavor: Flavor, cups: number) {
  const { plan, quote: bill, stand } = result
  const purchases = emptyInventory()
  // Cents × tenths of a unit, so the bill rounds once.
  const flavoring = Math.round(flavorInfo[flavor].cost * 100) * cups * 10
  let cost = flavoring
  for (const key of ingredients) {
    purchases[key] = Math.max(0, units(plan.recipe[key] * (bill.available + cups) - stand.inventory[key]))
    cost += Math.round(purchases[key] * 10) * Math.round(market.prices[key] * 100)
  }
  return { purchases, spend: money(Math.round(cost * noonMarkup / 10) / 100), flavorCost: money(flavoring * noonMarkup / 1000) }
}

// Happy hour already took money off this morning's sugar.
export function priceCeiling(result: DayResult) {
  return result.effects.value ? 1.85 : null
}

// Put a new price on the cart. Upgrades that depend on the price follow it.
function post(result: DayResult, price: number, credit: boolean) {
  const { plan, quote: bill, stand } = result
  const ceiling = priceCeiling(result)
  if (!credit && ceiling !== null && price > ceiling) throw Error('Happy hour holds today’s price at $1.85 or less.')
  for (const batch of bill.batches ?? []) batch.active = activePerks(stand, { ...plan, price, flavor: batch.flavor })
}

function answerNoon(result: DayResult, market: Market, limit: number, call: NoonCall = { kind: 'hold' }, credit: boolean) {
  const { quote: bill, stand } = result
  const noon = result.noon = { sold: result.sold, sales: { ...result.sales }, left: bill.available - result.sold,
    price: onSale(result).price, purchases: emptyInventory(), spend: 0 }
  const batches = bill.batches ?? []
  if (call.kind === 'price') {
    post(result, call.price, credit)
    noon.price = call.price
  }
  if (call.kind === 'more') {
    const batch = batches.find(b => b.flavor === call.flavor)
    if (!batch) throw Error('Choose a pitcher on your cart.')
    if (call.cups < 1 || call.cups > limit) throw Error('Make no more cups than there are people to come.')
    const order = restock(result, market, call.flavor, call.cups)
    if (!credit && order.spend > money(stand.cash - bill.spend + takingsAt(result, result.sold))) throw Error('Not enough cash to make that many.')
    Object.assign(noon, { purchases: order.purchases, spend: order.spend })
    for (const key of ingredients) {
      stand.inventory[key] = units(stand.inventory[key] + order.purchases[key])
      bill.purchases[key] = units(bill.purchases[key] + order.purchases[key])
    }
    bill.spend = money(bill.spend + order.spend)
    bill.flavorCost = money(bill.flavorCost + order.flavorCost)
    bill.available += call.cups
    batch.cups += call.cups
    batch.flavorCost = money(batch.flavorCost + order.flavorCost)
  }
}

// Every price the cart showed, with the cups sold before each went up.
export function postings({ plan, noon, prices }: DayResult) {
  return [{ sold: 0, price: plan.price }, ...(prices ?? (noon ? [noon] : []))]
}

// What the first so many sales brought in.
export function takingsAt(result: DayResult, sold: number) {
  const posted = postings(result)
  return money(posted.reduce((total, { sold: from, price }, i) =>
    total + Math.max(0, Math.min(sold, posted[i + 1]?.sold ?? sold) - from) * price, 0))
}

// What the cart shows now. Before anything changes it is just the order.
export function onSale(result: DayResult): Plan {
  const { plan, noon, prices, quote: bill } = result
  if (!noon && !prices?.length) return plan
  const { batches } = bill
  return { ...plan, price: postings(result).at(-1)!.price, cups: bill.available,
    ...(plan.second && batches?.[1] ? { second: { ...plan.second, cups: batches[1].cups } } : {}) }
}

// What the sign said when the person at this place in line got there.
export function askedOf({ results, noon }: Resolution, seat: number, index: number) {
  const { plan, noon: half, prices } = results[seat]
  if (prices) return prices.findLast(p => p.at <= index)?.price ?? plan.price
  return half && noon !== undefined && index >= noon ? half.price : plan.price
}

// Somebody you invited who found nothing left rates the visit at zero.
export function rating(total: number, sold: number, letDown = 0) {
  return sold + letDown ? Number((total / (sold + letDown)).toFixed(4)) : 0
}

interface Night { seed: number; day: number; weather: Weather; next?: Market; stands: number }

function close(result: DayResult, seat: number, night: Night) {
  const { stand, sold, plan, quote: bill, letDown = 0 } = result
  const { next } = night
  if (modern(plan)) {
    const previous = stand.streaks
    stand.streaks = {}
    for (const batch of bill.batches ?? []) stand.streaks[batch.flavor] = (previous?.[batch.flavor] ?? 0) + 1
    if (!plan.cups) delete stand.lastFlavor
  }
  result.revenue = takingsAt(result, sold)
  const rated = rating(result.satisfaction, sold, letDown)
  result.satisfaction = rating(result.satisfaction, sold)
  stand.cash = money(stand.cash + result.revenue - bill.spend)
  if (plan.cups) stand.lastFlavor = plan.flavor
  for (const key of ingredients) {
    stand.inventory[key] = units(stand.inventory[key] - sold * plan.recipe[key])
  }
  if (modern(plan) && next) {
    const { kept, ...overnight } = storeOvernight(stand.inventory, roomFor(plan), next.weather)
    result.overnight = overnight
    stand.inventory = kept
    const { loss, chance } = antRisk(kept.sugar, !!stand.jars, night.weather)
    if (levered(plan) && loss && randomStream(night.seed, night.day, 0x0a175000 + seat)() * 100 < chance) {
      overnight.lost.sugar = loss
      kept.sugar = units(kept.sugar - loss)
    }
  }
  delete stand.invited
  if (plan.flyer && next) stand.invited = { flavor: plan.flyer, ...guestRange(next.visitors / night.stands) }
  if (plan.cups) stand.reputation = closingReputation(stand.reputation, rated, sold + letDown, plan.edition)
}

// Serve the line up to noon, or all of it. A visitor uses the same draws
// whatever was decided, so nobody who was already served depends on a later
// price or on the noon call.
function trade(seed: number, market: Market, stands: Stand[], plans: Plan[], half: boolean, mode: Replay = 'normal', asked?: number) {
  if (stands.length !== plans.length || !stands.length || stands.length > 4) {
    throw new Error('Each stand needs one plan for a one to four stand market.')
  }
  const results = stands.map((stand, i) => prepare(stand, market, plans[i]))
  const unboosted = mode === 'withoutPlayerBoosts' ? asked! : null
  const credit = mode === 'normal' ? undefined : asked
  const current = plans[0].edition !== undefined
  const usual = visitorsFor(seed, market, stands.length, current)
  const expected = levered(plans[0]) ? invite(seed, market, stands, usual) : usual
  const noon = levered(plans[0]) ? Math.floor(expected.length * morningShare) : undefined
  const { line, turn } = surprise(seed, market, stands.length, usual, expected)
  const draw = randomStream(seed, market.day, 4)
  const guest = randomStream(seed, market.day, 0x3f1ae600)
  const changes = plans.flatMap(plan => plan.prices ?? [])
  for (const [i, visitor] of line.entries()) {
    for (const [seat, result] of results.entries()) {
      const next = result.prices && result.plan.prices?.findLast(c => c.at === i)
      // A price you put back before anybody was served never changed.
      if (!next || next.price === signOf(result)) continue
      post(result, next.price, credit === seat)
      result.prices!.push({ at: i, sold: result.sold, price: next.price })
    }
    if (i === noon) {
      if (half) break
      for (const [seat, result] of results.entries()) {
        if (result.plan.cups) answerNoon(result, market, noonLimit(market, expected.length - i), plans[seat].noon, credit === seat)
      }
    }
    const change = changes.find(c => c.at <= i && i < arriving(c))
    serve(visitor, results, visitor.flyer === undefined && !visitor.bus ? draw : guest, current, unboosted, change && {
      seen: results.map(r => r.plan.prices ? signed(r, r.plan.prices.findLast(c => arriving(c) <= i)?.price ?? r.plan.price) : r),
      heading: mode === 'normal' ? change.underway![i - change.at].seat : undefined,
    })
  }
  return { results, line, noon, turn, expected: expected.length }
}

// A replay asks what one seat would have done differently. It waives that
// seat's budget and the Happy hour promise, which only bind a real order.
export type Replay = 'normal' | 'whatIf' | 'withoutPlayerBoosts'

export function resolveDay(seed: number, market: Market, stands: Stand[], plans: Plan[], mode: Replay = 'normal', lastDay = false, seat = 0): Resolution {
  const { results, line, noon, turn } = trade(seed, market, stands, plans, false, mode, seat)
  const next = !lastDay && modern(plans[0]) ? marketFor(seed, market.day + 1, stands.length) : undefined
  results.forEach((result, i) => close(result, i, { seed, day: market.day, weather: market.weather, next, stands: stands.length }))
  return { results, visits: line, ...(noon === undefined ? {} : { noon }), ...(turn ? { turn } : {}) }
}

// The day so far, with the money already in the till.
export function resolveMorning(seed: number, market: Market, stands: Stand[], plans: Plan[]): Resolution {
  const { results, line, expected, noon = expected } = trade(seed, market, stands, plans, true)
  for (const result of results) {
    const { stand, sold, quote: bill } = result
    result.revenue = takingsAt(result, sold)
    result.satisfaction = rating(result.satisfaction, sold)
    stand.cash = money(stand.cash - bill.spend + result.revenue)
  }
  return { results, visits: line.slice(0, noon), noon, waiting: expected - noon }
}
