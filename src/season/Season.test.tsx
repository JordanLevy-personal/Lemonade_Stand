import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { storageKey, unpack } from '../game/season/book'
import Season from './Season'

afterEach(() => {
  cleanup()
  localStorage.clear()
})

function click(name: RegExp) {
  fireEvent.click(screen.getByRole('button', {name}))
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
  expect(screen.getByText(/Open for business/)).toBeTruthy()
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
    click(/Open stand/)
    click(/See receipt/)
    if (d < 7) click(/Next day/)
  }
  expect(screen.getByText(/Run complete/)).toBeTruthy()
  click(/Compare runs/)
  click(/Free picks/)
  expect(within(container.querySelector('.scores')!).getByText('No upgrades')).toBeTruthy()
  click(/Replay market/)
  expect(screen.getByText(/Pick an upgrade/)).toBeTruthy()
  const saved = unpack(localStorage.getItem(storageKey)!)
  expect(saved.records[0].config.rivals).toEqual([])
  expect(saved.records[0].config.seed).toEqual(saved.session!.run.config.seed)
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
  click(/^Open stand$/)
  click(/See receipt/)
  expect(screen.getByText(/Tasting kit · Try/)).toBeTruthy()
  expect(screen.getByText(/Crowd average/)).toBeTruthy()
  expect(screen.getByText(/Equipment & scouting/)).toBeTruthy()
  expect(screen.getByText('Profit', {selector:'div'})).toBeTruthy()
})
