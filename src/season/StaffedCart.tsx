import cart from '../assets/stand.png'
import { owners, seller } from './cast.mjs'

const portraits = owners.map((_,i) => [false,true].map(pose =>
  'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(seller(i,pose))))

export function Seller({ name }: { name:string }) {
  return <svg aria-hidden="true" viewBox="0 0 180 180">
    <image width="180" height="180" href={portraits[owners.indexOf(name)][0]}/>
  </svg>
}

export function StaffedCart({ name, operator, serving, className }: {
  name:string; operator?:number; serving?:boolean; className?:string
}) {
  const poses = portraits[operator ?? owners.indexOf(name)] ?? portraits[0]
  return <svg className={className ?? 'staffed-cart'} viewBox="0 0 445 514" preserveAspectRatio="xMidYMax meet"
    role="img" aria-label={name + ' stand'}>
    <image x="162" y="106" width="180" height="180" href={poses[serving ? 1 : 0]}/>
    <image className="cart-wood" width="445" height="514" href={cart}/>
  </svg>
}
