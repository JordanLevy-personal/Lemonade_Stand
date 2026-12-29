// The walking rig uses the eye as a landmark at (10,0). Keep the mouth
// and the right edge of the face open for the straw and reaction poses.
const ink = '#432d38'
const hats = [
  // Boater and curls match the two existing native walkers.
  '<path fill="#ffcd51" d="M-19 -8l5 -16q4 -6 25 -3l8 13Z"/><path stroke="#e85d66" stroke-width="4" d="M-16 -14L15 -18"/><ellipse rx="31" ry="4" cy="-13" transform="rotate(-6)" fill="#ffcd51"/>',
  '<path fill="#302435" d="M-22 -8q-9 -10 1 -15q2 -10 11 -8q6 -8 15 -2q11 -4 15 6q11 3 4 14q-4 4 -11 1q-7 5 -13 0q-5 8 -12 2Z"/><path stroke="#6a5267" fill="none" stroke-width="3" d="M-15 -22q3 -5 8 -4"/>',
  // Captain
  '<path fill="#fff8e3" d="M-19 -9Q-34 -19 -19 -27Q-1 -37 19 -29Q30 -22 17 -13Z"/><path fill="#274965" d="M-21 -14Q-2 -21 18 -19L29 -13Q27 -9 6 -12L-19 -7Z"/><circle fill="#ffcf42" cx="6" cy="-24" r="4"/><path d="M-17 -18l9 -3" stroke="#afccd7"/>',
  // Knit pom
  '<path fill="#db4778" d="M-22 -5Q-29 -27 -10 -30Q15 -35 21 -15Z"/><path fill="#ff91ad" d="M-23 -10Q-3 -20 21 -19L23 -11Q5 -13 -21 -2Z"/><circle cx="-10" cy="-32" r="6" fill="#ffe47a"/><path d="M-16 -11l1 4m6 -7l1 5m6 -7l1 5m6 -6l1 5m6 -6l1 5" stroke="#bb3760" stroke-width="1.5"/>',
  // Wildflower crown
  '<path stroke="#378c5a" stroke-width="5" d="M-21 -8Q-3 -28 20 -16" fill="none"/>' +
    [[-17,-11],[-8,-18],[3,-20],[15,-18]].map(([x,y],i) => `<g transform="translate(${x} ${y})" stroke-width="1.2"><path fill="${i%2?'#fff8e3':'#ff849e'}" d="M-5 -2Q-8 -8 -2 -6Q1 -11 3 -6Q9 -6 6 -1Q10 3 4 4Q1 10 -2 5Q-9 7 -6 1Q-10 -2 -5 -2Z"/><circle r="2.7" fill="#ffc639"/></g>`).join(''),
  // Skate punk
  '<path fill="#28cebb" d="M-20 -8l-9 -16l13 3l-3 -13l13 8l5 -12l7 10l13 -7l-2 11l11 -1l-9 13Q5 -22 -20 -8Z"/><path fill="none" stroke="#bcfff2" stroke-width="3" d="M-12 -19l-2 -5m12 3l1 -7m9 7l4 -5"/><circle cx="-13" cy="9" r="3" fill="#ffdf5b"/>',
  // Aviator
  '<path fill="#91503c" d="M-24 -1Q-30 -33 -1 -31Q18 -31 21 -13Q-5 -17 -9 -1L-10 10Q-24 12 -24 -1Z"/><path fill="none" stroke="#ffc660" stroke-width="5" d="M-22 -11L20 -20"/><g fill="#6cdbef" stroke-width="3"><ellipse cx="0" cy="-17" rx="9" ry="8"/><ellipse cx="18" cy="-19" rx="7" ry="8"/></g><path d="M-4 -16l5 -5m14 3l4 -5" stroke="white"/><circle fill="#efaa58" cx="-17" r="6"/>',
  // Frog bucket hat
  '<path fill="#7cc54a" d="M-24 -10l4 -13q13 -13 33 -6l9 13Z"/><path fill="#b0e75d" d="M-23 -14Q2 -20 21 -18L29 -9Q4 -12 -30 -3Z"/><g fill="#d3f877"><circle cx="-9" cy="-28" r="7"/><circle cx="11" cy="-30" r="7"/></g><path stroke-width="5" d="M-7 -28v1m20 -3v1"/><path fill="none" d="M-2 -23q4 4 8 -1"/>',
  // Baker
  '<path fill="#fff8e3" d="M-19 -8L-22 -18C-36 -25 -24 -39 -12 -32C-9 -42 7 -41 9 -33C23 -39 30 -26 19 -20L20 -13Z"/><path d="M-20 -15Q-1 -21 19 -19M-10 -19l-3 -7m15 6l1 -9m8 9l3 -6" fill="none" stroke="#ccaf98" stroke-width="2.7"/>',
  // Cat hood
  '<path fill="#9676de" d="M-20 14Q-34 -1 -24 -17L-25 -35L-10 -28Q0 -32 9 -28L21 -36L22 -17Q20 -13 12 -14Q-11 -17 -10 8L-8 15Z"/><path fill="#ffacc2" d="M-21 -28l8 4l-7 4Zm38 -1l-6 5l6 2Z" stroke-width="1"/><path stroke="#fff8e3" d="M-19 5l6 3" stroke-width="3"/>',
]

// Skin, hair, shirt, trousers, accent. The first six are drawn separately
// on web, the first eight use the original native walking rig's wardrobe.
export const looks = [
  ['f2a378','532940','e85d66','267c88','ffcd51',0.93,false],
  ['824129','302435','739af5','255c65','ff9b53',0.98,false],
  ['995333','372435','faf7df','344769','e65049',0.99,false],
  ['f6b68f','672844','db4778','55416f','ffd54a',0.86,false],
  ['a35b37','392336','54c6a0','345b77','ff8ba2',0.94,true],
  ['ef9d72','36263d','57418b','36324d','22cebc',0.97,true],
  ['733c30','382634','ef9542','326270','ffd96b',0.91,false],
  ['edaf78','6a3d26','98d651','306e94','ffd547',0.78,true],
  ['bb704a','693827','ff7264','366585','fff8e3',0.98,false],
  ['ffcb9e','2f253d','9676de','493975','fe98ab',0.84,false],
]
export function hat(kind) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-40 -42 80 64" width="320" height="256" stroke="${ink}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${hats[kind-6]}</svg>`
}

export function pedestrian(kind) {
  const [skin,hair,top,bottom,trim,size,shorts] = looks[kind-6]
  const skirt = kind === 10
  const stripes = kind === 8 || kind === 6
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 76 138" width="152" height="276" stroke="${ink}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <g transform="translate(38 135) scale(${size})">
    <path fill="#${shorts ? skin : bottom}" d="M-13 -49L10 -47L14 -27L25 -6L16 -3L1 -25L-12 -13L-20 -4L-27 -9L-9 -30Z"/>
    <path fill="#${trim}" d="M14 -5L24 -10Q36 -9 32 -1H15ZM-27 -13L-17 -6L-14 -1H-31Z"/>
    <path stroke="#fff8e3" d="M17 -3h13m-59 0h11"/>
    ${shorts ? `<path fill="#${bottom}" d="M-17 -49H13L17 -31L4 -27L1 -35L-8 -27L-20 -33Z"/>` : ''}
    <path fill="#${skin}" d="M10 -71L24 -62L31 -68Q39 -68 34 -59L23 -51L6 -61Z"/>
    <path fill="#${top}" d="M-16 -46L-14 -69Q-11 -87 8 -78L18 -69L16 -57L${skirt?'24 -34Q-2 -27 -22 -34':'17 -45Q-2 -41 -16 -46'}Z"/>
    ${stripes ? '<path d="M-13 -64h28m-29 10h30" stroke="#2c5479" stroke-width="4"/>' : ''}
    ${kind === 14 || kind === 13 ? '<path d="M-5 -75L0 -62H15L17 -45H-6Z" fill="#fff8e3"/>' : ''}
    ${kind===7 || kind===9 || kind===12 ? `<rect x="-25" y="-75" width="17" height="32" rx="6" fill="#${trim}"/>` : ''}
    <path fill="#${skin}" d="M-11 -73L-22 -58L-29 -55Q-33 -43 -23 -47L-3 -64Z"/>
    <path fill="#${top}" d="M-20 -64Q-12 -86 -2 -72L-8 -57Z"/>
    <g transform="translate(1 -97)">
    ${kind===10 ? '<path d="M-17 -16Q-31 -12 -24 25L-12 16L-9 -3Z" fill="#392336"/>' : ''}
    <path fill="#${skin}" d="M-16 -2Q-18 -22 4 -21Q21 -19 20 -2Q27 4 20 5Q18 19 4 18Q-11 18 -14 9Q-24 5 -16 -2Z"/>
    <path fill="#${hair}" d="M-17 0Q-29 -22 -6 -25Q18 -32 22 -12L8 -14L-2 -7L-4 -13L-11 2Z"/>
    <ellipse cx="10" cy="0" rx="3.6" ry="4.8" stroke="none" fill="${ink}"/>
    <circle cx="11" cy="-2" r="1.4" fill="white" stroke="none"/>
    <path d="M6 -8q5 -3 8 0M7 9q6 7 11 -1" fill="none"/>
    <ellipse cx="2" cy="6" rx="5" ry="3" fill="#ef755b" stroke="none"/>
    ${kind===7 || kind===14 ? '<circle cx="10" r="8" fill="none"/><path d="M-12 0h14"/>' : ''}
    ${hats[kind-6]}</g></g></svg>`
}
