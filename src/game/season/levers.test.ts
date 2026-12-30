import { describe, expect, it } from 'vitest'
import { callNoon, commitMorning, pack, planMorning, unpack } from './book'
import type { Book } from './book'
import { accounts, aftermath, feedback, morning, noonView, reputationTrail } from './insights'
import { guestRange, marketFor, resolveDay, resolveMorning } from './market'
import { createSeason, drawDays, fitPlan, gearFor, offersFor, openMorning, playDay, prepareOrder, starterPlan, today, validPlan } from './season'
import type { Config, Season } from './season'
import { antRisk, cooling, storeOvernight, warmRoom } from './storage'
import { dayProgress, promenade } from './street'
import type { Market, NoonCall, Plan, Stand } from './types'

const config: Config = { seed:2, days:14, rivals:['bargain','premium','seasonal'], variant:'draft', rules:4 }
const calls: NoonCall[] = [
  { kind:'hold' }, { kind:'price', price:1.5 }, { kind:'price', price:4 }, { kind:'more', flavor:'classic', cups:3 },
]
const base: Plan = { edition:4, recipe:{ lemons:3, sugar:2.5, ice:4 }, price:2.5, flavor:'classic', cups:9 }
const stand = (more: Partial<Stand> = {}): Stand => ({ name:'You', cash:60, reputation:50,
  inventory:{ lemons:0, sugar:0, ice:0 }, perks:[], regulars:{}, ...more })
// The rest of a week, so a test can start from any point.
function advance(run: Season, days: number, edit: (p: Plan, run: Season) => Plan = p => p) {
  for (let i = 0; i < days; i++) {
    const plan = edit(starterPlan(run), run)
    run = playDay(run, { plan:fitPlan(prepareOrder(run,plan,null), today(run), plan), pick:null })
  }
  return run
}
const rainy = (day: number) => ({ ...marketFor(2, day, 1), weather:'raining' as const })

describe('rules', () => {
  it('belong to the run, so an older game keeps its refrigerator', () => {
    const old = createSeason({ ...config, rules:undefined })
    expect(starterPlan(old).edition).toBe(3)
    expect(gearFor(old)).toEqual(['cooler','pitcher','tasting'])
    expect(() => playDay(old, { plan:base, pick:null })).toThrow('rules')
    const run = createSeason(config)
    expect(starterPlan(run).edition).toBe(4)
    expect(gearFor(run)).toEqual(['fridge','chest','jars','pitcher','tasting'])
    expect(() => playDay(run, { plan:{ ...base, edition:3 }, pick:null })).toThrow('rules')
    expect(() => prepareOrder(run, { ...base, equipment:'cooler' }, null)).toThrow('unavailable')
  })

  it('refuses levers that an edition does not have', () => {
    expect(validPlan({ ...base, flyer:'mint', cold:'chest', noon:{ kind:'hold' } })).toBe(true)
    for (const extra of [{ flyer:'mint' }, { cold:'fridge' }, { noon:{ kind:'hold' } }] as Partial<Plan>[]) {
      expect(validPlan({ ...base, edition:3, ...extra })).toBe(false)
    }
    expect(validPlan({ ...base, chill:true })).toBe(false)
    expect(validPlan({ ...base, noon:{ kind:'price', price:-1 } })).toBe(false)
    expect(validPlan({ ...base, noon:{ kind:'more', flavor:'classic', cups:0.5 } })).toBe(false)
  })
})

describe('noon', () => {
  it('leaves the morning alone whatever the call', () => {
    const run = createSeason(config)
    const half = openMorning(run, { plan:base, pick:null })
    expect(half.visits).toHaveLength(Math.floor(today(run).visitors * 0.4))
    expect(half.waiting).toBe(today(run).visitors - half.visits.length)
    for (const noon of calls) {
      const day = playDay(run, { plan:{ ...base, noon }, pick:null }).history[0]
      expect(day.visits.slice(0, day.noon)).toEqual(half.visits)
      day.results.forEach((r,i) => {
        expect(r.noon!.sold).toBe(half.results[i].sold)
        expect(r.noon!.sales).toEqual(half.results[i].sales)
      })
      // Everyone after noon arrives in the same order with the same habits.
      const who = ({ id, preferred, budget, taste }: typeof day.visits[number]) => ({ id, preferred, budget, taste })
      expect(day.visits.map(who)).toEqual(playDay(run, { plan:base, pick:null }).history[0].visits.map(who))
    }
    expect(playDay(run, { plan:{ ...base, noon:{ kind:'hold' } }, pick:null }).stands)
      .toEqual(playDay(run, { plan:base, pick:null }).stands)
  })

  it('charges each half of the day its own price', () => {
    const run = createSeason(config)
    const day = playDay(run, { plan:{ ...base, noon:{ kind:'price', price:1.5 } }, pick:null }).history[0]
    const r = day.results[0]
    expect(r.sold).toBeGreaterThan(r.noon!.sold)
    expect(r.revenue).toBeCloseTo(r.noon!.sold * 2.5 + (r.sold - r.noon!.sold) * 1.5, 5)
    expect(r.stand.cash).toBeCloseTo(20 - r.quote.spend + r.revenue, 5)
  })

  it('makes more from the pantry first, then pays a quarter extra', () => {
    const run = createSeason(config)
    Object.assign(run.stands[0], { inventory:{ lemons:33, sugar:0, ice:0 }, cash:40 })
    const plain = playDay(run, { plan:base, pick:null }).history[0].results[0]
    const more = playDay(run, { plan:{ ...base, noon:{ kind:'more', flavor:'classic', cups:4 } }, pick:null }).history[0].results[0]
    // 9 cups took 27 of 33 lemons. Four more cups need 12, so buy 6.
    expect(more.noon!.purchases).toEqual({ lemons:6, sugar:10, ice:16 })
    const { prices } = today(run)
    expect(more.noon!.spend).toBeCloseTo(1.25 * (6*prices.lemons + 10*prices.sugar + 16*prices.ice), 1)
    expect(more.quote.available).toBe(13)
    expect(more.plan.cups).toBe(9)
    expect(more.quote.spend).toBeCloseTo(plain.quote.spend + more.noon!.spend, 5)
  })

  it('refuses a restock the till cannot cover, or more cups than people', () => {
    const run = createSeason(config)
    const plan = { ...base, price:5 }
    const poor = (cups: number) => () => playDay(run, { plan:{ ...plan, noon:{ kind:'more', flavor:'classic', cups } }, pick:null })
    expect(poor(40)).toThrow('cash')
    expect(poor(500)).toThrow('cups')
    expect(() => playDay(run, { plan:{ ...plan, noon:{ kind:'more', flavor:'mint', cups:1 } }, pick:null })).toThrow('pitcher')
  })

  it('holds a Happy hour discount to its price', () => {
    const run = createSeason(config)
    run.stands[0].perks = ['value']
    const plan = { ...base, price:1.85 }
    const at = (price: number) => playDay(run, { plan:{ ...plan, noon:{ kind:'price', price } }, pick:null })
    expect(() => at(1.9)).toThrow('Happy hour')
    expect(at(1.6).history).toHaveLength(1)
    // No sugar was bought for this batch, so nothing was discounted.
    run.stands[0].inventory.sugar = 100
    expect(at(1.9).history).toHaveLength(1)
  })

  it('fills the pitcher you choose', () => {
    const run = createSeason(config)
    Object.assign(run.stands[0], { pitcher:true, cash:80 })
    const plan: Plan = { ...base, second:{ flavor:'mint', cups:3 }, noon:{ kind:'more', flavor:'mint', cups:2 } }
    const r = playDay(run, { plan, pick:null }).history[0].results[0]
    expect(r.quote.batches!.map(b => b.cups)).toEqual([6,5])
    expect(r.quote.flavorCost).toBeCloseTo(3*0.12 + 2*0.12*1.25, 5)
  })

  it('has nothing to call when the stand is closed', () => {
    const run = createSeason(config)
    const day = playDay(run, { plan:{ ...base, cups:0 }, pick:null }).history[0]
    expect(day.results[0].noon).toBeUndefined()
    expect(day.results[1].noon).toBeDefined()
  })
})

describe('flyers', () => {
  const crowd = (n: number): Market => ({ ...marketFor(2,1,1), visitors:n })
  it('reach the numbers on the board', () => {
    expect([25,15,10,6].map(guestRange)).toEqual([
      { low:4, high:11 }, { low:2, high:7 }, { low:2, high:5 }, { low:1, high:3 },
    ])
  })

  it('bring guests tomorrow without reshuffling the neighbors', () => {
    const run = createSeason({ ...config, rivals:[] })
    run.stands[0].cash = 60
    const quiet = playDay(run, { plan:base, pick:null })
    const loud = playDay(run, { plan:{ ...base, flyer:'mint' }, pick:null })
    expect(loud.stands[0].cash).toBe(quiet.stands[0].cash - 3)
    expect(loud.history[0].visits).toEqual(quiet.history[0].visits)
    const invited = loud.stands[0].invited!
    expect(invited).toEqual({ flavor:'mint', ...guestRange(today(loud).visitors) })
    // Closed stands leave every outcome to the crowd, so compare the crowd.
    const plan = { ...base, cups:1, price:9 }
    const a = playDay(quiet, { plan, pick:null }).history[1]
    const b = playDay(loud, { plan, pick:null })
    const guests = b.history[1].visits.filter(v => v.flyer !== undefined)
    expect(guests.length).toBeGreaterThanOrEqual(invited.low)
    expect(guests.length).toBeLessThanOrEqual(invited.high)
    expect(guests.every(v => v.flyer === 0 && v.preferred === 'mint')).toBe(true)
    expect(b.history[1].visits.filter(v => v.flyer === undefined)).toEqual(a.visits)
    expect(b.stands[0].invited).toBeUndefined()
  })

  it('send guests to you first and count a sellout against you', () => {
    const market = crowd(40)
    const you = stand({ invited:{ flavor:'mint', low:6, high:6 } })
    const pip = stand({ name:'Pip' })
    const mint: Plan = { ...base, flavor:'mint', cups:20, price:0.5 }
    const { visits, results } = resolveDay(9, market, [you,pip], [mint, { ...mint, price:0.05 }])
    const guests = visits.filter(v => v.flyer === 0)
    expect(guests).toHaveLength(6)
    expect(guests.every(v => v.winner === 0 || v.outOfStock.includes(0))).toBe(true)
    expect(results[0].letDown ?? 0).toBe(guests.filter(v => v.outOfStock.includes(0)).length)
    // One cup against six guests turns the rest away unhappy.
    const short = resolveDay(9, market, [you,pip], [{ ...mint, cups:1 }, mint])
    const plain = resolveDay(9, market, [stand(),pip], [{ ...mint, cups:1 }, mint])
    expect(short.results[0].letDown).toBeGreaterThan(0)
    expect(short.results[0].stand.reputation).toBeLessThan(plain.results[0].stand.reputation)
  })

  it('say how many found you sold out, be it one or several', () => {
    const run = playDay(playDay(createSeason(config), { plan:{ ...base, cups:4, flyer:'classic' }, pick:null }), { plan:{ ...base, cups:1 }, pick:null })
    const [, day] = run.history
    const told = (letDown: number) => aftermath(run, { ...day, results:[{ ...day.results[0], letDown }, ...day.results.slice(1)] }).flyers
    expect(told(1)).toContain(' 1 found you sold out and left an unhappy rating.')
    expect(told(2)).toContain(' 2 found you sold out, and each left an unhappy rating.')
  })

  it('go elsewhere if you stay closed', () => {
    const { visits, results } = resolveDay(9, crowd(40),
      [stand({ invited:{ flavor:'mint', low:6, high:6 } }), stand({ name:'Pip', cash:200 })], [{ ...base, cups:0 }, { ...base, cups:40, price:0.5 }])
    expect(visits.filter(v => v.flyer === 0 && v.winner === 1).length).toBeGreaterThan(0)
    expect(results[0].stand.reputation).toBe(50)
  })

  it('stop on the last day', () => {
    const run = advance(createSeason({ ...config, days:7, rivals:[] }), 6)
    expect(() => prepareOrder(run, { ...base, flyer:'mint' }, null)).toThrow('last day')
  })
})

describe('overnight', () => {
  it('keeps what each appliance promises', () => {
    const left = { lemons:120, sugar:50, ice:130 }
    const at = (unit?: 'fridge' | 'chest' | 'cooler') => storeOvernight(left, unit ? cooling[unit] : warmRoom, 'hot')
    expect(at().kept).toEqual({ lemons:90, sugar:50, ice:0 })
    expect(at('fridge')).toMatchObject({ kept:{ lemons:100, ice:0 }, power:0.4 })
    expect(at('chest')).toMatchObject({ kept:{ lemons:115, ice:100 }, power:0.75 })
    expect(at('cooler')).toMatchObject({ kept:{ lemons:100, ice:12 }, power:0.75 })
  })

  it('puts sugar above twenty at risk, or above 120 with jars', () => {
    expect(antRisk(20, false, 'hot')).toEqual({ safe:20, loss:0, chance:40 })
    expect(antRisk(61, false, 'raining')).toEqual({ safe:20, loss:20.5, chance:5 })
    expect(antRisk(120, true, 'sunny')).toEqual({ safe:120, loss:0, chance:25 })
    expect(antRisk(140, true, 'cloudy')).toEqual({ safe:120, loss:10, chance:15 })
  })

  it('takes half the excess about as often as it says', () => {
    const bites = (weather: Market['weather'], jars = false) => Array.from({ length:600 }, (_,i) => {
      const { results } = resolveDay(i+1, { ...rainy(1), weather }, [stand({ jars, inventory:{ lemons:0, sugar:60, ice:0 } })],
        [{ ...base, cups:0 }])
      const night = results[0].overnight!
      expect([0,20]).toContain(night.lost.sugar)
      expect(results[0].stand.inventory.sugar).toBe(60 - night.lost.sugar)
      return night.lost.sugar ? 1 : 0
    }).reduce((a: number,b) => a+b, 0) / 600
    expect(Math.abs(bites('hot') - 0.4)).toBeLessThan(0.05)
    expect(Math.abs(bites('raining') - 0.05)).toBeLessThan(0.03)
    expect(bites('hot', true)).toBe(0)
  })

  it('needs the appliance, a night to use it and one purchase a day', () => {
    const run = createSeason({ ...config, days:7, rivals:[] })
    expect(() => prepareOrder(run, { ...base, cold:'chest' }, null)).toThrow()
    expect(prepareOrder(run, { ...base, equipment:'chest', cold:'chest' }, null).cash).toBe(11.25)
    expect(prepareOrder(run, { ...base, equipment:'jars', flyer:'classic' }, null)).toMatchObject({ cash:14, jars:true })
    const end = advance(run, 6)
    for (const equipment of ['fridge','chest','jars'] as const) {
      expect(() => prepareOrder(end, { ...base, equipment }, null)).toThrow('unavailable')
    }
    const plain = createSeason({ ...config, variant:'classic' })
    expect(() => prepareOrder(plain, { ...base, equipment:'jars' }, null)).toThrow('unavailable')
    expect(prepareOrder(plain, { ...base, flyer:'mint' }, null).cash).toBe(17)
  })
})

it('keeps the books straight for every stand through a whole market', () => {
  for (const rivals of [[], ['bargain'], ['bargain','premium','seasonal']] as Config['rivals'][]) {
    let run = createSeason({ ...config, seed:41, rivals })
    let guests = 0
    while (run.history.length < 14) {
      const m = today(run), last = !m.tomorrow
      const cash = run.stands[0].cash
      let plan: Plan = { ...starterPlan(run), price:2.35, extra:{ lemons:0, sugar:cash > 40 && !last ? 40 : 0, ice:0 } }
      if (!last && cash > 30) plan.flyer = m.favorite
      if (!last && cash > 35 && !run.stands[0].chest) Object.assign(plan, { equipment:'chest', cold:'chest' })
      const pick = drawDays(14).includes(m.day) ? offersFor(run, run.stands[0])[0] : null
      plan = fitPlan(prepareOrder(run,plan,pick), m, plan)
      const half = openMorning(run, { plan, pick })
      const me = half.results[0]
      if (plan.cups && me.sold >= plan.cups * 0.6 && me.stand.cash > 15) plan.noon = { kind:'more', flavor:plan.flavor, cups:3 }
      run = playDay(run, { plan, pick })
      const day = run.history.at(-1)!
      guests += day.visits.filter(v => v.flyer !== undefined).length
      day.results.forEach((r,i) => {
        expect(r.sold + r.soldOut + r.tooPricey + r.lostToRival).toBe(r.plan.cups ? day.visits.length : 0)
        expect(r.sold).toBeLessThanOrEqual(r.quote.available)
        for (const k of ['lemons','sugar','ice'] as const) {
          expect(r.stand.inventory[k]).toBeGreaterThanOrEqual(0)
          expect(r.stand.inventory[k] + (r.overnight?.lost[k] ?? 0))
            .toBeCloseTo(day.starting[i].inventory[k] + r.quote.purchases[k] - r.sold * r.plan.recipe[k], 5)
        }
        expect(r.stand.cash).toBeGreaterThanOrEqual(0)
      })
    }
    expect(guests).toBeGreaterThan(0)
  }
})

it('stops the engine itself at noon too', () => {
  const market = marketFor(5,1,1)
  const half = resolveMorning(5, market, [stand()], [base])
  const r = half.results[0]
  expect(r.stand.cash).toBeCloseTo(60 - r.quote.spend + r.sold*2.5, 5)
  expect(r.revenue).toBeCloseTo(r.sold*2.5, 5)
})

describe('the book', () => {
  const start = (more: Partial<Config> = {}): Book =>
    ({ records:[], session:{ ...planMorning(createSeason({ ...config, ...more })), draft:{ plan:base, pick:null } } })

  it('stops at noon, survives a relaunch and settles on the call', () => {
    const open = commitMorning(start())
    expect(open.session!.receipt).toBe(false)
    expect(open.session!.run.history).toHaveLength(0)
    expect(commitMorning(open)).toBe(open)
    const back = unpack(pack(open))
    expect(back).toEqual(open)
    for (const call of calls) {
      const closed = callNoon(back, call)
      expect(closed).toEqual(callNoon(open, call))
      expect(closed.session!.run.history[0].results[0].plan.noon).toEqual(call)
      expect(unpack(pack(closed))).toEqual(closed)
      expect(() => callNoon(closed, call)).toThrow('noon call')
    }
  })

  it('keeps the morning when a call is refused', () => {
    const open = commitMorning(start())
    const before = pack(open)
    expect(() => callNoon(open, { kind:'more', flavor:'classic', cups:60 })).toThrow()
    expect(pack(open)).toBe(before)
    expect(noonView(open.session!.open!).more[0].costs.length).toBeLessThan(60)
  })

  it('skips noon when closed, and on older rules', () => {
    const closed = start()
    closed.session!.draft.plan = { ...base, cups:0 }
    expect(commitMorning(closed).session).toMatchObject({ receipt:true })
    const old = start({ rules:undefined })
    old.session!.draft.plan = { ...base, edition:3 }
    const done = commitMorning(old).session!
    expect(done.receipt).toBe(true)
    expect(done.open).toBeUndefined()
    expect(pack(commitMorning(old))).not.toContain('noon')
  })

  it('adds up to the final cash with restocks, flyers and ants', () => {
    let book = start({ seed:78, days:7 })
    let ants = 0
    while (!book.session!.receipt || book.session!.run.history.length < 7) {
      const { run, receipt } = book.session!
      if (receipt) { book = { ...book, session:planMorning(run) }; continue }
      const m = today(run)
      let plan: Plan = { ...starterPlan(run), price:2.2 }
      if (m.tomorrow && run.stands[0].cash > 25) Object.assign(plan, { flyer:'mint', extra:{ lemons:4, sugar:40, ice:0 } })
      plan = fitPlan(prepareOrder(run,plan,null), m, plan)
      book = commitMorning({ ...book, session:{ run, receipt, draft:{ plan, pick:null } } })
      const view = book.session!.open && noonView(book.session!.open)
      if (view) {
        const { costs, flavor } = view.more[0]
        book = callNoon(book, costs.length > 2 && view.stands[0].left < 4 ? { kind:'more', flavor, cups:3 } : { kind:'price', price:2 })
      }
      const { run: after } = book.session!
      const day = after.history.at(-1)!
      ants += day.results[0].overnight?.lost.sugar ?? 0
      expect(reputationTrail(day).at(-1)).toBe(after.stands[0].reputation)
      expect(aftermath(after, day).noon).not.toBeNull()
    }
    const { run } = book.session!
    for (let seat = 0; seat < 4; seat++) {
      expect(accounts(run, seat).reduce((n,r) => n + r.profit, 0)).toBeCloseTo(run.stands[seat].cash - 20, 5)
    }
    expect(ants).toBeGreaterThan(0)
  })
})

describe('what the player is told', () => {
  it('shows counts at noon and never a budget or a taste', () => {
    const half = openMorning(createSeason(config), { plan:base, pick:null })
    const view = noonView(half)
    const me = half.results[0]
    expect(view).toMatchObject({ waiting:60, cash:me.stand.cash, price:2.5, ceiling:null })
    expect(view.stands.map(s => s.name)).toEqual(['You','Pip','Bea','Sol'])
    expect(view.stands[0]).toMatchObject({ sold:me.sold, left:9 - me.sold })
    expect(JSON.stringify(view)).not.toMatch(/budget|taste|satisfaction/)
    // The quoted price is the price charged.
    const n = view.more[0].costs.length
    const day = playDay(createSeason(config), { plan:{ ...base, noon:{ kind:'more', flavor:'classic', cups:n } }, pick:null }).history[0]
    expect(day.results[0].noon!.spend).toBe(view.more[0].costs[n-1])
  })

  it('compares a call with holding exactly', () => {
    const start = createSeason(config)
    const held = playDay(start, { plan:{ ...base, noon:{ kind:'hold' } }, pick:null })
    const cut = playDay(start, { plan:{ ...base, noon:{ kind:'price', price:1.5 } }, pick:null })
    const { noon } = aftermath(cut, cut.history[0])
    expect(noon!.title).toBe('You cut the price to $1.50')
    // Extra sales, less the ingredients they used up.
    const value = ({ history: [day] }: Season) => day.results[0].revenue - day.results[0].quote.spend +
      (['lemons','sugar','ice'] as const).reduce((n,k) => n + day.results[0].stand.inventory[k] * day.market.prices[k], 0)
    expect(noon!.gain).toBeCloseTo(value(cut) - value(held), 1)
    expect(aftermath(held, held.history[0]).noon).toMatchObject({ title:'You held at noon', gain:null })
  })

  it('prices each night’s choices and each forecast’s flyers', () => {
    const run = createSeason(config)
    Object.assign(run.stands[0], { cash:80, fridge:true, chest:true, invited:{ flavor:'mint', low:2, high:7 } })
    const board = morning(run, { ...base, extra:{ lemons:20, sugar:60, ice:20 } }, null).levers!
    expect(board.cold.map(c => [c.key, c.power])).toEqual([['fridge',0.4],['chest',0.75]])
    expect(board.cold[1].value).toBeGreaterThan(board.cold[0].value)
    expect(board.sugar).toBe('Ants · 40% chance of losing 20 sugar tonight if you sell out')
    expect(board.flyer!.price).toBe(3)
    expect(board.flyer!.ranges[0]).toMatchObject({ weather:'hot', low:4, high:11 })
    expect(board.guests).toBe('Your Mint flyers bring 2 to 7 extra people today. They try you first.')
    expect(morning(run, base, null).gear.map(g => g.name)).toEqual(['Fridge','Freezer','Sealed jars','Second pitcher','Tasting kit'])
  })

  it('counts perks in dollars', () => {
    const run = createSeason(config)
    run.stands[0].perks = ['local']
    const after = playDay(run, { plan:{ ...base, price:2.75 }, pick:null })
    expect(feedback(after, after.history[0]).join(' ')).toMatch(/Your perks added|sold out without your perks/)
  })
})

describe('the street', () => {
  it('plays the same morning before and after the call', () => {
    const run = createSeason(config)
    const half = openMorning(run, { plan:base, pick:null })
    const before = promenade(half)
    expect(before.duration).toBe(before.noon)
    for (const noon of calls) {
      const street = promenade(playDay(run, { plan:{ ...base, noon }, pick:null }).history[0])
      expect(street.walks.slice(0, half.visits.length)).toEqual(before.walks)
      expect(street.noon).toBe(before.noon)
      expect(street.walks.slice(half.visits.length).every(w => w.start >= street.noon!)).toBe(true)
      expect(before.walks.every(w => w.handoff < street.noon!)).toBe(true)
      expect(dayProgress(street, street.noon!)).toBeCloseTo(0.4, 5)
      expect(dayProgress(street, street.duration)).toBe(1)
    }
    const old = createSeason({ ...config, rules:undefined })
    expect(promenade(playDay(old, { plan:{ ...base, edition:3 }, pick:null }).history[0]).noon).toBeUndefined()
  })
})
