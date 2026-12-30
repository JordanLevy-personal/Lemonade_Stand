import { describe, expect, it } from 'vitest'
import { defaultBalanceConfig as balance } from '../balance'
import { commitMorning, exportSheet, pack, planMorning, unpack } from './book'
import { accounts, feedback, morning, reputationTrail } from './insights'
import { closingReputation, fatigue, forecast, marketFor, quote, resolveDay, tastePanel } from './market'
import { announcement, createSeason, fitPlan, playDay, prepareOrder, prices, purchaseCost, rivalOrder, scoutFee, starterPlan, strategies, today, variants } from './season'
import { soundtrack, tracks } from './soundtrack'
import { spoilage, storage, storeOvernight, warmRoom } from './storage'
import type { Config } from './season'
import type { Plan } from './types'

const config: Config = { seed: 2, days: 7, rivals: strategies, variant: 'draft' }
const order: Plan = { edition:3, cups:4, recipe:{ lemons:2, sugar:2, ice:4 }, price:2.4, flavor:'classic' }
const split: Plan = { ...order, equipment:'pitcher', second:{ flavor:'mint', cups:2 } }
const move = (plan: Plan) => ({ plan, pick:null })
const closed = { ...order, cups:0 }

describe('cold storage and the calendar', () => {
  it('keeps dry sugar and charges once per powered night even on days off', () => {
    const left = { lemons:50, sugar:30, ice:20 }
    expect(storeOvernight(left,warmRoom,'hot')).toMatchObject({
      kept:{ lemons:37.5, sugar:30, ice:0 }, lost:{ lemons:12.5, sugar:0, ice:20 }, power:0,
    })
    expect(storeOvernight(left,storage,'hot')).toMatchObject({
      kept:{ lemons:47.5, sugar:30, ice:12 }, saved:{ lemons:10, sugar:0, ice:12 }, power:storage.power,
    })
    const run = createSeason(config)
    run.stands[0].inventory = left
    const first = playDay(run,move({ ...closed, equipment:'cooler', chill:true }))
    expect(first.stands[0].cash).toBe(20-prices.cooler-storage.power)
    expect(first.stands[0].cooler).toBe(true)
    expect(first.stands[0].perks).toEqual([])
    expect(first.stands[0].inventory.ice).toBe(12)
    expect(starterPlan(first).chill).toBeUndefined()
    const second = playDay(first,move(closed))
    expect(second.stands[0].cash).toBe(first.stands[0].cash)
    expect(second.stands[0].inventory.ice).toBe(0)
    expect(second.stands[0].inventory.sugar).toBe(30)
    expect(second.stands[0].inventory.lemons).toBeLessThan(first.stands[0].inventory.lemons)
    expect(run.stands[0].inventory).toEqual(left)
  })

  it('reports calibrated odds while preserving every matched weather and flavor draw', () => {
    const hits = new Map<number,number[]>()
    for (let seed=1;seed<=6000;seed++) {
      const report = forecast(seed,1,4)
      const weather = marketFor(seed,2,4).weather
      const n = report.odds[report.likely]
      const data = hits.get(n) ?? []
      data.push(Number(report.likely === weather))
      hits.set(n,data)
      if (seed <= 10) {
        expect(Object.values(report.odds).reduce((sum,k) => sum+k)).toBe(100)
        const run = createSeason({...config,seed})
        const next = playDay(run,move(closed))
        expect(today(run).tomorrow).toEqual(report)
        expect(next.history[0].market.tomorrow).toEqual(report)
        expect(today(next).weather).toBe(weather)
        for (const r of next.history[0].results) expect(r.overnight?.percent).toBe(spoilage[weather])
      }
    }
    expect(hits.size).toBe(3)
    for (const [n,data] of hits) expect(Math.abs(data.reduce((a,b)=>a+b)/data.length - n/100)).toBeLessThan(0.04)
  })

  it('reconciles consumed, lost and written-off stock without a last-night charge', () => {
    let run = createSeason(config)
    run = playDay(run,move({ ...order, equipment:'cooler', price:90, extra:{ lemons:2, sugar:2, ice:1 } }))
    const night = run.history[0].results[0].overnight!
    const first = accounts(run)[0]
    const p = run.history[0].market.prices
    expect(first.spoiled).toBeCloseTo(night.lost.lemons*p.lemons + night.lost.ice*p.ice, 2)
    expect(first.profit).toBeCloseTo(-prices.cooler - first.spoiled!, 1)
    for(let i=1;i<6;i++) run = playDay(run,move({ ...closed, chill: i % 2 === 0 }))
    expect(today(run).tomorrow).toBeUndefined()
    expect(() => playDay(run,move({ ...closed,chill:true }))).toThrow(/another market day/)
    run = playDay(run,move(closed))
    const rows = accounts(run)
    expect(rows[6].power).toBe(0)
    expect(rows[6].expired).toBe(rows[5].pantry)
    expect(rows.reduce((n,r) => n+r.profit,0)).toBeCloseTo(run.stands[0].cash-20,6)
    expect(run.history[6].results[0].overnight).toBeUndefined()
    expect(announcement(run)).toBeUndefined()
  })
})

describe('one queue, two pitchers', () => {
  it('does not let a second pitcher buy another draw, another batch or a mismatched perk', () => {
    const run = createSeason(config)
    run.stands[0].perks = ['reserve','local']
    const ready = prepareOrder(run,split,null)
    const m = today(run)
    const bill = quote(ready,m,split)
    expect(bill.flavorCost).toBe(0.24)
    expect(bill.batches?.map(b => b.active)).toEqual([['reserve','local'],['reserve']])
    expect(bill.available).toBe(4)
    expect(bill.purchases).toEqual(quote(ready,m,order).purchases)
    const both = playDay(run,move(split)).history[0]
    const one = playDay(run,move(order)).history[0]
    expect(both.visits.map(v => [v.id,v.taste,v.preferred,v.budget])).toEqual(one.visits.map(v => [v.id,v.taste,v.preferred,v.budget]))
    const me = both.results[0]
    expect(me.sold).toBe(4)
    expect(me.sales).toEqual({classic:2,mint:2})
    expect(me.effects.local).toBe(2)
    expect(me.combos?.['reserve+local'] ?? 0).toBeLessThanOrEqual(2)
    expect(me.sold + me.tooPricey + me.lostToRival + me.soldOut).toBe(m.visitors)
    expect(me.stand.cash).toBeCloseTo(20-prices.pitcher-bill.spend+me.revenue,5)
    for (const visit of both.visits) expect(!!visit.served).toBe(visit.winner !== null)
  })

  it('carries only raw stock and charges flavor waste to the actual unsold batch', () => {
    const run = createSeason({ ...config, rivals:[] })
    const stand = prepareOrder(run,split,null)
    const market = { ...today(run), demand:{mint:100,classic:0,strawberry:0}, visitors:2 }
    const {results,visits} = resolveDay(config.seed, market,[stand],[{...split,price:1}])
    expect(visits.map(v=>v.served)).toEqual(['mint','mint'])
    const next = { ...run, history:[{market, starting:run.stands, picks:[null], offers:[[]], results, visits}] }
    expect(accounts(next)[0].waste).toBe(0)
    const cleared = resolveDay(config.seed,{...market,visitors:5},[stand],[{...split,price:1}])
    expect(cleared.visits.map(v=>v.served)).toEqual(['mint','mint','classic','classic',undefined])
    expect(cleared.results[0].soldOut).toBe(1)
  })

  it('fits an over-budget split and rejects invalid or unowned equipment', () => {
    const run = createSeason(config)
    const ready = prepareOrder(run,split,null)
    const fitted = fitPlan(ready,today(run),{...split,cups:100,second:{flavor:'mint',cups:70}})
    expect(fitted.second!.cups).toBe(fitted.cups-1)
    expect(quote(ready,today(run),fitted).affordable).toBe(true)
    expect(fitPlan({ ...ready,cash:0 },today(run),split).second).toBeUndefined()
    for (const bad of [{equipment:undefined}, {equipment:'press'}, {equipment:'freezer'}, {chill:true},
      {edition:2}, {second:{flavor:'mint',cups:0}}, {second:{flavor:'mint',cups:4}},
      {second:{flavor:'mint',cups:1.5}}, {second:{flavor:'classic',cups:1}}] as Partial<Plan>[]) {
      expect(() => playDay(run,move({...split,...bad}))).toThrow()
    }
    expect(() => playDay(playDay(run,move(split)),move(split))).toThrow()
  })
})

describe('learning, loyalty and competition', () => {
  it('shows buyer reactions free, withholds exact measurements until the kit is paid for', () => {
    const run = createSeason(config)
    const noKit = playDay(run,move(order))
    const free = feedback(noKit,noKit.history[0]).join(' ')
    expect(free).toContain('Buyers')
    expect(free).not.toMatch(/average|Tasting kit/i)
    expect(morning(noKit,order,null).taste).toBe('')
    const trial: Plan = { ...order,equipment:'tasting' }
    expect(morning(noKit,trial,null).taste).toBe('')
    const paid = playDay(noKit,move(trial))
    expect(feedback(paid,paid.history[1]).join(' ')).toContain('Crowd average')
    const board = morning(paid,order,null)
    expect(board.taste).toContain('Morning sample (8)')
    const panel = tastePanel(config.seed,today(paid),paid.stands.length)
    const third = playDay(paid,move(order))
    expect(panel).toEqual(third.history[2].visits.slice(0,8).map(v=>v.taste))
    expect(board.gear.map(g=>g.key)).toEqual(['cooler','pitcher','tasting'])
  })

  it('announces a real adjustment and scouts precisely the committed order', () => {
    const start = createSeason({ ...config, seed:9 })
    const first = playDay(start,move({...order,cups:1,price:1}))
    expect(first.history[0].results[0].soldOut).toBeGreaterThan(0)
    const news = announcement(first)!
    expect(news.kind).toBe('batch')
    const plan = { ...order,scout:news.seat }
    const board = morning(first,plan,null)
    expect(board.news).toBe(news.message)
    const result = playDay(first,move(plan)).history[1]
    const rival = result.results[news.seat].plan
    expect(result.announcement).toEqual(news)
    expect(rival).toEqual(rivalOrder(first,news.seat).plan)
    expect(board.intel).toContain(rival.flavor)
    expect(board.intel).toContain(rival.cups + ' cups at $' + rival.price.toFixed(2))
    expect(accounts(playDay(first,move(plan)))[1].purchases).toBe(scoutFee(plan))
    const ordinary = playDay(start,move({ ...order,price:15 }))
    expect(announcement(ordinary)?.message).not.toBe(news.message)
    expect(today(first)).toEqual(today(ordinary))
    expect(announcement(createSeason({...config,rivals:[]}))).toBeUndefined()
  })

  it('makes all three rivals capable of breaking their usual pattern', () => {
    const counts = [0,0,0]
    for(let seed=1;seed<=100;seed++){
      const run = createSeason({...config,seed})
      const market = today(run)
      if (rivalOrder(run,1).plan.flavor !== 'classic') counts[0]++
      if (rivalOrder(run,2).plan.flavor === 'classic') counts[1]++
      if (rivalOrder(run,3).plan.flavor !== market.favorite) counts[2]++
    }
    for (const n of counts) {
      expect(n).toBeGreaterThan(0)
      expect(n).toBeLessThan(50)
    }
  })

  it('quotes a sale against the weather-adjusted menu even when the price matches yesterday', () => {
    const start = createSeason({ ...config, seed:7, days:14 })
    const first = playDay(start, { pick:'special', plan:{ ...split, flavor:'mint', cups:7,
      second:{flavor:'strawberry',cups:2}, recipe:{lemons:2,sugar:2,ice:2}, price:2.45 } })
    expect(first.history[0].market.weather).toBe('sunny')
    expect(today(first).weather).toBe('hot')
    expect(announcement(first)?.message).toContain('20¢ off the usual price for this weather')
    expect(rivalOrder(first,2).plan.price).toBe(first.history[0].results[2].plan.price)
  })

  it('funds rival equipment with the same prices, honors announcements and replays all 30 days', () => {
    let run = createSeason({ ...config,days:30,variant:'invest' })
    const purchases = new Set<string>()
    for (let day=1; day<=30; day++) {
      const expected = announcement(run)
      const orders = strategies.map((_,i) => rivalOrder(run,i+1))
      if (day === 30) expect(() => prepareOrder(run,{ ...closed,equipment:'cooler' },null)).toThrow()
      const target = orders.findIndex(r => r.plan.second)
      const plan = target < 0 ? closed : { ...closed,scout:target+1 }
      const board = morning(run,plan,null)
      run = playDay(run,move(plan))
      const result = run.history.at(-1)!
      expect(result.announcement).toEqual(expected)
      if (target >= 0) {
        const { flavor,cups,second,price } = result.results[target+1].plan
        expect(board.intel).toContain((cups-second!.cups)+' '+flavor+' + '+second!.cups+' '+second!.flavor)
        expect(board.intel).toContain(cups+' cups at $'+price.toFixed(2))
      }
      for (const [i,rival] of orders.entries()) {
        const seat = i+1
        const r = result.results[seat]
        expect(r.plan).toEqual(rival.plan)
        if (r.plan.equipment) {
          expect(day).toBeGreaterThanOrEqual(3)
          purchases.add(r.plan.equipment)
        }
        const fee = result.picks[seat] ? variants.invest.price : 0
        expect(r.stand.cash).toBeCloseTo(result.starting[seat].cash-fee-purchaseCost(r.plan)-r.quote.spend+r.revenue,5)
      }
    }
    expect([...purchases].sort()).toEqual(['cooler','pitcher','tasting'])
    expect(run.history.some(d => d.results.some(r => r.plan.second))).toBe(true)
    const book = { records:[], session:{ run,draft:move(run.history.at(-1)!.results[0].plan),receipt:true } }
    expect(exportSheet(unpack(pack(book)).session!)).toEqual(exportSheet(book.session))
  })

  it('tires only repeated menu items, with a deliberate House special exception', () => {
    let run = createSeason(config)
    run = playDay(run,move(split))
    expect(fatigue(run.stands[0],'classic')).toBe(0)
    run = playDay(run,move({ ...split,equipment:undefined }))
    const me = run.stands[0]
    expect(fatigue(me,'classic')).toBe(0.15)
    expect(fatigue(me,'mint')).toBe(0.15)
    expect(fatigue(me,'strawberry')).toBe(0)
    expect(fatigue({ ...me,perks:['special'] },'classic')).toBe(0)
    const after = playDay(run,move({ ...order,flavor:'strawberry' }))
    expect(fatigue(after.stands[0],'classic')).toBe(0)
    expect(fatigue(playDay(run,move(closed)).stands[0],'classic')).toBe(0)
  })

  it('projects rated sales from the opening score, with diminishing returns', () => {
    expect(closingReputation(50,0.75,10,3)).toBe(50)
    expect(closingReputation(50,0.67,10,3)).toBeLessThan(50)
    expect(closingReputation(50,0.85,20,3)).toBeGreaterThan(50)
    expect(closingReputation(50,0.85,20,3)).toBeLessThan(closingReputation(50,0.85,20,2))
    expect(closingReputation(90,0.85,20,3)).toBeLessThan(92)
    expect(closingReputation(50,1,1,3)).toBeLessThanOrEqual(52)
    const day = playDay(createSeason(config),move(order)).history[0]
    const trail = reputationTrail(day)
    expect(trail.at(-1)).toBe(day.results[0].stand.reputation)
    day.visits.forEach((v,i) => {
      if (v.winner !== 0) expect(trail[i]).toBe(i ? trail[i-1] : balance.startingReputation)
    })
  })

  it('replays older purchases, duplicate submits and a split order across an interruption', () => {
    const run = playDay(createSeason(config),move({ ...order,edition:2,equipment:'press' }))
    const s = planMorning(run)
    s.draft = move({ ...split,cups:2,recipe:{lemons:1,sugar:1,ice:1},second:{flavor:'strawberry',cups:1},scout:1 })
    const before = { records:[],session:s }
    expect(unpack(pack(before))).toEqual(before)
    const committed = commitMorning(before)
    expect(commitMorning(committed)).toBe(committed)
    const restored = unpack(pack(committed))
    expect(restored).toEqual(committed)
    const ledger = exportSheet(restored.session!)
    expect(ledger.daysPlayed[0].stands[0].stand.perks).toContain('press')
    expect(ledger.daysPlayed[0].stands[0].overnight).toBeUndefined()
    expect(ledger.daysPlayed[1].stands[0].stand.pitcher).toBe(true)
    expect(ledger.daysPlayed[1].stands[0].plan.second?.flavor).toBe('strawberry')
    expect(ledger.daysPlayed[1].stands[0].overnight).toBeTruthy()
  })
})

describe('the market soundtrack', () => {
  it('gives extreme weather priority, lets the event play next and restores the selection from the calendar', () => {
    const event = { weather:'raining', favorite:'strawberry' } as const
    expect(soundtrack([])).toBe('Penny Pier')
    expect(soundtrack([event])).toBe('Rain Check')
    expect(soundtrack([event,event])).toBe('Berry Parade')
    expect(soundtrack([event,event,event])).toBe('Rain Check')
    expect(soundtrack([{weather:'sunny',favorite:'mint'}])).toBe('Freewheel')
    expect(soundtrack([{weather:'cloudy',favorite:'classic'}])).toBe('Loose Change')
    expect(soundtrack([{weather:'hot',favorite:'mint'}])).toBe('High Tide')
    const markets = Array.from({length:30},(_,i) => marketFor(7,i+1,4))
    const songs = markets.map((_,i) => soundtrack(markets.slice(0,i+1)))
    expect(new Set(songs)).toEqual(new Set(tracks))
    expect(songs.every((song,i) => song !== songs[i-1])).toBe(true)
  })
})
