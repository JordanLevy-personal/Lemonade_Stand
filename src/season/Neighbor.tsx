import { visitors } from './walkers'

const ink = '#482d34'
const cream = '#fff9e4'

function Face({ skin, glasses = false }: { skin: string, glasses?: boolean }) {
  return (
    <g>
      <path fill={skin} d="M20 32Q16 12 37 13Q57 12 56 31L60 35Q63 38 56 39Q54 52 39 51Q25 51 22 42C13 43 12 30 20 32Z" />
      <path fill="none" strokeOpacity=".5" d="M19 36q4-2 4 3" />
      <ellipse fill="#ef7255" opacity=".58" stroke="none" cx="37" cy="39" rx="5" ry="3" />
      <path fill="none" d="M40 26q4-3 8-1" />
      <ellipse cx="45" cy="32" rx="3.6" ry="4.8" fill={ink} stroke="none" />
      <circle cx="46" cy="30.5" r="1.35" fill="white" stroke="none" />
      <path fill={cream} d="M43 41q5 2 11 0-5 9-11 0Z" strokeWidth="1.3" />
      {glasses && <path stroke="#502d59" strokeWidth="2.5" fill="none" d="M23 31l14 2m16 0a8 8 0 1 1-16 0 8 8 0 1 1 16 0Zm0 0 5-2" />}
    </g>
  )
}

function Ballplayer() {
  const skin = '#f8b27d'
  return (
    <g transform="translate(1 16) scale(.95)">
      <path fill={skin} d="m24 82 20 1-4 7-18 19-7-4 15-17Zm22-18 9 9 9-3q7 1 3 7l-14 4-12-9Z" />
      <path fill="#ee6352" d="m14 101 8 7 3 5q0 4-9 1l-9-9Z" />
      <path fill={skin} d="m28 84 12-5 19 30-9 3Z" />
      <path fill="#36699d" d="m22 73 23-2 6 15-13 7-4-5-6 7-11-7Z" />
      <path fill="#ef6250" d="m48 108 10-4 4 3q8-1 7 5l-18 4Z" />
      <path fill="#16a9a4" d="M26 48Q42 43 48 55l8 12-10 6-1 6-23-1Z" />
      <path stroke="#8ff0d3" strokeWidth="4" d="M32 63h15m-18 7h16" />
      <path fill={skin} d="m19 59 8 7-10 11-2 9q-6 6-9-2L9 73Z" />
      <path fill="#22c6bc" d="M33 57q-4-11-13-2l-7 9 11 8q9-8 9-15Z" />
      <Face skin={skin} />
      <path fill="#602e27" d="M14 25Q14 35 21 32l6 4 1-10 6-5 7 5 5-6 10 3-3-11H22Z" />
      <path fill="#5a7aea" d="M11 26Q8 5 28 3q17-2 23 13l-24 6Z" />
      <path fill="#d6f9fc" d="M11 26Q53 8 65 19q4 5-14 4-19 0-40 7Z" />
      <circle cx="36" cy="12" r="4" fill={cream} stroke="none" />
    </g>
  )
}

function Runner() {
  const skin = '#995137'
  return (
    <g>
      <path fill={skin} d="M42 52q7 0 15 12l6-8q5-3 6 3l-7 15q-4 3-10-1L41 62Zm-9 30 13 1-9 18-21 17-6-6 17-17Z" />
      <path fill="#45dbb9" d="m9 108 9 9q10 5 3 8l-10-2-9-10Z" />
      <path fill={skin} d="m25 83 13-5 15 18 7 22-9 2-8-19Z" />
      <path fill="#45dbb9" d="m50 116 10-2 4 4q6 0 6 6l-19 1Z" />
      <path fill="#443963" d="m21 72 22 2 8 15-12 6-4-6-4 6-15-6Z" />
      <path fill="#ff7159" d="M20 75q2-16 12-30l12 2q-4 5 3 9l3 6-6 16Z" />
      <path fill="#ffcb45" d="m21 69 24 3-1 6-24-3Z" />
      <path fill={skin} d="M33 56q-1-8-9-4L11 64q-4 4 2 10l9 7q7 0 4-7l-6-6Z" />
      <path stroke="#6fedd0" strokeWidth="4" d="m15 76 5-5" />
      <Face skin={skin} />
      <path fill="#302739" d="M18 32Q6 12 26 8Q29 1 39 6q17-3 20 9 7 8-4 11l-7-8q-6 9-13 4l-9 13-4-3Z" />
      <circle cx="16" cy="17" r="13" fill="#302739" />
      <path fill="none" stroke="#705061" strokeWidth="3" d="M8 15q1-7 9-6m14 3 6-2" />
      <path fill="#4cdec3" d="M18 27q16-15 38-8l1 5q-15-4-38 7Z" />
      <circle cx="20" cy="42" r="3" fill="#ffe14c" />
    </g>
  )
}

function Gardener() {
  const skin = '#d5845c'
  return (
    <g transform="translate(1 7) scale(.97 .94)">
      <path fill={skin} d="m42 59 11 7 11-2q7 4 2 8l-14 3-9-4ZM22 96l12 6-13 18-9-5Zm15 5 12-4 8 20-10 3Z" />
      <path fill="#854175" d="m12 112 11 6q10 2 7 7H18l-12-6Zm35 4 10-2q12 2 11 9l-21 2Z" />
      <path fill="#6cc7bd" d="M29 43q16-3 22 18l-4 11q2 7 12 29-17 10-48-1 7-18 9-31Z" />
      <path fill="#fff6c7" stroke="none" d="M15 90q23 9 39 2l2 5q-17 7-43-2Z" />
      <path fill="#9351a5" d="M29 42q9 0 7 12l-1 16q0 17-21 16l4-25q1-11 11-19Z" />
      <path fill={skin} d="m12 70 9 1 3 13q-6 8-10 2Z" />
      <path fill="#b975c8" d="M30 57q-2-9-10-3L9 73l12 5Z" />
      <Face skin={skin} glasses />
      <path fill="#994626" d="M13 33Q8 16 25 11q25-11 33 8-11 3-20-3-1 9-9 12l-3 9-5-5Z" />
      <circle cx="16" cy="15" r="12" fill="#ad5336" />
      <path fill="none" stroke="#663236" strokeWidth="3" d="M10 16q-1-5 5-7m14 6q1 5-7 9" />
      <circle cx="21" cy="42" r="3" fill="#fff4bd" />
    </g>
  )
}

function Carpenter() {
  const skin = '#cc7650'
  return (
    <g>
      <path fill="#315273" d="m25 77 21 5-11 22-15 15-13-7 16-21Z" />
      <path fill="#ba5935" d="m10 109 13 10q8 8-7 6l-12-8Z" />
      <path fill="#356693" d="m17 78 31-2 5 19 9 20-16 6-9-20Z" />
      <path fill="#d87838" d="m45 116 15-4 3 4q8 0 7 8l-23 1Z" />
      <path fill={skin} d="M46 55q6 1 14 12l7 3q5 8-4 8L49 74Z" />
      <path fill="#de7536" d="m27 43 17 3 13 18-12 4-1 11-30 1Z" />
      <path fill="#477eae" d="m13 84 4-15 16-3-3-17 6-1 5 15 8-2q9 8 6 21-11 7-42 2Z" />
      <path fill={skin} d="m12 67-5 12q0 12 10 9l6-18Z" />
      <path fill="#f18a3c" d="M29 57q-7-12-14-2L7 70l17 6Z" />
      <path fill="#90c1de" stroke="none" d="M38 69h13q-1 13-13 8Z" />
      <circle fill="#ffdd51" cx="37" cy="64" r="2.5" />
      <Face skin={skin} />
      <path fill="#572e31" d="M14 26q5-19 33-12l8 9-25 1-2 9-8-2Zm10 12q7 3 13-1l14 1-11 3q10 7 16 1 3 18-14 15-17-1-18-19Z" />
      <path fill="#df543a" d="M10 24Q12 1 32 3q20 0 23 15Z" />
      <path fill="#ff9f34" d="M10 21q24-7 45-5l2 7q-22 0-46 6Z" />
    </g>
  )
}

function Explorer() {
  const skin = '#a45837'
  return (
    <g transform="translate(1 20) scale(.95 .84)">
      <path fill="#322239" d="M12 27C2 14 2 40 7 42q-7 11 3 12 1 9 8 8l9-18Z" />
      <path fill={skin} d="M45 57q8 12 17 7 8 0 6 8-13 9-23-1Zm-23 37 11 5-14 20-9-8Zm10 3 13-5 14 23-10 5Z" />
      <path fill="#f45a72" d="m10 107 12 9q10 8-1 9l-7-2-11-11Zm36 8 12-5 4 6q10 0 7 7l-20 2Z" />
      <path fill="#ee5790" d="M25 46q20-6 25 12l-3 15 10 22q-24 11-43 0l9-24Z" />
      <path fill="#ffda39" d="M13 51q10-1 11 12l-4 21Q2 89 3 78L5 62q1-10 8-11Z" />
      <path fill="none" stroke="#ffdf4f" strokeWidth="5" d="M21 55q13-14 14 5t-15 16" />
      <path fill={skin} d="M23 62q-7 8 3 14l12 7q7-1 3-8l-12-7 2-4Z" />
      <path fill="#fa8fbb" d="M22 53q13-5 11 15l-16-2Z" />
      <Face skin={skin} />
      <path fill="#312437" d="M16 35Q7 24 17 11q14-15 34-3 10 3 9 17l-10-6-4 5-7-7q-1 10-10 11l-2 9-6-5Z" />
      <path fill="#ff6588" d="M15 19Q-2 22 6 8l10 5q8-18 12-5l-8 9Z" />
      <circle fill="#ffd14b" cx="17" cy="16" r="4" />
      <circle fill="#ffd14b" cx="19" cy="40" r="3" />
    </g>
  )
}

function Listener() {
  const skin = '#ffd1a0'
  return (
    <g>
      <path fill="#274863" d="m26 77 18 1-6 22-20 20-10-7 18-22Z" />
      <path fill="#6e56af" d="m10 109 11 9 6 4q-3 8-15 0l-9-7Z" />
      <path fill="#34698d" d="m23 80 20-5 18 40-12 4-9-14Z" />
      <path fill="#8960c2" d="m47 114 13-4 4 6q8 0 6 7l-20 2Z" />
      <path fill={skin} d="M49 59q8 10 12 9 9-2 7 5-7 8-21-5Z" />
      <path fill="#4e75bc" d="M30 44q18-1 28 20l-8 6v11l-33 1 7-24q-13 0-14-10Z" />
      <path fill="#668ee2" d="M35 55q-2-8-9-2L9 72q-2 6 9 7l20-2v-8l-13-1Z" />
      <path stroke="#fffbda" strokeWidth="3" d="M42 49v12m4-9 2 7" />
      <Face skin={skin} />
      <path fill="#342943" d="M12 44q3-5-3-19c-2-10 4-17 14-16l-3-6 15 4q7-7 24-2l-5 6q8 4 4 14l-9-6q-7 8-13 7l2-8-10 12-2 10-6-2Z" />
      <path stroke="#472647" strokeWidth="7" fill="none" d="M20 31Q19 6 37 7" />
      <path stroke="#ffad59" strokeWidth="3" fill="none" d="M20 31Q19 6 37 7" />
      <rect x="12" y="26" width="16" height="18" rx="7" fill="#ff9657" />
      <path stroke={cream} fill="none" strokeWidth="2" d="m21 30 3 1m-3-1v7q-4 2-4-1h4" />
    </g>
  )
}

const neighbors = [Ballplayer, Runner, Gardener, Carpenter, Explorer, Listener]

export function Neighbor({ index }: { index: number }) {
  const id = Math.abs(Math.trunc(index)) % (neighbors.length + visitors.length)
  if (id >= neighbors.length) return <svg className="season-neighbor" aria-hidden="true" viewBox="0 0 76 138">
    <image href={visitors[id-neighbors.length]} width="76" height="138"/>
  </svg>
  const Person = neighbors[id]
  return (
    <svg
      className="season-neighbor"
      aria-hidden="true"
      viewBox="0 0 72 128"
      stroke={ink}
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Person />
    </svg>
  )
}
