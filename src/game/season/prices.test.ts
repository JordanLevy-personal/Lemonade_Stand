import { describe, expect, it } from 'vitest'
import { postedPrice } from '../../season/ui'
import { answerNoon, callNoon, closeDay, commitMorning, pack, planMorning, reprice, unpack } from './book'
import type { Book } from './book'
import { accounts, aftermath, dayValue, morning, reputationTrail } from './insights'
import { askedOf, takingsAt } from './market'
import { coldSavings, review } from './review'
import { createSeason, drawDays, fitPlan, offersFor, playDay, prepareOrder, purchaseCost, starterPlan, today, validPlan } from './season'
import type { Config, Season } from './season'
import { gearPrice, roomIn, switchCold } from './storage'
import { dayProgress, nextArrival, promenade } from './street'
import type { Plan, PriceChange } from './types'

const config: Config = { seed:2, days:14, rivals:['bargain','premium','seasonal'], variant:'draft', rules:5 }
const base: Plan = { edition:5, recipe:{ lemons:3, sugar:2.5, ice:4 }, price:2.5, flavor:'classic', cups:9 }
const start = (plan: Partial<Plan> = {}, run = createSeason(config)): Book =>
  ({ records:[], session:{ ...planMorning(run), draft:{ plan:{ ...base, ...plan }, pick:null } } })
const hold = { kind:'hold' } as const
const played = (book: Book) => book.session!.run.history.at(-1)!
const opened = (book: Book) => book.session!.open!

describe('a price that changes while you are open', () => {
  it('reaches only the people who have not turned up yet', () => {
    const before = commitMorning(start())
    const street = promenade(opened(before))
    for (const clock of [0, 6, 14, street.duration]) {
      const after = reprice(before, 1.6, clock)
      const at = nextArrival(street, clock)
      expect(after.session!.draft.plan.prices).toEqual([{ at, price:1.6, time:expect.closeTo(clock, 3) }])
      expect(opened(after).visits.slice(0, at)).toEqual(opened(before).visits.slice(0, at))
      const next = promenade(opened(after))
      // Nobody in view moves, and everybody who sees the new price sets out after it.
      expect(next.walks.slice(0, at)).toEqual(street.walks.slice(0, at))
      expect(next.walks.slice(at).every(w => w.start > clock - 0.001)).toBe(true)
      expect(dayProgress(next, clock)).toBeCloseTo(dayProgress(street, clock), 9)
      const who = (day: typeof before.session) => day!.open!.visits.map(({ id, preferred, budget, taste }) => ({ id, preferred, budget, taste }))
      expect(who(after.session)).toEqual(who(before.session))
    }
  })

  it('charges each person the price they saw, all day long', () => {
    const run = createSeason(config)
    run.stands[0].cash = 60
    let book = reprice(commitMorning(start({ cups:24, recipe:{ lemons:2, sugar:2, ice:3 }, price:1.6 }, run)), 1.9, 5)
    book = callNoon(book, hold)
    const { noon, duration } = promenade(opened(book))
    book = reprice(book, 1.4, noon! + 4)
    book = reprice(book, 1.2, (noon! + duration) / 2)
    const day = played(closeDay(book))
    const [me] = day.results
    expect(me.prices!.map(p => p.price)).toEqual([1.9, 1.4, 1.2])
    const paid = day.visits.flatMap((v, i) => v.winner === 0 ? [askedOf(day, 0, i)] : [])
    expect(new Set(paid).size).toBeGreaterThan(2)
    expect(me.revenue).toBeCloseTo(paid.reduce((n, p) => n + p, 0), 5)
    paid.forEach((_, i) => expect(takingsAt(me, i + 1)).toBeCloseTo(paid.slice(0, i + 1).reduce((n, p) => n + p, 0), 5))
    expect(me.stand.cash).toBeCloseTo(60 - me.quote.spend + me.revenue, 5)
    expect(postedPrice(me)).toBe('$1.60 → $1.20 · 3 changes')
    expect(reputationTrail(day).at(-1)).toBe(me.stand.reputation)
  })

  it('replaces a price nobody has seen, and forgets one you put back', () => {
    const open = commitMorning(start())
    const once = reprice(open, 2, 5)
    expect(reprice(once, 2.2, 5).session!.draft.plan.prices).toHaveLength(1)
    expect(reprice(once, 2.5, 5).session!.draft.plan.prices).toEqual([])
    expect(reprice(reprice(once, 2.2, 9), 2, 9).session!.draft.plan.prices).toEqual(once.session!.draft.plan.prices)
    expect(open.session!.draft.plan.prices).toBeUndefined()
  })

  it('stays open after noon, survives a relaunch at any point and then closes', () => {
    const open = reprice(commitMorning(start()), 2.2, 7)
    expect(open.session!.clock).toBe(7)
    expect(unpack(pack(open))).toEqual(open)
    expect(() => closeDay(open)).toThrow('not ready')
    const later = callNoon(open, { kind:'more', flavor:'classic', cups:2 })
    expect(later.session).toMatchObject({ receipt:false, clock:promenade(opened(open)).duration })
    expect(opened(later).waiting).toBeUndefined()
    expect(later.session!.run.history).toHaveLength(0)
    expect(unpack(pack(later))).toEqual(later)
    expect(() => callNoon(later, hold)).toThrow('noon call')
    const cut = reprice(later, 1.9, promenade(opened(later)).noon! + 3)
    expect(unpack(pack(cut))).toEqual(cut)
    const done = closeDay(unpack(pack(cut)))
    expect(done.session).toMatchObject({ receipt:true })
    expect(done.session!.open).toBeUndefined()
    // The closed day is the one that was showing.
    expect(played(done).visits).toEqual(opened(cut).visits)
    expect(unpack(pack(done))).toEqual(done)
    expect(() => reprice(done, 1, 0)).toThrow('not open')
    expect(() => closeDay(done)).toThrow('not ready')
  })

  it('takes a price, extra cups or both at noon', () => {
    const open = commitMorning(start())
    const more = { flavor:'classic', cups:2 } as const
    const at = opened(open).visits.length
    const both = answerNoon(open, { price:2.2, more }).session!.draft.plan
    expect(both).toMatchObject({ noon:{ kind:'more', ...more }, prices:[{ at, price:2.2 }] })
    // Extra cups cost the same whatever the new price.
    expect(answerNoon(open, { price:2.5, more }).session!.draft.plan).toMatchObject({ noon:{ kind:'more' } })
    expect(answerNoon(open, { price:2.5 }).session!.draft.plan).toEqual({ ...base, noon:hold })
    const old = commitMorning(start({ edition:4 }, createSeason({ ...config, rules:4 })))
    expect(played(answerNoon(old, { price:2.2 })).results[0].plan.noon).toEqual({ kind:'price', price:2.2 })
    expect(played(answerNoon(old, { price:2.5 })).results[0].plan.noon).toEqual(hold)
    expect(played(answerNoon(old, { price:2.5, more })).results[0].plan.noon).toEqual({ kind:'more', ...more })
    expect(() => answerNoon(old, { price:2.2, more })).toThrow('or extra cups')
    expect(() => answerNoon(answerNoon(open, { price:2.5 }), { price:2.5 })).toThrow('no noon call')
  })

  it('stops when the last person is in view', () => {
    const open = callNoon(commitMorning(start()), hold)
    expect(() => reprice(open, 1, promenade(opened(open)).duration)).toThrow('Nobody else')
  })

  it('holds a Happy hour discount to its price', () => {
    const run = createSeason(config)
    run.stands[0].perks = ['value']
    const open = commitMorning(start({ price:1.85 }, run))
    expect(() => reprice(open, 1.9, 3)).toThrow('Happy hour')
    expect(played(closeDay(callNoon(reprice(open, 1.6, 3), hold))).results[0].prices).toHaveLength(1)
  })

  it('needs edition 5 or later', () => {
    const change: PriceChange = { at:4, price:2, time:5 }
    expect(validPlan({ ...base, prices:[change] })).toBe(true)
    expect(validPlan({ ...base, edition:6, prices:[change] })).toBe(true)
    expect(validPlan({ ...base, edition:4, prices:[change] })).toBe(false)
    expect(validPlan({ ...base, prices:[change, { ...change, time:9 }] })).toBe(false)
    expect(validPlan({ ...base, prices:[change, { at:6, price:2, time:4 }] })).toBe(false)
    expect(validPlan({ ...base, prices:[{ ...change, price:-1 }] })).toBe(false)
    expect(validPlan({ ...base, noon:{ kind:'price', price:2 } })).toBe(false)
    const old: Book = start({ edition:4 }, createSeason({ ...config, rules:4 }))
    expect(() => reprice(commitMorning(old), 2, 5)).toThrow('not open')
    // An edition 4 morning saved before the afternoon could stay open.
    const { session } = commitMorning(old)
    const saved = JSON.parse(pack({ records:[], session })) as { active: Record<string, unknown> }
    delete saved.active.open
    delete saved.active.clock
    expect(unpack(JSON.stringify({ ...saved, active:{ ...saved.active, noon:true } })).session!.open).toEqual(session!.open)
  })
})

describe('what the player is told', () => {
  it('weighs every price change against keeping the first', () => {
    const run = createSeason(config)
    const prices = [{ at:5, price:2.2, time:6 }, { at:40, price:1.8, time:40 }]
    const after = playDay(run, { plan:{ ...base, prices }, pick:null })
    const kept = playDay(run, { plan:base, pick:null })
    const verdict = aftermath(after, played({ records:[], session:{ ...planMorning(run), run:after } }))
    expect(verdict.prices!.title).toBe('You changed the price 2 times')
    const value = (r: Season) => dayValue(r, r.history[0], r.history[0].results[0])
    expect(verdict.prices!.gain).toBeCloseTo(value(after) - value(kept), 1)
    expect(verdict.noon).toBeNull()
    expect(aftermath(kept, kept.history[0]).prices).toBeNull()
  })

  it('shows what the recipe did for demand without naming the best one', () => {
    const run = playDay(createSeason(config), { plan:base, pick:null })
    const { mix } = aftermath(run, run.history[0])
    const [me] = run.history[0].results
    expect(mix).toMatchObject({ crowd:run.history[0].visits.length, yours:run.history[0].visits.length - me.tooPricey })
    expect(Object.keys(mix!)).toEqual(['crowd','yours','yardstick','plain','favorite','note'])
    expect(mix!.note).toMatch(/mix/)
    const plain = playDay(createSeason(config), { plan:{ ...base, recipe:{ lemons:2, sugar:2, ice:2 } }, pick:null }).history[0]
    expect(mix!.plain).toBe(plain.visits.length - plain.results[0].tooPricey)
  })

  it('counts what each day used up, whenever it was bought', () => {
    let run = createSeason({ ...config, days:7 })
    while (run.history.length < 7) {
      const plan = { ...starterPlan(run), price:1.7, ...(run.history.length < 6 ? { extra:{ lemons:3, sugar:6, ice:0 } } : {}) }
      run = playDay(run, { plan:fitPlan(run.stands[0], today(run), plan), pick:null })
    }
    const days = accounts(run)
    days.forEach((day, i) => {
      const [{ sold, plan, quote:bill }] = run.history[i].results
      expect(plan.cups).toBeGreaterThan(0)
      expect(day.brought).toBe(days[i - 1]?.pantry ?? 0)
      expect(day.profit).toBeCloseTo(day.change + day.pantry - day.brought, 5)
      // Everything paid for was sold, spoiled, kept or left over at the end.
      const used = day.brought + bill.spend - day.spoiled! - day.pantry - day.expired
      expect(Math.abs(used - day.cup! * sold)).toBeLessThan(0.005 * sold + 0.02)
    })
    const last = days.at(-1)!
    expect(last).toMatchObject({ pantry:0 })
    expect(last.brought).toBeGreaterThan(1)
    const { profit } = aftermath(run, run.history[6])
    expect(profit).toContain('Each cup cost $' + last.cup!.toFixed(2) + ' to make at the prices you paid and sold for $1.70.')
    expect(profit).toContain('$' + last.expired.toFixed(2) + ' of ingredients were left when the market ended.')
  })
})

describe('a fridge and a freezer', () => {
  it('do different jobs and can both run', () => {
    expect(roomIn('fridge', 5).ice).toBe(0)
    expect(roomIn('chest', 5).lemons).toBe(0)
    const run = createSeason(config)
    Object.assign(run.stands[0], { cash:60, fridge:true, inventory:{ lemons:30, sugar:0, ice:30 } })
    const night = (plan: Partial<Plan>) => playDay(run, { plan:{ ...base, cups:0, ...plan }, pick:null }).stands[0]
    const both = night({ equipment:'chest', cold:'both' })
    const power = roomIn('fridge', 5).power + roomIn('chest', 5).power
    expect(both.cash).toBeCloseTo(60 - gearPrice('chest', 5) - power, 5)
    expect(both.inventory).toEqual({ lemons:30, sugar:0, ice:30 })
    expect(night({ cold:'fridge' }).inventory).toMatchObject({ lemons:30, ice:0 })
    const chilled = night({ equipment:'chest', cold:'chest' }).inventory
    expect(chilled.ice).toBe(30)
    expect(chilled.lemons).toBeLessThan(30)
    expect(() => prepareOrder(run, { ...base, cold:'both' }, null)).toThrow()
    expect(validPlan({ ...base, cold:'both' })).toBe(true)
    expect(validPlan({ ...base, edition:4, cold:'both' })).toBe(false)
    expect(purchaseCost({ ...base, cold:'both' })).toBeCloseTo(power, 5)
    const flip = (cold: Plan['cold'], unit: 'fridge' | 'chest', edition: Plan['edition'] = 5) => switchCold({ ...base, edition, cold }, unit)
    expect([flip(undefined,'chest'), flip('chest','fridge'), flip('both','chest'), flip('fridge','fridge')]).toEqual(['chest','both','fridge',undefined])
    expect(flip('chest','fridge',4)).toBe('fridge')
    // An edition 4 market keeps the freezer it bought.
    expect(roomIn('chest', 4)).toEqual({ lemons:100, ice:100, power:0.75 })
    expect(gearPrice('chest', 4)).toBe(8)
  })

  it('are described and priced for tonight', () => {
    const run = createSeason(config)
    Object.assign(run.stands[0], { cash:60, fridge:true, chest:true })
    const { gear, levers } = morning(run, { ...base, extra:{ lemons:20, sugar:0, ice:20 } }, null)
    expect(levers!.cold.map(c => c.key)).toEqual(['fridge','chest'])
    expect(levers!.cold.every(c => c.value > 0)).toBe(true)
    expect(gear[0].description).not.toContain('ice')
    expect(gear[1].description).not.toContain('lemon')
  })
})

it('keeps the books straight through a market with every new lever', () => {
  let run = createSeason({ ...config, seed:41 })
  while (run.history.length < 14) {
    const m = today(run), [me] = run.stands
    const pick = drawDays(14).includes(m.day) ? offersFor(run, me)[0] : null
    let plan: Plan = { ...starterPlan(run), price:2.35 }
    if (m.tomorrow && me.cash > 25) {
      const equipment = !me.fridge ? 'fridge' : !me.chest ? 'chest' : undefined
      const owned = { fridge:me.fridge || equipment === 'fridge', chest:me.chest || equipment === 'chest' }
      Object.assign(plan, { ...(equipment ? { equipment } : {}), extra:{ lemons:10, sugar:0, ice:12 },
        cold:owned.fridge && owned.chest ? 'both' : 'fridge' })
    }
    plan = fitPlan(prepareOrder(run,plan,pick), m, plan)
    let book: Book = { records:[], session:{ ...planMorning(run), draft:{ plan, pick } } }
    book = commitMorning(book)
    if (opened(book)) {
      book = reprice(book, 2.1, 8)
      book = callNoon(book, hold)
      book = reprice(book, 1.9, promenade(opened(book)).noon! + 5)
      book = closeDay(book)
    }
    run = book.session!.run
    for (const r of run.history.at(-1)!.results) expect(r.stand.cash).toBeGreaterThanOrEqual(0)
  }
  run.stands.forEach((s, seat) =>
    expect(accounts(run, seat).reduce((n, r) => n + r.profit, 0)).toBeCloseTo(s.cash - 20, 5))
  const { books, choices } = review(run)
  books.forEach(b => expect(b.start + b.sales - b.stock - b.gear - b.upgrades - b.flyers - b.scouting - b.power).toBeCloseTo(b.cash, 5))
  expect(choices.map(c => c.title)).toEqual(['Price changes','Recipe','Upgrades','Reputation','Fridge','Freezer'])
  expect(JSON.stringify(choices)).not.toMatch(/budget|taste/)
  const saved = coldSavings(run)
  expect(saved.lemons).toBeGreaterThan(0)
  expect(saved.ice).toBeGreaterThan(0)
})
