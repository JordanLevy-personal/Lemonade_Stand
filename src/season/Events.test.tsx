import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { pack, planMorning, storageKey, unpack } from '../game/season/book'
import { calendar } from '../game/season/calendar'
import { announced, events } from '../game/season/events'
import { marketFor } from '../game/season/market'
import { createSeason, fitPlan, playDay, starterPlan, today } from '../game/season/season'
import type { Season } from '../game/season/season'
import { promenade } from '../game/season/street'
import type { EventKind, Plan } from '../game/season/types'
import type { Weather } from '../game/types'
import Market from './Season'

vi.setConfig({ testTimeout: 20_000 })

afterEach(() => {
  cleanup()
  localStorage.clear()
})

const click = (name: RegExp) => fireEvent.click(screen.getByRole('button', {name}))
const saved = () => unpack(localStorage.getItem(storageKey)!).session!
const app = window as Window & { advanceTime?: (ms: number) => void; render_game_to_text?: () => string }
const advance = (seconds: number) => act(() => app.advanceTime!(seconds * 1000))
const clock = () => document.querySelector('.clock')!.textContent
const screenText = () => document.querySelector('.season')!.textContent + app.render_game_to_text!()

// A seven day market with this event on some day, played up to that morning.
function until(kind: EventKind, weather?: Weather) {
  for (let seed = 1;; seed++) {
    const day = calendar(seed).indexOf(kind) + 1
    if (day < 2 || day > 6 || (weather && marketFor(seed, day, 3).weather !== weather)) continue
    let run = createSeason({ seed, days:7, rivals:['bargain','premium'], variant:'classic', rules:6 })
    while (run.history.length < day - 1) run = playDay(run, { plan:fitPlan(run.stands[0], today(run), starterPlan(run)), pick:null })
    return run
  }
}
function visit(run: Season, order: Partial<Plan> = {}) {
  const session = planMorning(run)
  const plan = fitPlan(run.stands[0], today(run), { ...session.draft.plan, ...order })
  localStorage.setItem(storageKey, pack({ records:[], session:{ ...session, draft:{ plan } } }))
  return render(<Market offline/>)
}
// A save holds only decisions, so a big batch has to be cheap to make.
const thin = { recipe:{ lemons:0.1, sugar:0.1, ice:0 } }
function afternoon() {
  click(/^Open stand$/)
  click(/^Skip to noon$/)
  click(/^Carry on$/)
  return promenade(saved().open!)
}

it('reads out the news the evening before and all day, then says what it did', () => {
  const run = until('carnival', 'sunny')
  localStorage.setItem(storageKey, pack({ records:[], session:{ run, draft:planMorning(run).draft, receipt:true } }))
  const { container } = render(<Market offline/>)
  const evening = within(container.querySelector('.bulletin') as HTMLElement)
  expect(evening.getByText(/^Tomorrow/)).toHaveTextContent('Tomorrow · School carnival')
  expect(evening.getByText('Lots of kids are coming.')).toBeTruthy()
  click(/^Next day/)
  expect(within(container.querySelector('.news') as HTMLElement).getByText('School carnival')).toBeTruthy()
  expect(screen.getByText('Lots of kids are coming.')).toBeTruthy()
  expect(container.querySelector('.actual-weather')).toHaveTextContent(/^Sunny · usually 45$/)
  // You were told the crowd would be different, so nobody warns you off.
  cleanup()
  visit(run, thin)
  fireEvent.change(screen.getByLabelText('Cups to stock'), {target:{value:'50'}})
  expect(screen.queryByText(/More cups than visitors/)).toBeNull()
  afternoon()
  click(/^See receipt$/)
  const card = within(document.querySelector('.verdict.event') as HTMLElement)
  expect(card.getByText('School carnival')).toBeTruthy()
  expect(card.getByText('63 people came by, against 45 on an ordinary sunny day. They liked it sweeter, with less lemon, and had less to spend.')).toBeTruthy()
  expect(screen.getByText('An ordinary sunny day’s mix')).toBeTruthy()
  expect(screen.queryByText('Plain 2 / 2 / 2')).toBeNull()
})

it('warns about cups on an ordinary day, which has no name of its own', () => {
  const run = createSeason({ seed:4, days:7, rivals:['bargain'], variant:'classic', rules:6 })
  const { container } = visit(run, thin)
  const { visitors } = today(run)
  expect(container.querySelector('.news b')!.textContent).toMatch(/^(Sunny|Hot|Cloudy|Rainy) day$/)
  fireEvent.change(screen.getByLabelText('Cups to stock'), {target:{value:String(visitors + 5)}})
  expect(screen.getByText(/More cups than visitors/)).toBeTruthy()
  expect(container.querySelector('.outlook p')).toHaveTextContent(/^Usually \d+ visitors if/)
})

it('plays straight through the tour bus, with your price in reach the whole time', () => {
  const run = until('bus')
  visit(run, { cups:8, price:2 })
  click(/^Open stand$/)
  click(/^Skip to noon$/)
  expect(within(screen.getByRole('region', {name:'Noon call'})).getByText('A tour bus is due around two.')).toBeTruthy()
  click(/^Carry on$/)
  const { time, at } = promenade(saved().open!).turn!
  advance(time + 0.2 - saved().clock!)
  expect(document.querySelector('.callout')).toHaveTextContent('The tour bus is here!')
  expect(document.querySelector('.road')).toBeTruthy()
  const then = clock()
  click(/^Increase Your price$/)
  // Everybody off the bus reads the new sign.
  expect(saved().draft.plan.prices).toMatchObject([{ at, price:2.05 }])
  expect(document.querySelector('.chalk')).toHaveTextContent('You · $2.05')
  advance(8)
  expect(clock()).not.toBe(then)
  // Coming back later finds the sign the way you left it.
  cleanup()
  render(<Market offline/>)
  expect(screen.getByLabelText('Your price')).toHaveValue('2.05')
  click(/^See receipt$/)
  expect(document.querySelector('.verdict.event')).toHaveTextContent(/^Tour busIt brought 10 people with more to spend\./)
  expect(document.querySelector('.callout')).toBeNull()
})

it('says nothing about a shower until it pours', () => {
  const run = until('shower', 'hot')
  const { container } = visit(run, { cups:8, price:2 })
  const quiet = () => {
    expect(screenText()).not.toMatch(/shower|pouring/i)
    expect(container.querySelector('.rainfall')).toBeNull()
  }
  quiet()
  const { time } = afternoon().turn!
  quiet()
  advance(time - 0.05 - saved().clock!)
  quiet()
  expect(container.querySelector('.actual-weather')).toHaveTextContent(/^Hot$/)
  advance(1)
  expect(container.querySelector('.callout')).toHaveTextContent(events.shower.news)
  expect(container.querySelector('.actual-weather')).toHaveTextContent(/^Shower$/)
  expect(container.querySelector('.rainfall')).toBeTruthy()
  // Nobody asks you anything, and the day keeps moving.
  const then = clock()
  advance(8)
  expect(clock()).not.toBe(then)
  click(/^See receipt$/)
  expect(document.querySelector('.verdict.event')).toHaveTextContent(/^Sudden showerIt sent \d+ people home/)
  expect(document.querySelector('.rainfall')).toBeTruthy()
})

it('goes straight to the receipt when you ask, and plays a surprise even while you are closed', () => {
  const run = until('shower', 'hot')
  visit(run, { cups:8, price:2 })
  afternoon()
  click(/^See receipt$/)
  expect(document.querySelector('.verdict.event')).toBeTruthy()
  cleanup()
  visit(run, { cups:0 })
  click(/^Stay closed$|^Open stand$/)
  // The street still runs, and still keeps the secret.
  expect(screenText()).not.toMatch(/shower|pouring/i)
  const { turn } = promenade(saved().run.history.at(-1)!)
  advance(turn!.time + 0.5)
  expect(document.querySelector('.callout')).toHaveTextContent(events.shower.news)
  click(/^See receipt$/)
  expect(document.querySelector('.verdict.event')).toBeTruthy()
})

it('names the days of the final report', () => {
  let run = until('fair')
  while (run.history.length < 7) run = playDay(run, { plan:fitPlan(run.stands[0], today(run), starterPlan(run)), pick:null })
  localStorage.setItem(storageKey, pack({ records:[], session:{ run, draft:{ plan:run.history[6].results[0].plan }, receipt:true } }))
  const { container } = render(<Market offline/>)
  for (let i = 7; i > 0; i--) {
    const { event, weather } = run.history[i - 1].market
    const sky = { sunny:'Sunny', hot:'Hot', cloudy:'Cloudy', raining:'Rainy' }[weather]
    expect(container.querySelector('.run-report [aria-live]')).toHaveTextContent(new RegExp('^Day ' + i + ' · ' + (event ? events[event].name + ' · ' : '') + sky + '$'))
    if (i > 1) click(/^Previous report day$/)
  }
  expect(announced('fair')).toBe(true)
})
