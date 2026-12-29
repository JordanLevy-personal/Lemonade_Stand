import type { Draft } from '../../game/season/book'
import { codeLength, codeLetters } from '../../game/season/online'
import type { RoomView } from '../../game/season/online'

// The rooms this browser has a seat in. The key is the only proof of it.
export interface Ticket {
  code: string
  key: string
  label: string
  edits?: { day: number; draft: Draft }
}
export const roomsKey = 'lemonade.market-rooms.v1'
const nameKey = 'lemonade.market-name.v1'

export function readTickets(): Ticket[] {
  try {
    const saved = JSON.parse(localStorage.getItem(roomsKey) ?? '[]') as Ticket[]
    return Array.isArray(saved) ? saved.filter(t => t && typeof t.code === 'string' && typeof t.key === 'string') : []
  } catch {
    return []
  }
}

function write(tickets: Ticket[]) {
  try {
    localStorage.setItem(roomsKey, JSON.stringify(tickets.slice(0, 12)))
  } catch {
    // Playing on is still possible. The room code can recover the seat.
  }
}

export function keepTicket(code: string, change: Partial<Ticket>) {
  const tickets = readTickets()
  const old = tickets.find(t => t.code === code)
  const next = { key: '', label: '', ...old, ...change, code }
  if (next.key) write([next, ...tickets.filter(t => t.code !== code)])
}

export function forgetTicket(code: string) {
  write(readTickets().filter(t => t.code !== code))
}

export function readPlayerName() {
  try { return localStorage.getItem(nameKey) ?? '' } catch { return '' }
}
export function keepPlayerName(name: string) {
  try { localStorage.setItem(nameKey, name) } catch { /* Ask again next time. */ }
}

export function describeRoom(room: RoomView) {
  const others = room.people.slice(1).map(p => p.name).join(', ')
  const played = room.run?.history.length ?? 0
  return (others ? 'With ' + others : 'Waiting for friends') + (room.phase === 'lobby' ? '' :
    room.phase === 'finished' ? ' · Finished' : ' · Day ' + (room.phase === 'planning' ? played + 1 : played) + ' of ' + room.days)
}

// Reads a typed code, or the code inside a pasted invitation.
export function readCode(text: string) {
  return [...text.toUpperCase().split('ROOM=').at(-1)!].filter(c => codeLetters.includes(c)).join('').slice(0, codeLength)
}

export function invitation(): string | null {
  const code = new URLSearchParams(location.search).get('room')
  return code === null ? null : readCode(code)
}
export function roomLink(code: string) {
  const url = new URL(location.href)
  url.search = '?play=market&room=' + code
  url.hash = ''
  return url.href
}
export function showInAddress(code: string | null) {
  history.replaceState(null, '', code ? roomLink(code) : '?play=market')
}
