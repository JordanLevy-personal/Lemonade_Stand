import { describe, expect, it } from 'vitest'
import { callNoon, closeDay, commitMorning, planMorning, reprice } from './book'
import type { Book } from './book'
import { calendar } from './calendar'
import { announced, events, newsFor, publicMarket } from './events'
import { aftermath, morning, noonView } from './insights'
import { askedOf, marketFor, neighborhood } from './market'
import { review } from './review'
import { createSeason, fitPlan, playDay, starterPlan, today } from './season'
import type { Config, Day, Season } from './season'
import { soundtrack } from './soundtrack'
import { dayProgress, promenade } from './street'
import { eventKinds } from './types'
import type { EventKind, Market, Plan } from './types'

const config: Config = { seed:2, days:14, rivals:['bargain','premium','seasonal'], variant:'draft', rules:6 }
const order = (run: Season, plan: Partial<Plan> = {}) =>
  ({ plan:fitPlan(run.stands[0], today(run), { ...starterPlan(run), ...plan }), pick:null })

// Markets with this event on some day, played up to that morning.
function mornings(kind: EventKind, count = 1, fits: (market: Market) => boolean = () => true, setup: Partial<Config> = {}) {
  const found: Season[] = []
  for (let seed = 1; found.length < count; seed++) {
    const day = calendar(seed).indexOf(kind) + 1
    if (!day || day > 13 || !fits(marketFor(seed, day, 4))) continue
    let run = createSeason({ ...config, ...setup, seed })
    while (run.history.length < day - 1) run = playDay(run, order(run))
    run.stands[0].cash = Math.max(60, run.stands[0].cash)
    found.push(run)
  }
  return found
}
const opened = (run: Season, plan: Partial<Plan> = {}): Book => {
  const move = order(run, { cups:14, price:2, ...plan })
  return commitMorning({ records:[], session:{ ...planMorning(run), draft:move } })
}
const afternoon = (run: Season, plan: Partial<Plan> = {}) => {
  const book = opened(run, plan)
  return callNoon(book, { kind:'hold' })
}
const shown = (book: Book) => book.session!.open!
// The same day as it would have been with nothing going on.
const calm = (run: Season, book: Book) => {
  const { config:{ seed } } = run
  const day = playDay({ ...run, config:{ ...run.config, rules:5 } }, { plan:{ ...book.session!.draft.plan, edition:5 }, pick:null }).history.at(-1)!
  expect(day.market.weather).toBe(marketFor(seed, day.market.day, 4).weather)
  return day
}

describe('a surprise on the street', () => {
  it.each(['bus','shower'] as const)('cannot be seen coming · %s', kind => {
    for (const run of mornings(kind, 6)) {
      const day = shown(afternoon(run)), street = promenade(day)
      const usual = calm(run, afternoon(run)), ordinary = promenade(usual)
      const { at } = day.turn!, { time } = street.turn!
      expect(street.walks.slice(0, at)).toEqual(ordinary.walks.slice(0, at))
      expect(street.calls.filter(c => c.time < time)).toEqual(ordinary.calls.filter(c => c.time < time))
      expect(street.noon).toBe(ordinary.noon)
      // Until somebody from further back would have come into view, the clock
      // is that of any other day.
      const until = Math.min(time, ...ordinary.walks.slice(at).map(w => w.start))
      expect(until).toBeGreaterThan(street.noon!)
      for (let t = 0; t < until; t += 0.5) {
        expect(dayProgress(street, t)).toBeCloseTo(dayProgress(ordinary, t), 9)
      }
    }
  })

  it('starts once everybody ahead of it is served, and before anybody else sets out', () => {
    for (const kind of ['bus','shower'] as const) for (const run of mornings(kind, 6)) {
      const day = shown(afternoon(run)), { walks, turn, duration } = promenade(day)
      const { at, expected } = day.turn!
      expect(walks.slice(0, at).every(w => w.handoff < turn!.time)).toBe(true)
      expect(walks.slice(at).every(w => w.start > turn!.time + 2.5)).toBe(true)
      expect(turn).toMatchObject({ kind, expected })
      const street = promenade(day), hour = 8 + 10 * dayProgress(street, turn!.time)
      if (kind === 'bus') expect(Math.abs(hour - 14)).toBeLessThan(0.35)
      else {
        expect(hour).toBeGreaterThan(12.1)
        expect(hour).toBeLessThan(14.1)
      }
      let last = 0
      for (let t = 0; t <= duration; t += 0.2) {
        const now = dayProgress(street, t)
        expect(now).toBeGreaterThanOrEqual(last - 1e-9)
        last = now
      }
      expect(dayProgress(street, duration)).toBeCloseTo(1, 1)
    }
  })

  it('gives you time to put up a price for exactly the people it brings or leaves', () => {
    for (const kind of ['bus','shower'] as const) for (const run of mornings(kind, 4)) {
      const book = afternoon(run), day = shown(book), street = promenade(day), { at } = day.turn!
      const { time } = street.turn!
      for (const late of [0.01, 1, 4]) {
        const after = reprice(book, 1.5, time + late)
        expect(after.session!.draft.plan.prices).toMatchObject([{ at, price:1.5 }])
        const next = promenade(shown(after))
        expect(next.turn).toEqual(street.turn)
        expect(next.walks.slice(0, at)).toEqual(street.walks.slice(0, at))
        shown(after).visits.forEach((v, i) => { if (v.winner === 0) expect(askedOf(shown(after), 0, i)).toBe(i < at ? 2 : 1.5) })
      }
      // The first of them takes a while to walk up.
      expect(street.walks[at].handoff - time).toBeGreaterThan(4)
    }
  })

  it('plays out for a stand that is closed or sold out', () => {
    for (const run of mornings('shower', 3)) {
      const closed = commitMorning({ records:[], session:{ ...planMorning(run), draft:{ plan:{ ...order(run).plan, cups:0 }, pick:null } } })
      for (const day of [shown(afternoon(run, { cups:1, price:0.5 })), closed.session!.run.history.at(-1)!]) {
        const street = promenade(day)
        expect(street.turn).toMatchObject({ kind:'shower', at:day.turn!.at })
        expect(dayProgress(street, street.duration)).toBeCloseTo(1, 1)
      }
    }
  })

  it('keeps an ordinary day free of any of it', () => {
    const run = createSeason(config)
    const day = shown(afternoon(run))
    expect(day.turn).toBeUndefined()
    expect(promenade(day).turn).toBeUndefined()
  })
})

describe('callouts', () => {
  it('say when the bus pulls in and when it pours, and nothing else', () => {
    for (const kind of ['bus','shower'] as const) for (const run of mornings(kind, 5)) {
      const { calls, turn } = promenade(shown(afternoon(run)))
      expect(calls).toEqual([{ kind, time:turn!.time, words:kind === 'bus' ? 'The tour bus is here!' : events.shower.news }])
    }
    // You can see for yourself when a stand sells out.
    for (const run of mornings('fair', 5)) expect(promenade(shown(afternoon(run))).calls).toEqual([])
  })

  it('leave older markets as they were', () => {
    const old = createSeason({ ...config, rules:undefined })
    const { plan } = { plan:{ ...starterPlan(old), cups:5 } }
    expect(promenade(playDay(old, { plan, pick:null }).history[0]).calls).toEqual([])
  })
})

describe('what you read', () => {
  it('is out the evening before, unless it is a surprise', () => {
    for (const kind of eventKinds) {
      const market = today(mornings(kind)[0])
      expect(newsFor(market)).toEqual(announced(kind) ? { kind, title:events[kind].name, detail:events[kind].news } : undefined)
      expect(publicMarket(market).event).toBe(announced(kind) ? kind : undefined)
      expect('event' in publicMarket(market)).toBe(announced(kind))
      expect(publicMarket(market, true)).toBe(market)
    }
  })

  it('mentions the bus at noon, and only the people you expect', () => {
    const [run] = mornings('bus')
    run.stands[0].cash = 400
    const half = shown(opened(run))
    const view = noonView(half)
    expect(view.news).toBe('A tour bus is due around two.')
    expect(view.more[0].costs).toHaveLength(half.waiting! + 20)
    expect(noonView(shown(opened(mornings('shower')[0]))).news).toBe('')
    expect(noonView(shown(opened(createSeason(config)))).news).toBe('')
  })

  it('says afterwards what the event did, in words and head counts', () => {
    const notes = Object.fromEntries(eventKinds.map(kind => {
      const [run] = mornings(kind, 1, m => m.weather === 'sunny')
      const done = closeDay(afternoon(run)).session!.run
      const day = done.history.at(-1)!
      const { event } = aftermath(done, day)
      expect(event!.title).toBe(events[kind].name)
      expect(event!.detail).not.toMatch(/[$¢%]/)
      return [kind, { detail:event!.detail, day }]
    })) as Record<EventKind, { detail: string; day: Day }>
    expect(notes.carnival.detail).toBe('84 people came by, against 60 on an ordinary sunny day. They liked it sweeter, with less lemon, and had less to spend.')
    expect(notes.run.detail).toMatch(/^72 people came by, against 60 .* sharper and colder, .* more to spend\.$/)
    expect(notes.fair.detail).toMatch(/^96 people came by/)
    expect(notes.works.detail).toBe('36 people came by, against 60 on an ordinary sunny day. They liked the usual mix.')
    const { day } = notes.bus
    const mine = day.visits.filter(v => v.bus && v.winner === 0).length
    expect(notes.bus.detail).toBe('It brought 12 people with more to spend. ' + (mine ? 'You served ' + mine + '.' : 'None of them bought from you.'))
    const { turn, visits } = notes.shower.day
    expect(notes.shower.detail).toBe('It sent ' + (turn!.expected - visits.length) + ' people home. ' + (visits.length - turn!.at) + ' came anyway, with less to spend.')
    // An ordinary day has nothing to add.
    const plain = playDay(createSeason(config), order(createSeason(config)))
    expect(aftermath(plain, plain.history[0]).event).toBeUndefined()
  })

  it('counts your flyer guests apart', () => {
    const [run] = mornings('fair', 1, m => m.weather === 'sunny')
    run.stands[0].invited = { flavor:'mint', low:4, high:4 }
    const done = closeDay(afternoon(run)).session!.run
    expect(aftermath(done, done.history.at(-1)!).event!.detail).toMatch(/^Besides your guests, 96 people came by, against 60 /)
  })

  it('weighs your mix against an ordinary day’s when tastes changed', () => {
    for (const kind of ['carnival','run','fair','works','shower'] as const) {
      const [run] = mornings(kind, 1, m => m.weather === 'hot')
      const done = closeDay(afternoon(run)).session!.run
      const day = done.history.at(-1)!
      const { mix } = aftermath(done, day)
      const moved = kind === 'carnival' || kind === 'run'
      expect(mix!.yardstick).toBe(moved ? 'An ordinary hot day’s mix' : 'Plain 2 / 2 / 2')
      const bias = neighborhood(run.config.seed)
      const tenth = (n: number) => Math.round(n * 10) / 10
      const recipe = moved ? { lemons:tenth(2 + bias.lemons), sugar:tenth(2 + bias.sugar), ice:4 } : { lemons:2, sugar:2, ice:2 }
      const again = playDay(run, { plan:{ ...day.results[0].plan, recipe }, pick:null }).history.at(-1)!
      expect(mix!.plain).toBe(again.visits.length - again.results[0].tooPricey)
    }
  })

  it('keeps event days out of an ordinary day’s notes, and finds them for the next one', () => {
    // Play one long market until a carnival has come and gone.
    let run = createSeason({ ...config, days:30, seed:mornings('carnival', 1, m => m.day < 8)[0].config.seed })
    run.stands[0].tasting = true
    let checked = 0, repeats = 0
    while (run.history.length < 30) {
      run.stands[0].cash = 200
      const market = today(run)
      const board = morning(run, { ...starterPlan(run), cups:10 }, null)
      const same = run.history.filter(d => d.market.weather === market.weather)
      const quiet = same.filter(d => !announced(d.market.event))
      const days = board.recipes.map(r => r.day)
      const visits = quiet.reduce((n, d) => n + d.visits.length, 0)
      if (visits) expect(board.taste).toContain('(' + visits + ' visits)')
      if (announced(market.event)) {
        const before = run.history.filter(d => d.market.event === market.event).map(d => d.market.day).reverse()
        expect(days).toEqual([...before, ...quiet.map(d => d.market.day).reverse()])
        expect(board.recipes.slice(0, before.length).every(r => r.label.includes(events[market.event!].name))).toBe(true)
        repeats += before.length
      } else {
        expect(days).toEqual(quiet.map(d => d.market.day).reverse())
        checked += same.length - quiet.length
      }
      run = playDay(run, { plan:{ ...starterPlan(run), cups:10, price:2 }, pick:null })
    }
    expect(checked).toBeGreaterThan(0)
    expect(repeats).toBeGreaterThan(0)
  })

  it('adds up what reading the news was worth at the end', () => {
    const [seed] = [mornings('carnival', 1, m => m.day < 8)[0].config.seed]
    const finish = (sweet: number) => {
      let run = createSeason({ ...config, days:14, seed })
      while (run.history.length < 14) {
        const m = today(run), move = order(run, { price:1.9, cups:8 })
        if (m.event === 'carnival') move.plan.recipe = { ...move.plan.recipe, sugar:Math.min(5, Math.round((move.plan.recipe.sugar + sweet) * 10) / 10) }
        run = playDay(run, { plan:fitPlan(run.stands[0], m, move.plan), pick:null })
      }
      return review(run).choices.find(c => c.title === 'Reading the news')!
    }
    expect(finish(1).value).toBeGreaterThan(finish(-1).value!)
    expect(finish(1).detail).toMatch(/^On \d days? the crowd’s taste changed\. Your mix won over \d+% of people at your prices\. An ordinary day’s mix would have won \d+%\.$/)
  })
})

it('picks a song for the event, and rain for a shower once it has started', () => {
  const quiet = { weather:'sunny', favorite:'classic' } as const
  const songs = eventKinds.map(event => soundtrack([{ weather:'cloudy', favorite:'mint' }, { ...quiet, event }]))
  expect(songs).toEqual(['Berry Parade','Freewheel','Penny Pier','Loose Change','Penny Pier','Rain Check'])
  expect(soundtrack([quiet])).toBe('Penny Pier')
})
