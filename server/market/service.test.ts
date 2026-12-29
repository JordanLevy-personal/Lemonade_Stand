// @vitest-environment node
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import WebSocket from 'ws'

import { PROTOCOL, seatSession } from '../../src/game/season/online'
import type { Door, RoomView, ServerMessage } from '../../src/game/season/online'
import { createLanServer } from '../socket-server'

const cleanup: (() => unknown)[] = []
afterEach(async () => { for (const undo of cleanup.splice(0).reverse()) await undo() })

const logger = { info() {}, warn() {}, error() {} }
async function serve(folder: string, port = 0) {
  const server = await createLanServer({
    port, logger, heartbeatIntervalMs: 100,
    telemetryDatabasePath: join(folder, 'telemetry.sqlite'), marketDatabasePath: join(folder, 'rooms.sqlite'),
  })
  let closed = false
  const close = async () => { if (!closed) { closed = true; await server.close() } }
  cleanup.push(close)
  return { port: server.port, close }
}
function temporary() {
  const folder = mkdtempSync(join(tmpdir(), 'market-'))
  cleanup.push(() => rmSync(folder, { recursive: true, force: true }))
  return folder
}

async function connect(port: number, path = '/ws/market') {
  const socket = new WebSocket(`ws://127.0.0.1:${port}${path}`)
  const inbox: ServerMessage[] = []
  const waiting: (() => void)[] = []
  let closed: number | undefined
  socket.on('message', data => { inbox.push(JSON.parse(String(data)) as ServerMessage); waiting.splice(0).forEach(f => f()) })
  socket.on('close', code => { closed = code; waiting.splice(0).forEach(f => f()) })
  socket.on('error', () => {})
  cleanup.push(() => socket.close())
  await new Promise<void>(resolve => socket.once('open', resolve))
  const until = async <T>(find: () => T | undefined): Promise<T> => {
    for (;;) {
      const found = find()
      if (found !== undefined) return found
      await new Promise<void>(resolve => waiting.push(resolve))
    }
  }
  const take = <K extends ServerMessage['type']>(type: K, matches: (m: Extract<ServerMessage, { type: K }>) => boolean = () => true) =>
    until(() => {
      const i = inbox.findIndex(m => m.type === type && matches(m as Extract<ServerMessage, { type: K }>))
      return i < 0 ? undefined : inbox.splice(0, i + 1).at(-1) as Extract<ServerMessage, { type: K }>
    })
  return {
    socket, inbox, take,
    send: (message: object) => socket.send(JSON.stringify({ protocol: PROTOCOL, ...message })),
    room: async (matches: (room: RoomView) => boolean = () => true) => (await take('room', m => matches(m.room))).room,
    closed: () => until(() => closed),
  }
}
const host = { type: 'create', name: 'Jo', seller: 'Bea', days: 7, variant: 'draft' }

async function pair(port: number) {
  const jo = await connect(port)
  jo.send(host)
  const mine = await jo.take('seated')
  const sam = await connect(port)
  sam.send({ type: 'look', code: mine.code })
  const door: Door = (await sam.take('door')).door
  sam.send({ type: 'join', code: mine.code, name: 'Sam', seller: 'Pip' })
  const theirs = await sam.take('seated')
  await jo.room(r => r.people.length === 2)
  return { jo, sam, door, code: mine.code, keys: [mine.key, theirs.key] }
}
const order = (view: RoomView, price = 2.05) => ({
  type: 'lock', day: view.run!.history.length + 1, move: { plan: { ...seatSession(view).draft.plan, price }, pick: null },
})

it('plays a day over sockets, keeps the first order secret and survives a restart', async () => {
  const folder = temporary()
  const server = await serve(folder)
  const { jo, sam, door, code, keys } = await pair(server.port)
  expect(door).toMatchObject({ code, phase: 'lobby', days: 7, people: [{ name: 'Jo', seller: 'Bea', here: true }] })
  jo.send({ type: 'start' })
  const planning = await jo.room(r => r.phase === 'planning')
  jo.send(order(planning, 1.93))
  await sam.room(r => r.people[1].locked)
  await server.close()
  expect(await sam.closed()).toBeTypeOf('number')

  const again = await serve(folder, server.port)
  const sam2 = await connect(again.port)
  sam2.send({ type: 'resume', code, key: keys[1] })
  const waiting = await sam2.room()
  expect(JSON.stringify(waiting)).not.toContain('1.93')
  expect(waiting.people.map(p => [p.name, p.here, p.locked])).toEqual([['Sam', true, false], ['Jo', false, true]])
  sam2.send(order(waiting))
  await sam2.room(r => r.people[0].locked && r.phase === 'planning')
  const jo2 = await connect(again.port)
  jo2.send({ type: 'resume', code, key: keys[0] })
  const receipt = await sam2.room(r => r.phase === 'receipt')
  expect(receipt.run!.history[0].results[1].plan.price).toBe(1.93)
  expect(receipt.elapsed).toBeLessThan(2000)
  jo2.send({ type: 'ready', day: 1 })
  sam2.send({ type: 'ready', day: 1 })
  expect((await jo2.room(r => r.phase === 'planning')).run!.history).toHaveLength(1)
})

it('turns away old apps, unreadable messages and guessed codes without disturbing a room', async () => {
  const { port } = await serve(temporary())
  const { jo, sam, code } = await pair(port)
  const old = await connect(port)
  old.send({ ...host, protocol: 0 })
  expect(await old.take('error')).toMatchObject({ code: 'update', message: 'Update Market Week to play online.' })
  for (const raw of ['{', 'null', '[]', '7', '{"type":"toString"}']) {
    sam.socket.send(raw)
    expect((await sam.take('error')).code).toBe('invalid')
  }
  const noisy = await connect(port)
  noisy.socket.send('x'.repeat(9000))
  expect(await noisy.closed()).toBe(1009)
  const guess = await connect(port)
  for (let i = 0; i < 5; i++) guess.send({ type: i % 2 ? 'look' : 'join', code: 'ZZZZZ' + i, name: 'Eve', seller: 'Sol' })
  expect(await guess.closed()).toBe(4008)
  const stranger = await connect(port)
  stranger.send({ type: 'resume', code, key: 'wrong' })
  expect((await stranger.take('error')).code).toBe('moved')
  stranger.send({ type: 'ready', day: 1 })
  expect((await stranger.take('error')).message).toMatch(/Join a room/)
  jo.send({ type: 'start' })
  expect((await sam.room(r => r.phase === 'planning')).people).toHaveLength(2)
})

it('lets the newest window play and marks a silent phone away', async () => {
  const { port } = await serve(temporary())
  const { jo, sam, code, keys } = await pair(port)
  const tab = await connect(port)
  tab.send({ type: 'resume', code, key: keys[0] })
  expect((await jo.take('error')).code).toBe('replaced')
  expect(await jo.closed()).toBe(4001)
  await tab.room()
  tab.send({ type: 'start' })
  await sam.room(r => r.phase === 'planning')
  // Stop answering pings, as a phone does when it loses signal.
  ;(sam.socket as unknown as { _socket: { pause(): void } })._socket.pause()
  expect((await tab.room(r => !r.people[1].here)).people[1].name).toBe('Sam')
  const phone = await connect(port)
  phone.send({ type: 'join', code, seat: 1 })
  const { key } = await phone.take('seated')
  expect(key).not.toBe(keys[1])
  await tab.room(r => r.people[1].here)
})

it('keeps people in their own seats when someone leaves the lobby', async () => {
  const { port } = await serve(temporary())
  const { jo, sam, code } = await pair(port)
  const ada = await connect(port)
  ada.send({ type: 'join', code, name: 'Ada', seller: 'Sol' })
  await jo.room(r => r.people.length === 3)
  sam.send({ type: 'leave' })
  await jo.room(r => r.people.length === 2)
  expect((await ada.room(r => r.people.length === 2)).people.map(p => p.name)).toEqual(['Ada', 'Jo'])
  ada.socket.close()
  expect((await jo.room(r => !r.people[1].here)).people[1].name).toBe('Ada')
})

it('leaves Classic on every other path', async () => {
  const { port } = await serve(temporary())
  for (const path of ['/ws', '/', '/games/lemonade-stand/play/ws']) {
    const classic = await connect(port, path)
    classic.socket.send(JSON.stringify({ type: 'create_room', name: 'Jo', gameMode: 'multiplayer', targetPlayerCount: 2, runLengthDays: 7 }))
    await classic.take('connected' as 'pong')
  }
  expect(await (await fetch(`http://127.0.0.1:${port}/health`)).json()).toEqual({ status: 'ok' })
})
