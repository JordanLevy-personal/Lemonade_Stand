import { useState } from 'react'
import { codeLength } from '../../game/season/online'
import type { Door, RoomSeat, RoomView } from '../../game/season/online'
import { variants } from '../../game/season/season'
import type { Config } from '../../game/season/season'
import { sellers } from '../../game/season/types'
import type { Seller as SellerName, Variant } from '../../game/season/types'
import { Seller } from '../StaffedCart'
import { keepPlayerName, readCode, readPlayerName, readTickets, roomLink } from './rooms'
import type { Ticket } from './rooms'

interface Player { name: string; seller: SellerName }

function PlayerFields({ player, taken, edit }: { player: Player; taken: SellerName[]; edit: (player: Player) => void }) {
  return <>
    <div className="line"><label htmlFor="player-name"><h2>Your name</h2></label>
      <input id="player-name" value={player.name} maxLength={12} autoComplete="nickname" placeholder="Shown to friends"
        onChange={e => edit({ ...player, name: e.target.value })}/></div>
    <h2>Your character</h2>
    <div className="choices sellers">{sellers.map(seller =>
      <button key={seller} aria-pressed={player.seller === seller} disabled={taken.includes(seller)}
        onClick={() => edit({ ...player, seller })}>
        <Seller name={seller}/><b>{seller}</b>{taken.includes(seller) && <span>Taken</span>}
      </button>)}</div>
  </>
}

const finished = (ticket: Ticket) => ticket.label.endsWith('Finished')
const usable = (name: string, others: string[] = []) => {
  const plain = name.trim().toLowerCase()
  return !!plain && plain !== 'you' && !others.some(o => o.toLowerCase() === plain)
}

function RoomDoor({ door, busy, join, take, back }: {
  door: Door; busy: boolean; join: (player: Player) => void; take: (seat: number) => void; back: () => void
}) {
  const taken = door.people.map(p => p.seller)
  const [player, setPlayer] = useState<Player>(() =>
    ({ name: readPlayerName(), seller: sellers.find(s => !taken.includes(s)) ?? 'Lou' }))
  const away = door.people.filter(p => !p.here)
  const open = door.phase === 'lobby' && door.people.length < 4
  // Someone else may have taken the choice since the door opened.
  const ready = usable(player.name, door.people.map(p => p.name)) && !taken.includes(player.seller)
  return <>
    <div className="ticket setup">
      <div className="line"><h2>Room {door.code}</h2><span>{door.days} days · {variants[door.variant].name}</span></div>
      {!!away.length && <>
        <p>Already playing? Take your seat back on this device.</p>
        <div className="tools">{away.map(p => <button key={p.seat} disabled={busy} onClick={() => take(p.seat)}>I’m {p.name}</button>)}</div>
      </>}
      {open ? <PlayerFields player={player} taken={taken} edit={setPlayer}/> : !away.length &&
        <p>{door.phase === 'lobby' ? 'This room is full.' : 'This game has started and every seat is in use.'}</p>}
    </div>
    <div className="rail">
      <button onClick={back}>Back</button>
      {open && <button className="gold" disabled={busy || !ready} onClick={() => {
        keepPlayerName(player.name.trim())
        join({ ...player, name: player.name.trim() })
      }}>Join room →</button>}
    </div>
  </>
}

export function Entrance({ door, busy, look, create, join, take, resume, closeDoor, leave }: {
  door: Door | null; busy: boolean
  look: (code: string) => void; create: (setup: Player & Pick<Config, 'days' | 'variant'>) => void
  join: (player: Player) => void; take: (seat: number) => void
  resume: (ticket: Ticket) => void; closeDoor: () => void; leave: () => void
}) {
  const [tickets] = useState(readTickets)
  const [code, setCode] = useState('')
  const [making, setMaking] = useState(false)
  const [player, setPlayer] = useState<Player>(() => ({ name: readPlayerName(), seller: 'Lou' }))
  const [days, setDays] = useState<Config['days']>(7)
  const [variant, setVariant] = useState<Variant>('draft')
  if (door) return <RoomDoor key={door.code} door={door} busy={busy} join={join} take={take} back={closeDoor}/>
  if (making) return <>
    <div className="ticket setup">
      <PlayerFields player={player} taken={[]} edit={setPlayer}/>
      <div className="line"><h2>Rules for the room</h2>
        <div className="segments">{([7, 14, 30] as const).map(d =>
          <button key={d} aria-pressed={days === d} onClick={() => setDays(d)}>{d} days</button>)}</div>
      </div>
      <div className="choices">{(Object.keys(variants) as Variant[]).map(id =>
        <button key={id} aria-pressed={variant === id} onClick={() => setVariant(id)}>
          <b>{variants[id].name}</b>{variants[id].description}
        </button>)}</div>
    </div>
    <div className="rail">
      <button onClick={() => setMaking(false)}>Back</button>
      <button className="gold" disabled={busy || !usable(player.name)} onClick={() => {
        keepPlayerName(player.name.trim())
        create({ ...player, name: player.name.trim(), days, variant })
      }}>Create room →</button>
    </div>
  </>
  return <>
    <div className="ticket setup">
      {!!tickets.length && <>
        <h2>Your rooms</h2>
        {tickets.map(t => <div className="line" key={t.code}>
          <span><b>{t.code}</b> {t.label}</span>
          <button disabled={busy} aria-label={(finished(t) ? 'See results for room ' : 'Resume room ') + t.code}
            onClick={() => resume(t)}>{finished(t) ? 'Results' : 'Resume'}</button>
        </div>)}
      </>}
      <h2>Join a friend</h2>
      <form className="line join" onSubmit={e => {
        e.preventDefault()
        if (code.length === codeLength && !busy) look(code)
      }}>
        <input aria-label="Room code" value={code} autoCapitalize="characters" autoComplete="off" spellCheck={false}
          placeholder="Six character code" onChange={e => setCode(readCode(e.target.value))}/>
        <button disabled={busy || code.length < codeLength}>Find room</button>
      </form>
      <h2>Start a new game</h2>
      <p>You’ll get a code and a link to send. Two to four people can play, on any phone or computer.</p>
    </div>
    <div className="rail">
      <button onClick={leave}>Back</button>
      <button className="gold" onClick={() => setMaking(true)}>Create a room →</button>
    </div>
  </>
}

export function Seats({ people, status }: { people: RoomSeat[]; status: (person: RoomSeat) => string }) {
  return <div className="seats">{people.map((p, i) => <div key={p.seat} className={p.here ? 'seat' : 'seat away'}>
    <Seller name={p.seller}/><span><b>{p.name}{i ? '' : ' (you)'}</b>{status(p)}</span>
  </div>)}</div>
}

export function Lobby({ room, busy, start, leave }: { room: RoomView; busy: boolean; start: () => void; leave: () => void }) {
  const [shared, setShared] = useState('')
  const link = roomLink(room.code)
  const host = room.people[0].host
  const missing = room.people.filter(p => !p.here)
  async function share() {
    try {
      if (navigator.share) await navigator.share({ title: 'Market Week', text: 'Play Market Week with me. Room ' + room.code, url: link })
      else {
        await navigator.clipboard.writeText(link)
        setShared('Link copied.')
      }
    } catch (error) {
      // Closing the share sheet is a choice, not a failure.
      if (!(error instanceof DOMException && error.name === 'AbortError')) setShared('Copy this link: ' + link)
    }
  }
  return <>
    <div className="ticket setup lobby">
      <p>Room code</p>
      <strong className="room-code">{room.code}</strong>
      <button onClick={() => void share()}>Share the link</button>
      {shared && <p role="status">{shared}</p>}
      <div className="line"><h2>Players</h2><span>{room.days} days · {variants[room.variant].name}</span></div>
      <Seats people={room.people} status={p => !p.here ? 'Away' : p.host ? 'Host' : 'Ready'}/>
      <p role="status">{room.people.length < 2 ? 'Waiting for a friend to join.' :
        missing.length ? missing.map(p => p.name).join(', ') + ' stepped away. Wait for them, or have them rejoin with the code.' :
        host ? 'Everyone here? Start when you’re ready.' : 'Waiting for the host to start.'}</p>
    </div>
    <div className="rail">
      <button onClick={leave}>Leave room</button>
      {host && <button className="gold" disabled={busy || room.people.length < 2 || !!missing.length} onClick={start}>Start game →</button>}
    </div>
  </>
}
