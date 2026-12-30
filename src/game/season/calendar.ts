import { marketFor, randomStream } from './market'
import { eventKinds } from './types'
import type { EventKind } from './types'

type Calendar = readonly (EventKind | undefined)[]
// Days from one event to the next. Three on average.
const gaps = [1, 2, 2, 3, 3, 3, 4, 4, 5]

function fair(seed: number, days: Calendar) {
  const count = (length: number) => days.slice(0, length).filter(Boolean).length
  const kinds = days.filter(Boolean)
  return count(7) === 2 && [4, 5].includes(count(14)) && [9, 10, 11].includes(kinds.length) &&
    !days.some((kind, i) => kind && days[i - 1] && days[i - 2]) &&
    !kinds.some((kind, i) => kind === kinds[i - 1]) &&
    !days.some((kind, i) => kind === 'shower' && marketFor(seed, i + 1, 1).weather === 'raining')
}

let last: { seed: number; days: Calendar } | undefined

// What happens on each day of this market number, day 1 first. It covers the
// longest market, so a week and a month share their first seven days. Kinds
// come from a deck of all six. Any calendar that isn't fair is drawn again.
export function calendar(seed: number): Calendar {
  if (last?.seed === seed) return last.days
  const draw = randomStream(seed, 0, 0x5e7e4715)
  const under = (n: number) => Math.floor(draw() * n)
  for (;;) {
    const days: (EventKind | undefined)[] = Array(30).fill(undefined)
    let deck: EventKind[] = []
    for (let day = gaps[under(gaps.length)]; day < days.length; day += gaps[under(gaps.length)]) {
      if (!deck.length) deck = [...eventKinds]
      days[day] = deck.splice(under(deck.length), 1)[0]
    }
    if (!fair(seed, days)) continue
    last = { seed, days }
    return days
  }
}
