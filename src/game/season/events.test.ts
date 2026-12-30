import { describe, expect, it } from 'vitest'
import { callNoon, closeDay, commitMorning, pack, planMorning, reprice, unpack } from './book'
import type { Book } from './book'
import { calendar } from './calendar'
import { announced, events, turnout } from './events'
import { marketFor, quote, resolveDay, resolveMorning, tastePanel } from './market'
import { rivalIntent, rivalPlan } from './rivals'
import { createSeason, fitPlan, newestRules, offersFor, playDay, prepareOrder, rivalOrder, starterPlan, today } from './season'
import type { Config, Season } from './season'
import { promenade } from './street'
import { eventKinds, flavors } from './types'
import type { EventKind, Market, Plan, Stand } from './types'

const config: Config = { seed:2, days:14, rivals:['bargain','premium','seasonal'], variant:'draft', rules:6 }
const base: Plan = { edition:6, recipe:{ lemons:2, sugar:2, ice:2 }, price:2, flavor:'classic', cups:10 }
const seeds = Array.from({ length:400 }, (_, i) => i + 1)
const news = eventKinds.filter(announced)
const rich = (name = 'You'): Stand => ({ name, cash:500, reputation:50, inventory:{ lemons:0, sugar:0, ice:0 }, perks:[], regulars:{} })
const crowd = (count: number) => Array.from({ length:count }, (_, i) => rich('Stand ' + i))
const orders = (count: number, plan: Partial<Plan> = {}) => crowd(count).map(() => ({ ...base, ...plan }))

// The first market of this kind with an event on some day, already played up
// to that morning.
function until(kind: EventKind, setup: Partial<Config> = {}, plan: Partial<Plan> = {}, fits: (market: Market) => boolean = () => true): Season {
  for (const seed of seeds) {
    const day = calendar(seed).indexOf(kind) + 1
    if (!day || day > (setup.days ?? config.days) || !fits(marketFor(seed, day, 4))) continue
    let run = createSeason({ ...config, ...setup, seed })
    while (run.history.length < day - 1) run = playDay(run, order(run, plan))
    return run
  }
  throw Error('No such market.')
}
const order = (run: Season, plan: Partial<Plan> = {}) => {
  const wanted = { ...starterPlan(run), ...plan }
  return { plan:fitPlan(run.stands[0], today(run), wanted), pick:null }
}

describe('the calendar', () => {
  it('brings something about one day in three, and never on the first', () => {
    for (const seed of seeds) {
      const days = calendar(seed)
      const count = (length: number) => days.slice(0, length).filter(Boolean).length
      expect(days).toHaveLength(30)
      expect(days[0]).toBeUndefined()
      expect(count(7)).toBe(2)
      expect([4, 5]).toContain(count(14))
      expect([9, 10, 11]).toContain(count(30))
      const on = days.flatMap((kind, i) => kind ? [i] : [])
      const gaps = on.map((day, i) => day - (on[i - 1] ?? 0))
      expect(Math.max(...gaps)).toBeLessThanOrEqual(5)
      expect(gaps.some((gap, i) => i > 1 && gap === 1 && gaps[i - 1] === 1)).toBe(false)
    }
  })

  it('deals all six before any comes back, and keeps showers for dry days', () => {
    const dealt = seeds.flatMap(seed => {
      const kinds = calendar(seed).filter(kind => kind !== undefined)
      expect(new Set(kinds.slice(0, 6)).size).toBe(6)
      expect(kinds.some((kind, i) => kind === kinds[i - 1])).toBe(false)
      calendar(seed).forEach((kind, i) => {
        if (kind === 'shower') expect(marketFor(seed, i + 1, 4).weather).not.toBe('raining')
      })
      return kinds.slice(0, 2)
    })
    for (const kind of eventKinds) {
      const share = dealt.filter(k => k === kind).length / dealt.length
      expect(share).toBeGreaterThan(kind === 'shower' ? 0.09 : 0.12)
      expect(share).toBeLessThan(0.22)
    }
  })

  it('belongs to edition 6, on the same days whatever length you play', () => {
    expect(newestRules).toBe(6)
    const walk = (setup: Partial<Config>) => {
      let run = createSeason({ ...config, ...setup })
      const seen = []
      while (run.history.length < run.config.days) {
        seen.push(today(run).event)
        run = playDay(run, { plan:{ ...starterPlan(run), cups:0 }, pick:null })
      }
      return seen
    }
    expect(walk({})).toEqual(calendar(2).slice(0, 14))
    expect(walk({ days:7 })).toEqual(calendar(2).slice(0, 7))
    expect(walk({ rules:5 }).filter(Boolean)).toEqual([])
    expect(walk({ rules:undefined }).filter(Boolean)).toEqual([])
  })

  it('names the days you hear about, and keeps the ordinary crowd size public', () => {
    for (const kind of eventKinds) {
      const run = until(kind)
      const market = today(run)
      expect(market.event).toBe(kind)
      expect(market.headline).toBe(announced(kind) ? events[kind].name : '')
      expect(market.visitors).toBe(marketFor(run.config.seed, market.day, 4).visitors)
    }
    expect(today(createSeason(config)).headline).toBe('')
    expect(today(createSeason({ ...config, rules:5 })).headline).not.toBe('')
  })

  it('says who is coming, never what they want', () => {
    for (const kind of eventKinds) {
      expect(events[kind].news).not.toMatch(/\d|sweet|sour|tart|lemon|sugar|ice\b|cold|cheap|price|money|spend|budget|pay/i)
    }
  })
})

describe('a crowd you hear about', () => {
  const ordinary = marketFor(5, 3, 4)
  const plain = resolveDay(5, { ...ordinary, weather:'sunny', visitors:60 }, crowd(4), orders(4))
  const played = (event: EventKind, market: Partial<Market> = {}) =>
    resolveDay(5, { ...ordinary, weather:'sunny', visitors:60, event, ...market }, crowd(4), orders(4))

  it.each(news)('changes how many come, what they like and what they have to spend · %s', kind => {
    const { crowd:size, taste, budget } = events[kind]
    const { visits, turn } = played(kind)
    expect(turn).toBeUndefined()
    expect(visits).toHaveLength(Math.round(60 * size))
    // The regulars of this street still come first in the pool.
    visits.slice(0, 60).forEach((v, i) => {
      const before = plain.visits[i]
      expect(v).toMatchObject({ id:before.id, preferred:before.preferred })
      expect(v.budget).toBeCloseTo(before.budget + budget, 5)
      for (const key of ['lemons','sugar','ice'] as const) {
        // Tastes round to a tenth and stay on the counter's scale.
        const least = key === 'ice' ? 0 : 0.1
        const moved = Math.min(5, Math.max(least, before.taste[key] + taste[key]))
        expect(Math.abs(v.taste[key] - moved)).toBeLessThan(0.11)
      }
    })
    expect(new Set(visits.map(v => v.id)).size).toBe(visits.length)
  })

  it('still draws everybody once when a carnival meets a heat wave', () => {
    const { visits } = played('carnival', { weather:'hot', visitors:100 })
    expect(visits).toHaveLength(140)
    expect(new Set(visits.map(v => v.id)).size).toBe(140)
  })

  it('reaches the tasting kit', () => {
    const market = { ...ordinary, weather:'sunny', visitors:60 } as const
    const average = (m: Market) => tastePanel(5, m, 4).reduce((n, t) => n + t.sugar, 0) / 8
    expect(average({ ...market, event:'carnival' }) - average(market)).toBeCloseTo(1, 1)
    expect(average({ ...market, event:'shower' })).toBe(average(market))
  })

  it('adds your flyer guests on top', () => {
    const stands = crowd(4)
    stands[0].invited = { flavor:'mint', low:3, high:7 }
    const { visits } = resolveDay(5, { ...ordinary, weather:'sunny', visitors:60, event:'works' }, stands, orders(4))
    const guests = visits.filter(v => v.flyer === 0)
    expect(guests.length).toBeGreaterThanOrEqual(3)
    expect(visits).toHaveLength(36 + guests.length)
    expect(new Set(visits.map(v => v.id)).size).toBe(visits.length)
  })

  it('lets you stock for a crowd bigger than usual', () => {
    const run = until('fair')
    run.stands[0].cash = 500
    const { visitors } = today(run)
    expect(fitPlan(run.stands[0], today(run), { ...base, cups:visitors * 2 }).cups).toBe(visitors * 2)
    const calm = createSeason(config)
    calm.stands[0].cash = 500
    expect(fitPlan(calm.stands[0], today(calm), { ...base, cups:300 }).cups).toBe(today(calm).visitors)
  })
})

describe('a surprise', () => {
  const market = (event?: EventKind): Market => ({ ...marketFor(9, 4, 4), weather:'sunny', visitors:60, ...(event ? { event } : {}) })
  const stands = () => {
    const all = crowd(4)
    all[0].invited = { flavor:'mint', low:3, high:7 }
    return all
  }
  const plans = orders(4, { cups:14 })
  const usual = resolveDay(9, market(), stands(), plans)

  it.each(['bus','shower'] as const)('leaves the morning alone · %s', kind => {
    const morning = (event?: EventKind) => resolveMorning(9, market(event), stands(), plans)
    expect(morning(kind)).toEqual(morning())
    const day = resolveDay(9, market(kind), stands(), plans)
    const { at, expected } = day.turn!
    expect(day.noon).toBe(usual.noon)
    expect(expected).toBe(usual.visits.length)
    expect(at).toBeGreaterThan(day.noon!)
    expect(day.visits.slice(0, at)).toEqual(usual.visits.slice(0, at))
    expect(new Set(day.visits.map(v => v.id)).size).toBe(day.visits.length)
  })

  it('brings a busload with more to spend, all at once', () => {
    const { visits, turn } = resolveDay(9, market('bus'), stands(), plans)
    const { at, expected } = turn!
    expect(at).toBe(Math.floor(expected * 0.6))
    expect(visits).toHaveLength(expected + 12)
    const bus = visits.slice(at, at + 12)
    expect(bus.every(v => v.bus)).toBe(true)
    expect(visits.filter(v => v.bus)).toHaveLength(12)
    // Everybody else keeps their place, taste, budget and choices of stand.
    const rest = (all: typeof visits) => all.filter(v => !v.bus).map(({ id, taste, budget, preferred }) => ({ id, taste, budget, preferred }))
    expect(rest(visits)).toEqual(rest(usual.visits))
    const budgets = usual.visits.filter(v => v.flyer === undefined).map(v => Math.round(v.budget * 100) + 40)
    expect(bus.every(v => budgets.includes(Math.round(v.budget * 100)))).toBe(true)
  })

  it('sends every second person home when it pours', () => {
    const { visits, turn } = resolveDay(9, market('shower'), stands(), plans)
    const { at, expected } = turn!
    expect(at / expected).toBeGreaterThan(0.43)
    expect(at / expected).toBeLessThanOrEqual(0.6)
    expect(visits).toHaveLength(at + Math.ceil((expected - at) / 2))
    const before = new Map(usual.visits.map(v => [v.id, v]))
    for (const v of visits.slice(at)) {
      expect(v.budget).toBeCloseTo(before.get(v.id)!.budget + events.shower.budget, 5)
      expect(v.taste).toEqual(before.get(v.id)!.taste)
    }
  })

  it('fits the smallest street', () => {
    for (const seed of seeds.slice(0, 60)) for (const event of eventKinds) for (const count of [1, 2]) {
      const day = marketFor(seed, 3, count)
      if (event === 'shower' && day.weather === 'raining') continue
      const { visits, turn, noon } = resolveDay(seed, { ...day, event }, crowd(count), orders(count))
      expect(visits.length).toBeGreaterThan(noon! + 1)
      if (announced(event)) expect(visits).toHaveLength(turnout({ ...day, event }))
      else {
        expect(turn!.at).toBeGreaterThan(noon!)
        expect(turn!.at).toBeLessThan(visits.length)
      }
      if (event === 'bus') expect(visits.filter(v => v.bus)).toHaveLength(count === 1 ? 6 : 8)
    }
  })

  it('lets you make cups for the bus without saying how many are on it', () => {
    const run = until('bus')
    run.stands[0].cash = 400
    const book = { records:[], session:{ ...planMorning(run), draft:{ plan:{ ...base, cups:8 }, pick:null } } }
    const open = commitMorning(book)
    const { waiting } = open.session!.open!
    const more = (cups: number) => callNoon(open, { kind:'more', flavor:'classic', cups })
    expect(() => more(waiting! + 21)).toThrow('people to come')
    expect(more(waiting! + 20).session!.open!.results[0].quote.available).toBe(8 + waiting! + 20)
  })
})

describe('how rivals take the news', () => {
  const market = (event?: EventKind): Market => ({ ...marketFor(5, 3, 4), weather:'sunny', visitors:60, ...(event ? { event } : {}) })
  const plan = (strategy: Config['rivals'][number], event?: EventKind) => rivalPlan(strategy, rich(strategy), market(event))

  it.each(eventKinds)('changes one thing each · %s', kind => {
    const { crowd:size, taste, budget } = events[kind]
    const heard = announced(kind)
    const pip = plan('bargain')
    expect(plan('bargain', kind)).toEqual({ ...pip, cups:heard ? Math.round(15 * 1.1 * size) : pip.cups })
    const bea = plan('premium')
    const recipe = Object.fromEntries(Object.entries(bea.recipe).map(([key, n]) =>
      [key, Math.round((n + (heard ? taste[key as 'ice'] : 0)) * 10) / 10]))
    expect(plan('premium', kind)).toEqual({ ...bea, recipe })
    const sol = plan('seasonal')
    const { price, ...rest } = plan('seasonal', kind)
    expect({ ...sol, price }).toEqual({ ...rest, price })
    expect(price - sol.price).toBeCloseTo(heard ? Math.round(budget * 0.7 * 20) / 20 : 0, 1)
  })

  it('judges an ordinary day by the last ordinary day', () => {
    // Everybody sells out at a fair. That says nothing about tomorrow.
    let run = until('fair', {}, {}, m => m.day < 13)
    run = playDay(run, order(run))
    const last = run.history.findLast(d => !d.market.event)!
    for (const seat of [1, 2, 3]) {
      const { plan:mine, move } = rivalOrder(run, seat)
      if (move) continue
      const { flavor, price } = rivalIntent(run.config.seed, seat, config.rivals[seat - 1], prepareOrder(run, mine, rivalOrder(run, seat).pick, seat),
        today(run), last.results, false, 6).plan
      expect(mine).toMatchObject({ flavor, price })
    }
  })
})

describe('your next order', () => {
  it('starts from the last ordinary day’s mix, at the price you left up', () => {
    const before = until('carnival', {}, { recipe:{ lemons:2.1, sugar:1.9, ice:3 }, price:2.15 }, m => m.day < 14)
    const after = playDay(before, order(before, { recipe:{ lemons:1.5, sugar:3, ice:2 }, price:1.7 }))
    expect(starterPlan(after)).toMatchObject({ recipe:{ lemons:2.1, sugar:1.9, ice:3 }, price:1.7 })
    // A surprise changes nothing about the order you chose that morning.
    const dry = until('bus', {}, {}, m => m.day < 14)
    const wet = playDay(dry, order(dry, { recipe:{ lemons:1.7, sugar:2.2, ice:1 }, price:1.95 }))
    expect(starterPlan(wet)).toMatchObject({ recipe:{ lemons:1.7, sugar:2.2, ice:1 }, price:1.95 })
  })
})

describe('saved markets', () => {
  it.each(eventKinds)('come back the same in the middle of a day · %s', kind => {
    const run = until(kind)
    const { plan } = order(run, { cups:9 })
    const fresh: Book = { records:[], session:{ ...planMorning(run), draft:{ plan, pick:null } } }
    expect(unpack(pack(fresh))).toEqual(fresh)
    const morning = commitMorning(fresh)
    expect(unpack(pack(morning))).toEqual(morning)
    const later = callNoon(morning, { kind:'hold' })
    expect(unpack(pack(later))).toEqual(later)
    const { noon, duration } = promenade(later.session!.open!)
    const cut = reprice(later, Math.round((plan.price - 0.3) * 100) / 100, (noon! + duration) / 2)
    expect(unpack(pack(cut))).toEqual(cut)
    const done = closeDay(cut)
    expect(done.session!.run.history.at(-1)!.visits).toEqual(cut.session!.open!.visits)
    expect(unpack(pack(done))).toEqual(done)
  })

  it('replays a whole month with every event in it', () => {
    let run = createSeason({ ...config, days:30 })
    while (run.history.length < 30) {
      const pick = offersFor(run, run.stands[0])[0] ?? null
      const plan = { ...starterPlan(run), flavor:flavors[run.history.length % 3] }
      const ready = prepareOrder(run, plan, pick)
      const sized = fitPlan(ready, today(run), plan)
      expect(quote(ready, today(run), sized).affordable).toBe(true)
      run = playDay(run, { plan:sized, pick })
    }
    expect(new Set(run.history.map(d => d.market.event)).size).toBe(7)
    const book: Book = { records:[], session:{ run, draft:{ plan:run.history.at(-1)!.results[0].plan, pick:null }, receipt:true } }
    expect(unpack(pack(book)).session!.run).toEqual(run)
  })
})
