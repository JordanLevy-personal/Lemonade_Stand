import type { Inventory } from '../types'
import type { EventKind, Market } from './types'

export interface Happening {
  name: string
  // Who is coming. It never says what they want or what they can spend. The
  // player works that out, and the receipt confirms it afterwards.
  news: string
  crowd: number
  taste: Inventory
  budget: number
}

const same = { lemons: 0, sugar: 0, ice: 0 }
export const events: Record<EventKind, Happening> = {
  carnival: { name: 'School carnival', news: 'Lots of kids are coming.',
    crowd: 1.4, taste: { lemons: -0.5, sugar: 1, ice: 0 }, budget: -0.3 },
  run: { name: 'Park fun run', news: 'Runners will be coming through all day.',
    crowd: 1.2, taste: { lemons: 0.5, sugar: -0.8, ice: 1 }, budget: 0.15 },
  fair: { name: 'Old town fair', news: 'The whole town is coming. There are stalls and rides all down the street.',
    crowd: 1.6, taste: same, budget: -0.15 },
  works: { name: 'Road works', news: 'The road past the park is closed all day.',
    crowd: 0.6, taste: same, budget: 0 },
  // These two change the day after it has started. The budget is for the
  // people on the bus, or for everybody who stays out in the rain.
  bus: { name: 'Tour bus', news: 'A tour bus is due around two.', crowd: 1, taste: same, budget: 0.4 },
  shower: { name: 'Sudden shower', news: 'It’s pouring! People are running for cover.', crowd: 1, taste: same, budget: -0.4 },
}

// You read about these the evening before. The others are surprises.
export function announced(event?: EventKind) {
  return event !== undefined && event !== 'bus' && event !== 'shower'
}

// What the news does to the usual crowd.
export function crowdOf({ event }: Pick<Market, 'event'>) {
  return event && announced(event) ? events[event] : { crowd: 1, taste: same, budget: 0 }
}

// How many really come. Screens show `visitors`, the ordinary number, so only
// the crowd itself knows.
export function turnout(market: Market) {
  return Math.max(1, Math.round(market.visitors * crowdOf(market).crowd))
}

// Seats on a tour bus are public. How many are taken is not.
const seats = 20
export const passengers = (stands: number) => 4 + 2 * stands

// The most cups worth making at noon, with this many people still expected.
export function noonLimit({ event }: Market, waiting: number) {
  return waiting + (event === 'bus' ? seats : 0)
}
