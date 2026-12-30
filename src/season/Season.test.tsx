import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { commitMorning, pack, planMorning, storageKey, unpack } from '../game/season/book'
import { createSeason, playDay, starterPlan } from '../game/season/season'
import { onSale } from '../game/season/market'
import { promenade } from '../game/season/street'
import Season from './Season'

// These play whole days through the real screens, which can outlast the
// default five seconds on a busy machine.
vi.setConfig({ testTimeout: 20_000 })

afterEach(() => {
  cleanup()
  localStorage.clear()
})

function click(name: RegExp) {
  fireEvent.click(screen.getByRole('button', {name}))
}
// Skip through a whole trading day without changing anything. Market numbers
// are random here, so there may be a bus or a shower on the way.
function trade() {
  click(/Open stand/)
  click(/Skip to noon/)
  click(/^Carry on$/)
  click(/See receipt/)
}

it('lets the player revise a paid choice, fit an order, resume after service and keep shopping', () => {
  localStorage.setItem('existing-room', 'keep')
  render(<Season/>)
  fireEvent.change(screen.getByLabelText('Market number'), {target: {value: '2'}})
  click(/Paid picks/)
  click(/Start run/)
  expect(screen.getByRole('button', {name: /Pick or pass/})).toBeDisabled()
  fireEvent.click(within(document.querySelector('.draft') as HTMLElement).getByRole('button', {name:/Ice house/}))
  click(/Change pick/)
  click(/^Pass$/)
  click(/Change pick/)
  fireEvent.click(within(document.querySelector('.draft') as HTMLElement).getByRole('button', {name:/Ice house/}))
  expect(screen.queryByRole('button', {name: /Weather mix/})).toBeNull()
  fireEvent.change(screen.getByRole('slider', {name: /Ice/}), {target: {value: '4'}})
  click(/^Strawberry/)
  fireEvent.change(screen.getByLabelText('Cups to stock'), {target: {value: '100'}})
  expect(screen.getByRole('button', {name: /Open stand/})).toBeDisabled()
  click(/Fit budget/)
  const read = () => unpack(localStorage.getItem(storageKey)!).session!
  expect(read().run.stands[0].cash).toBe(20)
  expect(read().draft.plan.cups).toBe(10)
  click(/Open stand/)
  expect(screen.getByRole('button', {name:/^Pause$/})).toBeTruthy()
  const morning = read()
  expect(morning.run.history).toHaveLength(0)
  cleanup()
  render(<Season/>)
  // Leaving in the morning comes back to the same morning.
  expect(screen.getByLabelText('Market time 8:00 AM')).toBeTruthy()
  expect(read()).toEqual(morning)
  click(/Skip to noon/)
  expect(screen.getByRole('region', {name:'Noon call'})).toBeTruthy()
  expect(screen.getByLabelText('Market time 12:00 PM')).toBeTruthy()
  click(/^Carry on$/)
  // The afternoon stays open too, until the last person has gone.
  expect(read().run.history).toHaveLength(0)
  cleanup()
  render(<Season/>)
  expect(screen.getByLabelText('Market time 12:00 PM')).toBeTruthy()
  click(/See receipt/)
  const after = read()
  expect(after.run.stands[0].perks).toEqual(['freezer'])
  expect(after.run.history[0].results[0].plan.flavor).toBe('strawberry')
  cleanup()
  render(<Season/>)
  expect(screen.getByText('Day 1 receipt')).toBeTruthy()
  expect(read()).toEqual(after)
  click(/Next day/)
  click(/Market Week/)
  click(/Start run/)
  click(/Cancel/)
  click(/Resume run/)
  expect(screen.getByText('Day 2 of 7')).toBeTruthy()
  expect(read().run.history).toHaveLength(1)
  expect(localStorage.getItem('existing-room')).toBe('keep')
})

it('allows solo practice, no upgrades, and replay with different rules', () => {
  const { container } = render(<Season offline/>)
  click(/No upgrades/)
  click(/^Bea/)
  click(/Start run/)
  for (let d = 1; d <= 7; d++) {
    expect(screen.queryByText(/Pick an upgrade/)).toBeNull()
    trade()
    if (d < 7) click(/Next day/)
  }
  expect(screen.getByText(/Run complete/)).toBeTruthy()
  const report = within(screen.getByRole('region',{name:'Market report'}))
  expect(report.getByRole('button',{name:'Next report day'})).toBeDisabled()
  click(/^Reputation$/)
  expect(report.queryByRole('figure',{name:'Reputation'})).toBeNull()
  expect(localStorage.getItem('lemonade.report-panels')).toBe('["Cash","Price","Cups","Profit"]')
  click(/^Previous report day$/)
  expect(report.getByText(/^Day 6 ·/)).toBeTruthy()
  click(/^Next report day$/)
  expect(report.getByText(/^Day 7 ·/)).toBeTruthy()
  const slider = report.getByRole('slider',{name:'Report day'})
  fireEvent.keyDown(slider,{key:'ArrowLeft'})
  expect(slider).toHaveAttribute('aria-valuenow','6')
  click(/Compare runs/)
  click(/Free picks/)
  expect(within(container.querySelector('.scores')!).getByText('No upgrades')).toBeTruthy()
  click(/Replay market/)
  expect(screen.getByText(/Pick an upgrade/)).toBeTruthy()
  const saved = unpack(localStorage.getItem(storageKey)!)
  expect(saved.records[0].config.rivals).toEqual([])
  expect(saved.records[0].config.seed).toEqual(saved.session!.run.config.seed)
})

it('keeps split edits reversible and hands out the drink actually sold on the service clock', () => {
  const { container } = render(<Season offline/>)
  fireEvent.change(screen.getByLabelText('Market number'),{target:{value:'2'}})
  click(/Start run/)
  click(/^Pass$/)
  click(/^Gear & scouting$/)
  const gear = within(container.querySelectorAll('details.shopping')[1] as HTMLElement)
  fireEvent.click(gear.getByText(/Second pitcher/))
  click(/^Split batch$/)
  click(/^Second pitcher Mint$/)
  const saved = () => unpack(localStorage.getItem(storageKey)!).session!
  const split = saved().draft.plan.second
  const field = screen.getByLabelText('Cups to stock')
  fireEvent.focus(field)
  for (const value of ['','1']) fireEvent.change(field,{target:{value}})
  expect(screen.getByText(/Recover spend at .*only 1 stocked/).classList.contains('loss')).toBe(true)
  fireEvent.change(field,{target:{value:'10'}})
  expect(screen.queryByText(/only 1 stocked/)).toBeNull()
  fireEvent.blur(field)
  expect(saved().draft.plan.second).toEqual(split)
  click(/^Mint /)
  expect(saved().draft.plan.second?.flavor).toBe('classic')
  expect(container.querySelectorAll('.flavor-margin')).toHaveLength(2)
  fireEvent.click(gear.getByText(/^Fridge/))
  expect(saved().draft.plan.second).toBeUndefined()
  // A new fridge comes plugged in. You can still save the power.
  const plug = () => fireEvent.click(screen.getByRole('checkbox',{name:/^Fridge on · \$0.50/}))
  expect(saved().draft.plan.cold).toBe('fridge')
  plug()
  expect(saved().draft.plan.cold).toBeUndefined()
  plug()
  expect(saved().draft.plan.cold).toBe('fridge')
  fireEvent.click(gear.getByText(/Second pitcher/))
  expect(saved().draft.plan.cold).toBeUndefined()
  expect(saved().run.stands[0].cash).toBe(20)
  fireEvent.change(field,{target:{value:'6'}})
  click(/^Split batch$/)
  click(/^Open stand$/)
  const street = promenade(saved().open!)
  const app = window as Window & { advanceTime?:(ms:number) => void }
  const advance = (ms:number) => act(() => app.advanceTime!(ms))
  expect(screen.getByLabelText('Market time 8:00 AM')).toBeTruthy()
  expect(container.querySelector('.actual-weather')).toHaveTextContent(/^Hot$/)
  const sale = street.walks.find(w => w.drink)!
  advance((sale.handoff+0.3)*1000)
  expect(container.querySelector('.walking [data-cup="'+sale.drink+'"]')).toBeTruthy()
  click(/^Pause$/)
  const time = container.querySelector('.clock')!.textContent
  advance(street.duration*1000)
  expect(container.querySelector('.clock')!.textContent).toBe(time)
  click(/^Resume$/)
  advance(street.duration*1000)
  expect(screen.getByLabelText('Market time 12:00 PM')).toBeTruthy()
  click(/^Carry on$/)
  expect(screen.getByLabelText('Market time 12:00 PM')).toBeTruthy()
  advance(promenade(saved().open!).duration*1000)
  expect(screen.getByLabelText('Market time 6:00 PM')).toBeTruthy()
  expect(container.querySelector('.park')).toHaveAttribute('data-time-of-day','dusk')
  expect(saved().run.history).toHaveLength(1)
})

it('leaves unreadable data intact and still allows play', () => {
  localStorage.setItem(storageKey, 'broken')
  render(<Season offline/>)
  expect(screen.getByText(/read local saves/)).toBeTruthy()
  click(/Start run/)
  expect(localStorage.getItem(storageKey)).toBe('broken')
})

it('restores equipment and a confirmed report, then shows the actual sale and profit', () => {
  const { container } = render(<Season/>)
  fireEvent.change(screen.getByLabelText('Market number'), {target:{value:'2'}})
  click(/Start run/)
  click(/^Pass$/)
  const shop = within(container.querySelectorAll('details.shopping')[1] as HTMLElement)
  fireEvent.click(shop.getByText(/Equipment shop/))
  fireEvent.click(shop.getByText(/Tasting kit/))
  const confirm = vi.spyOn(window,'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  try {
    click(/^Bea$/)
    expect(screen.queryByText(/Bea will sell/)).toBeNull()
    click(/^Bea$/)
  } finally { confirm.mockRestore() }
  cleanup()
  render(<Season/>)
  expect(screen.getByText(/Bea will sell/)).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Cups to stock'), {target:{value:'3'}})
  trade()
  expect(screen.getByText(/Tasting kit · Try/)).toBeTruthy()
  expect(screen.getByText(/Crowd average/)).toBeTruthy()
  expect(screen.getByText(/Gear & scouting/, {selector:'div'})).toBeTruthy()
  expect(screen.getByText('Profit', {selector:'div'})).toBeTruthy()
})

it('keeps each seller behind their own counter and reports recovery alongside margin', () => {
  const {container} = render(<Season/>)
  const bea = screen.getByRole('button',{name:/^Bea/}).querySelector('image')?.getAttribute('href')
  expect(bea).toContain('data:image/svg+xml')
  click(/Start run/)
  click(/^Pass$/)
  const cart = screen.getByRole('img',{name:'Bea stand'})
  expect(cart.querySelector('image')?.getAttribute('href')).toBe(bea)
  expect(cart.lastElementChild?.classList.contains('cart-wood')).toBe(true)
  const row = within(container.querySelector('.recovery') as HTMLElement)
  expect(row.getByText(/Recover spend/)).toBeTruthy()
  expect(row.getByText(/per cup/)).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Price per cup'),{target:{value:'0'}})
  expect(row.getByText(/Free cups/)).toBeTruthy()
  expect(row.getByText(/per cup/)).toHaveClass('loss')
})

it('changes the price while open and at noon, prints flyers and explains it all afterwards', () => {
  const { container } = render(<Season offline/>)
  fireEvent.change(screen.getByLabelText('Market number'),{target:{value:'2'}})
  click(/Start run/)
  click(/^Pass$/)
  const flyers = within(screen.getByRole('group',{name:'Flyers'}))
  fireEvent.click(flyers.getByRole('button',{name:'Print Mint flyers'}))
  fireEvent.change(screen.getByLabelText('Cups to stock'),{target:{value:'6'}})
  fireEvent.change(screen.getByLabelText('Price per cup'),{target:{value:'3'}})
  click(/Open stand/)
  const saved = () => unpack(localStorage.getItem(storageKey)!).session!
  const app = window as Window & { advanceTime?:(ms:number) => void }
  const clock = () => container.querySelector('.clock')!.textContent
  const advance = (seconds:number) => act(() => app.advanceTime!(seconds * 1000))
  const prices = () => saved().draft.plan.prices?.map(p => p.price)
  const sign = () => container.querySelector('.chalk b')!.textContent
  // One panel: your price, then everybody's money. The clock, the crowd and
  // the signs are in the street above it.
  expect(container.querySelector('.service')!.textContent).toMatch(/^Your price−\+You\$[\d.]+Bea\$[\d.]+$/)
  advance(9)
  // The sign changes with the first tap, and the day carries on.
  click(/^Decrease Your price$/)
  expect([sign(),prices()]).toEqual(['You · $2.95',[2.95]])
  const time = clock()
  advance(5)
  expect(clock()).not.toBe(time)
  // Nobody is charged half a price while you type one.
  const field = screen.getByLabelText('Your price')
  fireEvent.focus(field)
  for (const value of ['','2','2.9']) fireEvent.change(field,{target:{value}})
  expect([sign(),prices()]).toEqual(['You · $2.95',[2.95]])
  fireEvent.blur(field)
  expect([sign(),prices()]).toEqual(['You · $2.90',[2.95,2.9]])
  // Leaving the field empty keeps the price.
  fireEvent.focus(field)
  fireEvent.change(field,{target:{value:''}})
  fireEvent.blur(field)
  expect([sign(),prices()]).toEqual(['You · $2.90',[2.95,2.9]])
  // Pausing is up to you, and the sign works then too.
  advance(5)
  click(/^Pause$/)
  const stopped = clock()
  click(/^Decrease Your price$/)
  advance(5)
  expect([sign(),clock()]).toEqual(['You · $2.85',stopped])
  click(/^Resume$/)
  click(/Skip to noon/)
  const noon = within(screen.getByRole('region',{name:'Noon call'}))
  expect(noon.getByText('This morning')).toBeTruthy()
  click(/^Decrease Your price$/)
  expect([sign(),prices()]).toEqual(['You · $2.80',[2.95,2.9,2.85,2.8]])
  click(/^Carry on$/)
  expect(sign()).toBe('You · $2.80')
  click(/See receipt/)
  expect(saved().run.history[0].results[0].prices).toHaveLength(4)
  expect(onSale(saved().run.history[0].results[0]).price).toBe(2.8)
  expect(screen.getByText('You changed the price 4 times')).toBeTruthy()
  expect(screen.getByText(/all day you’d have sold/)).toBeTruthy()
  expect(screen.getByText(/Flyers for tomorrow/)).toBeTruthy()
  expect(screen.getByText('Your recipe')).toBeTruthy()
  // Every line above the profit adds up to it.
  const lines = [...container.querySelectorAll('.receipt .split > div:first-child .line')].map(row => ({
    label:row.firstChild!.textContent!.trim(), amount:Number(row.querySelector('b')!.textContent!.replace('−','-').replace(/[$+]/g,'')) }))
  const at = (label:string) => lines.findIndex(l => l.label === label)
  const sum = (rows:typeof lines) => rows.reduce((n,l) => n + l.amount, 0)
  expect(sum(lines.slice(0,at('Cash today')))).toBeCloseTo(lines[at('Cash today')].amount, 5)
  expect(sum(lines.slice(at('Cash today'),at('Profit')))).toBeCloseTo(lines[at('Profit')].amount, 5)
  click(/Next day/)
  expect(screen.getByText(/Your Mint flyers bring/)).toBeTruthy()
  // The sign still says what it said when you closed.
  expect(screen.getByLabelText('Price per cup')).toHaveValue('2.80')
})

it('runs the fridge and the freezer on the same night, and leaves them on', () => {
  let run = createSeason({ seed:2, days:7, variant:'draft', rivals:[], rules:6 })
  run = playDay(run,{ plan:{ ...starterPlan(run), cups:6, equipment:'chest', cold:'chest' }, pick:null })
  localStorage.setItem(storageKey, pack({ records:[], session:planMorning(run) }))
  const { container } = render(<Season offline/>)
  const saved = () => unpack(localStorage.getItem(storageKey)!).session!
  const unit = (name:string) => screen.getByRole('checkbox',{name:new RegExp('^' + name + ' on')})
  expect(unit('Freezer')).toBeChecked()
  fireEvent.change(screen.getByLabelText('Cups to stock'),{target:{value:'4'}})
  const shop = within(container.querySelectorAll('details.shopping')[1] as HTMLElement)
  fireEvent.click(shop.getByText(/^Fridge/))
  expect(unit('Freezer')).toBeChecked()
  expect(unit('Fridge')).toBeChecked()
  expect(saved().draft.plan.cold).toBe('both')
  trade()
  expect(saved().run.history[1].results[0].overnight!.power).toBe(1)
  click(/Next day/)
  expect(unit('Freezer')).toBeChecked()
  expect(unit('Fridge')).toBeChecked()
})

it('makes more at noon for the quoted price', () => {
  render(<Season offline/>)
  fireEvent.change(screen.getByLabelText('Market number'),{target:{value:'2'}})
  click(/Start run/)
  click(/^Pass$/)
  fireEvent.change(screen.getByLabelText('Cups to stock'),{target:{value:'4'}})
  click(/Open stand/)
  click(/Skip to noon/)
  fireEvent.change(screen.getByLabelText('Extra cups'),{target:{value:'2'}})
  const quoted = screen.getByRole('button',{name:/^Make 2 for/}).textContent!.split('$')[1]
  click(/^Make 2 for/)
  click(/See receipt/)
  const r = unpack(localStorage.getItem(storageKey)!).session!.run.history[0].results[0]
  expect(r.noon!.spend.toFixed(2)).toBe(quoted)
  expect(r.quote.available).toBe(6)
})

it('finishes an older game under the rules it started with', () => {
  let run = createSeason({ seed:2, days:7, variant:'classic', rivals:['premium'] })
  run = playDay(run,{ plan:starterPlan(run), pick:null })
  localStorage.setItem(storageKey, pack({ records:[], session:planMorning(run) }))
  render(<Season offline/>)
  expect(screen.queryByRole('group',{name:'Flyers'})).toBeNull()
  click(/Open stand/)
  click(/See receipt/)
  expect(screen.getByText('Day 2 receipt')).toBeTruthy()
  expect(unpack(localStorage.getItem(storageKey)!).session!.run.history[1].results[0].plan.edition).toBe(3)
})

it('carries on a morning saved under the last rules, with one choice at noon', () => {
  const config = { seed:2, days:7, variant:'classic', rivals:['premium'], rules:4 } as const
  const run = createSeason({ ...config, rivals:[...config.rivals] })
  const saved = pack(commitMorning({ records:[], session:{ ...planMorning(run), draft:{ plan:{ ...starterPlan(run), price:2.5, cups:6 } } } }))
  localStorage.setItem(storageKey, saved)
  render(<Season offline/>)
  expect(screen.queryByLabelText('Your price')).toBeNull()
  click(/Skip to noon/)
  expect(screen.queryByLabelText('Your price')).toBeNull()
  click(/^Increase Extra cups$/)
  click(/^Make 1 for/)
  expect(unpack(localStorage.getItem(storageKey)!).session!.run.history[0].results[0].plan.noon).toEqual({ kind:'more', flavor:'classic', cups:1 })
  click(/See receipt/)
  expect(screen.getByText(/^You made 1 more/)).toBeTruthy()
})

it('waits while you are in another tab, then carries on by itself', () => {
  const { container } = render(<Season offline/>)
  fireEvent.change(screen.getByLabelText('Market number'),{target:{value:'2'}})
  click(/Start run/)
  click(/^Pass$/)
  click(/Open stand/)
  const app = window as Window & { advanceTime?:(ms:number) => void }
  act(() => app.advanceTime!(12_000))
  const time = container.querySelector('.clock')!.textContent
  expect(time).not.toBe('8:00 AM')
  const hidden = vi.spyOn(document,'hidden','get').mockReturnValue(true)
  try {
    fireEvent(document,new Event('visibilitychange'))
    act(() => app.advanceTime!(12_000))
    expect(container.querySelector('.clock')!.textContent).toBe(time)
  } finally { hidden.mockRestore() }
  // A page that was closed while hidden comes back to the same moment.
  const saved = localStorage.getItem(storageKey)!
  fireEvent(document,new Event('visibilitychange'))
  act(() => app.advanceTime!(12_000))
  expect(container.querySelector('.clock')!.textContent).not.toBe(time)
  cleanup()
  localStorage.setItem(storageKey, saved)
  render(<Season offline/>)
  expect(document.querySelector('.clock')!.textContent).toBe(time)
})
