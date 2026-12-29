import { createHash, randomBytes, randomInt } from 'node:crypto'

import { checkMove, createSeason, openDay, prepareOrder, variants } from '../../src/game/season/season'
import type { Config, Season } from '../../src/game/season/season'
import { codeLength, codeLetters, readMove, sealSeason } from '../../src/game/season/online'
import type { Door, ErrorCode, Phase, RoomView } from '../../src/game/season/online'
import { sellers } from '../../src/game/season/types'
import type { Seller } from '../../src/game/season/types'
import type { Room, RoomStore, Seat } from './store'

export class RoomError extends Error {
  readonly code: ErrorCode
  constructor(code: ErrorCode, message: string) {
    super(message)
    this.code = code
  }
}
const invalid = (message: string) => new RoomError('invalid', message)

export const ROOM_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000
const digest = (key: string) => createHash('sha256').update(key).digest('hex')

function phaseOf(room: Room): Phase {
  if (!room.run) return 'lobby'
  if (room.run.history.length === room.run.config.days) return 'finished'
  return room.opened === undefined ? 'planning' : 'receipt'
}

function readName(input: unknown, people: Seat[]): string {
  // Control and formatting characters could hide or reverse other text.
  const name = typeof input === 'string' ? input.replace(/[\p{C}\p{Z}\s]+/gu, ' ').trim() : ''
  const length = [...name].length
  if (!length || length > 12) throw invalid('Use a name of 1 to 12 characters.')
  const taken = [...people.map(p => p.name), 'You'].map(n => n.toLowerCase())
  if (taken.includes(name.toLowerCase())) throw invalid('That name is taken in this room.')
  return name
}

function readSeller(input: unknown, people: Seat[]): Seller {
  const seller = sellers.find(s => s === input)
  if (!seller) throw invalid('Choose a seller.')
  if (people.some(p => p.seller === seller)) throw invalid(seller + ' is taken. Choose another seller.')
  return seller
}

// The rules of a room, apart from sockets. Every change is worked out on the
// side, saved, and only then becomes the room everyone sees.
export class Rooms {
  private readonly store: RoomStore
  private readonly now: () => number
  private readonly live = new Map<string, Room>()
  // Which seats have a device connected. This is never saved.
  private readonly present = new Map<string, Set<number>>()

  constructor(store: RoomStore, now: () => number = Date.now) {
    this.store = store
    this.now = now
  }

  private find(code: unknown): Room {
    const id = typeof code === 'string' ? code : ''
    const room = this.live.get(id) ?? (id.length === codeLength ? this.store.load(id) : null)
    if (!room) throw new RoomError('gone', 'No room has that code. Check it with your friend.')
    return room
  }

  private here(code: string) {
    return this.present.get(code) ?? new Set<number>()
  }

  private commit(room: Room, change: Partial<Room>): Room {
    const next = this.advance({ ...room, ...change, version: room.version + 1 })
    this.store.save(next, this.now())
    // Rooms with nobody in them are read back from disk when needed.
    if (this.here(next.code).size) this.live.set(next.code, next)
    return next
  }

  // The day opens, or the next morning starts, once everybody has agreed and
  // is there to see it. This runs after every order, tap and arrival.
  private advance(room: Room): Room {
    const { run, people } = room
    if (!run || this.here(room.code).size < people.length) return room
    const phase = phaseOf(room)
    if (phase === 'planning' && people.every(p => p.order)) {
      // New prices can arrive in a deploy while an order sits locked. Hand an
      // order that no longer adds up back to its owner instead of failing.
      const kept = people.map((p, seat) => this.stands(run, p, seat) ? p : { ...p, order: undefined })
      if (kept.some(p => !p.order)) return { ...room, people: kept }
      const day = openDay(run, people.map(p => p.order!))
      return { ...room, run: day, opened: this.now(),
        people: people.map(p => ({ ...p, order: undefined, scout: undefined, ready: false })) }
    }
    if (phase === 'receipt' && people.every(p => p.ready)) {
      return { ...room, opened: undefined, people: people.map(p => ({ ...p, ready: false })) }
    }
    return room
  }

  private stands(run: Season, person: Seat, seat: number) {
    try {
      checkMove(run, person.order!, seat)
      return true
    } catch {
      return false
    }
  }

  private patch(room: Room, seat: number, change: Partial<Seat>) {
    return this.commit(room, { people: room.people.map((p, i) => i === seat ? { ...p, ...change } : p) })
  }

  // Late and repeated taps name the day they were meant for.
  private current(code: string, phase: Phase, day: unknown): Room | null {
    const room = this.find(code)
    const today = (room.run?.history.length ?? 0) + (phase === 'planning' ? 1 : 0)
    return phaseOf(room) === phase && day === today ? room : null
  }

  private newSeat(person: { name: string; seller: Seller }): { seat: Seat; key: string } {
    const key = randomBytes(32).toString('base64url')
    return { key, seat: { ...person, lock: digest(key), ready: false } }
  }

  create(input: { name: unknown; seller: unknown; days: unknown; variant: unknown }): { code: string; key: string } {
    const days = ([7, 14, 30] as const).find(d => d === input.days)
    const variant = (Object.keys(variants) as Config['variant'][]).find(v => v === input.variant)
    if (!days || !variant) throw invalid('Choose the length and the upgrades.')
    const { seat, key } = this.newSeat({ name: readName(input.name, []), seller: readSeller(input.seller, []) })
    let code
    do code = Array.from({ length: codeLength }, () => codeLetters[randomInt(codeLetters.length)]).join('')
    while (this.live.has(code) || this.store.load(code))
    this.store.save({ code, version: 1, days, variant, people: [seat] }, this.now())
    return { code, key }
  }

  look(code: unknown): Door {
    const room = this.find(code)
    return { code: room.code, phase: phaseOf(room), days: room.days, variant: room.variant, people: this.seats(room) }
  }

  join(code: unknown, input: { name: unknown; seller: unknown }): { code: string; key: string; seat: number } {
    const room = this.find(code)
    if (room.run) throw invalid('This game has started. You can take over a seat that is away.')
    if (room.people.length >= 4) throw invalid('This room is full.')
    const { seat, key } = this.newSeat({ name: readName(input.name, room.people), seller: readSeller(input.seller, room.people) })
    this.commit(room, { people: [...room.people, seat] })
    return { code: room.code, key, seat: room.people.length }
  }

  // Move a seat to another device. The old key stops working.
  take(code: unknown, index: unknown): { code: string; key: string; seat: number } {
    const room = this.find(code)
    const person = typeof index === 'number' ? room.people[index] : undefined
    if (!person) throw invalid('Choose a seat that is away.')
    const seat = room.people.indexOf(person)
    if (this.here(room.code).has(seat)) throw invalid(person.name + ' is playing right now.')
    const { key, seat: { lock } } = this.newSeat(person)
    this.patch(room, seat, { lock })
    return { code: room.code, key, seat }
  }

  resume(code: unknown, key: unknown): { code: string; seat: number } {
    let room
    try {
      room = this.find(code)
    } catch {
      throw new RoomError('gone', 'That room has closed.')
    }
    const seat = typeof key === 'string' ? room.people.findIndex(p => p.lock === digest(key)) : -1
    if (seat < 0) throw new RoomError('moved', 'This seat is now played on another device.')
    return { code: room.code, seat }
  }

  arrive(code: string, seat: number): void {
    const room = this.find(code)
    const here = new Set(this.here(code)).add(seat)
    this.present.set(code, here)
    this.live.set(code, room)
    try {
      if (this.advance(room) !== room) this.commit(room, {})
      else {
        this.live.set(code, { ...room, version: room.version + 1 })
        this.store.touch(code, this.now())
      }
    } catch (error) {
      this.away(code, seat)
      throw error
    }
  }

  away(code: string, seat: number): void {
    const here = new Set(this.here(code))
    here.delete(seat)
    const room = this.live.get(code)
    if (here.size && room) {
      this.present.set(code, here)
      this.live.set(code, { ...room, version: room.version + 1 })
    } else {
      this.present.delete(code)
      this.live.delete(code)
    }
  }

  start(code: string, seat: number): void {
    const room = this.find(code)
    if (room.run) return
    if (seat !== 0) throw invalid('The host starts the game.')
    if (room.people.length < 2) throw invalid('Wait for a friend to join.')
    if (this.here(code).size < room.people.length) throw invalid('Someone is away. Wait for them, or have them rejoin with the code.')
    const seed = randomInt(1, 0xffffffff)
    const people = room.people.map(({ name, seller }) => ({ name, seller }))
    this.commit(room, { run: createSeason({ seed, days: room.days, variant: room.variant, rivals: [] }, people) })
  }

  lock(code: string, seat: number, day: unknown, input: unknown): void {
    const room = this.current(code, 'planning', day)
    if (!room) return
    let order
    try {
      order = readMove(input)
      const { scout } = room.people[seat]
      if (scout !== undefined) order.plan.scout = scout
      checkMove(room.run!, order, seat)
    } catch (error) {
      throw invalid(error instanceof Error ? error.message : 'Check the order.')
    }
    this.patch(room, seat, { order })
  }

  unlock(code: string, seat: number, day: unknown): void {
    const room = this.current(code, 'planning', day)
    if (room?.people[seat].order) this.patch(room, seat, { order: undefined })
  }

  scout(code: string, seat: number, day: unknown, target: unknown): void {
    const room = this.current(code, 'planning', day)
    if (!room) return
    const { order, scout } = room.people[seat]
    if (scout !== undefined) return
    if (order) throw invalid('Take your order back before scouting.')
    try {
      // The cheapest possible day, so this checks the target and the fee only.
      const recipe = { lemons: 1, sugar: 1, ice: 0 }
      prepareOrder(room.run!, { edition: 3, recipe, flavor: 'classic', price: 1, cups: 0, scout: target as number }, null, seat)
    } catch (error) {
      throw invalid(error instanceof Error ? error.message : 'Choose a rival to scout.')
    }
    this.patch(room, seat, { scout: target as number })
  }

  ready(code: string, seat: number, day: unknown): void {
    const room = this.current(code, 'receipt', day)
    if (room && !room.people[seat].ready) this.patch(room, seat, { ready: true })
  }

  // Leaving the lobby frees the seat. Leaving a game only steps away from it.
  leave(code: string, seat: number): void {
    const room = this.find(code)
    if (room.run) return this.away(code, seat)
    const people = room.people.filter((_, i) => i !== seat)
    const here = new Set([...this.here(code)].filter(s => s !== seat).map(s => s > seat ? s - 1 : s))
    if (!people.length) {
      this.store.remove(code)
      this.present.delete(code)
      this.live.delete(code)
      return
    }
    const next = { ...room, people, version: room.version + 1 }
    this.store.save(next, this.now())
    if (here.size) {
      this.present.set(code, here)
      this.live.set(code, next)
    } else {
      this.present.delete(code)
      this.live.delete(code)
    }
  }

  expire(): void {
    for (const code of this.present.keys()) this.store.touch(code, this.now())
    this.store.expire(this.now() - ROOM_LIFETIME_MS)
  }

  private seats(room: Room) {
    const here = this.here(room.code)
    return room.people.map(({ name, seller, order, ready }, seat) =>
      ({ seat, name, seller, host: seat === 0, here: here.has(seat), locked: !!order, ready }))
  }

  view(code: string, seat: number): RoomView {
    const room = this.find(code)
    const phase = phaseOf(room)
    const seats = this.seats(room)
    const people = [seats[seat], ...seats.filter(s => s.seat !== seat)]
    const { order, scout } = room.people[seat]
    const seen = (target: number) => people.findIndex(p => p.seat === target)
    const aim = scout === undefined ? undefined : seen(scout)
    return {
      version: room.version, code, phase, days: room.days, variant: room.variant, people,
      ...(room.run ? { run: sealSeason(room.run, seat, phase === 'planning', scout) } : {}),
      ...(order ? { order: { ...order, plan: { ...order.plan, ...(aim === undefined ? {} : { scout: aim }) } } } : {}),
      ...(aim === undefined ? {} : { scout: aim }),
      ...(room.opened === undefined ? {} : { elapsed: Math.max(0, this.now() - room.opened) }),
    }
  }
}
