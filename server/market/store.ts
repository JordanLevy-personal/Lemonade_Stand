import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

import type { Config, Move, Person, Season } from '../../src/game/season/season'

export interface Seat extends Person {
  // A SHA-256 of the seat key. The key itself exists only on the device.
  lock: string
  order?: Move
  scout?: number
  ready: boolean
}

export interface Room {
  code: string
  version: number
  days: Config['days']
  variant: Config['variant']
  people: Seat[]
  run?: Season
  // When the latest day opened. Cleared once everyone moves to the next one.
  opened?: number
}

// One row per room with its resolved days. Rules can change between two
// evenings of the same game without rewriting a day that was already played.
export class RoomStore {
  private readonly db: DatabaseSync

  constructor(path: string) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
    this.db = new DatabaseSync(path)
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = FULL;
      CREATE TABLE IF NOT EXISTS rooms (
        code TEXT PRIMARY KEY,
        state TEXT NOT NULL,
        active INTEGER NOT NULL
      );
    `)
  }

  load(code: string): Room | null {
    const row = this.db.prepare('SELECT state FROM rooms WHERE code = ?').get(code) as { state: string } | undefined
    return row ? JSON.parse(row.state) as Room : null
  }

  save(room: Room, now: number): void {
    this.db.prepare(`
      INSERT INTO rooms (code, state, active) VALUES (?, ?, ?)
      ON CONFLICT (code) DO UPDATE SET state = excluded.state, active = excluded.active
    `).run(room.code, JSON.stringify(room), now)
  }

  touch(code: string, now: number): void {
    this.db.prepare('UPDATE rooms SET active = ? WHERE code = ?').run(now, code)
  }

  remove(code: string): void {
    this.db.prepare('DELETE FROM rooms WHERE code = ?').run(code)
  }

  expire(before: number): string[] {
    const rows = this.db.prepare('DELETE FROM rooms WHERE active < ? RETURNING code').all(before) as { code: string }[]
    return rows.map(row => row.code)
  }

  close(): void {
    this.db.close()
  }
}
