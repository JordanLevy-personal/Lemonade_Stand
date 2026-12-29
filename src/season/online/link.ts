import type { ClientMessage, ServerMessage } from '../../game/season/online'

export interface Link {
  send(message: ClientMessage): boolean
  close(): void
}

const waits = [500, 1000, 2000, 4000, 8000]
const quiet = 20_000
const patience = 8_000

// A connection that comes back by itself. Nothing is queued while it is down:
// the room answers every arrival with its current state, and that is enough.
export function openLink({ arrive, message, status }: {
  arrive: () => ClientMessage | null; message: (message: ServerMessage) => void; status: (connected: boolean) => void
}): Link {
  let socket: WebSocket | null = null
  let stopped = false
  let failures = 0
  let retry: number | undefined
  let check: number | undefined

  function listen(delay: number) {
    window.clearTimeout(check)
    check = window.setTimeout(() => {
      if (socket?.readyState !== WebSocket.OPEN) return
      socket.send(JSON.stringify({ type: 'ping' }))
      // A phone can hold a dead socket open for minutes after losing signal.
      check = window.setTimeout(drop, patience)
    }, delay)
  }
  function drop() {
    const old = socket
    socket = null
    window.clearTimeout(check)
    old?.close()
    if (stopped) return
    status(false)
    window.clearTimeout(retry)
    retry = window.setTimeout(connect, waits[Math.min(failures++, waits.length - 1)])
  }
  function connect() {
    window.clearTimeout(retry)
    const next = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws/market')
    socket = next
    next.onopen = () => {
      if (socket !== next) return
      const first = arrive()
      if (first) next.send(JSON.stringify(first))
      status(true)
      listen(quiet)
    }
    next.onmessage = event => {
      if (socket !== next) return
      failures = 0
      listen(quiet)
      message(JSON.parse(String(event.data)) as ServerMessage)
    }
    next.onclose = () => { if (socket === next) drop() }
  }
  function wake() {
    if (document.hidden || stopped) return
    if (socket?.readyState === WebSocket.OPEN) listen(0)
    else if (!socket) connect()
  }

  connect()
  window.addEventListener('online', wake)
  document.addEventListener('visibilitychange', wake)
  return {
    send(message) {
      if (socket?.readyState !== WebSocket.OPEN) return false
      socket.send(JSON.stringify(message))
      return true
    },
    close() {
      stopped = true
      window.clearTimeout(retry)
      window.removeEventListener('online', wake)
      document.removeEventListener('visibilitychange', wake)
      drop()
    },
  }
}
