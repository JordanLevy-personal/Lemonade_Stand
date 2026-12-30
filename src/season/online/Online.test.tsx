import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { formatBusinessClock } from '../../game/daylight'
import { storageKey } from '../../game/season/book'
import { PROTOCOL, sealSeason, seatSession } from '../../game/season/online'
import type { ClientMessage, RoomView, ServerMessage } from '../../game/season/online'
import { createSeason, openDay } from '../../game/season/season'
import type { Move, Season as Run } from '../../game/season/season'
import { dayProgress, promenade } from '../../game/season/street'
import Season from '../Season'
import { readCode, roomLink, roomsKey } from './rooms'

// These play whole days through the real screens, which can outlast the
// default five seconds on a busy machine.
vi.setConfig({ testTimeout: 20_000 })

// A socket the test answers by hand.
class FakeSocket {
  static OPEN = 1
  static all: FakeSocket[] = []
  static get last() { return FakeSocket.all.at(-1)! }
  readyState = 0
  sent: ClientMessage[] = []
  onopen?: () => void
  onclose?: () => void
  onmessage?: (event: { data: string }) => void
  url: string
  constructor(url: string) { this.url = url; FakeSocket.all.push(this) }
  send(data: string) { this.sent.push(JSON.parse(data) as ClientMessage) }
  close() { this.readyState = 3 }
  open() { act(() => { this.readyState = 1; this.onopen?.() }) }
  drop() { act(() => { this.readyState = 3; this.onclose?.() }) }
  say(message: ServerMessage) { act(() => this.onmessage?.({ data: JSON.stringify(message) })) }
}

const code = 'K7M4QP'
let run: Run | undefined
let orders: (Move | undefined)[] = []
let readies = [false, false]
let away = false
let version = 0
function view(patch: Partial<RoomView> = {}): RoomView {
  const history = run?.history.length ?? 0
  const phase = patch.phase ?? (!run ? 'lobby' : 'planning')
  return {
    version: ++version, code, days: 7, variant: 'draft', phase,
    people: [['Jo', 'Bea'], ['Sam', 'Pip']].map(([name, seller], seat) => ({ seat, name, seller: seller as 'Bea', host: !seat,
      here: seat === 0 || !away, locked: !!orders[seat], ready: readies[seat] })),
    ...(run && (history || phase === 'planning') ? { run: sealSeason(run, 0, phase === 'planning', patch.scout) } : {}),
    ...(orders[0] ? { order: orders[0] } : {}), ...patch,
  }
}
const room = (patch?: Partial<RoomView>) => FakeSocket.last.say({ type: 'room', room: view(patch) })
const click = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const sent = (type: ClientMessage['type']) => FakeSocket.last.sent.filter(m => m.type === type).at(-1)

beforeEach(() => {
  vi.stubGlobal('WebSocket', FakeSocket)
  FakeSocket.all = []
  run = undefined; orders = []; readies = [false, false]; away = false
})
afterEach(() => {
  cleanup()
  localStorage.clear()
  history.replaceState(null, '', '/')
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

function enter() {
  render(<Season/>)
  click(/^Play online$/)
  FakeSocket.last.open()
  click(/Create a room/)
  fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Jo' } })
  click(/^Bea$/)
  click(/^Create room/)
  expect(FakeSocket.last.sent).toEqual([{ type: 'create', protocol: PROTOCOL, name: 'Jo', seller: 'Bea', days: 7, variant: 'draft' }])
  FakeSocket.last.say({ type: 'seated', code, key: 'secret' })
}
function begin() {
  enter()
  run = createSeason({ seed: 2, days: 7, variant: 'draft', rivals: [] }, [{ name: 'Jo', seller: 'Bea' }, { name: 'Sam', seller: 'Pip' }])
  room()
}

it('plays from the lobby to the next morning without touching the solo save', () => {
  localStorage.setItem(storageKey, '{"records":[],"active":null}')
  enter()
  expect(FakeSocket.last.url).toBe('ws://localhost:3000/ws/market')
  room({ people: view().people.slice(0, 1) })
  expect(screen.getByText(code)).toBeTruthy()
  expect(location.search).toBe('?play=market&room=' + code)
  expect(screen.getByRole('button', { name: /Start game/ })).toBeDisabled()
  room()
  click(/Start game/)
  expect(sent('start')).toBeTruthy()

  run = createSeason({ seed: 2, days: 7, variant: 'draft', rivals: [] }, [{ name: 'Jo', seller: 'Bea' }, { name: 'Sam', seller: 'Pip' }])
  room()
  expect(screen.getByText('Sam is still planning.')).toBeTruthy()
  expect(screen.queryByText(/#\d/)).toBeNull()
  expect(screen.getByRole('button', { name: 'Sam' })).toBeDisabled()
  expect(screen.getByText(/Scouting opens on day two/)).toBeTruthy()
  click(/^Pass$/)
  fireEvent.change(screen.getByLabelText('Cups to stock'), { target: { value: '4' } })
  expect(FakeSocket.last.sent.filter(m => m.type === 'lock')).toEqual([])
  click(/^Lock in order$/)
  const lock = sent('lock') as Extract<ClientMessage, { type: 'lock' }>
  expect(lock).toMatchObject({ day: 1, move: { pick: null, plan: { cups: 4 } } })

  orders = [lock.move]
  room()
  expect(screen.getByText('Order locked in')).toBeTruthy()
  expect(screen.getByRole('img', { name: 'You stand' }).querySelector('image')!.getAttribute('href'))
    .toBe(screen.getByText(/Jo \(you\)/).closest('.seat')!.querySelector('image')!.getAttribute('href'))
  click(/^Change order$/)
  expect(sent('unlock')).toEqual({ type: 'unlock', day: 1 })
  orders = []
  room()
  expect(screen.getByLabelText('Cups to stock')).toHaveValue('4')

  run = openDay(run, [lock.move, { plan: { ...lock.move.plan, price: 1.85 }, pick: null }])
  room({ phase: 'receipt', elapsed: 0 })
  expect(screen.getByLabelText('Market time 8:00 AM')).toBeTruthy()
  expect(screen.queryByRole('button', { name: /Pause|2×/ })).toBeNull()
  click(/^See receipt$/)
  expect(screen.getByText('Day 1 receipt')).toBeTruthy()
  click(/Ready for tomorrow/)
  expect(sent('ready')).toEqual({ type: 'ready', day: 1 })
  readies = [true, false]
  room({ phase: 'receipt', elapsed: 9000 })
  expect(screen.getByText('Sam is still looking at the receipt.')).toBeTruthy()
  expect(screen.getByText('Day 1 receipt')).toBeTruthy()
  readies = [false, false]
  room()
  expect(screen.getByText('Day 2 of 7')).toBeTruthy()
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
  click(/^Sam$/)
  expect(confirm.mock.calls[0][0]).toMatch(/yesterday’s order for Sam/)
  confirm.mockRestore()
  expect(sent('scout')).toEqual({ type: 'scout', day: 2, seat: 1 })
  room({ scout: 1 })
  expect(screen.getByText(/^Yesterday Sam stocked/)).toBeTruthy()
  expect(localStorage.getItem(storageKey)).toBe('{"records":[],"active":null}')
})

it('reconnects by itself, keeps edits on the device and returns to a day in progress', () => {
  vi.useFakeTimers()
  begin()
  click(/^Pass$/)
  fireEvent.change(screen.getByLabelText('Cups to stock'), { target: { value: '7' } })
  FakeSocket.last.drop()
  expect(screen.getByText(/Reconnecting/)).toBeTruthy()
  expect(screen.getByRole('button', { name: /Lock in order/ })).toBeDisabled()
  fireEvent.change(screen.getByLabelText('Cups to stock'), { target: { value: '8' } })
  act(() => vi.advanceTimersByTime(600))
  FakeSocket.last.open()
  expect(FakeSocket.last.sent).toEqual([{ type: 'resume', protocol: PROTOCOL, code, key: 'secret' }])
  room()
  expect(screen.getByLabelText('Cups to stock')).toHaveValue('8')

  cleanup()
  render(<Season/>)
  FakeSocket.last.open()
  expect(sent('resume')).toBeTruthy()
  room()
  expect(screen.getByLabelText('Cups to stock')).toHaveValue('8')
  expect(JSON.stringify(FakeSocket.all.flatMap(s => s.sent))).not.toContain('"cups"')

  const plan = seatSession(view()).draft.plan
  run = openDay(run!, [{ plan, pick: null }, { plan, pick: null }])
  room({ phase: 'receipt', elapsed: 6000 })
  expect(screen.getByLabelText('Market time ' + formatBusinessClock(dayProgress(promenade(run.history[0]), 6)))).toBeTruthy()
  FakeSocket.last.drop()
  act(() => vi.advanceTimersByTime(3000))
  FakeSocket.last.open()
  room({ phase: 'receipt', elapsed: 999_000 })
  expect(screen.getByText('Day 1 receipt')).toBeTruthy()
})

it('notices a connection that went silent', () => {
  vi.useFakeTimers()
  begin()
  const first = FakeSocket.last
  act(() => vi.advanceTimersByTime(20_000))
  expect(first.sent.at(-1)).toEqual({ type: 'ping' })
  first.say({ type: 'pong' })
  act(() => vi.advanceTimersByTime(27_000))
  expect(FakeSocket.last).toBe(first)
  act(() => vi.advanceTimersByTime(2000))
  expect(FakeSocket.last).not.toBe(first)
})

it('joins from a link, or takes back a seat that is away', () => {
  history.replaceState(null, '', '/?play=market&room=k7m4qp')
  render(<Season/>)
  FakeSocket.last.open()
  expect(FakeSocket.last.sent).toEqual([{ type: 'look', protocol: PROTOCOL, code }])
  away = true
  FakeSocket.last.say({ type: 'door', door: view() })
  expect(screen.getByRole('button', { name: /^Bea/ })).toBeDisabled()
  expect(screen.getByRole('button', { name: /^Join room/ })).toBeDisabled()
  fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'sam' } })
  expect(screen.getByRole('button', { name: /^Join room/ })).toBeDisabled()
  fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Ada' } })
  click(/^Join room/)
  expect(FakeSocket.last.sent.at(-1)).toEqual({ type: 'join', protocol: PROTOCOL, code, name: 'Ada', seller: 'Lou' })
  FakeSocket.last.say({ type: 'error', code: 'invalid', message: 'Lou is taken. Choose another seller.' })
  expect(screen.getByRole('alert')).toHaveTextContent('Lou is taken')
  click(/I’m Sam/)
  expect(FakeSocket.last.sent.at(-1)).toEqual({ type: 'join', protocol: PROTOCOL, code, seat: 1 })
})

it('stops when another window takes over, and forgets a seat that moved', () => {
  vi.useFakeTimers()
  begin()
  FakeSocket.last.say({ type: 'error', code: 'replaced', message: 'This game is open in another window.' })
  const count = FakeSocket.all.length
  act(() => vi.advanceTimersByTime(60_000))
  expect(FakeSocket.all).toHaveLength(count)
  click(/Try again here/)
  expect(FakeSocket.all).toHaveLength(count + 1)
  FakeSocket.last.open()
  FakeSocket.last.say({ type: 'error', code: 'moved', message: 'This seat is now played on another device.' })
  expect(screen.getByRole('alert')).toHaveTextContent('another device')
  expect(JSON.parse(localStorage.getItem(roomsKey)!)).toEqual([])
  expect(screen.getByRole('button', { name: /Create a room/ })).toBeTruthy()
})

it('leaves online play out of the single file build', () => {
  render(<Season offline/>)
  expect(screen.queryByRole('button', { name: /Play online/ })).toBeNull()
  expect(FakeSocket.all).toEqual([])
})

it('reads a typed code and a pasted invitation', () => {
  expect(readCode('k7m 4qp')).toBe(code)
  expect(readCode(roomLink(code))).toBe(code)
  expect(readCode('Play Market Week with me. Room ' + code + ' ' + roomLink(code))).toBe(code)
})
