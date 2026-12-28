// Hand-drawn in the cart's original coordinate system. Keep these separate
// from the wood tint so the same drink looks identical at every stand.
const fills = {
  classic: ['#ffda29','#eea20e'],
  strawberry: ['#ff7393','#d8385d'],
  mint: ['#58e8b6','#159a74'],
  empty: ['#d9edec','#95b3b6'],
}
const fruit = {
  classic: '<circle fill="#fffdf3" cx="49" cy="62" r="19"/><circle fill="#ffa916" cx="49" cy="62" r="16"/><path stroke="#fffbe3" stroke-width="2" d="M49 45v34M32 62h34M37 50l24 24m-24 0 24-24"/>',
  strawberry: '<path fill="#e7284d" stroke="#fff3ca" stroke-width="2" d="M31 57Q33 43 49 51Q68 44 67 61Q50 95 38 74Z"/><path fill="#226c44" d="m48 56-13-9 11 1 3-11 4 11 12-2-11 10Z"/><path stroke="#fff0ac" stroke-width="3" stroke-linecap="round" d="M40 60v2m9-1v2m9-3v2m-13 7v2m8-3v2"/>',
  mint: '<path fill="#117654" stroke="#ecffc7" stroke-width="2" d="M49 77Q24 70 29 45Q53 46 49 77Q47 44 69 43Q78 67 49 77Z"/><path fill="none" stroke="#b2fa84" stroke-width="3" d="m35 53 14 24 14-25"/>',
  empty: '',
}

export function pitcher(flavor) {
  const [juice,shade] = fills[flavor]
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 100" width="270" height="300">
    <path d="M34 26Q-8 2 8 53L25 80" stroke="#43726e" stroke-width="10" fill="none"/>
    <path d="M34 26Q-8 2 8 53L25 80" stroke="#d8fcf8" stroke-width="5" fill="none"/>
    <path fill="#daf7fa" stroke="#356461" stroke-width="3" stroke-linejoin="round" d="M22 7Q48 10 67 4Q79 1 84 8L73 15Q70 22 81 49Q93 80 68 96H31Q9 82 18 51Q31 19 22 7Z"/>
    <path fill="${juice}" d="M25 28Q49 23 72 28C79 53 99 74 67 93H32Q7 79 25 28Z"/>
    <path fill="${shade}" d="M26 28Q49 35 72 28Q48 22 26 28ZM23 81Q49 96 79 76L68 93H32Z"/>
    ${flavor === 'empty' ? '' : '<g fill="#fff" opacity=".66"><rect x="29" y="34" width="14" height="13" rx="3" transform="rotate(15 36 40)"/><rect x="54" y="31" width="14" height="13" rx="3" transform="rotate(-18 61 37)"/></g>'}
    ${fruit[flavor]}
    <path d="M29 12Q47 15 63 9M25 44Q16 64 24 75" fill="none" stroke="#fff" stroke-linecap="round" stroke-width="4"/>
  </svg>`
}

export function juiceColor(flavor) { return fills[flavor][0] }
