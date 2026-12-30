// Scenery for a day with an event. Like the cast, one drawing serves every
// screen: the browser shows the SVG and the native build rasterizes it. Flat
// shapes without outlines keep these behind the carts and the crowd.
const ink = '#432d38', cream = '#fff6d8', gold = '#ffcf42', coral = '#ff6a5f', teal = '#27b7a7', plum = '#8d63c7'
const paint = [coral, gold, teal, plum]
const svg = ([w, h], body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w * 3}" height="${h * 3}" viewBox="0 0 ${w} ${h}">${body}</svg>`
const path = (fill, d) => `<path fill="${fill}" d="${d}"/>`
const line = (color, width, d) => `<path fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>`
const box = (fill, x, y, w, h, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`
const dot = (fill, x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`
const times = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('')
const cone = x => path('#ff7d3c', `M${x - 9} 144L${x - 3} 116H${x + 3}L${x + 9} 144Z`) + path(cream, `M${x - 7} 134L${x - 5} 126H${x + 5}L${x + 7} 134Z`) +
  box('#d95f26', x - 14, 142, 28, 6, 2)

// Widths and heights, measured from the ground up.
export const props = {
  wheel: [180, 180], legs: [180, 220], fair: [180, 220], carnival: [230, 176], run: [250, 150], works: [270, 150], bus: [300, 142],
}
const art = {
  // The wheel turns about its middle, 90 up from the bottom of its frame. Its
  // legs stand on their own, so the cabins look right at any angle.
  wheel: () => line(cream, 3, times(4, i => {
    const a = i * Math.PI / 4, x = 74 * Math.cos(a), y = 74 * Math.sin(a)
    return `M${(90 - x).toFixed(1)} ${(90 - y).toFixed(1)}L${(90 + x).toFixed(1)} ${(90 + y).toFixed(1)}`
  })) + `<circle cx="90" cy="90" r="74" fill="none" stroke="${coral}" stroke-width="7"/>` +
    `<circle cx="90" cy="90" r="52" fill="none" stroke="${gold}" stroke-width="4"/>` +
    times(8, i => {
      const a = (i + 0.5) * Math.PI / 4, x = 90 + 74 * Math.cos(a), y = 90 + 74 * Math.sin(a)
      return dot(cream, x.toFixed(1), y.toFixed(1), 14) + dot(paint[i % 4], x.toFixed(1), y.toFixed(1), 11) + dot('#ffffffaa', (x - 3).toFixed(1), (y - 4).toFixed(1), 3.4)
    }) + dot(coral, 90, 90, 13) + dot(cream, 90, 90, 6),
  legs: () => path('#5d6fb8', 'M84 88L40 214H56L90 116L124 214H140L96 88Z') + line('#5d6fb8', 7, 'M61 182H119') + box('#46548f', 24, 208, 132, 12, 5) +
    box(gold, 100, 184, 34, 26, 4) + path(coral, 'M96 186L104 172H130L138 186Z') + box('#46548f', 109, 192, 16, 11, 2),
  fair: () => art.legs() + art.wheel(),
  carnival: () => {
    const edge = i => 14 + i * 25.25, wall = i => 24 + i * 22.75
    return line('#a5673b', 3, 'M115 26V6') + path(gold, 'M115 4L140 12L115 20Z') +
      times(8, i => path(i % 2 ? cream : coral, `M${wall(i)} 92H${wall(i) + 22.9}V172H${wall(i)}Z`)) +
      path('#3f2b58', 'M96 172Q96 130 115 118Q134 130 134 172Z') + path(gold, 'M96 172Q92 138 115 118Q100 142 104 172ZM134 172Q138 138 115 118Q130 142 126 172Z') +
      times(8, i => path(i % 2 ? coral : cream, `M115 24Q${(115 + (edge(i) - 115) * 0.4).toFixed(1)} 66 ${edge(i)} 92H${edge(i + 1)}Q${(115 + (edge(i + 1) - 115) * 0.4).toFixed(1)} 66 115 24Z`)) +
      times(8, i => path(i % 2 ? gold : teal, `M${edge(i)} 91H${edge(i + 1)}a12.6 12 0 0 1-25.25 0Z`)) +
      line('#7f6a5c', 1.6, 'M205 60Q203 110 209 150M191 72Q200 112 209 150M216 78Q216 112 209 150') +
      [[205, 46, plum], [189, 62, gold], [216, 68, teal]].map(([x, y, c]) => `<ellipse cx="${x}" cy="${y}" rx="11" ry="13.5" fill="${c}"/><ellipse cx="${x - 4}" cy="${y - 5}" rx="2.6" ry="4" fill="#ffffffaa"/>`).join('') +
      box('#a5673b', 203, 148, 12, 24, 3)
  },
  run: () => path('#ff8a3d', 'M14 146V56Q14 16 54 16H196Q236 16 236 56V146H206V60Q206 46 192 46H58Q44 46 44 60V146Z') +
    path('#ffb36b', 'M20 142V58Q20 22 54 22H70Q28 26 28 62V142Z') +
    times(22, i => box((i % 11 + Math.floor(i / 11)) % 2 ? cream : ink, 59 + (i % 11) * 12, 20 + Math.floor(i / 11) * 11, 12, 11)) +
    line(cream, 2, 'M44 62Q125 88 206 62') + times(7, i => {
      const t = (i + 0.5) / 7, x = 44 + 162 * t, y = 62 + 52 * t * (1 - t)
      return path(paint[i % 4], `M${(x - 9).toFixed(1)} ${y.toFixed(1)}H${(x + 9).toFixed(1)}L${x.toFixed(1)} ${(y + 17).toFixed(1)}Z`)
    }) + box('#c4682a', 8, 142, 42, 8, 3) + box('#c4682a', 200, 142, 42, 8, 3),
  works: () => line('#e29a10', 12, 'M96 74L142 30L190 58') + line('#ffbe2e', 7, 'M96 74L142 30L190 58') + dot('#8b5a12', 142, 30, 5) +
    path('#6f7683', 'M180 54L204 58L206 86Q190 98 176 84Z') + line('#565c68', 3, 'M178 88l-3 7M186 92l-2 7M195 92l0 7M203 88l3 7') +
    path('#ffbe2e', 'M34 112V78Q34 70 42 70H58L64 44Q65 38 72 38H98Q104 38 104 44V78H112Q122 78 122 88V112Z') +
    path('#9fdcf0', 'M68 70L73 48H95V70Z') + path('#e29a10', 'M34 100H122V112H34Z') +
    box(ink, 24, 112, 106, 30, 15) + times(4, i => dot('#8d8391', 40 + i * 25, 127, 8)) +
    box('#c98d57', 172, 96, 6, 52) + box('#c98d57', 250, 96, 6, 52) + box(cream, 162, 94, 104, 20, 4) +
    times(5, i => path(coral, `M${166 + i * 20} 114l10-20h10l-10 20Z`)) + box(cream, 162, 122, 104, 9, 3) + dot(gold, 175, 87, 7) + dot(gold, 253, 87, 7) + cone(148) + cone(14),
  bus: () => box(teal, 6, 12, 288, 102, 22) + path('#1c9488', 'M6 88H294V94Q294 114 272 114H28Q6 114 6 94Z') + box(cream, 6, 76, 288, 12) +
    times(5, i => box('#c9f1fb', 20 + i * 43, 26, 37, 38, 8)) + path('#c9f1fb', 'M240 26H270Q286 28 288 64H240Z') +
    times(5, i => dot(['#c57749', '#ffcb99', '#995137', '#ffb883', '#d58965'][i], 39 + i * 43, 54, 9) + path(['#42293a', '#b34b28', '#302739', '#fff6de', '#78372b'][i], `M${29 + i * 43} 54q0-14 10-14t10 14q-10-8-20 0Z`)) +
    times(5, i => path(teal, `M${18 + i * 43} 64h41v6h-41Z`)) + dot('#c57749', 262, 56, 8) + path('#33517e', 'M253 53q1-11 10-11t9 9l5 2Z') + path(teal, 'M238 64H290V72H238Z') +
    dot(gold, 122, 90, 13) + line(gold, 3, times(8, i => {
      const a = i * Math.PI / 4
      return `M${(122 + 17 * Math.cos(a)).toFixed(1)} ${(90 + 17 * Math.sin(a)).toFixed(1)}l${(5 * Math.cos(a)).toFixed(1)} ${(5 * Math.sin(a)).toFixed(1)}`
    })) + box('#ffe98a', 283, 82, 11, 14, 4) + box(coral, 6, 80, 7, 14, 3) + line(ink, 4, 'M290 34q8 0 8 10v8') +
    [66, 232].map(x => dot('#1c9488', x, 114, 25) + dot(ink, x, 118, 21) + dot('#d9d2c2', x, 118, 10) + dot('#8d8391', x, 118, 4)).join(''),
}
export const prop = name => svg(props[name], art[name]())

// Flags for a day worth dressing up for. They hang from the light cords.
export const flags = { fair: [coral, gold, teal, plum], carnival: ['#ff7fb2', gold, '#58c6f2', plum], run: ['#ff8a3d', cream, '#5d6fb8'] }
