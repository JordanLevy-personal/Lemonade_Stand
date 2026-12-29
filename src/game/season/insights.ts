import { defaultBalanceConfig } from '../balance'
import { _effectiveWtp, calculateSellableCups, emptyInventory } from '../engine'
import type { Recipe } from '../types'
import { closingReputation, fatigue, flavorInfo, pairs, perkInfo, quote, resolveDay, ratePercent, tastePanel } from './market'
import { announcement, applyPick, batchLimit, isPerson, prepareOrder, prices, purchaseCost, rivalOrder, scoutFee, shop, today, variants } from './season'
import { spoilage, storage, storeOvernight } from './storage'
import type { Day, Season } from './season'
import { flavors } from './types'
import type { Equipment, Perk, Plan, Stand } from './types'

const keys = ['lemons', 'sugar', 'ice'] as const
const cents = (n: number) => Math.round(n * 100) / 100
const mix = (plan: Plan) => keys.map(k => plan.recipe[k]).join(' / ')
const average = (samples: Recipe[]) => keys.map(k =>
  (samples.reduce((n,taste) => n + taste[k],0) / samples.length).toFixed(1)).join(' / ')

export const equipment: Record<Equipment, {name: string; description: string}> = {
  cooler: { name:'Refrigerator', description:'Keep up to ' + storage.lemons + ' lemons fresh and ' +
    storage.ice + ' ice cubes frozen. Switch on for $' + storage.power.toFixed(2) + ' per night.' },
  pitcher: { name:'Second pitcher', description:'Split your cups between two flavors. Use one base mix and one price. Each flavor can sell out.' },
  tasting: { name:'Tasting kit', description:'Measure the crowd at closing. From tomorrow, sample eight local tastes before you mix.' },
}

export function reputationHint(reputation: number) {
  const difference = Math.round((_effectiveWtp(2.5, reputation) - 2.5) * 100)
  return 'Rep ' + reputation + ' · ' + (difference === 0 ? 'Standard budgets' :
    (difference > 0 ? '+' : '−') + Math.abs(difference) + '¢ on a $2.50 budget')
}

export function reputationTrail(day: Day, seat = 0) {
  const opening = day.starting[seat].reputation
  let total = 0, sold = 0
  return day.visits.map((v, i) => {
    if (v.winner === seat) {
      total += v.satisfaction
      sold++
    }
    if (i === day.visits.length - 1) return day.results[seat].stand.reputation
    return sold ? closingReputation(opening, Number((total / sold).toFixed(4)), sold, day.results[seat].plan.edition) : opening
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
  const modern = plan.edition === 3
  const history = run.history.filter(d => d.market.weather === market.weather && d.results[0].plan.cups &&
    (modern || d.results[0].plan.edition === plan.edition))
  // The order is reversible until opening. Never reveal samples for a kit
  // that can still be returned, or turn past unmeasured days into readings.
  const samples = history.filter(d => !modern || d.results[0].stand.tasting).flatMap(d => d.visits.map(v => v.taste))
  const panel = modern && run.stands[0].tasting ? run.sealed?.panel ?? tastePanel(run.config.seed, market, run.stands.length) : []
  const taste = [panel.length ? 'Morning sample (' + panel.length + ') · ' + average(panel) : '',
    samples.length ? 'Average preference (' + samples.length + ' visits) · ' + average(samples) : ''].filter(Boolean).join('\n')
  const recipes = history.slice().reverse().map(day => {
    const r = day.results[0]
    return { day:day.market.day, recipe:r.plan.recipe, label: 'Day ' + day.market.day + ' · ' + mix(r.plan) +
      ' · ' + r.sold + ' sold · ' + (r.sold ? Math.round(r.satisfaction*100) + '% happy' : 'no ratings') }
  })
  const gear = modern ? shop.map(key => ({
    key, price: prices[key], owned: !!run.stands[0][key], ...equipment[key],
  })) : (['press','freezer','tasting'] as const).map(key => ({
    key, price: prices[key], owned: key === 'tasting' ? !!run.stands[0].tasting : run.stands[0].perks.includes(key) || pick === key,
    ...key === 'tasting' ? equipment.tasting : perkInfo[key],
  }))
  const scout = plan.scout
  // A person may not have ordered yet, so a scout can only bring back what
  // they did yesterday. Computer rivals have already committed to today.
  const human = run.stands.length > 1 && isPerson(run, 1)
  const report = !scout ? null : human ? run.history.at(-1)!.results[scout].plan : rivalOrder(run, scout, modern ? 3 : 2).plan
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
  const news = modern ? announcement(run)?.message ?? '' : ''
  const forecast = modern ? market.tomorrow : undefined
  const risk = forecast ? 'Overnight, 10–25% of spare lemons spoil with the weather. Ice melts. Sugar keeps.' : ''
  const left = emptyInventory()
  for (const k of keys) left[k] = Math.max(0, Math.round((stand.inventory[k] + bill.purchases[k] - plan.cups * plan.recipe[k]) * 10) / 10)
  const { saved } = storeOvernight(left, true, forecast?.likely ?? 'sunny')
  const protectedValue = cents(saved.lemons * market.prices.lemons + saved.ice * market.prices.ice)
  const protection = 'Up to ' + storage.lemons + ' lemons and ' + storage.ice + ' ice. If you sell out and the forecast holds, ' +
    'you’ll save $' + protectedValue.toFixed(2) + ' in stock at today’s prices.'
  return { gear, cost, supplies, limit, limitReason, recipes, taste, intel, scoutPrice:scoutFee(plan), scouting, combos, breakEven,
    wear, news, risk, spoilage, power:storage.power, protectedValue, protection, reputation:reputationHint(stand.reputation),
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
    let spoiled = 0
    for (const k of keys) {
      const bought = r.quote.purchases[k]
      const extra = r.plan.cups ? r.plan.extra?.[k] ?? 0 : 0
      const stock = start.inventory[k] + bought
      const paid = day.market.prices[k] * (extra + (bought - extra) * ratePercent(r.quote.active,k) / 100)
      if (stock && r.overnight) spoiled += (basis[k] + paid) * r.overnight.lost[k] / stock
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
    return { profit, change, pantry, waste, expired: cents(value - pantry), purchases: purchaseCost(r.plan),
      ...(r.plan.edition === 3 ? { spoiled: cents(spoiled), power: r.overnight?.power ?? 0 } : {}) }
  })
}

export function feedback(run: Season, day: Day, seat = 0) {
  if (run.sealed) return run.sealed.notes
  const me = day.results[seat]
  const notes: string[] = []
  const modern = me.plan.edition === 3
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
      'Try ' + (gap > 0 ? 'more ' : 'less ') + key + ' in this weather.'))
  }
  const demand: Perk[] = ['local','special','reserve','loyalty']
  if (me.quote.active.some(p => demand.includes(p)) || (me.plan.edition &&
      pairs.some(p => me.quote.active.includes(p.a) && me.quote.active.includes(p.b)))) {
    // Keep discounts and purchase costs fixed. Re-run exactly the same visitors
    // and random draws without the player's demand bonuses.
    const stands: Stand[] = day.starting.map((s,i) => {
      const before = applyPick(s,day.picks[i],variants[run.config.variant].price)
      const { stand,plan } = day.results[i]
      return { ...before, pitcher:stand.pitcher, perks:stand.perks, cash:cents(before.cash-purchaseCost(plan)) }
    })
    const baseline = resolveDay(run.config.seed, day.market, stands, day.results.map(r => r.plan), 'withoutPlayerBoosts', false, seat).results[seat]
    notes.push('Same crowd without your demand perks · ' + baseline.sold + ' sold vs ' + me.sold + ' with them.')
  }
  for (const {a,b} of pairs) {
    const count = me.combos?.[a + '+' + b] ?? 0
    if (count) notes.push(perkInfo[a].name + ' + ' + perkInfo[b].name + ' raised budgets on ' + count + ' purchases.')
  }
  day.results.forEach((r,i) => {
    if (i === seat) return
    const fans = day.visits.filter(v => v.winner === i && v.preferred === r.plan.flavor).length
    if (r.sold) notes.push(r.stand.name + ' · ' + fans + ' of ' + r.sold + ' buyers preferred ' + r.plan.flavor + '.')
  })
  return notes
}
