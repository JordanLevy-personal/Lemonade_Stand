import { expect, it } from 'vitest'
import { dispatch, exportRun } from '../../../mac/bridge'
import { accounts } from './insights'
import { quote } from './market'
import { sealSeason } from './online'
import type { RoomView } from './online'
import { createSeason, offersFor, openDay, prepareOrder, today } from './season'
import type { Move, Season } from './season'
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

// The iPhone tests read these views, so both sides test one contract.
it('keeps the views the iPhone tests use current', async () => {
  const order: Move = { plan: { ...base, cups: 4 }, pick: null }
  const views = {
    morning: view(play(0), 'planning'), planning: view(play(3), 'planning'), locked: view(play(3), 'planning', { order }),
    receipt: view(play(3), 'receipt', { elapsed: 4000 }), finished: view(play(7), 'finished', { elapsed: 4000 }),
  }
  await expect(JSON.stringify(views)).toMatchFileSnapshot('../../../ios/Tests/rooms.json')
})
