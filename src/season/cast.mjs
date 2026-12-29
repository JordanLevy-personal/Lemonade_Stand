// Original vector artwork. The native asset build rasterizes the same poses
// the browser draws. Coordinates are relative to the seller, not the stand.
const ink = '#432d38', cream = '#fff8e3', gold = '#ffcf42'
const svg = (box, width, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${width}" viewBox="${box}" stroke="${ink}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`
const path = (fill,d,stroke=ink,w=4) => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`
const arc = (d,color=ink,w=4) => path('none',d,color,w)
const oval = (x,y,rx,ry,c,w=0) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c}" stroke-width="${w}"/>`
const both = fn => fn(-1) + fn(1)

export const owners = ['You','Pip','Bea','Sol']
const faces = [
  { skin:'#c57749', hair:'#42293a', top:'#168e83', apron:gold },
  { skin:'#ffb883', hair:'#78372b', top:'#1ab9ab', apron:'#ff6555' },
  { skin:'#d58965', hair:'#fff6de', top:'#ffbd3d', apron:'#a55397' },
  { skin:'#ffcb99', hair:'#b34b28', top:'#99cf4c', apron:'#7455ae' },
]

function style(i,hair) {
  switch (i) {
    case 0: // Lemon kerchief, two curly puffs and a leaf pin.
      return both(s => oval(90+s*48,45,26,26,hair,4) + oval(90+s*53,32,14,13,hair) +
        arc(`M${90+s*62} 40q0 -9 ${-s*9} -11`,'#745064',5)) +
        path(hair,'M40 70Q25 13 89 11Q147 9 141 68L127 59Q119 52 115 43Q102 59 80 51L69 45Q61 63 40 70Z') +
        arc('M46 49Q86 6 135 46',ink,17) + arc('M46 49Q86 6 135 46',gold,10) +
        path('#5bd78b','M122 44Q130 16 151 22Q149 43 122 44Z',ink,3) +
        oval(125,44,13,10,gold,3) + arc('M119 43l5 -3',cream,3)
    case 1: // Pip
      return path(hair,'M43 72Q24 27 60 24L127 29Q148 37 137 72L122 51L110 57L97 49L83 57L74 48L56 57L53 66Z') +
        path('#ff604d','M38 54Q34 8 86 7Q128 6 136 41L43 60Z') +
        arc('M54 39Q56 19 75 15','#ff9674',5) +
        oval(92,27,10,9,cream,3) +
        path(gold,'M36 49Q85 32 137 37Q159 39 152 48Q123 52 101 49Q67 48 40 60Q34 57 36 49Z')
    case 2: // Bea
      return oval(122,29,29,25,hair,4) + arc('M131 16Q144 20 141 31','#d5b8ac',5) +
        arc('M109 22L133 45','#ae538c',9) +
        path(hair,'M44 70C20 44 44 10 83 13Q143 7 139 71Q109 62 103 37Q69 57 53 54Z') +
        arc('M114 31Q119 48 132 53M54 40Q68 41 84 29','#d5b8ac',5) +
        both(s=>oval(90+s*48,83,6,7,cream,3)) +
        both(s=>oval(90+s*21,68,17,17,'none',5) + arc(`M${90+s*21-10} 64l4 -5`,cream,3)) +
        arc('M86 66Q90 63 94 66M51 66L43 62M129 66L136 62','#432d38',4)
    default: // Sol
      return path(hair,'M43 69L30 45L42 43Q36 20 64 22L53 11L87 16Q105 4 137 12L128 23Q154 30 135 69L122 46Q112 54 104 52L106 40L75 52L78 41L56 55L50 73Z') +
        arc('M40 65Q32 12 88 11Q145 9 140 64',ink,12) +
        arc('M40 65Q32 12 88 11Q145 9 140 64','#b594fc',6) +
        both(s=>oval(90+s*50,68,12,19,'#9c7be2',4) + oval(90+s*51,67,5,10,'#e0d3ff') +
          oval(90+s*28,80,2,2,'#b25738') + oval(90+s*20,78,2,2,'#b25738'))
  }
}

export function seller(i, serving=false) {
  const {skin,hair,top,apron} = faces[i]
  const body = path(top,'M38 177L34 139Q39 99 90 100Q136 99 146 134L143 177Z') +
    path(apron,'M51 178L54 113L69 106L72 130H106L111 106L125 111L131 178Z') +
    both(s=>oval(90+s*26,133,4,4,cream,2)) +
    path('#54b76f','M88 151Q72 149 73 140Q86 139 88 151Z',ink,2) + oval(91,157,11,9,cream,2)
  const eyes = both(s => {
    const x = 90+s*21
    return arc(`M${x-6} 55q6 -4 12 0`,ink,3) + (serving
      ? arc(`M${x-7} 69q7 -11 14 0`,ink,5)
      : oval(x,67,6.1,8.2,ink) + oval(x+2,64,2.4,2.8,'white'))
  })
  const head = both(s=>oval(90+s*45,69,10,12,skin,4)) +
    path(skin,'M45 58Q47 22 90 22Q133 22 135 59L135 78Q134 107 90 108Q47 107 45 78Z') +
    both(s=>oval(90+s*30,80,9,5,'#f47960')) + eyes +
    (serving ? path(ink,'M75 82Q90 85 105 82Q102 99 90 98Q79 97 75 82Z',ink,2) + oval(90,93,7,3,'#fa806f') :
      path(cream,'M78 83Q90 87 102 83Q91 103 78 83Z',ink,3)) + style(i,hair)
  const hand = serving ?
    arc('M130 135Q150 136 151 104',ink,23) + arc('M130 135Q150 136 151 104',skin,15) +
    arc('M153 78L161 60L172 60',ink,7) + arc('M153 78L161 60L172 60','#ff7050',3) +
    path(gold,'M138 78H169L165 112H143Z',ink,3) + arc('M138 79H169',ink,10) +
    arc('M138 79H169',cream,5) + oval(151,107,12,10,skin,3) : oval(137,151,12,13,skin,4)
  return svg('0 0 180 180',360,body + `<g transform="rotate(${serving?-5:0} 90 98)">${head}</g>` + hand)
}
