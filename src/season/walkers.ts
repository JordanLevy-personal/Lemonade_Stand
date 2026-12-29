import { looks, pedestrian } from './wardrobe.mjs'

export const visitors = looks.map((_,i) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(pedestrian(i+6)))
