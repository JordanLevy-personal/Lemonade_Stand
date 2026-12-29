import { useEffect, useMemo, useState } from 'react'
import { quote } from '../../game/season/market'
import { seatSession, waitingOn } from '../../game/season/online'
import type { RoomView } from '../../game/season/online'
import { prepareOrder, today } from '../../game/season/season'
import { soundtrack } from '../../game/season/soundtrack'
import type { Draft, Session } from '../../game/season/book'
import { Counter } from '../Counter'
import { MarketDay } from '../MarketDay'
import { Music } from '../Music'
import { Welcome } from '../Park'
import { Receipt } from '../Receipt'
import { useService } from '../service'
import { fruit, money } from '../ui'
import { Entrance, Lobby, Seats } from './Lobby'
import { invitation, keepTicket, readTickets, showInAddress } from './rooms'
import { useRoom } from './useRoom'

function Locked({ session, room, takeBack, connected }: {
  session: Session; room: RoomView; takeBack: () => void; connected: boolean
}) {
  const { run, draft: { plan, pick } } = session
  const bill = quote(prepareOrder(run, plan, pick ?? null), today(run), plan)
  return <>
    <div className="news"><b>Order locked in</b><span>{today(run).headline}</span></div>
    <div className="ticket setup">
      <div className="line"><h2>{plan.cups ? plan.cups + ' cups at ' + money(plan.price) : 'Closed today'}</h2>
        <span>{plan.cups ? fruit[plan.flavor] + (plan.second ? ' + ' + fruit[plan.second.flavor] : '') +
          ' · ' + money(bill.spend) + ' in supplies' : ''}</span></div>
      <Seats people={room.people} status={p => !p.here ? 'Away' : p.locked ? 'Locked in' : 'Planning'}/>
      <p role="status">{waitingOn(room)}</p>
    </div>
    <div className="rail">
      <div><b>Only you can see this order.</b><span>The day opens when everyone locks in.</span></div>
      <button disabled={!connected} onClick={takeBack}>Change order</button>
    </div>
  </>
}

export function Online({ leave }: { leave: () => void }) {
  const [invited] = useState(invitation)
  const online = useRoom(invited)
  const { room, connected, notice, stopped, opened, ticket, ask, send } = online
  const [edits, setEdits] = useState<{ code: string; day: number; draft: Draft } | null>(null)
  const [now, setNow] = useState(() => performance.now())
  const [skipped, setSkipped] = useState('')
  const [musicOpen, setMusicOpen] = useState(false)
  const run = room?.run
  const day = (run?.history.length ?? 0) + (room?.phase === 'planning' ? 1 : 0)
  const place = room ? room.code + ' ' + day : ''

  // Edits stay in this browser. Only a locked order is ever sent.
  const session = useMemo(() => {
    if (!room?.run) return null
    const saved = edits?.code === room.code ? edits : readTickets().find(t => t.code === room.code)?.edits
    return seatSession(room, saved)
  }, [room, edits])
  const elapsed = skipped === place ? Infinity : Math.max(0, (now - opened) / 1000)
  const service = useService(run, !!session?.receipt, elapsed)
  const { live } = service
  const phase = !session ? 'lobby' : !session.receipt ? 'planning' : live ? 'simulating' : 'results'
  const suggestion = useMemo(() => {
    const days = run?.history.map(d => d.market) ?? []
    if (run && room?.phase === 'planning') days.push(today(run))
    return soundtrack(days)
  }, [run, room?.phase])

  // The market runs on shared time. Returning to a hidden tab lands on the
  // same minute the other players are watching.
  useEffect(() => {
    if (!live) return
    const interval = window.setInterval(() => setNow(performance.now()), 1000/30)
    return () => window.clearInterval(interval)
  }, [live])
  useEffect(() => { setNow(performance.now()) }, [opened])
  useEffect(() => {
    document.querySelector('.season')?.scrollIntoView?.({ block: 'start' })
  }, [phase, day])
  useEffect(() => {
    if (invited && !ticket) ask({ type: 'look', code: invited })
    // Only the link that opened this page asks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function edit(draft: Draft) {
    if (!room) return
    setEdits({ code: room.code, day, draft })
    keepTicket(room.code, { edits: { day, draft } })
  }
  function exit() {
    showInAddress(null)
    leave()
  }
  const busy = !connected
  const menu = () => {
    if (!room || room.phase === 'finished' ||
      window.confirm('Step away from this game? Your seat is saved. The others wait for you to come back.')) online.leave()
  }
  const line = stopped ? null : !connected && (room || ticket) ? 'Reconnecting. Everything you locked in is safe.' :
    !connected ? 'Connecting…' : room && room.phase !== 'finished' && !live ? waitingLine(room) : ''
  const banner = line && <p className="room-banner" role="status">{line}</p>

  return <main className="season online" data-phase={phase}>
    <Music suggestion={suggestion} open={musicOpen} show={setMusicOpen}/>
    {notice && <p className="notice" role="alert">{notice}{stopped &&
      <button onClick={online.again}>Try again here</button>}</p>}
    {room && session && run ? <MarketDay session={session} service={service} elapsed={elapsed} title="Open for business"
      note={banner} openMenu={menu} description={'Room ' + room.code}
      counter={room.order ? <Locked session={session} room={room} connected={connected} takeBack={() => {
        edit(session.draft)
        send({ type: 'unlock', day })
      }}/> : <Counter session={session} update={edit} waiting={busy} action="Lock in order"
        scout={i => send({ type: 'scout', day, seat: room.people[i].seat })}
        open={() => send({ type: 'lock', day, move: { plan: session.draft.plan, pick: session.draft.pick ?? null } })}/>}
      transport={<button className="gold" onClick={() => setSkipped(place)}>See receipt</button>}
      receipt={<Receipt session={session} records={[]} advance={exit} action={
        room.phase === 'finished' ? <button className="gold" onClick={online.leave}>Back to rooms →</button> :
        <button className="gold" disabled={busy || room.people[0].ready} onClick={() => send({ type: 'ready', day })}>
          {room.people[0].ready ? 'Waiting for ' + holdouts(room) : 'Ready for tomorrow →'}</button>}/>}/> :
      <>
        <Welcome/>
        {banner}
        {room ? <Lobby room={room} busy={busy} leave={online.leave} start={() => send({ type: 'start' })}/> :
          ticket ? <div className="ticket setup"><p>Finding room {ticket.code}…</p>
            <button onClick={online.leave}>Back</button></div> :
          <Entrance door={online.door} busy={busy} closeDoor={() => { online.closeDoor(); showInAddress(null) }} leave={exit} resume={online.resume}
            look={code => ask({ type: 'look', code })}
            create={setup => ask({ type: 'create', ...setup })}
            join={player => ask({ type: 'join', code: online.door!.code, ...player })}
            take={seat => ask({ type: 'join', code: online.door!.code, seat })}/>}
      </>}
  </main>
}

function holdouts(room: RoomView) {
  const left = room.people.filter(p => !p.ready || !p.here)
  return left.length === 1 ? left[0].name : left.length + ' more'
}

function waitingLine(room: RoomView) {
  const me = room.people[0]
  const line = waitingOn(room)
  if (room.phase === 'lobby') return ''
  // The locked order already lists who is left.
  if (room.phase === 'planning') return me.locked ? '' : line || 'Everyone else is locked in.'
  return me.ready ? line : ''
}
