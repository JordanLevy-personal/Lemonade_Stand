import type { IncomingMessage } from 'node:http'
import type { Duplex } from 'node:stream'

import type { WebSocket, WebSocketServer } from 'ws'

import { PROTOCOL } from '../../src/game/season/online'
import type { ServerMessage } from '../../src/game/season/online'
import { RoomError, Rooms } from './rooms'
import { RoomStore } from './store'

export const MARKET_PATH = '/ws/market'
const OPEN = 1
const HOUR = 60 * 60 * 1000

interface Link {
  socket: WebSocket
  address: string
  alive: boolean
  wrong: number
  code?: string
  seat?: number
}

interface MarketServiceOptions {
  path: string
  now?: () => number
  heartbeatMs?: number
  log?: (event: string, details: Record<string, unknown>) => void
}

export function isMarketPath(request: IncomingMessage) {
  return (request.url ?? '').split('?')[0].replace(/\/$/, '').endsWith(MARKET_PATH)
}

// Cloudflare replaces this header, so a visitor cannot choose its value.
function addressOf(request: IncomingMessage) {
  const visitor = request.headers['cf-connecting-ip']
  return (Array.isArray(visitor) ? visitor[0] : visitor) ?? request.socket.remoteAddress ?? 'unknown'
}

// Counts events per address and forgets them after an hour.
class Allowance {
  private counts = new Map<string, number>()
  private readonly limit: number
  constructor(limit: number) { this.limit = limit }
  use(address: string) {
    const n = (this.counts.get(address) ?? 0) + 1
    this.counts.set(address, n)
    return n <= this.limit
  }
  spent(address: string) { return (this.counts.get(address) ?? 0) >= this.limit }
  reset() { this.counts.clear() }
}

export async function createMarketService({ path, now = Date.now, heartbeatMs = 15_000, log = () => {} }: MarketServiceOptions) {
  const { WebSocketServer: Server } = await import('ws')
  const store = new RoomStore(path)
  const rooms = new Rooms(store, now)
  const sockets: WebSocketServer = new Server({ noServer: true, maxPayload: 8 * 1024 })
  const links = new Set<Link>()
  const guesses = new Allowance(40)
  const creations = new Allowance(40)
  rooms.expire()

  const send = (link: Link, message: ServerMessage) => {
    if (link.socket.readyState === OPEN) link.socket.send(JSON.stringify(message))
  }
  const inRoom = (code: string) => [...links].filter(l => l.code === code)
  function broadcast(code: string) {
    for (const link of inRoom(code)) send(link, { type: 'room', room: rooms.view(code, link.seat!) })
  }

  function step(link: Link) {
    const { code, seat } = link
    link.code = link.seat = undefined
    if (code === undefined || seat === undefined) return
    rooms.away(code, seat)
    broadcast(code)
  }

  function sit(link: Link, code: string, seat: number, key?: string) {
    if (link.code !== undefined) step(link)
    // The same seat opened twice. The newest window plays and the other stops.
    for (const old of inRoom(code).filter(l => l.seat === seat)) {
      old.code = old.seat = undefined
      send(old, { type: 'error', code: 'replaced', message: 'This game is open in another window.' })
      old.socket.close(4001, 'replaced')
    }
    rooms.arrive(code, seat)
    link.code = code
    link.seat = seat
    if (key) send(link, { type: 'seated', code, key })
    broadcast(code)
  }

  function guard<T>(link: Link, action: () => T): T {
    if (guesses.spent(link.address)) throw new RoomError('limit', 'Too many wrong codes. Try again in an hour.')
    try {
      return action()
    } catch (error) {
      if (error instanceof RoomError && error.code === 'gone') {
        guesses.use(link.address)
        link.wrong++
      }
      throw error
    }
  }

  function handle(link: Link, raw: string) {
    let message: Record<string, unknown>
    try {
      message = JSON.parse(raw) as Record<string, unknown>
      if (typeof message !== 'object' || message === null) throw Error()
    } catch {
      throw new RoomError('invalid', 'That message could not be read.')
    }
    const { type } = message
    if (type === 'ping') return send(link, { type: 'pong' })
    if (type === 'look' || type === 'create' || type === 'join' || type === 'resume') {
      if (message.protocol !== PROTOCOL) throw new RoomError('update', 'Update Market Week to play online.')
      if (type === 'look') return send(link, { type: 'door', door: guard(link, () => rooms.look(message.code)) })
      if (type === 'create') {
        if (!creations.use(link.address)) throw new RoomError('limit', 'Too many new rooms. Try again in an hour.')
        const { name, seller, days, variant } = message
        const { code, key } = rooms.create({ name, seller, days, variant })
        log('room_created', { days, variant })
        return sit(link, code, 0, key)
      }
      if (type === 'resume') {
        const { code, seat } = guard(link, () => rooms.resume(message.code, message.key))
        return sit(link, code, seat)
      }
      const taken = guard(link, () => message.seat === undefined ?
        rooms.join(message.code, { name: message.name, seller: message.seller }) : rooms.take(message.code, message.seat))
      return sit(link, taken.code, taken.seat, taken.key)
    }

    const { code, seat } = link
    if (code === undefined || seat === undefined) throw new RoomError('invalid', 'Join a room first.')
    switch (type) {
      case 'start': rooms.start(code, seat); break
      case 'lock': rooms.lock(code, seat, message.day, message.move); break
      case 'unlock': rooms.unlock(code, seat, message.day); break
      case 'scout': rooms.scout(code, seat, message.day, message.seat); break
      case 'ready': rooms.ready(code, seat, message.day); break
      case 'leave': {
        const lobby = rooms.look(code).phase === 'lobby'
        rooms.leave(code, seat)
        link.code = link.seat = undefined
        // Seats close up in the lobby. Devices keep their own person.
        if (lobby) for (const other of inRoom(code)) if (other.seat! > seat) other.seat!--
        break
      }
      default: throw new RoomError('invalid', 'That message could not be read.')
    }
    broadcast(code)
  }

  function report(link: Link, error: unknown) {
    if (!(error instanceof RoomError)) {
      log('failure', { error: error instanceof Error ? error.message : String(error) })
      return send(link, { type: 'error', code: 'invalid', message: 'The room couldn’t save that. Try again.' })
    }
    send(link, { type: 'error', code: error.code, message: error.message })
    if (error.code === 'limit' || link.wrong >= 5) link.socket.close(4008, 'too many attempts')
  }

  function connect(socket: WebSocket, request: IncomingMessage) {
    const link: Link = { socket, address: addressOf(request), alive: true, wrong: 0 }
    links.add(link)
    socket.on('pong', () => { link.alive = true })
    socket.on('message', data => {
      link.alive = true
      try {
        handle(link, String(data))
      } catch (error) {
        report(link, error)
      }
    })
    socket.on('error', () => {})
    socket.on('close', () => {
      links.delete(link)
      try {
        step(link)
      } catch (error) {
        report(link, error)
      }
    })
  }

  // A phone that loses signal never says goodbye. Miss one round trip and
  // the seat is away, so the others know and another device can take it.
  const heartbeat = setInterval(() => {
    for (const link of links) {
      if (!link.alive) link.socket.terminate()
      else {
        link.alive = false
        link.socket.ping()
      }
    }
  }, heartbeatMs)
  const hourly = setInterval(() => {
    guesses.reset()
    creations.reset()
    try {
      rooms.expire()
    } catch (error) {
      log('failure', { error: String(error) })
    }
  }, HOUR)

  return {
    accept(request: IncomingMessage, socket: Duplex, head: Buffer) {
      sockets.handleUpgrade(request, socket, head, client => connect(client, request))
    },
    async close() {
      clearInterval(heartbeat)
      clearInterval(hourly)
      // Presence is not saved, so there is nothing to record on the way out.
      for (const link of links) {
        link.code = link.seat = undefined
        link.socket.terminate()
      }
      await new Promise<void>(resolve => sockets.close(() => resolve()))
      store.close()
    },
  }
}
