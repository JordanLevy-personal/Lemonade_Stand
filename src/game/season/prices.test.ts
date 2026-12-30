import { describe, expect, it } from 'vitest'
import { postedPrice } from '../../season/ui'
import { callNoon, closeDay, commitMorning, pack, planMorning, reprice, unpack } from './book'
import type { Book } from './book'
import { accounts, aftermath, dayValue, mixes, morning, noonView, reputationTrail } from './insights'
import { askedOf, onSale, quote, takingsAt } from './market'
import { coldSavings, review } from './review'
import { createSeason, drawDays, fitPlan, offersFor, playDay, prepareOrder, purchaseCost, starterPlan, today, validPlan } from './season'
import type { Config, Season } from './season'
import { gearPrice, roomIn, switchCold } from './storage'
import { arrived, dayProgress, promenade, served } from './street'
import type { Street } from './street'
import type { Plan, PriceChange } from './types'

const config: Config = { seed:2, days:14, rivals:['bargain','premium','seasonal'], variant:'draft', rules:5 }
const base: Plan = { edition:5, recipe:{ lemons:3, sugar:2.5, ice:4 }, price:2.5, flavor:'classic', cups:9 }
const start = (plan: Partial<Plan> = {}, run = createSeason(config)): Book =>
  ({ records:[], session:{ ...planMorning(run), draft:{ plan:{ ...base, ...plan }, pick:null } } })
const hold = { kind:'hold' } as const
const played = (book: Book) => book.session!.run.history.at(-1)!
const opened = (book: Book) => book.session!.open!

// The sign over the cart at any moment, from everything the player tapped.
type Tap = { clock: number; price: number }
const signAt = (first: number, taps: Tap[], time: number) => taps.findLast(tap => tap.clock < time)?.price ?? first
const random = (seed: number) => {
  let n = seed
  return () => (n = Math.imul(n, 48271) >>> 0) / 0x100000000
}

describe('a price that changes while you are open', () => {
  it('is what everybody who reaches your counter pays, however often you tap', () => {
    let paidLate = 0, sales = 0
    for (let seed = 1; seed <= 12; seed++) {
      const draw = random(seed)
      const run = createSeason({ ...config, seed, rules:seed % 2 ? 5 : 6 })
      run.stands[0].cash = 90
      const first = 1.4 + Math.floor(draw() * 20) / 20
      let book = commitMorning(start({ edition:run.config.rules, cups:18, recipe:{ lemons:2, sugar:2, ice:3 }, price:first }, run))
      const taps: Tap[] = []
      // Bursts of taps, some of them between two frames, all day long.
      const play = () => {
        const { duration } = promenade(opened(book))
        for (let clock = opened(book).waiting === undefined ? book.session!.clock! : 0;; clock += draw() < 0.6 ? draw() * 0.3 : draw() * 9) {
          const { walks } = promenade(opened(book))
          if (clock > duration || (opened(book).waiting === undefined && walks.at(-1)!.handoff <= clock)) return
          const price = Math.round((signAt(first, taps, Infinity) + (draw() < 0.5 ? -0.05 : 0.05) * (1 + Math.floor(draw() * 4))) * 100) / 100
          book = reprice(book, Math.max(0.5, price), clock)
          taps.push({ clock, price:Math.max(0.5, price) })
          expect(onSale(opened(book).results[0]).price).toBe(Math.max(0.5, price))
        }
      }
      play()
      book = callNoon(book, hold)
      play()
      const day = played(closeDay(book)), { walks } = promenade(day), [me] = day.results
      const paid = day.visits.flatMap((v, i) => v.winner === 0 ? [{ price:askedOf(day, 0, i), ...walks[i] }] : [])
      for (const { price, handoff, start:seen } of paid) {
        expect(price).toBe(signAt(first, taps, handoff))
        if (price !== signAt(first, taps, seen)) paidLate++
      }
      sales += paid.length
      expect(me.revenue).toBeCloseTo(paid.reduce((n, p) => n + p.price, 0), 5)
      paid.forEach((_, i) => expect(takingsAt(me, i + 1)).toBeCloseTo(paid.slice(0, i + 1).reduce((n, p) => n + p.price, 0), 5))
      expect(me.stand.cash).toBeCloseTo(90 - me.quote.spend + me.revenue, 5)
      expect(reputationTrail(day).at(-1)).toBe(me.stand.reputation)
      // Everybody is still counted once at every stand that is open.
      for (const r of day.results) if (r.plan.cups) expect(r.sold + r.soldOut + r.tooPricey + r.lostToRival).toBe(day.visits.length)
    }
    expect(sales).toBeGreaterThan(60)
    expect(paidLate).toBeGreaterThan(10)
  })

  it('never moves or turns anybody already in view', () => {
    const way = ({ id, seat, direction, start, handoff, speed, target, lane, firstMiss }: Street['walks'][number]) =>
      ({ id, seat, direction, start, handoff, speed, target, lane, firstMiss })
    for (const cups of [3, 9]) for (const before of [commitMorning(start({ cups })), callNoon(commitMorning(start({ cups })), hold)]) {
      const street = promenade(opened(before))
      const from = opened(before).waiting === undefined ? street.noon! : 0
      for (let clock = from; clock < street.walks.at(-1)!.handoff; clock += 1.3) for (const price of [0.9, 2.5, 4]) {
        const next = promenade(opened(reprice(before, price, clock)))
        const seen = arrived(street, clock), done = served(street, clock)
        expect(next.walks.slice(0, done)).toEqual(street.walks.slice(0, done))
        expect(next.walks.slice(0, seen).map(way)).toEqual(street.walks.slice(0, seen).map(way))
        expect(next.walks.slice(seen).every(w => w.start > clock - 0.001)).toBe(true)
        expect(dayProgress(next, clock)).toBeCloseTo(dayProgress(street, clock), 9)
        // What they say fits the counter they are standing at.
        next.walks.slice(done, seen).forEach((w, i) => {
          const { winner, outOfStock } = opened(reprice(before, price, clock)).visits[done + i]
          expect([null, w.seat]).toContain(winner)
          expect(w.mood === 'sad').toBe(outOfStock.includes(w.seat))
        })
      }
    }
  })

  it('wins back people on the way past, and never wins anybody by going up', () => {
    let kept = 0, turned = 0, won = 0
    for (let seed = 1; seed <= 15; seed++) {
      const run = createSeason({ ...config, seed, rivals:['premium'] })
      run.stands[0].cash = 90
      const at = (price: number) => start({ cups:24, price, recipe:{ lemons:2, sugar:2, ice:3 } }, run)
      const low = 1.5, high = 2.6, clock = 9
      for (const [from, to] of [[low, high], [high, low]]) {
        const before = promenade(opened(commitMorning(at(from))))
        const { visits } = opened(reprice(commitMorning(at(from)), to, clock))
        // The same people if the new price had been there since opening.
        const { visits:always } = opened(commitMorning(at(to)))
        before.walks.slice(0, arrived(before, clock)).forEach(({ handoff, seat }, i) => {
          if (handoff <= clock || seat) return
          if (to === high) {
            if (visits[i].winner === 0) kept++
            else turned++
            expect(visits[i].winner).toBe(always[i].winner === 0 ? 0 : null)
          } else if (before.walks[i].drink === null && visits[i].winner === 0) won++
        })
      }
    }
    expect([kept, turned, won].every(n => n > 0)).toBe(true)
  })

  it('replaces a price nobody has seen, and says nothing about one you put back', () => {
    const open = commitMorning(start())
    const once = reprice(open, 2, 5)
    expect(once.session!.draft.plan.prices).toHaveLength(1)
    expect(reprice(once, 2.2, 5).session!.draft.plan.prices).toHaveLength(1)
    const back = reprice(once, 2.5, 5)
    expect(opened(back).results).toEqual(opened(open).results.map((r, i) => i ? r : { ...r, plan:back.session!.draft.plan }))
    expect(opened(back).results[0].prices).toEqual([])
    expect(promenade(opened(back)).walks).toEqual(promenade(opened(open)).walks)
    expect(open.session!.draft.plan.prices).toBeUndefined()
  })

  it('reads as one change however many taps it took', () => {
    let book = commitMorning(start({ price:2 }))
    for (let i = 1; i <= 10; i++) book = reprice(book, 2 + i / 20, 6)
    expect(postedPrice(opened(book).results[0])).toBe('$2.00 → $2.50')
    book = reprice(callNoon(book, hold), 2.2, promenade(opened(callNoon(book, hold))).noon! + 6)
    expect(postedPrice(played(closeDay(book)).results[0])).toBe('$2.00 → $2.50 → $2.20')
  })

  it('reads as a range on a day with many prices', () => {
    let book = commitMorning(start({ price:2 }))
    for (const [clock, price] of [[6, 2.5], [10, 1.9], [14, 2.2]]) book = reprice(book, price, clock)
    expect(postedPrice(opened(book).results[0])).toBe('$1.90 to $2.50')
  })

  it('keeps prices saved before people paid at the counter', () => {
    // Build 13 charged from the first person who hadn’t come into view.
    const at = 12, old: PriceChange = { at, price:1.6, time:16 }
    const day = playDay(createSeason(config), { plan:{ ...base, prices:[old] }, pick:null }).history[0]
    expect(day.results[0].prices).toMatchObject([{ at, price:1.6 }])
    expect(promenade(day).walks.slice(at).every(w => w.start > 15.999)).toBe(true)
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

  it('takes a new price at noon as at any other time, and extra cups only then', () => {
    const open = commitMorning(start())
    const at = opened(open).visits.length
    const priced = reprice(open, 2.2, promenade(opened(open)).duration)
    expect(priced.session!.draft.plan.prices).toMatchObject([{ at, price:2.2 }])
    expect(opened(priced).waiting).toBe(opened(open).waiting)
    // Extra cups cost the same whatever the new price.
    expect(noonView(opened(priced))).toEqual(noonView(opened(open)))
    const both = callNoon(priced, { kind:'more', flavor:'classic', cups:2 })
    const { noon } = promenade(opened(both))
    promenade(opened(both)).walks.slice(at).forEach((w, i) => {
      expect(w.start).toBeGreaterThan(noon!)
      expect(askedOf(opened(both), 0, at + i)).toBe(2.2)
    })
    expect(() => callNoon(both, hold)).toThrow('no noon call')
  })

  it('works until the last person is served', () => {
    const open = callNoon(commitMorning(start()), hold)
    const last = promenade(opened(open)).walks.at(-1)!
    expect(arrived(promenade(opened(open)), last.handoff - 0.1)).toBe(opened(open).visits.length)
    expect(reprice(open, 1, last.handoff - 0.1).session!.draft.plan.prices).toHaveLength(1)
    expect(() => reprice(open, 1, last.handoff)).toThrow('Nobody else')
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
    const underway = [{ seat:2, direction:-1 }, { seat:0, direction:1 }]
    expect(validPlan({ ...base, prices:[change, { ...change, time:9, underway }] })).toBe(true)
    expect(validPlan({ ...base, prices:[{ ...change, underway }, { ...change, time:9 }] })).toBe(false)
    expect(validPlan({ ...base, prices:[{ ...change, underway:[{ seat:4, direction:1 }] }] })).toBe(false)
    expect(validPlan({ ...base, prices:[{ ...change, underway:[{ seat:0, direction:0 }] }] })).toBe(false)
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
    expect(verdict.prices!.title).toBe('You changed the price')
    const value = (r: Season) => dayValue(r, r.history[0], r.history[0].results[0])
    expect(verdict.prices!.gain).toBeCloseTo(value(after) - value(kept), 1)
    expect(verdict.noon).toBeNull()
    expect(aftermath(kept, kept.history[0]).prices).toBeNull()
  })

  it('judges a plain mix as itself on a day you poured one', () => {
    let run = createSeason(config)
    run.stands[0].cash = 60
    const plan: Plan = { ...base, recipe:{ lemons:2, sugar:2, ice:2 }, cups:4, price:1.8 }
    let book = commitMorning({ records:[], session:{ ...planMorning(run), draft:{ plan, pick:null } } })
    for (const [clock, price] of [[7, 2.4], [15, 1.6], [24, 2.1]]) book = reprice(book, price, clock)
    ;({ run } = closeDay(callNoon(book, hold)).session!)
    const { yours, plain } = mixes(run, run.history[0])!
    expect(plain).toEqual(yours)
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

describe('the next morning', () => {
  it('opens with the sign the way you left it', () => {
    const run = createSeason({ ...config, rules:6 })
    const book = reprice(callNoon(reprice(commitMorning(start({ edition:6 }, run)), 3.1, 6), hold), 1.9, promenade(opened(callNoon(commitMorning(start({ edition:6 }, run)), hold))).noon! + 5)
    const { run:after } = closeDay(book).session!
    expect(after.history[0].results[0].plan.price).toBe(2.5)
    expect(planMorning(after).draft.plan.price).toBe(1.9)
  })

  it('leaves the fridge and freezer running, with a smaller batch if money is short', () => {
    const run = createSeason({ ...config, rules:6 })
    Object.assign(run.stands[0], { cash:60, fridge:true, chest:true })
    const next = (cold: Plan['cold'], cash = 60, days = 1) => {
      let after = run
      for (let i = 0; i < days; i++) after = playDay(after, { plan:{ ...base, edition:6, cold:i === 13 ? undefined : cold, cups:3 }, pick:null })
      after.stands[0].cash = cash
      const { plan } = planMorning(after).draft
      expect(quote(prepareOrder(after, plan, null), today(after), plan).affordable).toBe(true)
      return plan
    }
    expect([next('both').cold, next('fridge').cold, next('chest').cold, next(undefined).cold]).toEqual(['both','fridge','chest',undefined])
    // Tonight's power comes out of a smaller batch, but never out of the last cup.
    const mornings = Array.from({ length:41 }, (_, i) => next('both', i / 4))
    const on = mornings.filter(plan => plan.cold), off = mornings.filter(plan => !plan.cold)
    expect(on.every(plan => plan.cold === 'both' && plan.cups > 0)).toBe(true)
    expect(Math.min(...on.map(plan => plan.cups))).toBeLessThan(next('both').cups)
    expect(Math.max(...off.map(plan => plan.cups))).toBe(1)
    expect(mornings.map(plan => !!plan.cold)).toEqual([...off.map(() => false), ...on.map(() => true)])
    // Nothing keeps past the last close.
    expect(next('both', 60, 13).cold).toBeUndefined()
    const old = createSeason({ ...config, rules:4 })
    Object.assign(old.stands[0], { cash:60, fridge:true })
    expect(starterPlan(playDay(old, { plan:{ ...base, edition:4, cold:'fridge' }, pick:null })).cold).toBeUndefined()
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
    expect(levers!.cold[0].detail).toMatch(/^Keeps 40 lemons\. Saves about \$\d/)
    expect(morning(run, base, null).levers!.cold[0].detail).toBe('Keeps 40 lemons. Nothing to keep tonight if you sell out.')
    expect(gear.map(g => 'power' in g && g.power)).toEqual([0.5, 0.5, false, false, false])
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
