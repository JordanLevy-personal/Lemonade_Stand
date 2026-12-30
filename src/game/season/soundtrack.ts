import type { EventKind, Market } from './types'

export const tracks = [
  'Penny Pier', 'Loose Change', 'Rain Check', 'High Tide', 'Berry Parade', 'Freewheel',
] as const
export type Track = typeof tracks[number]

// These events always play the same song.
const signature: Partial<Record<EventKind, Track>> = {
  carnival: 'Berry Parade', run: 'Freewheel', fair: 'Penny Pier', works: 'Loose Change', shower: 'Rain Check',
}

// On any other day the featured flavor picks an outing song. Prefer striking
// weather, then give the outing a turn on consecutive similar days.
// Rebuilding from the public markets also restores the song after a reload.
export function soundtrack(markets: Pick<Market, 'weather' | 'favorite' | 'event'>[]): Track {
  let last: Track | undefined
  for (const { weather, favorite, event } of markets) {
    if (event && signature[event]) {
      last = signature[event]
      continue
    }
    const outing = favorite === 'mint' ? 'Freewheel' : favorite === 'strawberry' ? 'Berry Parade' : 'Penny Pier'
    const sky = weather === 'hot' ? 'High Tide' : weather === 'raining' ? 'Rain Check' :
      weather === 'cloudy' ? 'Loose Change' : 'Penny Pier'
    const weatherFirst = weather === 'hot' || weather === 'raining' || favorite === 'classic'
    const order: Track[] = weatherFirst ? [sky, outing] : [outing, sky]
    last = order.find(song => song !== last) ?? 'Loose Change'
  }
  return last ?? 'Penny Pier'
}
