// @vitest-environment node
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { seatSession } from '../../src/game/season/online'
import type { Move } from '../../src/game/season/season'
import { sellers } from '../../src/game/season/types'
import { Rooms } from './rooms'
import { RoomStore } from './store'

const folders: string[] = []
afterEach(() => folders.splice(0).forEach(f => rmSync(f, { recursive: true, force: true })))

const DAY = 24 * 60 * 60 * 1000
function open(names = ['Jo', 'Sam'], started = true) {
  const folder = mkdtempSync(join(tmpdir(), 'market-'))
  folders.push(folder)
  const path = join(folder, 'rooms.sqlite')
  const clock = { now: 1_000_000 }
  let store = new RoomStore(path)
  let rooms = new Rooms(store, () => clock.now)
  const { code, key } = rooms.create({ name: names[0], seller: sellers[0], days: 7, variant: 'draft' })
  const keys = [key]
  rooms.arrive(code, 0)
  names.slice(1).forEach((name, i) => {
    const seat = rooms.join(code, { name, seller: sellers[i + 1] })
    keys.push(seat.key)
    rooms.arrive(code, seat.seat)
  })
  if (started) rooms.start(code, 0)
  return {
    code, keys, clock,
    get rooms() { return rooms },
    get store() { return store },
    view: (seat: number) => rooms.view(code, seat),
    day: (seat = 0) => rooms.view(code, seat).run!.history.length + 1,
    // The order this seat's own counter would suggest.
    move(seat: number): Move {
      const { draft } = seatSession(rooms.view(code, seat))
      return { plan: draft.plan, pick: null }
    },
    lock(seat: number) { rooms.lock(code, seat, this.day(seat), this.move(seat)) },
    ready(seat: number) { rooms.ready(code, seat, this.day(seat) - 1) },
    restart(returning = keys) {
      store.close()
      store = new RoomStore(path)
      rooms = new Rooms(store, () => clock.now)
      returning.forEach(k => {
        const { seat } = rooms.resume(code, k)
        rooms.arrive(code, seat)
      })
    },
  }
}

describe('a market week room', () => {
  it.each([2, 4])('plays a week with %i people, locking in any order', count => {
    const game = open(['Jo', 'Sam', 'Ada', 'Lee'].slice(0, count))
    for (let day = 1; day <= 7; day++) {
      expect(game.view(0).phase).toBe('planning')
      for (let i = 0; i < count; i++) {
        expect(game.view(0).run!.history).toHaveLength(day - 1)
        game.lock((i * 3 + day) % count)
      }
      expect(game.view(0).phase).toBe(day === 7 ? 'finished' : 'receipt')
      if (day < 7) for (let i = 0; i < count; i++) game.ready((i + day) % count)
    }
    const [mine, theirs] = [game.view(0).run!, game.view(1).run!]
    expect(mine.stands[0].cash).toBe(theirs.stands[1].cash)
    expect(mine.stands.map(s => s.name).slice(0, 2)).toEqual(['You', 'Sam'])
    expect(mine.config.seed).toBeGreaterThan(0)
  })

  it('hides a locked order, lets it be taken back, and ignores late or repeated taps', () => {
    const game = open()
    const order = { plan: { ...game.move(0).plan, price: 1.37 }, pick: null }
    game.rooms.lock(game.code, 0, 1, order)
    expect(game.view(0).order).toEqual(order)
    expect(JSON.stringify(game.view(1))).not.toContain('1.37')
    expect(game.view(1).people[1]).toMatchObject({ name: 'Jo', locked: true })
    game.rooms.unlock(game.code, 0, 1)
    expect(game.view(0).order).toBeUndefined()
    game.lock(1)
    expect(game.view(1).phase).toBe('planning')
    game.lock(0)
    const resolved = game.view(0)
    game.rooms.lock(game.code, 0, 1, order)
    game.rooms.unlock(game.code, 0, 1)
    game.rooms.ready(game.code, 0, 0)
    expect(game.view(0)).toEqual(resolved)
    game.ready(0)
    game.ready(0)
    game.ready(1)
    game.rooms.ready(game.code, 0, 1)
    game.rooms.lock(game.code, 0, 1, order)
    expect(game.view(0)).toMatchObject({ phase: 'planning' })
    expect(game.view(0).people.some(p => p.locked || p.ready)).toBe(false)
  })

  it('waits for an absent person before the day and before the next morning', () => {
    const game = open()
    game.lock(0)
    game.rooms.away(game.code, 0)
    game.lock(1)
    expect(game.view(1).phase).toBe('planning')
    expect(game.view(1).people[1]).toMatchObject({ name: 'Jo', here: false, locked: true })
    game.rooms.arrive(game.code, 0)
    expect(game.view(1).phase).toBe('receipt')
    game.ready(0)
    game.rooms.away(game.code, 0)
    game.ready(1)
    expect(game.view(1).phase).toBe('receipt')
    game.rooms.arrive(game.code, 0)
    expect(game.view(1).phase).toBe('planning')
  })

  it('comes back from disk in the lobby, while planning, during service and at the end', () => {
    const lobby = open(['Jo', 'Sam'], false)
    lobby.restart()
    lobby.rooms.start(lobby.code, 0)
    expect(lobby.view(1).phase).toBe('planning')

    const game = open()
    game.lock(1)
    const booked = game.view(1).order
    game.restart()
    expect(game.view(1).order).toEqual(booked)
    game.lock(0)
    game.clock.now += 4200
    const before = game.view(0)
    game.restart()
    expect({ ...game.view(0), version: 0 }).toEqual({ ...before, version: 0 })
    expect(game.view(0).elapsed).toBe(4200)
    game.ready(0)
    game.restart([game.keys[1]])
    game.ready(1)
    expect(game.view(1).phase).toBe('receipt')
    game.restart()
    expect(game.view(1).phase).toBe('planning')
    for (let day = 2; day <= 7; day++) {
      game.lock(0); game.lock(1)
      if (day < 7) { game.ready(0); game.ready(1) }
    }
    game.restart()
    expect(game.view(0).phase).toBe('finished')
  })

  it('charges for one scouting report a day and shows it only to the scout', () => {
    const game = open(['Jo', 'Sam', 'Ada'])
    expect(() => game.rooms.scout(game.code, 1, 1, 0)).toThrow(/first day/)
    ;[0, 1, 2].forEach(game.lock, game)
    ;[0, 1, 2].forEach(game.ready, game)
    for (const bad of [1, 3, -1, '0', null]) expect(() => game.rooms.scout(game.code, 1, 2, bad)).toThrow(/rival/)
    game.rooms.scout(game.code, 1, 2, 2)
    game.rooms.scout(game.code, 1, 2, 0)
    expect(game.view(1).scout).toBe(2)
    expect(game.view(1).run!.history[0].results.map(r => r.plan.recipe.sugar > 0)).toEqual([true, false, true])
    expect(game.view(0).run!.history[0].results.map(r => r.plan.recipe.sugar > 0)).toEqual([true, false, false])
    // The device cannot dodge the fee by leaving the report out of its order.
    const { plan } = game.move(1)
    const { scout, ...dodge } = plan
    expect(scout).toBe(2)
    game.rooms.lock(game.code, 1, 2, { plan: dodge, pick: null })
    expect(game.view(1).order!.plan.scout).toBe(2)
    expect(() => game.rooms.lock(game.code, 0, 2, { plan: { ...game.move(0).plan, cups: 95 }, pick: null })).toThrow(/available cash/)
    game.lock(0); game.lock(2)
    expect(game.view(1).run!.history[1].results[0].plan.scout).toBe(2)
  })

  it('moves an absent seat to a new device and retires the old key', () => {
    const game = open()
    expect(() => game.rooms.take(game.code, 1)).toThrow(/playing right now/)
    game.rooms.away(game.code, 1)
    const { key, seat } = game.rooms.take(game.code, 1)
    expect(seat).toBe(1)
    expect(() => game.rooms.resume(game.code, game.keys[1])).toThrow(/another device/)
    expect(() => game.rooms.resume(game.code, 'nonsense')).toThrow(/another device/)
    expect(() => game.rooms.resume('ZZZZZZ', key)).toThrow(/closed/)
    expect(game.rooms.resume(game.code, key).seat).toBe(1)
    for (const bad of [2, -1, 0.5, '1', undefined]) expect(() => game.rooms.take(game.code, bad)).toThrow(/away/)
    expect(JSON.stringify([game.rooms.look(game.code), game.view(0)])).not.toMatch(/lock"|key/)
  })

  it('keeps names, sellers and room size within bounds', () => {
    const game = open(['Jo', 'Sam'], false)
    const join = (name: unknown, seller: unknown) => () => game.rooms.join(game.code, { name, seller })
    for (const bad of ['', '   ', 'x'.repeat(13), 'YOU', 'jo', 7, null, '\u202e']) expect(join(bad, 'Bea'), String(bad)).toThrow(/name/)
    expect(join('Ada', 'Pip')).toThrow(/Pip is taken/)
    expect(join('Ada', 'Zed')).toThrow(/seller/)
    join('  Ada \n B ', 'Bea')()
    expect(game.rooms.look(game.code).people[2].name).toBe('Ada B')
    join('Lee', 'Sol')()
    expect(join('Max', 'Sol')).toThrow(/full/)
    expect(() => game.rooms.start(game.code, 1)).toThrow(/host/)
    expect(() => game.rooms.start(game.code, 0)).toThrow(/away/)
    const running = open()
    expect(() => running.rooms.join(running.code, { name: 'Ada', seller: 'Bea' })).toThrow(/started/)
    for (const bad of [{ days: 8 }, { variant: 'free' }, { days: '7' }]) {
      expect(() => game.rooms.create({ name: 'Jo', seller: 'Bea', days: 7, variant: 'draft', ...bad })).toThrow(/length/)
    }
  })

  it('hands the lobby to the next person and clears an empty room', () => {
    const game = open(['Jo', 'Sam', 'Ada'], false)
    game.rooms.leave(game.code, 0)
    expect(game.view(0).people.map(p => [p.name, p.host, p.here])).toEqual([['Sam', true, true], ['Ada', false, true]])
    expect(game.rooms.resume(game.code, game.keys[2]).seat).toBe(1)
    game.rooms.leave(game.code, 1)
    game.rooms.leave(game.code, 0)
    expect(() => game.rooms.look(game.code)).toThrow(/No room/)
    const running = open()
    running.rooms.leave(running.code, 1)
    expect(running.view(0).people[1]).toMatchObject({ name: 'Sam', here: false })
  })

  it('changes nothing when the save fails', () => {
    const game = open()
    game.lock(0)
    const before = game.view(1)
    const save = vi.spyOn(game.store, 'save').mockImplementation(() => { throw Error('disk full') })
    expect(() => game.lock(1)).toThrow('disk full')
    expect(game.view(1)).toEqual(before)
    save.mockRestore()
    game.lock(1)
    expect(game.view(1).phase).toBe('receipt')
  })

  it('returns a locked order that a new version of the rules no longer allows', () => {
    const game = open()
    game.lock(0)
    const saved = game.store.load(game.code)!
    saved.people[0].order!.plan.cups = 99
    game.store.save(saved, 0)
    game.restart()
    game.lock(1)
    expect(game.view(0)).toMatchObject({ phase: 'planning' })
    expect(game.view(0).people.map(p => p.locked)).toEqual([false, true])
    game.lock(0)
    expect(game.view(0).phase).toBe('receipt')
  })

  it('forgets rooms after thirty quiet days', () => {
    const game = open()
    game.rooms.away(game.code, 0)
    game.rooms.away(game.code, 1)
    game.clock.now += 29 * DAY
    game.rooms.expire()
    game.rooms.arrive(game.code, game.rooms.resume(game.code, game.keys[0]).seat)
    game.clock.now += 40 * DAY
    game.rooms.expire()
    expect(game.view(0).phase).toBe('planning')
    game.rooms.away(game.code, 0)
    game.clock.now += 31 * DAY
    game.rooms.expire()
    expect(() => game.rooms.look(game.code)).toThrow(/No room/)
  })
})
