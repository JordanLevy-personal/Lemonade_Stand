import { expect, it } from 'vitest'
import { dispatch, exportRun } from '../../../mac/bridge'
import { accounts } from './insights'
import { callNoon, closeDay, commitMorning, exportSheet, planMorning, reprice } from './book'
import { calendar } from './calendar'
import { announced, events } from './events'
import { quote } from './market'
import { sealSeason } from './online'
import type { RoomView } from './online'
import { createSeason, offersFor, openDay, prepareOrder, today } from './season'
import type { Move, Season } from './season'
import { dayProgress } from './street'
import type { Plan } from './types'

const base: Plan = { edition: 3, recipe: { lemons: 2.3, sugar: 2.1, ice: 2 }, flavor: 'classic', price: 1.9, cups: 6 }

function play(days: number) {
  let run = createSeason({ seed: 4242, days: 7, variant: 'draft', rivals: [] }, [{ name: 'Sam', seller: 'Pip' }, { name: 'Jo', seller: 'Lou' }])
  while (run.history.length < days) {
    run = openDay(run, run.stands.map((stand, seat): Move => ({ pick: offersFor(run, stand)[0] ?? null,
      plan: { ...base, cups: 5 + seat, price: 1.9 + seat / 10 } })))
  }
  return run
}
// Jo's side of the table, from the second seat.
function view(run: Season, phase: RoomView['phase'], more: Partial<RoomView> = {}): RoomView {
  const person = { here: true, locked: false, ready: false }
  return { version: 9, code: 'KMNPQR', phase, days: 7, variant: 'draft', ...more,
    people: [{ seat: 1, name: 'Jo', seller: 'Lou', host: false, ...person }, { seat: 0, name: 'Sam', seller: 'Pip', host: true, ...person }],
    run: sealSeason(run, 1, phase === 'planning') }
}
const room = (data: unknown) => JSON.parse(dispatch(JSON.stringify({ kind: 'room', data })))

it('gives the native counter the same offers, prices and rules as the room', () => {
  const run = play(3)
  const { game, save, waiting } = room({ view: view(run, 'planning'), saved: { day: 4, draft: { plan: { ...base, cups: 3 } } } })
  expect(save).toBe('')
  expect(waiting).toBe('Sam is still planning.')
  expect(game.offers).toEqual(offersFor(run, run.stands[1]))
  expect(game.plan.cups).toBe(3)
  expect(game.decided).toBe(false)
  expect(game.stands.map((s: { name: string; seller: string }) => [s.name, s.seller])).toEqual([['You', 'Lou'], ['Sam', 'Pip']])
  expect(game.board.scouting.open).toBe(true)
  const plan = { ...base, cups: 4 }
  const next = JSON.parse(dispatch(JSON.stringify({ kind: 'draft', data: { plan, pick: null } }))).game
  expect(next.bill).toEqual(quote(prepareOrder(run, plan, null, 1), today(run), plan))
  expect(() => dispatch(JSON.stringify({ kind: 'open' }))).toThrow(/room/)
})

it('shows a closed day and the final report from the viewer’s side', () => {
  const run = play(7)
  const { game } = room({ view: view(run, 'finished') })
  expect(game.receipt).toBe(true)
  expect(game.closed.results.map((r: { sold: number }) => r.sold)).toEqual([run.history[6].results[1].sold, run.history[6].results[0].sold])
  expect(game.ledger.map((d: { balance: unknown }) => d.balance)).toEqual(accounts(run, 1))
  const report = JSON.parse(exportRun())
  expect(report.daysPlayed).toHaveLength(7)
  expect(report.seed).toBe(4242)
  expect(report.daysPlayed[0].stands).toHaveLength(2)
})

const act = (kind: string, data?: unknown) => JSON.parse(dispatch(JSON.stringify({ kind, data })))

it('stops at noon for one call, then closes on the ledger the web plays', () => {
  const config = { seed: 2, days: 7 as const, variant: 'classic' as const, rivals: ['bargain' as const, 'premium' as const], rules: 4 as const }
  const { game: counter } = act('start', config)
  expect(counter.board.levers.flyer.price).toBe(3)
  expect(counter.board.gear.map((g: { key: string }) => g.key)).toEqual(['fridge','chest','jars','pitcher','tasting'])
  const plan = { ...counter.plan, price: 1.8, cups: 6, flyer: 'mint' }
  act('draft', { plan })
  const { game: half, save } = act('open')
  expect(half.receipt).toBe(false)
  expect(half.open.live).toBe(false)
  expect(half.noon.more[0]).toMatchObject({ flavor: plan.flavor, left: 6 - half.closed.results[0].sold })
  expect(half.closed.street.noon).toBe(half.closed.street.duration)
  expect(half.stands[0].cash).toBe(half.noon.cash)
  expect(() => act('draft', { plan })).toThrow(/open/)
  expect(() => act('open')).toThrow(/open/)
  // Closing the app here comes back to the same call.
  expect(act('load', save).game).toEqual(half)
  const more = { flavor: plan.flavor, cups: 2 }
  const { game: closed } = act('noon', more)
  expect(closed.receipt).toBe(true)
  expect(closed.noon).toBeUndefined()
  const me = closed.closed.results[0]
  expect(me.sold).toBeGreaterThan(me.noon.sold)
  expect([me.posted, me.sale.cups, me.till.at(-1)]).toEqual(['$1.80', 8, me.revenue])
  expect(closed.closed.after.noon.title).toMatch(/You made 2 more/)
  // The street picks up exactly where the morning left it.
  expect(closed.closed.street.noon).toBe(half.closed.street.noon)
  expect(closed.closed.street.walks.slice(0, half.closed.visits.length)).toEqual(half.closed.street.walks)
  const start = planMorning(createSeason(config))
  const web = callNoon(commitMorning({ session: { ...start, draft: { plan } }, records: [] }), { kind: 'more', ...more })
  expect(JSON.parse(exportRun())).toEqual(JSON.parse(JSON.stringify(exportSheet(web.session!))))
  expect(() => act('noon')).toThrow(/closed/)
  act('continue')
  expect(() => act('noon')).toThrow(/no noon call/)
})

it('takes new prices all day and closes on the ledger the web plays', () => {
  const config = { seed: 2, days: 7 as const, variant: 'draft' as const, rivals: ['bargain' as const, 'premium' as const], rules: 5 as const }
  const { game: counter } = act('start', config)
  const plan = { ...counter.plan, price: 2.6, cups: 6 }
  act('draft', { plan, pick: null })
  const { game: half } = act('open')
  expect(half.open).toEqual({ clock: 0, live: true, ceiling: null })
  const { game: cheaper } = act('price', { price: 2.2, clock: 8 })
  expect(cheaper.open.clock).toBe(8)
  expect(cheaper.closed.results[0].posted).toBe('$2.60 → $2.20')
  expect(cheaper.closed.results[0].sale.price).toBe(2.2)
  // The same button works while the stand waits at noon.
  const noon = cheaper.closed.street.duration
  expect(act('price', { price: 2, clock: noon }).game).toMatchObject({ open: { clock: noon }, noon: { cash: cheaper.noon.cash } })
  const more = { flavor: plan.flavor, cups: 2 }
  const { game: afternoon, save } = act('noon', more)
  expect(afternoon.receipt).toBe(false)
  expect(afternoon.noon).toBeUndefined()
  const { street, visits, results: [me] } = afternoon.closed
  expect(afternoon.open.clock).toBeCloseTo(street.noon, 9)
  // The cart holds the day's takings until closing, like a finished day.
  expect(afternoon.stands[0].cash).toBe(me.stand.cash)
  // The till counts what each buyer paid, which is what the sign said.
  const paid = visits.filter((v: { winner: number }) => v.winner === 0).map((v: { paid: number }) => v.paid)
  paid.forEach((_: number, i: number) => expect(me.till[i + 1] - me.till[i]).toBeCloseTo(paid[i], 9))
  // Leaving the app keeps the moment. Coming back carries on from it.
  expect(act('load', save).game).toEqual(afternoon)
  act('clock', street.noon + 3)
  const { game: closed } = act('close')
  expect(closed.receipt).toBe(true)
  expect(closed.open).toBeUndefined()
  expect(closed.closed.results).toEqual(afternoon.closed.results)
  expect(closed.closed.after.prices.title).toBe('You changed the price 2 times')
  expect(closed.closed.after.noon.title).toMatch(/You made 2 more/)
  expect(closed.closed.after.mix.crowd).toBe(visits.length)
  const start = planMorning(createSeason(config))
  let web = commitMorning({ session: { ...start, draft: { plan, pick: null } }, records: [] })
  web = closeDay(callNoon(reprice(reprice(web, 2.2, 8), 2, noon), { kind: 'more', ...more }))
  expect(JSON.parse(exportRun())).toEqual(JSON.parse(JSON.stringify(exportSheet(web.session!))))
  expect(() => act('price', { price: 1, clock: 50 })).toThrow(/closed/)
})

it('leaves a market without the new rules on its original day', () => {
  const { game } = act('start', { seed: 2, days: 7, variant: 'classic', rivals: ['bargain'] })
  expect(game.board.levers).toBeUndefined()
  expect(game.board.gear.map((g: { key: string }) => g.key)).toEqual(['cooler','pitcher','tasting'])
  const { game: closed } = act('open')
  expect(closed.receipt).toBe(true)
  expect(closed.closed.street.noon).toBeUndefined()
  // Its receipt still explains the profit.
  const { noon, prices, mix, profit } = closed.closed.after
  expect([noon, prices, mix]).toEqual([null, null, null])
  expect(profit).toMatch(/Each cup cost/)
})

// The iPhone tests read these views, so both sides test one contract.
it.each(['carnival', 'bus', 'shower'] as const)('tells the phone the news, and nothing about a surprise until it starts · %s', kind => {
  const seed = 1 + Array.from({ length: 400 }, (_, i) => calendar(i + 1).indexOf(kind)).findIndex(on => on > 1 && on < 6)
  const on = calendar(seed).indexOf(kind)
  let { game } = act('start', { seed, days: 7, rivals: ['bargain', 'premium'], variant: 'classic', rules: 6 })
  const hinted = (text: unknown) => new RegExp(events[kind].name + '|"' + kind + '"', 'i').test(JSON.stringify(text))
  while (game.market.day < on + 1) {
    act('open')
    act('noon')
    game = act('close').game
    if (game.market.day === on) {
      expect(game.closed.bulletin).toEqual(announced(kind) ? { kind, title: events[kind].name, detail: events[kind].news } : undefined)
      expect(hinted(game)).toBe(announced(kind))
    }
    game = act('continue').game
  }
  expect(game.bulletin?.title).toBe(announced(kind) ? events[kind].name : undefined)
  expect(hinted(game)).toBe(announced(kind))
  const { price } = game.plan
  game = act('open').game
  expect(game.noon.news).toBe(kind === 'bus' ? events.bus.news : '')
  expect(hinted({ ...game, noon: null })).toBe(announced(kind))
  game = act('noon').game
  expect(game.closed.street.turn?.kind).toBe(announced(kind) ? undefined : kind)
  expect(game.closed.shower?.soundtrack).toBe(kind === 'shower' ? 'Rain Check' : undefined)
  // The top of the screen still describes an ordinary day.
  expect(hinted([game.market, game.soundtrack])).toBe(announced(kind))
  const { turn } = game.closed.street
  if (turn) {
    // Then the music follows the sky, whatever the player does next.
    expect(act('clock', turn.time - 0.1).game.soundtrack).toBe(game.soundtrack)
    const { game: now } = act('clock', turn.time)
    expect(now.market.event).toBe(kind)
    expect(now.soundtrack).toBe(kind === 'shower' ? 'Rain Check' : game.soundtrack)
    expect(act('price', { price: Math.round(price * 100 - 10) / 100, clock: turn.time + 1 }).game.soundtrack).toBe(now.soundtrack)
  }
  const { closed, ledger } = act('close').game
  expect(closed.after.event).toMatchObject({ kind, title: events[kind].name })
  expect(ledger.map((row: { event?: string }) => row.event)).toEqual(Array.from({ length: on + 1 }, (_, i) => events[calendar(seed)[i]!]?.name))
  expect(JSON.parse(exportRun()).daysPlayed[on].market).toMatchObject({ event: kind, headline: events[kind].name })
})

// The phone reads the clock for itself.
it('keeps the surprises the iPhone tests play current', async () => {
  const days = (['bus', 'shower'] as const).map(kind => {
    const seed = 1 + Array.from({ length: 400 }, (_, i) => calendar(i + 1).indexOf(kind)).findIndex(on => on > 1 && on < 5)
    const day = calendar(seed).indexOf(kind) + 1
    let { game } = act('start', { seed, days: 7, rivals: ['bargain', 'premium'], variant: 'classic', rules: 6 })
    const cash: number[] = []
    const open = () => {
      act('open')
      return game = act('noon').game
    }
    while (game.market.day < day) {
      open()
      cash.push(act('close').game.stands[0].cash)
      game = act('continue').game
    }
    const { street } = open().closed
    const { turn, duration } = street
    const at = [...Array.from({ length: 13 }, (_, i) => duration * i / 12), turn.time - 0.01, turn.time, turn.time + 0.01].sort((a, b) => a - b)
    const samples = at.map(time => [time, dayProgress(street, time)])
    // One lower price for whoever is left, a second after it starts.
    game = act('price', { price: Math.round(game.plan.price * 100 - 30) / 100, clock: turn.time + 1 }).game
    cash.push(act('close').game.stands[0].cash)
    return { kind, seed, day, turn, samples, cash }
  })
  await expect(JSON.stringify(days)).toMatchFileSnapshot('../../../ios/Tests/events.json')
})

it('keeps the views the iPhone tests use current', async () => {
  const order: Move = { plan: { ...base, cups: 4 }, pick: null }
  const views = {
    morning: view(play(0), 'planning'), planning: view(play(3), 'planning'), locked: view(play(3), 'planning', { order }),
    receipt: view(play(3), 'receipt', { elapsed: 4000 }), finished: view(play(7), 'finished', { elapsed: 4000 }),
  }
  await expect(JSON.stringify(views)).toMatchFileSnapshot('../../../ios/Tests/rooms.json')
})
