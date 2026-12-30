import { defaultBalanceConfig } from '../balance'
import { _effectiveWtp, calculateSellableCups, customerCountForWeather, emptyInventory } from '../engine'
import type { Recipe, Weather } from '../types'
import { announced, crowdOf, events, noonLimit } from './events'
import { closingReputation, fatigue, flavorInfo, guestRange, levered, modern as isModern, neighborhood, noonMarkup, onSale, pairs, perkInfo, postings, priceCeiling, quote, rating, resolveDay, ratePercent, restock, supplySavings, takingsAt, tastePanel } from './market'
import type { Replay } from './market'
import { announcement, applyPick, batchLimit, gearFor, isPerson, prepareOrder, prices, purchaseCost, rivalOrder, scoutFee, today, variants } from './season'
import { ants, antRisk, cooling, gearPrice, roomIn, spoilage, storage, storeOvernight } from './storage'
import type { Day, Season } from './season'
import { flavors, flexible } from './types'
import type { DayResult, Equipment, Perk, Plan, Stand } from './types'

const keys = ['lemons', 'sugar', 'ice'] as const
export const cents = (n: number) => Math.round(n * 100) / 100
export const dollars = (n: number) => '$' + n.toFixed(2)
export const people = (n: number) => n === 1 ? '1 person' : n + ' people'
export const counted = (n: number, one: string) => n + ' ' + one + (n === 1 ? '' : 's')
const mix = (plan: Plan) => keys.map(k => plan.recipe[k]).join(' / ')
const skies: Record<Weather, string> = { sunny:'sunny', hot:'hot', cloudy:'cloudy', raining:'rainy' }
const average = (samples: Recipe[]) => keys.map(k =>
  (samples.reduce((n,taste) => n + taste[k],0) / samples.length).toFixed(1)).join(' / ')

export const equipment: Record<Equipment, {name: string; description: string}> = {
  cooler: { name:'Refrigerator', description:'Keep up to ' + storage.lemons + ' lemons fresh and ' +
    storage.ice + ' ice cubes frozen. Switch on for $' + storage.power.toFixed(2) + ' per night.' },
  fridge: { name:'Fridge', description:'Keep up to ' + cooling.fridge.lemons + ' lemons fresh for ' + cooling.fridge.power * 100 + '¢ a night. It has no ice tray.' },
  chest: { name:'Freezer', description:'Keep up to ' + cooling.chest.lemons + ' lemons and ' + cooling.chest.ice + ' ice for ' +
    cooling.chest.power * 100 + '¢ a night. It pays off in longer markets.' },
  jars: { name:'Sealed jars', description:'Keep ants out of ' + ants.jarred + ' sugar for the rest of the run.' },
  pitcher: { name:'Second pitcher', description:'Split your cups between two flavors. Use one base mix and one price. Each flavor can sell out.' },
  tasting: { name:'Tasting kit', description:'Measure the crowd at closing. From tomorrow, sample eight local tastes before you mix.' },
}

// Since edition 5 each appliance does one job.
export function gearInfo(key: Equipment, edition: Plan['edition']) {
  if (!flexible(edition) || (key !== 'fridge' && key !== 'chest')) return equipment[key]
  const { lemons, ice, power } = roomIn(key, edition)
  return { name: equipment[key].name, description: (key === 'fridge' ? 'Keep up to ' + lemons + ' lemons fresh' : 'Keep up to ' + ice + ' ice frozen') +
    ' for ' + Math.round(power * 100) + '¢ a night. ' + (key === 'fridge' ? 'Pays off when you stock lemons ahead.' : 'Pays off when you stock ice ahead or often have cups left.') }
}

export function reputationHint(reputation: number) {
  const difference = Math.round((_effectiveWtp(2.5, reputation) - 2.5) * 100)
  return 'Rep ' + reputation + ' · ' + (difference === 0 ? 'Standard budgets' :
    (difference > 0 ? '+' : '−') + Math.abs(difference) + '¢ on a $2.50 budget')
}

export function reputationTrail(day: Day, seat = 0) {
  const opening = day.starting[seat].reputation
  let total = 0, sold = 0
  let letDown = 0
  return day.visits.map((v, i) => {
    if (v.winner === seat) {
      total += v.satisfaction
      sold++
    }
    if (v.flyer === seat && v.outOfStock.includes(seat)) letDown++
    if (day.waiting === undefined && i === day.visits.length - 1) return day.results[seat].stand.reputation
    const rated = sold + letDown
    return rated ? closingReputation(opening, rating(total, sold, letDown), rated, day.results[seat].plan.edition) : opening
  })
}

export function morning(run: Season, plan: Plan, pick: Perk | null) {
  const market = today(run)
  const stand = prepareOrder(run, plan, pick)
  const bill = quote(stand, market, plan)
  const cost = purchaseCost(plan)
  const fee = pick ? variants[run.config.variant].price : 0
  const yesterday = run.history.at(-1)?.market
  const supplies = keys.map(key => {
    const price = market.prices[key]
    const { min, max } = defaultBalanceConfig.marketPriceBands[key]
    const rank = (price - min) / (max - min)
    const delta = yesterday ? Math.round((price - yesterday.prices[key]) * 100) : null
    const trend = delta === null ? '' : delta === 0 ? ' · flat' : ' · ' + (delta > 0 ? '+' : '−') + Math.abs(delta) + '¢'
    return { key, price, band: rank < 1/3 ? 'Low' : rank > 2/3 ? 'High' : 'Usual', trend }
  })
  const most = batchLimit(stand, market, plan)
  const limit = most ? 'You can stock up to ' + most + (most === 1 ? ' cup' : ' cups') : 'You can’t afford any cups'
  // With ingredients to spare, only flavoring can hold back a batch that
  // Classic would allow. Say so, since switching is the way out.
  const plain: Plan = { ...plan, flavor:'classic', second:undefined }
  const flavoring = [plan.flavor, ...(plan.second ? [plan.second.flavor] : [])].filter(f => flavorInfo[f].cost)
    .map(f => flavorInfo[f].name + ' flavoring costs ' +
      Math.round(quote(stand, market, { ...plain, flavor:f, cups:1 }).flavorCost * 100) + '¢ a cup. ')
  const limitReason = flavoring.length && calculateSellableCups(stand.inventory, plan.recipe) > most &&
    batchLimit(stand, market, plain) > most ? flavoring.join('') + 'Classic has no added cost.' : ''
  const modern = isModern(plan)
  // A crowd that came for an event says little about an ordinary day, but a lot
  // about the next time.
  const news = announced(market.event)
  const poured = run.history.filter(d => d.results[0].plan.cups && (modern || d.results[0].plan.edition === plan.edition))
  const history = poured.filter(d => d.market.weather === market.weather && !announced(d.market.event))
  const repeats = news ? poured.filter(d => d.market.event === market.event) : []
  // The order is reversible until opening. Never reveal samples for a kit
  // that can still be returned, or turn past unmeasured days into readings.
  const samples = history.filter(d => !modern || d.results[0].stand.tasting).flatMap(d => d.visits.map(v => v.taste))
  const panel = modern && run.stands[0].tasting ? run.sealed?.panel ?? tastePanel(run.config.seed, market, run.stands.length) : []
  const taste = [panel.length ? 'Morning sample (' + panel.length + ') · ' + average(panel) : '',
    samples.length ? (news ? 'Ordinary days' : 'Average preference') + ' (' + samples.length + ' visits) · ' + average(samples) : ''].filter(Boolean).join('\n')
  const recipes = [...repeats.reverse(), ...history.reverse()].map(day => {
    const r = day.results[0]
    const { event, weather } = day.market
    const name = event ? events[event].name + (announced(event) ? ', ' + skies[weather] : '') + ' · ' : ''
    return { day:day.market.day, recipe:r.plan.recipe, label: 'Day ' + day.market.day + ' · ' + name + mix(r.plan) +
      ' · ' + r.sold + ' sold · ' + (r.sold ? Math.round(r.satisfaction*100) + '% happy' : 'no ratings') }
  })
  const gear = modern ? gearFor(run).map(key => ({
    key, price: gearPrice(key, plan.edition), owned: !!run.stands[0][key], ...gearInfo(key, plan.edition),
  })) : (['press','freezer','tasting'] as const).map(key => ({
    key, price: prices[key], owned: key === 'tasting' ? !!run.stands[0].tasting : run.stands[0].perks.includes(key) || pick === key,
    ...key === 'tasting' ? equipment.tasting : perkInfo[key],
  }))
  const scout = plan.scout
  // A person may not have ordered yet, so a scout can only bring back what
  // they did yesterday. Computer rivals have already committed to today.
  const human = run.stands.length > 1 && isPerson(run, 1)
  const report = !scout ? null : human ? run.history.at(-1)!.results[scout].plan : rivalOrder(run, scout, modern ? plan.edition : 2).plan
  const split = report?.second
  const menu = report && split ? (report.cups-split.cups) + ' ' + report.flavor + ' + ' + split.cups + ' ' + split.flavor :
    report?.flavor
  const intel = !scout || !report ? '' : human ? 'Yesterday ' + run.stands[scout].name + (report.cups ? ' stocked ' + menu +
    ' · ' + report.cups + (report.cups === 1 ? ' cup' : ' cups') + ' at $' + report.price.toFixed(2) +
    '. Mix ' + mix(report) + ' (lemons / sugar / ice).' : ' stayed closed.') : run.stands[scout].name + (report.cups ? ' will sell ' + menu +
    ' · ' + report.cups + (report.cups === 1 ? ' cup' : ' cups') + ' at $' + report.price.toFixed(2) + '.' +
    (yesterday ? ' Last mix ' + mix(run.history.at(-1)!.results[scout].plan) + ' (lemons / sugar / ice).' : '') : ' will be closed.')
  const scouting = {
    open: run.stands.length > 1 && (!human || !!yesterday),
    hint: human ? (yesterday ? 'See yesterday’s full order, including the mix. One report a day.' : 'Scouting opens on day two, once there is an order to see.') :
      'See today’s flavor, price and batch' + (yesterday ? ' plus yesterday’s mix' : '') + '.',
    subject: human ? 'yesterday’s order' : 'today’s order',
  }
  const combos = plan.edition ? pairs.map(({a,b,condition}) => ({
    a,b, name: perkInfo[a].name + ' + ' + perkInfo[b].name,
    detail: 'Up to 12¢ more from ' + condition + '.',
    active: (bill.batches ?? [bill]).some(batch => batch.active.includes(a) && batch.active.includes(b)),
  })) : []
  const spend = Math.round((bill.spend + cost + fee) * 100)
  const breakEven = !spend ? 0 : plan.price ? Math.ceil(spend / Math.round(plan.price*100)) : null
  const wear = Object.fromEntries(flavors.map(f => [f, modern ? Math.round(100 * fatigue(stand, f)) : 0]))
  const move = modern ? announcement(run)?.message ?? '' : ''
  const forecast = modern ? market.tomorrow : undefined
  const levers = levered(plan)
  const risk = !forecast ? '' : 'Overnight, 10–25% of spare lemons spoil with the weather. Ice melts. ' +
    (levers ? 'Ants may come for sugar above ' + antRisk(0, !!stand.jars, market.weather).safe + '.' : 'Sugar keeps.')
  const left = emptyInventory()
  for (const k of keys) left[k] = Math.max(0, Math.round((stand.inventory[k] + bill.purchases[k] - plan.cups * plan.recipe[k]) * 10) / 10)
  const { saved } = storeOvernight(left, storage, forecast?.likely ?? 'sunny')
  const protectedValue = cents(saved.lemons * market.prices.lemons + saved.ice * market.prices.ice)
  const protection = 'Up to ' + storage.lemons + ' lemons and ' + storage.ice + ' ice. If you sell out and the forecast holds, ' +
    'you’ll save $' + protectedValue.toFixed(2) + ' in stock at today’s prices.'
  // The same estimate for each appliance on hand, including one in this order.
  const cold = (levers && forecast ? ['fridge','chest'] as const : []).filter(key => stand[key]).map(key => {
    const room = roomIn(key, plan.edition)
    const { lemons, ice, power } = room
    const { saved } = storeOvernight(left, room, forecast?.likely ?? 'sunny')
    const value = cents(saved.lemons * market.prices.lemons + saved.ice * market.prices.ice)
    return { key, name: equipment[key].name, power, value, detail: 'Keeps ' + [lemons && lemons + ' lemons', ice && ice + ' ice'].filter(Boolean).join(' and ') +
      '. Saves about ' + dollars(value) + ' tonight if you sell out and the forecast holds.' }
  })
  const bite = antRisk(left.sugar, !!stand.jars, market.weather)
  const sugar = !levers || !forecast ? '' : bite.loss ?
    'Ants · ' + bite.chance + '% chance of losing ' + bite.loss + ' sugar tonight if you sell out' :
    'Ants leave the first ' + bite.safe + ' sugar alone'
  const flyer = levers && forecast ? {
    price: prices.flyer,
    ranges: (['hot','sunny','cloudy','raining'] as Weather[]).map(weather => ({
      weather, odds: forecast.odds[weather], ...guestRange(customerCountForWeather(weather, run.stands.length) / run.stands.length),
    })),
  } : null
  const guests = stand.invited ? 'Your ' + flavorInfo[stand.invited.flavor].name + ' flyers bring ' + stand.invited.low + ' to ' +
    stand.invited.high + ' extra people today. They try you first.' : ''
  return { ...(levers ? { levers: { cold, sugar, flyer, guests } } : {}), gear, cost, supplies, limit, limitReason, recipes, taste, intel, scoutPrice:scoutFee(plan), scouting, combos, breakEven,
    wear, news:move, risk, spoilage, power:storage.power, protectedValue, protection, reputation:reputationHint(stand.reputation),
    pitcher:!!stand.pitcher, cooler:!!stand.cooler, tasting:!!stand.tasting }
}

// Weighted cost of base ingredients left after sales. Extras pay full price.
// Charge discarded flavoring and investments immediately. Reconcile the
// rounded pantry balances so the daily results add up to the final score.
export function accounts(run: Season, seat = 0) {
  const basis = emptyInventory()
  let previous = 0
  return run.history.map(day => {
    const r = day.results[seat]
    const start = day.starting[seat]
    const brought = previous
    let spoiled = 0, ingredients = 0
    for (const k of keys) {
      // A noon restock pays its own markup. The rest is this morning's order.
      const late = r.noon?.purchases[k] ?? 0
      const bought = r.quote.purchases[k] - late
      const extra = r.plan.cups ? r.plan.extra?.[k] ?? 0 : 0
      const stock = start.inventory[k] + bought + late
      const paid = day.market.prices[k] * (extra + (bought - extra) * ratePercent(r.quote.active,k) / 100 + late * noonMarkup)
      if (stock && r.overnight) spoiled += (basis[k] + paid) * r.overnight.lost[k] / stock
      if (stock) ingredients += (basis[k] + paid) / stock * r.plan.recipe[k]
      basis[k] = stock ? (basis[k] + paid) * r.stand.inventory[k] / stock : 0
    }
    const value = cents(keys.reduce((sum,k) => sum + basis[k],0))
    const pantry = day.market.day === run.config.days ? 0 : value
    const change = cents(r.stand.cash - start.cash)
    const profit = cents(change + pantry - previous)
    previous = pantry
    const waste = r.quote.batches ?
      cents(r.quote.batches.reduce((sum,b) => sum + b.flavorCost * (1 - (r.sales?.[b.flavor] ?? 0) / b.cups), 0)) :
      r.plan.cups ? cents(r.quote.flavorCost * (1 - r.sold / r.plan.cups)) : 0
    return { profit, change, pantry, brought, waste, expired: cents(value - pantry), purchases: purchaseCost(r.plan),
      // What a cup cost at the prices you paid, some of them days ago.
      cup: r.plan.cups ? cents(ingredients + r.quote.flavorCost / r.quote.available) : null,
      ...(isModern(r.plan) ? { spoiled: cents(spoiled), power: r.overnight?.power ?? 0 } : {}) }
  })
}

// Run the day again with one thing changed. Exactly the same people come by
// in the same order. Money is no object to the seat in question, so judge the
// result by its sales, bill and stock rather than its cash.
export function again(run: Season, day: Day, seat: number, mode: Replay, edit: Partial<Plan> = {}, change: Partial<Stand> = {}) {
  const stands: Stand[] = day.starting.map((s,i) => {
    const before = applyPick(s,day.picks[i],variants[run.config.variant].price)
    const { stand,plan } = day.results[i]
    return { ...before, pitcher:stand.pitcher, perks:stand.perks, cash:cents(before.cash-purchaseCost(plan)), ...(i === seat ? { cash:1e6, ...change } : {}) }
  })
  const plans = day.results.map((r,i) => i === seat ? { ...r.plan, ...edit } : r.plan)
  return { ready: stands[seat], result: resolveDay(run.config.seed, day.market, stands, plans, mode, day.market.day === run.config.days, seat).results[seat] }
}

// What a day's trade was worth, with the stock still on hand in the morning
// valued at today's prices. After the last close stock is worth nothing.
export function dayValue(run: Season, day: Day, r: DayResult) {
  return r.revenue - r.quote.spend + (day.market.day === run.config.days ? 0 : pantryValue(day, r))
}
const pantryValue = (day: Day, r: DayResult) => keys.reduce((sum,k) => sum + r.stand.inventory[k] * day.market.prices[k], 0)

// What the panel may say at noon. Every number here is something anybody
// could count from the boardwalk. Budgets and tastes stay with the customers.
export function noonView(half: Day) {
  const me = half.results[0]
  const waiting = half.waiting ?? 0
  const limit = noonLimit(half.market, waiting)
  const cash = me.stand.cash
  const most = (flavor: Plan['flavor']) => {
    const costs: number[] = []
    while (costs.length < limit) {
      const { spend } = restock(me, half.market, flavor, costs.length + 1)
      if (spend > cash) break
      costs.push(spend)
    }
    return costs
  }
  const passed = [
    me.tooPricey ? people(me.tooPricey) + ' found it too pricey' : '',
    me.soldOut ? people(me.soldOut) + ' found you sold out' : '',
    me.lostToRival ? people(me.lostToRival) + ' liked it but bought elsewhere' : '',
  ].filter(Boolean)
  return {
    // Anybody on the boardwalk has heard about the bus by now.
    news: half.market.event === 'bus' ? events.bus.news : '',
    waiting, cash, price: onSale(me).price, ceiling: priceCeiling(me), passed,
    stands: half.results.map(r => ({
      name: r.stand.name, price: onSale(r).price, sold: r.sold, left: r.quote.available - r.sold, cups: r.plan.cups,
      drinks: (r.plan.cups ? r.quote.batches ?? [] : []).map(b => ({
        flavor: b.flavor, sold: r.sales?.[b.flavor] ?? 0, left: b.cups - (r.sales?.[b.flavor] ?? 0) })),
    })),
    // costs[n - 1] is the price of making n more.
    more: (me.quote.batches ?? []).map(b => ({ flavor: b.flavor, costs: most(b.flavor) })),
  }
}

export interface Verdict { title: string; detail: string; gain: number | null }

// The mix every market starts with, so a fair yardstick for changing it.
const plain: Recipe = { lemons: 2, sugar: 2, ice: 2 }

// The one mix closest to everybody who came by.
function favoriteMix(day: Day): Recipe {
  const typical = (k: keyof Recipe) => day.visits.reduce((n,v) => n + v.taste[k],0) / day.visits.length
  const tenth = (n: number) => Math.round(n * 10) / 10
  return { lemons: tenth(typical('lemons')), sugar: tenth(typical('sugar')), ice: Math.round(typical('ice')) }
}

// The mix this street likes in this weather when nothing is going on.
function usualMix({ config: { seed } }: Season, { weather }: Day['market']): Recipe {
  const { idealRecipe } = defaultBalanceConfig.weatherProfiles[weather]
  const bias = neighborhood(seed)
  const tenth = (n: number) => Math.round(n * 10) / 10
  return { lemons: tenth(idealRecipe.lemons + bias.lemons), sugar: tenth(idealRecipe.sugar + bias.sugar), ice: idealRecipe.ice }
}

// What another mix would have done at the same prices, with the same crowd.
// When an event changed their taste, that includes the mix for an ordinary day.
export function mixes(run: Season, day: Day, seat = 0) {
  const me = day.results[seat]
  if (run.sealed || !me.plan.cups || !day.visits.length) return null
  const row = (r: DayResult) => ({ won: day.visits.length - r.tooPricey, value: dayValue(run, day, r) })
  const pour = (recipe: Recipe) => row(again(run, day, seat, 'whatIf', { recipe }).result)
  const { taste } = crowdOf(day.market)
  return { crowd: day.visits.length, yours: row(me), plain: pour(plain), favorite: pour(favoriteMix(day)),
    ...(keys.some(k => taste[k]) ? { usual: pour(usualMix(run, day.market)) } : {}) }
}

// What changing the price and making more did, each against leaving it alone.
export function verdicts(run: Season, day: Day, seat = 0) {
  const me = day.results[seat]
  const call = me.plan.noon
  const morning = (r: DayResult) => ({ sold: r.noon?.sold ?? 0, revenue: takingsAt(r, r.noon?.sold ?? 0) })
  const later = (r: DayResult) => ({ sold: r.sold - morning(r).sold, revenue: cents(r.revenue - morning(r).revenue) })
  const sales = ({ sold, revenue }: { sold: number; revenue: number }) => sold ? sold + ' sold after noon for ' + dollars(revenue) : 'Nothing sold after noon'
  // Leftover ingredients are worth something every night but the last.
  const stock = (r: DayResult) => day.market.day === run.config.days ? 0 : cents(pantryValue(day, me) - pantryValue(day, r))
  const gain = (r: DayResult) => cents(dayValue(run, day, me) - dayValue(run, day, r))
  const step = (from: number, to: number) => 'You ' + (to < from ? 'cut' : to > from ? 'raised' : 'kept') + ' the price ' + (to === from ? 'at ' : 'to ') + dollars(to)
  let noon: Verdict | null = null
  if (me.noon && call?.kind === 'hold' && !me.prices) noon = { title: 'You held at noon', detail: sales(later(me)) + '.', gain: null }
  if (me.noon && call && call.kind !== 'hold') {
    const { result } = again(run, day, seat, 'whatIf', { noon: { kind: 'hold' } })
    const carried = call.kind === 'more' ? stock(result) : 0
    const held = later(result)
    noon = {
      title: call.kind === 'more' ? 'You made ' + call.cups + ' more for ' + dollars(me.noon.spend) : step(me.plan.price, call.price),
      detail: sales(later(me)) + (me.prices ? '. Without them you’d have sold ' : '. Holding would have sold ') +
        (held.sold ? held.sold + ' for ' + dollars(held.revenue) : 'none') + '.' +
        (carried > 0 ? ' You kept ' + dollars(carried) + ' of the ingredients for tomorrow.' : ''),
      gain: gain(result),
    }
  }
  let prices: Verdict | null = null
  if (me.prices?.length) {
    const { result } = again(run, day, seat, 'whatIf', { prices: undefined })
    const carried = stock(result)
    prices = {
      title: me.prices.length > 1 ? 'You changed the price ' + me.prices.length + ' times' : step(me.plan.price, me.prices[0].price),
      detail: 'You sold ' + me.sold + ' for ' + dollars(me.revenue) + '. At ' + dollars(me.plan.price) + ' all day you’d have sold ' +
        result.sold + ' for ' + dollars(result.revenue) + '.' + (Math.abs(carried) < 0.01 ? '' : ' You ' +
        (carried > 0 ? 'kept ' : 'used ') + dollars(Math.abs(carried)) + ' more in ingredients.'),
      gain: gain(result),
    }
  }
  return { noon, prices }
}

// How many people each mix would have won over at the prices you charged.
function mixNote(run: Season, day: Day, seat: number) {
  const poured = levered(day.results[seat].plan) ? mixes(run, day, seat) : null
  if (!poured) return null
  const { crowd, yours: { won: yours }, usual, favorite: { won: favorite } } = poured
  const { won: plain } = usual ?? poured.plain
  const yardstick = usual ? 'An ordinary ' + skies[day.market.weather] + ' day’s mix' : 'Plain 2 / 2 / 2'
  const note = yours === plain && yours === favorite ? 'At this price the mix made no difference.' :
    favorite > yours ? 'The mix closest to the crowd’s taste would have won over ' + (favorite - yours) + ' more.' :
    'No single mix closer to the crowd’s taste would have won over more.'
  return { crowd, yours, yardstick, plain, favorite, note }
}

// Where the profit came from. Cash can grow on a day that lost money, when
// the cups were made from ingredients paid for earlier.
function profitNote(run: Season, day: Day, seat: number) {
  const me = day.results[seat]
  const { cup, waste, spoiled = 0, expired } = accounts(run, seat)[day.market.day - 1]
  const lost = [
    spoiled ? dollars(spoiled) + ' of ingredients spoiled, melted or went to ants' : '',
    waste ? dollars(waste) + ' of flavoring went unused' : '',
    expired ? dollars(expired) + ' of ingredients were left when the market ended' : '',
  ].filter(Boolean)
  return [
    cup === null ? '' : 'Each cup cost ' + dollars(cup) + ' to make at the prices you paid' +
      (me.sold ? ' and sold for ' + dollars(me.revenue / me.sold) + (new Set(postings(me).map(p => p.price)).size > 1 ? ' on average' : '') : '') + '.',
    lost.length ? 'Already counted above: ' + [lost.slice(0, -1).join(', '), lost.at(-1)].filter(Boolean).join(' and ') + '.' : '',
  ].filter(Boolean).join(' ')
}

// What the event did, in people anybody could have counted.
function eventNote({ market, visits, turn, results }: Day, seat: number) {
  const { event:kind } = market
  if (!kind) return undefined
  const { name:title, found } = events[kind]
  if (kind === 'bus') {
    const aboard = visits.filter(v => v.bus)
    const served = aboard.filter(v => v.winner === seat).length
    return { kind, title, detail: 'It brought ' + people(aboard.length) + ' with more to spend. ' +
      (!results[seat].plan.cups ? 'You were closed.' : served ? 'You served ' + served + '.' : 'None of them bought from you.') }
  }
  if (kind === 'shower') return { kind, title, detail: 'It sent ' + people(turn!.expected - visits.length) + ' home. ' +
    (visits.length - turn!.at) + ' came anyway, with less to spend.' }
  const crowd = visits.filter(v => v.flyer === undefined).length
  return { kind, title, detail: (crowd < visits.length ? 'Besides your guests, ' : '') + people(crowd) + ' came by, against ' + market.visitors +
    ' on an ordinary ' + skies[market.weather] + ' day. ' + found }
}

// What each of the day's levers did, in words both screens share.
export function aftermath(run: Season, day: Day, seat = 0) {
  const me = day.results[seat]
  const guests = day.visits.filter(v => v.flyer === seat)
  const served = guests.filter(v => v.winner === seat).length
  const { letDown = 0 } = me
  const flyers = !guests.length ? '' : 'Your flyers brought ' + people(guests.length) + '. ' +
    (!me.plan.cups ? 'You were closed.' : 'You served ' + (served === guests.length ? 'all of them.' : (served || 'none') + '.') +
    (letDown ? ' ' + letDown + ' found you sold out' + (letDown === 1 ? ' and' : ', and each') + ' left an unhappy rating.' : ''))
  const lost = me.overnight?.lost.sugar ?? 0
  const event = eventNote(day, seat)
  return { ...verdicts(run, day, seat), mix: mixNote(run, day, seat), profit: profitNote(run, day, seat), flyers,
    ants: lost ? 'Ants took ' + lost + ' sugar.' : '', ...(event ? { event } : {}) }
}

function perkValue(run: Season, day: Day, seat: number) {
  const me = day.results[seat]
  const { ready, result } = again(run, day, seat, 'withoutPlayerBoosts')
  const saved = supplySavings(ready, day.market, me.plan, quote(ready, day.market, me.plan))
  const sales = cents(me.revenue - result.revenue)
  if (me.sold && result.sold >= me.quote.available && sales <= 0) {
    return 'You would have sold out without your perks. There may be room to charge more.' +
      (saved > 0 ? ' They saved ' + dollars(saved) + ' on supplies.' : '')
  }
  const total = cents(saved + Math.max(0, sales))
  return total > 0 ? 'Your perks added ' + dollars(total) + ' today.' : 'Your perks added no sales today.'
}

export function feedback(run: Season, day: Day, seat = 0) {
  if (run.sealed) return run.sealed.notes
  const me = day.results[seat]
  const notes: string[] = []
  const modern = isModern(me.plan)
  if (me.plan.cups && day.visits.length) {
    const numbers = !modern || me.stand.tasting ? ' Crowd average ' + average(day.visits.map(v => v.taste)) + '.' : ''
    notes.push('Lemons / sugar / ice · You mixed ' + mix(me.plan) + '.' + numbers)
    if (modern && !me.stand.tasting && me.sold) {
      const buyers = day.visits.filter(v => v.winner === seat)
      const gaps = keys.map(key => ({ key, gap: buyers.reduce((n,v) => n + v.taste[key],0) / buyers.length - me.plan.recipe[key] }))
      const {key,gap} = gaps.sort((a,b) => Math.abs(b.gap) - Math.abs(a.gap))[0]
      notes.push(Math.abs(gap) < 0.3 ? 'Buyers liked the balance.' :
        'Buyers wanted ' + (gap > 0 ? 'more ' : 'less ') + key + '.')
    }
  }
  if (me.stand.tasting && me.plan.cups && day.visits.length) {
    const gaps = keys.map(key => ({key, gap: day.visits.reduce((n,v) => n + v.taste[key],0) /
      day.visits.length - me.plan.recipe[key]})).sort((a,b) => Math.abs(b.gap)-Math.abs(a.gap))
    const {key,gap} = gaps[0]
    notes.push('Tasting kit · ' + (Math.abs(gap) < 0.15 ? 'Close to local tastes.' :
      'Try ' + (gap > 0 ? 'more ' : 'less ') + key + (announced(day.market.event) ? ' for this crowd.' : ' in this weather.')))
  }
  const demand: Perk[] = ['local','special','reserve','loyalty']
  if (levered(me.plan)) {
    if (me.quote.active.length) notes.push(perkValue(run, day, seat))
  } else if (me.quote.active.some(p => demand.includes(p)) || (me.plan.edition &&
      pairs.some(p => me.quote.active.includes(p.a) && me.quote.active.includes(p.b)))) {
    const baseline = again(run, day, seat, 'withoutPlayerBoosts').result
    notes.push('Same crowd without your demand perks · ' + baseline.sold + ' sold vs ' + me.sold + ' with them.')
  }
  for (const {a,b} of pairs) {
    const count = me.combos?.[a + '+' + b] ?? 0
    if (count) notes.push(perkInfo[a].name + ' + ' + perkInfo[b].name + ' raised budgets on ' + counted(count, 'purchase') + '.')
  }
  day.results.forEach((r,i) => {
    if (i === seat) return
    const fans = day.visits.filter(v => v.winner === i && v.preferred === r.plan.flavor).length
    if (r.sold) notes.push(r.stand.name + ' · ' + fans + ' of ' + r.sold + ' buyers preferred ' + r.plan.flavor + '.')
  })
  return notes
}
