import { expect, it } from 'vitest'
import { defaultBalanceConfig } from '../balance'
import { feedback, morning } from './insights'
import { quote } from './market'
import { createSeason, fitPlan, offersFor, playDay, prepareOrder, starterPlan, today } from './season'
import type { Config, Season } from './season'
import { flavors } from './types'
import type { Plan, Strategy, Variant } from './types'

// FNV-1a over the whole resolved run. These were recorded before stands could
// belong to other people. Solo saves replay decisions, so a changed hash means
// somebody's saved run would change too.
function hash(value: unknown) {
  let h = 0x811c9dc5
  for (const c of JSON.stringify(value)) h = Math.imul(h ^ c.codePointAt(0)!, 0x01000193) >>> 0
  return h.toString(16)
}

function play(config: Config) {
  let run = createSeason(config)
  const notes: unknown[] = []
  for (let day = 1; day <= config.days; day++) {
    const hand = offersFor(run, run.stands[0])
    const pick = day % 3 && run.stands[0].cash > 8 ? hand[0] ?? null : null
    const plan: Plan = { ...starterPlan(run), price: 2 + (day % 4) * 0.15 }
    if (config.variant !== 'classic' && run.stands[0].cash > 14) {
      if (day === 2) plan.equipment = 'pitcher'
      if (day === 3) plan.equipment = 'tasting'
      if (day === 5) plan.equipment = 'cooler'
    }
    if (config.rivals.length && day % 2) plan.scout = 1 + day % config.rivals.length
    if (run.stands[0].cooler && day < config.days) plan.chill = true
    if (run.stands[0].pitcher && plan.cups > 3) {
      plan.second = { flavor: plan.flavor === 'mint' ? 'classic' : 'mint', cups: 2 }
    }
    const order = fitPlan(prepareOrder(run, plan, pick), today(run), plan)
    // Counter wording is presentation. It can change without changing a run.
    notes.push({ ...morning(run, order, pick), scouting: undefined, limit: undefined, limitReason: undefined })
    run = playDay(run, { plan: order, pick })
    // These runs were recorded when a count of one still read “1 purchases”.
    notes.push(feedback(run, run.history.at(-1)!).map(note => note.replace(/ 1 purchase\.$/, ' 1 purchases.')))
  }
  return hash([run, notes])
}

it.each<[number, Config['days'], Variant, Strategy[], string]>([
  [2, 7, 'draft', ['premium'], 'b449f212'],
  [7, 7, 'classic', [], '40ca0ffb'],
  [31, 14, 'invest', ['bargain', 'premium', 'seasonal'], '21e6271c'],
  [404, 14, 'draft', ['bargain', 'seasonal'], '87a0273'],
  [5150, 7, 'invest', ['seasonal'], '3b1fd51e'],
  [90210, 14, 'draft', [], '73e43bb'],
])('replays solo market %i exactly as before', (seed, days, variant, rivals, expected) => {
  expect(play({ seed, days, variant, rivals })).toBe(expected)
})

// A morning now suggests last night's switches, and a batch that leaves cash
// for them. The orders below were made without that, and set their own.
const unplugged = (run: Season): Season => ({ ...run, history: run.history.map(day =>
  ({ ...day, results: day.results.map(r => ({ ...r, plan: { ...r.plan, cold: undefined } })) })) })

// The same for the two editions with levers, recorded before there were
// events. Between them these runs pull every lever.
function pull(config: Config) {
  let run = createSeason(config)
  const cents = (n: number) => Math.round(n * 100) / 100
  for (let day = 1; day <= config.days; day++) {
    const me = run.stands[0]
    const market = today(run)
    const { idealRecipe, baseWillingnessToPay } = defaultBalanceConfig.weatherProfiles[market.weather]
    const plan: Plan = { ...starterPlan(unplugged(run)), flavor: market.favorite, recipe: idealRecipe, price: cents(baseWillingnessToPay + 0.4) }
    const pick = me.cash > 8 ? offersFor(run, me)[0] ?? null : null
    if (day < config.days) {
      const item = (['fridge', 'pitcher', 'chest', 'jars', 'tasting'] as const).find(key => !me[key])
      if (config.variant !== 'classic' && day > 1 && me.cash > 18) plan.equipment = item
      if (me.cash > 25 && day % 2) plan.flyer = flavors[day % 3]
      if (me.fridge) plan.cold = !me.chest ? 'fridge' : config.rules === 5 ? 'both' : day % 2 ? 'chest' : 'fridge'
    }
    if (me.pitcher && plan.cups > 5) plan.second = { flavor: flavors.find(f => f !== plan.flavor)!, cups: 3 }
    const ready = prepareOrder(run, plan, pick)
    const order = fitPlan(ready, market, plan)
    if (day % 3 === 0 && quote(ready, market, order).spend + 3 < ready.cash) order.noon = { kind: 'more', flavor: order.flavor, cups: 2 }
    else if (config.rules === 4) order.noon = day % 3 === 1 ? { kind: 'hold' } : { kind: 'price', price: cents(order.price - 0.2) }
    if (config.rules === 5 && day % 2) {
      order.prices = [{ at: 4, price: cents(order.price + 0.1), time: 12 }, { at: 11, price: cents(order.price - 0.15), time: 40 }]
    }
    run = playDay(run, { plan: order, pick })
  }
  return hash(run)
}

it.each<[4 | 5, number, Config['days'], Variant, Strategy[], string]>([
  [4, 2, 14, 'draft', ['bargain', 'premium', 'seasonal'], 'f10d7c1a'],
  [4, 77, 7, 'classic', ['premium'], '31a5b9d0'],
  [5, 2, 14, 'draft', ['bargain', 'premium', 'seasonal'], 'c7baca34'],
  [5, 77, 7, 'classic', [], 'c4f6e2d4'],
  [5, 90210, 30, 'invest', ['bargain', 'seasonal'], '25c199da'],
])('replays edition %i market %i exactly as before', (rules, seed, days, variant, rivals, expected) => {
  expect(pull({ seed, days, variant, rivals, rules })).toBe(expected)
})
