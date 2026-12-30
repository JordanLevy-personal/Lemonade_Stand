import { expect, it } from 'vitest'
import { exportSheet } from './book'
import { aftermath } from './insights'
import { coldSavings, review } from './review'
import { createSeason, fitPlan, playDay, prepareOrder, starterPlan, today } from './season'
import type { Config, Season } from './season'
import type { Plan } from './types'

const config: Config = { seed: 2, days: 7, rivals: ['bargain', 'premium', 'seasonal'], variant: 'draft', rules: 4 }

function play(config: Config, edit: (plan: Plan, run: Season) => Plan) {
  let run = createSeason(config)
  while (run.history.length < config.days) {
    const plan = edit(starterPlan(run), run)
    run = playDay(run, { plan: fitPlan(prepareOrder(run, plan, null), today(run), plan), pick: null })
  }
  return run
}
const busy = (plan: Plan, run: Season): Plan => {
  const day = run.history.length + 1
  const [{ cash, chest }] = run.stands
  const buy = !chest && cash >= 18 && day < 7
  return { ...plan, recipe: { lemons: 2, sugar: 2, ice: 3 }, ...(buy ? { equipment: 'chest' as const } : {}),
    ...((buy || chest) && day < 7 ? { cold: 'chest' as const, extra: { lemons: 4, sugar: 0, ice: 10 } } : {}),
    ...(cash >= 6 && !buy && day < 7 ? { flyer: 'classic' as const } : {}),
    noon: day % 2 ? { kind: 'price', price: 1.5 } : { kind: 'hold' } }
}

it.each([undefined, 4] as const)('adds up every stand to its final cash on rules %s', rules => {
  const run = play({ ...config, rules }, rules ? busy : p => p)
  const { books } = review(run)
  expect(books.map(b => b.name)).toEqual(['You', 'Pip', 'Bea', 'Sol'])
  books.forEach((b, seat) => {
    expect(b.start + b.sales - b.stock - b.gear - b.upgrades - b.flyers - b.scouting - b.power).toBeCloseTo(b.cash, 5)
    expect(b.cash).toBe(run.stands[seat].cash)
  })
})

it('explains the gap in terms that add up to it', () => {
  const run = play(config, busy)
  const { why, books: [me, ...others] } = review(run)
  const rival = others.sort((a, b) => b.cash - a.cash)[0]
  expect(why).toContain(rival.name)
  const parts = [...why.matchAll(/\$([\d.]+) (more|less)/g)].map(m => Number(m[1]) * (m[2] === 'more' ? 1 : -1))
  expect(parts[0] - parts.slice(1).reduce((n, p) => n + p, 0)).toBeCloseTo(me.cash - rival.cash, 5)
  expect(review(play({ ...config, rivals: [] }, busy)).why).toBe('')
})

it('judges each kind of choice and never reveals a budget', () => {
  const run = play(config, busy)
  const { choices } = review(run)
  expect(choices.map(c => c.title)).toEqual(['Noon calls', 'Recipe', 'Flyers', 'Reputation', 'Freezer'])
  expect(JSON.stringify(choices)).not.toMatch(/budget|taste/)
  const calls = run.history.map(d => aftermath(run, d).noon?.gain ?? 0)
  expect(choices[0].value).toBeCloseTo(calls.reduce((n, c) => n + c, 0), 1)
})

it('counts each cube a freezer kept only when it was used', () => {
  expect(coldSavings(play(config, p => p))).toEqual({ lemons: 0, ice: 0 })
  // Ice kept all week and never needed saved nothing, however many nights it lasted.
  const idle = play({ ...config, rivals: [] }, (plan, run) => run.history.length ? 
    { ...plan, cups: 0, extra: undefined, ...(run.history.length < 6 ? { cold: 'chest' as const } : {}) } :
    { ...plan, cups: 1, equipment: 'chest', cold: 'chest', extra: { lemons: 0, sugar: 0, ice: 40 } })
  expect(coldSavings(idle)).toEqual({ lemons: 0, ice: 0 })
})

it('goes into the ledger only when the market is over', () => {
  const run = play(config, busy)
  const session = { run, draft: { plan: starterPlan(createSeason(config)) }, receipt: true }
  expect(exportSheet(session).review).toEqual(review(run))
  const half = playDay(createSeason(config), { plan: starterPlan(createSeason(config)), pick: null })
  expect(exportSheet({ ...session, run: half })).not.toHaveProperty('review')
})
