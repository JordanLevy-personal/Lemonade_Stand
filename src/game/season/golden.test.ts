import { expect, it } from 'vitest'
import { feedback, morning } from './insights'
import { createSeason, fitPlan, offersFor, playDay, prepareOrder, starterPlan, today } from './season'
import type { Config } from './season'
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
