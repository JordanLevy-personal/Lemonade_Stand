import { BUSINESS_DAY_END_MINUTES, BUSINESS_DAY_START_MINUTES } from '../daylight'
import type { Weather } from '../types'
import { events } from './events'
import { morningShare } from './market'
import type { Day } from './season'
import { flexible } from './types'
import type { EventKind, PriceChange } from './types'

export function station(seat: number, count: number) {
  if (count === 1) return 0.5
  const width = [0,0,0.38,0.56,0.68][count]
  return 0.5 - width/2 + width * seat/(count-1)
}

// A surprise on the street. The clock reads `share` of the business day when it
// starts. A stand with anything left to sell can answer it at `stop`, before
// the first person it brought or left behind comes into view. Posting a new
// price is an answer, so after one the street has no reason to stop.
export interface Turn { kind: EventKind; time: number; share: number; at: number; expected: number; stop?: number }
// A line worth reading out as the day goes by.
export interface Call { time: number; words: string; kind: EventKind | 'sold' }

// One choreography for both players. Handoff order is the ledger order.
// Leave enough time to reach each counter, sip, react and clear the lane.
// With a noon call, everybody from the morning is served before the clock
// stops, and nobody from the afternoon sets out until it starts again. The
// whole day therefore opens with exactly the street the morning showed. In the
// same way, people who will see a new price set out after it goes up, so
// posting one never moves anybody already in view. A surprise waits for
// everybody ahead of it to be served.
export function promenade(day: Day) {
  const { visits, results, starting, market } = day
  const pausing = !!results[0].noon || day.waiting !== undefined
  const changes: PriceChange[] = results[0].plan.prices ?? []
  let noon: number | undefined, turn: Turn | undefined
  const count = results.length
  const trading = results.flatMap((r,i) => r.plan.cups ? [i] : [])
  const recent: number[] = []
  let next = 0
  const walks = visits.map((v,index) => {
    const id = Number(v.id.substring(9))
    const passing = trading.length ? trading[id % trading.length] : id % count
    const seat = v.winner ?? v.outOfStock[0] ?? passing
    const center = station(seat,count)
    const firstMiss = v.winner !== null && v.outOfStock.length ? station(v.outOfStock[0],count) : null
    const direction = firstMiss !== null ? (firstMiss < center ? 1 : -1) :
      index < 3 ? (center > 0.5 ? -1 : 1) : (id + index) % 2 === 0 ? 1 : -1
    const target = center - direction * 0.048
    const speed = 0.127 + (id % 5) * 0.006
    const entry = (0.59 + direction * (target - 0.5)) / speed
    if (pausing && index === day.noon) noon = next + 0.7
    if (market.event && index === day.turn?.at) turn = surprise(day, market.event, next + 0.7)
    const out = Math.max(noon ?? 0, turn ? turn.time + answering + 0.1 : 0, changes.findLast(c => c.at <= index)?.time ?? 0)
    const handoff = Math.max(next, out + entry, (recent[seat] ?? -2) + 1.6)
    const drink = v.winner === null ? null : v.served ?? results[v.winner].plan.flavor
    const regular = v.winner !== null && !!starting[v.winner].regulars[v.id]
    const favorite = drink === 'strawberry' ? 'Love berries!' : drink === 'mint' ? 'Minty!' : 'So lemony!'
    const praise = drink === v.preferred ? ['My favorite!',favorite,'Just right!','Yum!'] : ['So good!','Ahh!','Perfect!','Wow!']
    const [mood,words] = drink
      ? v.satisfaction >= 0.81 ? ['delight',regular ? 'Still great!' : praise[id%4]] :
        v.satisfaction >= 0.65 ? ['happy',['Mmm!','Nice!','Ahh!','Refreshing!'][id%4]] : ['unsure','Hmm…']
      : v.outOfStock.length ? ['sad',['All gone!','Sold out?','Too late!','Aw, man!'][id%4]] :
        !trading.length ? ['sad','Closed?'] : ['unsure',id%2 ? 'Too much…' : 'Too pricey!']
    const lane = (index%3 + (direction === 1 ? 0 : 0.5))/2.5
    recent[seat] = handoff
    next = handoff + 1.05 + 0.08 * (id%4)
    const pause = drink ? 1.32 : 0.48
    const end = handoff + pause + (0.59 - direction * (target - 0.5)) / speed
    // Enough of the crowd dresses for the event that you can see who came.
    const wear = id % 5 > 2 ? undefined : market.event === 'carnival' ? 'kid' as const : market.event === 'run' ? 'bib' as const : undefined
    return { id,seat,handoff,direction,speed,target,lane,drink,mood,words,firstMiss,pause,start:handoff-entry,end,
      ...(v.flyer === undefined ? {} : { flyer:true }), ...(wear ? { wear } : {}) }
  })
  if (day.waiting !== undefined) noon = next + 0.7
  const duration = day.waiting === undefined ? Math.max(0,...walks.map(w => w.end)) + 0.12 : noon!
  const calls: Call[] = turn ? [{ time:turn.time, kind:turn.kind, words:turn.kind === 'bus' ? 'The tour bus is here!' : events[turn.kind].news }] : []
  results.forEach((r,seat) => {
    // Your own cart already says so. Later on, nobody is left to care.
    if (!seat || !flexible(r.plan.edition) || !r.sold || r.sold < r.quote.available) return
    const last = visits.findLastIndex(v => v.winner === seat)
    if (last < visits.length - 1 || day.waiting) calls.push({ time:walks[last].handoff + 0.35, kind:'sold', words:r.stand.name + ' sold out.' })
  })
  calls.sort((a,b) => a.time - b.time)
  return { walks, duration, calls, ...(noon === undefined ? {} : { noon }), ...(turn ? { turn } : {}),
    startMinutes:BUSINESS_DAY_START_MINUTES, endMinutes:BUSINESS_DAY_END_MINUTES }
}

export type Street = ReturnType<typeof promenade>

// How long the street stays empty for you to see what happened.
const answering = 1.5

function surprise({ turn, noon = 0, visits, results: [me] }: Day, kind: EventKind, time: number): Turn {
  const { at, expected } = turn!
  const opening = noon ? morningShare : 0
  const sold = visits.slice(0, at).filter(v => v.winner === 0).length
  const answered = me.plan.prices?.some(change => change.time >= time)
  return { kind, time, at, expected, share: opening + (1 - opening) * (at - noon) / (expected - noon),
    ...(sold < me.quote.available && !answered ? { stop: time + answering } : {}) }
}

// The first person who hasn't come into view, who will see a price posted now.
export function nextArrival({ walks }: Pick<Street, 'walks'>, time: number) {
  return walks.findLastIndex(w => w.start <= time) + 1
}

// Everybody still on their way who hasn't come into view. A surprise changes
// the number only once it has started.
export function stillToCome({ visits, waiting = 0 }: Day, { walks, turn }: Street, time: number) {
  return (turn && time < turn.time ? turn.expected : visits.length + waiting) - nextArrival({ walks }, time)
}

// How far through the business day the street is, from 8 AM to 6 PM. When the
// day stops at noon, the crowd carries the clock. Each person moves it on by
// the same amount between coming into view and leaving the counter, so nothing
// decided for later can turn it back, and noon falls 40% of the way in however
// long each half takes to play. A surprise falls where it would have in the
// line you expected, so the pace of the clock never gives it away.
export function dayProgress({ walks, noon, turn, duration }: Pick<Street, 'walks' | 'noon' | 'turn' | 'duration'>, time: number) {
  const marks = [...(noon === undefined ? [] : [{ time:noon, share:morningShare }]), ...(turn ? [turn] : [])]
  if (!marks.length) return duration ? Math.max(0, Math.min(1, time / duration)) : 0
  const passed = (people: typeof walks) => people.reduce((total, { start, handoff }) =>
    total + Math.max(0, Math.min(1, (time - start) / (handoff + 1.7 - start))), 0) / (people.length || 1)
  const to = [...marks, { time:Infinity, share:1 }].find(mark => time <= mark.time)!
  const from = marks.findLast(mark => mark.time < time) ?? { time:0, share:0 }
  return from.share + (to.share - from.share) * passed(walks.filter(w => w.handoff >= from.time && w.handoff < to.time))
}

// Only the sky and distant scenery darken. Carts and price boards stay legible.
export function lightFrames(weather: Weather) {
  const grey = weather === 'cloudy' || weather === 'raining'
  return [
    { at:0, top:grey ? 0x91afc9 : 0x8cd7f9, base:0xffe5a3, shade:0, stars:0 },
    { at:0.34, top:grey ? 0x7797b3 : 0x4bbff6, base:grey ? 0xd2e7ea : 0xddfff7, shade:0, stars:0 },
    { at:0.63, top:grey ? 0x8a9cbb : 0x6fc7ee, base:weather === 'hot' ? 0xffdd91 : 0xffefc0, shade:0.03, stars:0 },
    { at:0.8, top:0xbb789d, base:0xffab5c, shade:0.15, stars:0 },
    { at:0.9, top:0x563b88, base:0xfc8580, shade:0.31, stars:0.3 },
    { at:1, top:0x1c2356, base:0x8a7cb7, shade:0.46, stars:1 },
  ]
}
