// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { callNoon, closeDay, commitMorning, exportSheet, pack, planMorning, reprice } from '../src/game/season/book'
import type { Book } from '../src/game/season/book'
import { createSeason } from '../src/game/season/season'
import { promenade } from '../src/game/season/street'
import { phoneReport } from './phone-playtests'

const hold = { kind: 'hold' } as const
let folder: string
beforeEach(() => { folder = mkdtempSync(join(tmpdir(), 'phone-playtests-')) })
afterEach(() => { rmSync(folder, { recursive: true, force: true }) })

function play(length: number): Book {
  let run = createSeason({ variant: 'classic', seed: 2, days: 7, rivals: ['premium'] })
  let book: Book = { records: [], session: planMorning(run) }
  for (let day = 0; day < length; day++) {
    const session = planMorning(run)
    session.draft.plan.cups = 1
    book = commitMorning({ session, records: [] })
    run = book.session!.run
  }
  return book
}

it('keeps score-only results separate from the active replay and ignores unplayed drafts', () => {
  const save = join(folder, 'MarketWeek-v1.json')
  const finished = play(7)
  writeFileSync(save, pack({ ...play(0), records: finished.records }))
  expect(phoneReport(folder)).toEqual({ finished: 1, scoresWithoutLedger: 1, daysPlayed: 0, runs: [] })
  writeFileSync(save, pack(finished))
  const result = phoneReport(folder)
  expect(result).toMatchObject({ finished: 1, scoresWithoutLedger: 0, daysPlayed: 7 })
  expect(result.runs).toHaveLength(1)
  const first = finished.session!.run.history[0].results[0]
  expect(result.runs[0].days[0].stands[0]).toMatchObject({
    cash: first.stand.cash, owned: first.stand.perks, active: first.quote.active, sold: first.sold,
  })
})

it('reports each noon call and what the flyers brought', () => {
  const start = planMorning(createSeason({ variant: 'invest', seed: 2, days: 7, rivals: ['premium'], rules: 4 }))
  start.draft = { pick: null, plan: { ...start.draft.plan, cups: 6, equipment: 'jars', flyer: 'mint' } }
  let book = callNoon(commitMorning({ session: start, records: [] }), { kind: 'price', price: 1.7 })
  book = commitMorning({ ...book, session: planMorning(book.session!.run) })
  // Stopped at noon on day two, so only the first day counts.
  writeFileSync(join(folder, 'MarketWeek-v1.json'), pack(book))
  expect(phoneReport(folder).runs[0].days).toHaveLength(1)
  book = callNoon(book, { kind: 'hold' })
  writeFileSync(join(folder, 'MarketWeek-v1.json'), pack(book))
  const [run] = phoneReport(folder).runs
  expect(run.rules).toBe(4)
  const [first, second] = run.days.map(d => d.stands[0])
  expect(first).toMatchObject({ plan: { noon: { kind: 'price', price: 1.7 } }, noon: { price: 1.7 }, equipment: { jars: true, chest: false } })
  expect(second.plan.noon).toEqual({ kind: 'hold' })
  expect(second.guests).toBeGreaterThan(0)
  expect(second.guestsServed).toBeLessThanOrEqual(second.guests)
})

it('reports every price and both cold units once the stand closes', () => {
  const morning = (book: Book, equipment: 'fridge' | 'chest', cold: 'fridge' | 'both') => {
    const session = planMorning(book.session!.run)
    session.draft = { pick: null, plan: { ...session.draft.plan, cups: 3, price: 2, equipment, cold } }
    return commitMorning({ ...book, session })
  }
  const run0 = createSeason({ variant: 'invest', seed: 2, days: 7, rivals: ['premium'], rules: 5 })
  let book = morning({ records: [], session: planMorning(run0) }, 'fridge', 'fridge')
  book = reprice(morning(closeDay(callNoon(book, hold)), 'chest', 'both'), 1.8, 10)
  book = callNoon(book, hold)
  book = reprice(book, 1.6, book.session!.clock! + 5)
  // Day two is still open, so only the first has a result.
  writeFileSync(join(folder, 'MarketWeek-v1.json'), pack(book))
  expect(phoneReport(folder).runs[0].days).toHaveLength(1)
  writeFileSync(join(folder, 'MarketWeek-v1.json'), pack(closeDay(book)))
  const [run] = phoneReport(folder).runs
  expect(run.rules).toBe(5)
  expect(run.days[0].stands[0].prices).toEqual([])
  const me = run.days[1].stands[0]
  expect(me.plan).toMatchObject({ price: 2, cold: 'both', noon: { kind: 'hold' }, prices: [{ price: 1.8 }, { price: 1.6 }] })
  expect(me.prices!.map(p => p.price)).toEqual([1.8, 1.6])
  expect(me.prices![0].sold).toBeLessThanOrEqual(me.prices![1].sold)
  expect(me.prices![1].sold).toBeLessThanOrEqual(me.sold)
  expect(me.overnight!.power).toBe(1)
})

it('reports what an event did to the crowd and how the player answered it', () => {
  // Market 4 has a tour bus on day five.
  let book: Book = { records: [], session: planMorning(createSeason({ variant: 'classic', seed: 4, days: 7, rivals: ['premium'], rules: 6 })) }
  const morning = (cups = 6, price = 1.6) => {
    const session = planMorning(book.session!.run)
    session.draft = { pick: null, plan: { ...session.draft.plan, cups, price } }
    return callNoon(commitMorning({ ...book, session }), hold)
  }
  for (let day = 1; day < 5; day++) book = closeDay(morning())
  book = morning(12, 2.1)
  const { time } = promenade(book.session!.open!).turn!
  book = closeDay(reprice(book, 2.4, time + 1))
  writeFileSync(join(folder, 'MarketWeek-v1.json'), pack(book))
  const [run] = phoneReport(folder).runs
  expect(run.rules).toBe(6)
  const { visits, turn, results } = book.session!.run.history[4]
  const day = run.days[4], [me] = day.stands
  expect(day).toMatchObject({ market: { event: 'bus', headline: 'Tour bus' }, turn, came: visits.length, passengers: 8 })
  // A price that went up after the bus came is an answer to it.
  expect(me.plan.prices![0].at).toBeGreaterThanOrEqual(turn!.at)
  expect(me.prices).toEqual(results[0].prices)
  expect(day.stands.reduce((n, s) => n + s.passengersServed, 0)).toBe(visits.filter(v => v.bus && v.winner !== null).length)
  const quiet = run.days.find(d => !d.market.event)!
  expect(quiet).toMatchObject({ market: { headline: '' }, came: quiet.market.visitors, passengers: 0 })
  expect(quiet.turn).toBeUndefined()
})

it('counts identical markets independently and keeps partial runs distinct', () => {
  const history = join(folder, 'MarketWeek-History')
  mkdirSync(history)
  const finished = play(7)
  const part = play(2)
  writeFileSync(join(folder, 'MarketWeek-v1.json'), pack({ ...finished, records: [...finished.records, ...finished.records] }))
  writeFileSync(join(history, 'previous.json'), JSON.stringify(exportSheet(finished.session!)))
  writeFileSync(join(history, 'partial.json'), JSON.stringify(exportSheet(part.session!)))
  const result = phoneReport(folder)
  expect(result).toMatchObject({ finished: 2, scoresWithoutLedger: 0, daysPlayed: 16 })
  expect(result.runs.map(r => r.complete)).toEqual([false, true, true])
  expect(phoneReport(folder)).toEqual(result)
})
