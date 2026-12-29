import { useId } from 'react'
import cart from '../assets/stand.png'
import { owners, seller } from './cast.mjs'
import { pitcher } from './drinks.mjs'
import { flavors } from '../game/season/types'
import type { Flavor } from '../game/season/types'

const portraits = owners.map((_,i) => [false,true].map(pose =>
  'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(seller(i,pose))))
const pitchers = Object.fromEntries([...flavors, 'empty' as const].map(f =>
  [f, 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(pitcher(f))]))

export function Seller({ name }: { name:string }) {
  return <svg aria-hidden="true" viewBox="0 0 180 180">
    <image width="180" height="180" href={(portraits[owners.indexOf(name)] ?? portraits[0])[0]}/>
  </svg>
}

export function StaffedCart({ name, operator, seller, serving, className, drinks, seat = 0 }: {
  name:string; operator?:number; seller?:string; serving?:boolean; className?:string
  seat?:number
  drinks?: (Flavor | 'empty')[]
}) {
  const poses = portraits[operator ?? owners.indexOf(seller ?? name)] ?? portraits[0]
  const filter = useId()
  return <svg className={className ?? 'staffed-cart'} viewBox="0 0 445 514" preserveAspectRatio="xMidYMax meet"
    role="img" aria-label={name + ' stand'}>
    {seat > 0 && <defs><filter id={filter} colorInterpolationFilters="sRGB">
      <feColorMatrix type="hueRotate" values={String([0,298,103,163][seat])}/>
    </filter></defs>}
    <image x="162" y="106" width="180" height="180" href={poses[serving ? 1 : 0]}/>
    <image className="cart-wood" width="445" height="514" href={cart} filter={seat ? 'url(#' + filter + ')' : undefined}/>
    {drinks?.map((flavor,i) => <image key={i} data-pitcher={flavor} x={130 - 78*(drinks.length-1-i)} y={176}
      width="92" height="102" href={pitchers[flavor]}/>)}
  </svg>
}
