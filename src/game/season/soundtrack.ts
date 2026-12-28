import type { Market } from './types'

export const tracks = [
  'Penny Pier', 'Loose Change', 'Rain Check', 'High Tide', 'Berry Parade', 'Freewheel',
] as const
export type Track = typeof tracks[number]

// An event's featured flavor identifies its family (festival, outing or
// neighborhood gathering) even if the headline gets translated. Prefer
// striking weather, then give the event a turn on consecutive similar days.
// Rebuilding from the public markets also restores the song after a reload.
export function soundtrack(markets: Pick<Market, 'weather' | 'favorite'>[]): Track {
  let last: Track | undefined
  for (const { weather, favorite } of markets) {
    const event = favorite === 'mint' ? 'Freewheel' : favorite === 'strawberry' ? 'Berry Parade' : 'Penny Pier'
    const sky = weather === 'hot' ? 'High Tide' : weather === 'raining' ? 'Rain Check' :
      weather === 'cloudy' ? 'Loose Change' : 'Penny Pier'
    const weatherFirst = weather === 'hot' || weather === 'raining' || favorite === 'classic'
    const order: Track[] = weatherFirst ? [sky, event] : [event, sky]
    last = order.find(song => song !== last) ?? 'Loose Change'
  }
  return last ?? 'Penny Pier'
}
