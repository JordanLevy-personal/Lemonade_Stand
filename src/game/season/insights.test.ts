import { expect, it } from 'vitest'
import { commitMorning, pack, planMorning, unpack } from './book'
import { accounts, feedback, morning } from './insights'
import { quote, splitBatch } from './market'
import { batchLimit, createSeason, fitPlan, offersFor, playDay, prepareOrder, starterPlan, today } from './season'
import type { Config } from './season'
import type { Plan } from './types'

const config: Config = { seed:2, days:7, variant:'draft', rivals:['premium'] }
const order: Plan = { flavor:'classic', recipe:{lemons:2,sugar:2,ice:4}, cups:4, price:2.4, edition:2 }

it('charges once, previews the real rival order and keeps purchases distinct from the draft', () => {
  const run = createSeason(config)
  const plan: Plan = {...order, equipment:'press', scout:1}
  const board = morning(run,plan,null)
  const book = { records:[], session:{...planMorning(run),draft:{plan,pick:null}} }
  const saved = unpack(pack(book))
  expect(saved.session?.run.stands[0].cash).toBe(20)
  const committed = commitMorning(saved)
  const after = committed.session!.run
  expect(unpack(pack(committed))).toEqual(committed)
  expect(board.intel).toContain(after.history[0].results[1].plan.flavor)
  expect(after.stands[0].perks).toEqual(['press'])
  expect(accounts(after)[0].purchases).toBe(13)
  expect(starterPlan(after).scout).toBeUndefined()
  expect(() => prepareOrder(after,plan,null)).toThrow()
  expect(() => prepareOrder(run,plan,'press')).toThrow()
  expect(() => prepareOrder(run,{...order,scout:2},null)).toThrow()
  expect(() => prepareOrder(run,{...order,scout:0},null)).toThrow()
  expect(() => prepareOrder(createSeason({...config,variant:'classic'}),plan,null)).toThrow()
  expect(() => playDay(run,{plan:{...plan,cups:30},pick:null})).toThrow()
})

it('accounts separately for carried ingredients, spoiled flavor and final write-off', () => {
  let run = createSeason(config)
  for (let i=0;i<7;i++) {
    const plan: Plan = i === 0 ? {...order, equipment:'freezer', flavor:'mint', price:99,
      extra:{lemons:1,ice:2,sugar:0}} : {...order, cups:0}
    run = playDay(run,{plan,pick:null})
  }
  const ledger = accounts(run)
  expect(ledger[0].waste).toBe(0.48)
  expect(ledger[0].profit).toBeCloseTo(-6.48, 1)
  expect(ledger[1].profit).toBe(0)
  expect(ledger[6].expired).toBe(ledger[0].pantry)
  expect(ledger[6].pantry).toBe(0)
  expect(ledger.reduce((n,r)=>n+r.profit,0)).toBeCloseTo(run.stands[0].cash-20,6)
})

it('explains actual pairs and gives a matching hand when a complement remains', () => {
  const run = createSeason(config)
  run.stands[0].perks = ['local','reserve']
  const next = playDay(run,{plan:order,pick:null})
  const day = next.history[0]
  expect(day.results[0].combos?.['reserve+local']).toBeGreaterThan(0)
  const original = structuredClone(next)
  expect(feedback(next,day).join(' ')).toContain('without your demand perks')
  expect(feedback(next,day).join(' ')).toContain('Small batch + Local favorite')
  const told = (count: number) => feedback(next,{ ...day, results:[{ ...day.results[0], combos:{ 'reserve+local':count } }, ...day.results.slice(1)] }).join(' ')
  expect(told(1)).toContain('raised budgets on 1 purchase.')
  expect(told(2)).toContain('raised budgets on 2 purchases.')
  expect(next).toEqual(original)
  const third = playDay(playDay(next,{plan:order,pick:null}),{plan:order,pick:null})
  expect(offersFor(third,third.stands[0])).toContain('special')
})

it('pairs supply upgrades without counting discounted inventory as extra buyers', () => {
  const run = createSeason(config)
  run.stands[0].perks = ['freezer','tour']
  run.stands[0].lastFlavor = 'classic'
  const plan: Plan = { ...order, flavor:'mint', price:1.5 }
  const day = playDay(run,{plan,pick:null}).history[0]
  const result = day.results[0]
  expect(result.sold).toBeGreaterThan(0)
  expect(result.combos?.['freezer+tour']).toBe(result.sold)
  expect(playDay(run,{plan:order,pick:null}).history[0].results[0].combos).toBeUndefined()
})

it('leaves legacy decisions intact and bases recipe history on observed weather', () => {
  const run = createSeason(config)
  const old = playDay(run,{plan:{...order,edition:undefined},pick:null})
  const next = playDay(run,{plan:order,pick:null})
  expect(old.history[0].visits[0].taste).not.toEqual(next.history[0].visits[0].taste)
  expect(morning(run,order,null).recipes).toHaveLength(0)
  expect(morning(next,order,null).recipes[0].recipe).toEqual(order.recipe)
  expect(morning(next,order,null).taste).toContain('50 visits')
  const off = playDay(run,{plan:{...order,recipe:{lemons:5,sugar:0.1,ice:0}},pick:null})
  expect(off.history[0].results[0].sold).toBeLessThan(next.history[0].results[0].sold)
})

// A player with pantry stock for six cups had 22¢, enough to flavor one.
it('says how many cups the selected flavor can really stock', () => {
  const run = createSeason(config)
  Object.assign(run.stands[0], { cash:0.22, inventory:{lemons:19.4,sugar:22,ice:0} })
  const plan: Plan = { ...order, edition:3, flavor:'strawberry', recipe:{lemons:3,sugar:3,ice:0}, cups:1 }
  const strawberry = morning(run,plan,null)
  expect(strawberry.limit).toBe('You can stock up to 1 cup')
  expect(strawberry.limitReason).toBe('Strawberry flavoring costs 18¢ a cup. Classic has no added cost.')
  const classic = morning(run,{...plan,flavor:'classic'},null)
  expect(classic.limit).toBe('You can stock up to 6 cups')
  expect(classic.limitReason).toBe('')
  run.stands[0].cash = 0.1
  expect(morning(run,plan,null).limit).toBe('You can’t afford any cups')
  // Extras are the problem here, so flavoring isn't blamed.
  expect(morning(run,{...plan,extra:{lemons:9,sugar:0,ice:0}},null).limitReason).toBe('')
})

it('counts cash with an empty pantry, and what the order already spends', () => {
  const run = createSeason(config)
  const plan: Plan = { ...order, edition:3 }
  const limit = (p: Plan) => batchLimit(prepareOrder(run,p,null),today(run),p)
  expect(limit(plan)).toBeGreaterThan(0)
  expect(limit({...plan,cups:0})).toBe(limit(plan))
  expect(limit({...plan,equipment:'tasting'})).toBeLessThan(limit(plan))
  expect(limit({...plan,extra:{lemons:10,sugar:0,ice:0}})).toBeLessThan(limit(plan))
  expect(morning(run,{...plan,flavor:'strawberry'},null).limitReason).toBe('')
  const split: Plan = {...plan,equipment:'pitcher',cups:4,second:{flavor:'mint',cups:2}}
  for (const p of [plan,split,{...plan,flavor:'mint' as const}]) {
    const stand = prepareOrder(run,p,null), n = limit(p)
    expect(quote(stand,today(run),splitBatch(p,n)).affordable).toBe(true)
    expect(quote(stand,today(run),splitBatch(p,n+1)).affordable).toBe(false)
    expect(fitPlan(stand,today(run),{...p,cups:500}).cups).toBe(Math.min(n,today(run).visitors))
  }
})
