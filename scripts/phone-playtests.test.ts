// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { commitMorning, exportSheet, pack, planMorning } from '../src/game/season/book'
import type { Book } from '../src/game/season/book'
import { createSeason } from '../src/game/season/season'
import { phoneReport } from './phone-playtests'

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
