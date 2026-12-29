import { useEffect, useRef, useState } from 'react'
import { PROTOCOL } from '../../game/season/online'
import type { ClientMessage, Door, RoomView, ServerMessage } from '../../game/season/online'
import { openLink } from './link'
import type { Link } from './link'
import { describeRoom, forgetTicket, keepTicket, readTickets, showInAddress } from './rooms'
import type { Ticket } from './rooms'

type Request = Extract<ClientMessage, { protocol: number }>
type Opening = Request extends infer R ? R extends { protocol: number } ? Omit<R, 'protocol'> : never : never

// This browser's seat, and whatever the room last said about it.
export function useRoom(invited: string | null) {
  const [ticket, setTicket] = useState<Ticket | null>(() => readTickets().find(t => t.code === invited) ?? null)
  const [room, setRoom] = useState<RoomView | null>(null)
  // When the latest day opened, on this device's own clock.
  const [opened, setOpened] = useState(0)
  const [door, setDoor] = useState<Door | null>(null)
  const [connected, setConnected] = useState(false)
  const [notice, setNotice] = useState('')
  const [stopped, setStopped] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const seat = useRef(ticket)
  const pending = useRef<Request | null>(null)
  const link = useRef<Link | null>(null)

  function sit(next: Ticket | null) {
    seat.current = next
    setTicket(next)
    if (!next) {
      setRoom(null)
      setDoor(null)
    }
    showInAddress(next?.code ?? null)
  }

  useEffect(() => {
    // Arrivals clear the count, so a new connection always sets the clock.
    let day = -1
    function hear(message: ServerMessage) {
      if (message.type === 'door') {
        pending.current = null
        setDoor(message.door)
      } else if (message.type === 'seated') {
        pending.current = null
        const { code, key } = message
        keepTicket(code, { key })
        sit(readTickets().find(t => t.code === code) ?? { code, key, label: '' })
      } else if (message.type === 'room') {
        const next = message.room
        if (next.code !== seat.current?.code) return
        const played = next.run?.history.length ?? 0
        if (played !== day) {
          day = played
          setOpened(performance.now() - (next.elapsed ?? Infinity))
        }
        keepTicket(next.code, { label: describeRoom(next) })
        setRoom(next)
      } else if (message.type === 'error') {
        pending.current = null
        setNotice(message.message)
        if (message.code === 'gone' || message.code === 'moved') {
          if (seat.current) forgetTicket(seat.current.code)
          sit(null)
        }
        if (message.code === 'replaced' || message.code === 'update' || message.code === 'limit') {
          setStopped(true)
          setConnected(false)
          link.current?.close()
        }
      }
    }
    const open = openLink({
      arrive() {
        day = -1
        const { current } = seat
        return current ? { type: 'resume', protocol: PROTOCOL, code: current.code, key: current.key } : pending.current
      },
      message: hear,
      status: setConnected,
    })
    link.current = open
    return () => open.close()
  }, [attempt])

  return {
    ticket, room, opened, door, connected, notice, stopped,
    // Ask to look at, create or join a room. Sent on arrival if need be.
    ask(request: Opening) {
      setNotice('')
      pending.current = { protocol: PROTOCOL, ...request } as Request
      link.current?.send(pending.current)
    },
    resume(next: Ticket) {
      setNotice('')
      sit(next)
      link.current?.send({ type: 'resume', protocol: PROTOCOL, code: next.code, key: next.key })
    },
    send(message: ClientMessage) {
      setNotice('')
      link.current?.send(message)
    },
    // Step away. The seat and its ticket stay, except in the lobby.
    leave() {
      if (room?.phase === 'lobby') forgetTicket(room.code)
      link.current?.send({ type: 'leave' })
      setNotice('')
      sit(null)
    },
    closeDoor() {
      setDoor(null)
      setNotice('')
    },
    again() {
      setNotice('')
      setStopped(false)
      setAttempt(n => n + 1)
    },
  }
}
