import { defaultBalanceConfig } from '../balance'
import { calculateSellableCups, emptyInventory } from '../engine'
import { pairs, perkInfo, quote, resolveDay, ratePercent } from './market'
import { applyPick, prepareOrder, prices, purchaseCost, rivalOrder, today, variants } from './season'
import type { Day, Season } from './season'
import type { Perk, Plan, Stand } from './types'

const keys = ['lemons', 'sugar', 'ice'] as const
const cents = (n: number) => Math.round(n * 100) / 100
const mix = (plan: Plan) => keys.map(k => plan.recipe[k]).join(' / ')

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
  const coverage = calculateSellableCups(stand.inventory,plan.recipe)
  const history = run.history.filter(d => d.market.weather === market.weather && d.results[0].plan.cups && d.results[0].plan.edition === plan.edition)
  const samples = history.flatMap(d => d.visits)
  const taste = samples.length ? 'Average preference (' + samples.length + ' visits) · ' +
    keys.map(k => (samples.reduce((n,v) => n + v.taste[k],0) / samples.length).toFixed(1)).join(' / ') : ''
  const recipes = history.slice().reverse().map(day => {
    const r = day.results[0]
    return { day:day.market.day, recipe:r.plan.recipe, label: 'Day ' + day.market.day + ' · ' + mix(r.plan) +
      ' · ' + r.sold + ' sold · ' + (r.sold ? Math.round(r.satisfaction*100) + '% happy' : 'no ratings') }
  })
  const gear = (['press','freezer','tasting'] as const).map(key => ({
    key, price: prices[key],
    owned: key === 'tasting' ? !!run.stands[0].tasting : run.stands[0].perks.includes(key) || pick === key,
    ...key === 'tasting' ? { name:'Tasting kit', description:'After each day, see the biggest gap between your mix and local tastes.' } : perkInfo[key],
  }))
  const scout = plan.scout
  const report = scout ? rivalOrder(run, scout).plan : null
  const intel = scout && report ? run.stands[scout].name + (report.cups ? ' will sell ' + report.flavor +
    ' today. Last mix: ' + (yesterday ? mix(run.history.at(-1)!.results[scout].plan) : 'no history') : ' will be closed.') : ''
  const combos = plan.edition === 2 ? pairs.map(({a,b,condition}) => ({
    a,b, name: perkInfo[a].name + ' + ' + perkInfo[b].name,
    detail: 'Up to 12¢ more from ' + condition + '.',
    active: bill.active.includes(a) && bill.active.includes(b),
  })) : []
  const spend = Math.round((bill.spend + cost + fee) * 100)
  const breakEven = !spend ? 0 : plan.price ? Math.ceil(spend / Math.round(plan.price*100)) : null
  return { gear, cost, supplies, coverage, recipes, taste, intel, scoutPrice:prices.scout, combos, breakEven }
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
    for (const k of keys) {
      const bought = r.quote.purchases[k]
      const extra = r.plan.cups ? r.plan.extra?.[k] ?? 0 : 0
      const stock = start.inventory[k] + bought
      const paid = day.market.prices[k] * (extra + (bought - extra) * ratePercent(r.quote.active,k) / 100)
      basis[k] = stock ? (basis[k] + paid) * r.stand.inventory[k] / stock : 0
    }
    const value = cents(keys.reduce((sum,k) => sum + basis[k],0))
    const pantry = day.market.day === run.config.days ? 0 : value
    const change = cents(r.stand.cash - start.cash)
    const profit = cents(change + pantry - previous)
    previous = pantry
    const waste = r.plan.cups ? cents(r.quote.flavorCost * (1 - r.sold / r.plan.cups)) : 0
    return { profit, change, pantry, waste, expired: cents(value - pantry), purchases: purchaseCost(r.plan) }
  })
}

export function feedback(run: Season, day: Day) {
  const me = day.results[0]
  const notes: string[] = []
  if (me.plan.cups && day.visits.length) {
    const taste = keys.map(key => (day.visits.reduce((n,v) => n + v.taste[key],0) / day.visits.length).toFixed(1))
    notes.push('Lemons / sugar / ice · You mixed ' + mix(me.plan) + '. Crowd average ' + taste.join(' / ') + '.')
  }
  if (me.stand.tasting && me.plan.cups && day.visits.length) {
    const gaps = keys.map(key => ({key, gap: day.visits.reduce((n,v) => n + v.taste[key],0) /
      day.visits.length - me.plan.recipe[key]})).sort((a,b) => Math.abs(b.gap)-Math.abs(a.gap))
    const {key,gap} = gaps[0]
    notes.push('Tasting kit · ' + (Math.abs(gap) < 0.15 ? 'Close to local tastes.' :
      'Try ' + (gap > 0 ? 'more ' : 'less ') + key + ' in this weather.'))
  }
  const demand: Perk[] = ['local','special','reserve','loyalty']
  if (me.quote.active.some(p => demand.includes(p)) || (me.plan.edition === 2 &&
      pairs.some(p => me.quote.active.includes(p.a) && me.quote.active.includes(p.b)))) {
    // Keep discounts and purchase costs fixed. Re-run exactly the same visitors
    // and random draws without the player's demand bonuses.
    const stands: Stand[] = day.starting.map((s,i) => applyPick(s, day.picks[i], variants[run.config.variant].price))
    stands[0] = { ...stands[0], perks:me.stand.perks, cash:cents(stands[0].cash - purchaseCost(me.plan)) }
    const baseline = resolveDay(run.config.seed, day.market, stands, day.results.map(r => r.plan), 'withoutPlayerBoosts').results[0]
    notes.push('Same crowd without your demand perks · ' + baseline.sold + ' sold vs ' + me.sold + ' with them.')
  }
  for (const {a,b} of pairs) {
    const count = me.combos?.[a + '+' + b] ?? 0
    if (count) notes.push(perkInfo[a].name + ' + ' + perkInfo[b].name + ' raised budgets on ' + count + ' purchases.')
  }
  day.results.slice(1).forEach((r,i) => {
    const fans = day.visits.filter(v => v.winner === i+1 && v.preferred === r.plan.flavor).length
    if (r.sold) notes.push(r.stand.name + ' · ' + fans + ' of ' + r.sold + ' buyers preferred ' + r.plan.flavor + '.')
  })
  return notes
}
