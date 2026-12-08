import { expect, test } from '@playwright/test'
import { GRID_HEIGHT, GRID_WIDTH } from './grid'
import { EMPTY, UNBREAKABLE } from './links'
import {
  BONUS_PIPS,
  blast,
  bonusMeter,
  choosePower,
  isPowerLevel,
  POWERS,
  scramble,
  strike,
} from './powers'
import { createRng } from './rng'
import { type Cell, CellState, type Grid } from './types'

/** Build a grid from 8 strings of 7 chars: '.' is empty, digits are cells. */
const gridOf = (rows: string[]): Grid =>
  rows.map(row =>
    [...row].map(
      (ch): Cell =>
        ch === '.' ? [EMPTY, CellState.Clear] : [Number(ch), CellState.Merged],
    ),
  )

const rowsOf = (grid: Grid): string[] =>
  grid.map(row => row.map(([n]) => (n === EMPTY ? '.' : String(n))).join(''))

const BLANK = Array.from({ length: GRID_HEIGHT }, () => '.'.repeat(GRID_WIDTH))
const board = (at: Record<number, string>): Grid =>
  gridOf(BLANK.map((row, y) => at[y] ?? row))

test.describe('dice meter', () => {
  test('a power level is every 5th level from 6', () => {
    const levels = []
    for (let n = 1; n <= 21; n++) if (isPowerLevel(n)) levels.push(n)
    expect(levels).toEqual([6, 11, 16, 21])
  })

  test('fills one pip per level gained', () => {
    expect(bonusMeter(1)).toEqual({ filled: 0, total: BONUS_PIPS, full: false })
    expect(bonusMeter(2).filled).toBe(1)
    expect(bonusMeter(5).filled).toBe(4)
  })

  test('is full only while the power piece is armed, then resets', () => {
    expect(bonusMeter(6, true)).toEqual({ filled: 5, total: 5, full: true })
    expect(bonusMeter(6)).toEqual({ filled: 0, total: 5, full: false })
    expect(bonusMeter(7).filled).toBe(1)
  })
})

test.describe('choosePower', () => {
  test('never repeats the last power', () => {
    const rng = createRng(3)
    let last = choosePower(rng)
    for (let i = 0; i < 300; i++) {
      const next = choosePower(rng, last)
      expect(next).not.toBe(last)
      last = next
    }
  })

  test('reaches all three powers', () => {
    const rng = createRng(11)
    const seen = new Set(Array.from({ length: 60 }, () => choosePower(rng)))
    expect([...seen].sort()).toEqual([...POWERS].sort())
  })

  test('the same seed gives the same sequence', () => {
    const run = (seed: number) => {
      const rng = createRng(seed)
      const out = [choosePower(rng)]
      for (let i = 0; i < 10; i++) out.push(choosePower(rng, out[i]))
      return out
    }
    expect(run(42)).toEqual(run(42))
  })
})

test.describe('blast', () => {
  test('clears the numbers in the 3x3 below the landing cell', () => {
    const grid = board({ 6: '..575..', 7: '.7.8.7.' })
    const { cleared, cracked } = blast(grid, { x: 3, y: 5 }, createRng(1))
    expect(cleared.map(c => c.value).sort()).toEqual([5, 5, 7])
    expect(cracked).toEqual([])
    expect(rowsOf(grid)[6]).toBe('.......')
    expect(rowsOf(grid)[7]).toBe('.7.8.7.')
  })

  test('leaves cells outside the 3x3 alone', () => {
    const grid = board({ 7: '5.5.5.5' })
    blast(grid, { x: 3, y: 6 }, createRng(1))
    expect(rowsOf(grid)[7]).toBe('5.....5')
  })

  test('cracks a shell into a 1-7 number, not an empty cell', () => {
    const grid = board({ 7: '.8.....' })
    const { cleared, cracked } = blast(grid, { x: 1, y: 6 }, createRng(5))
    expect(cleared).toEqual([])
    expect(cracked).toHaveLength(1)
    expect(cracked[0].value).toBeGreaterThanOrEqual(1)
    expect(cracked[0].value).toBeLessThanOrEqual(7)
    expect(grid[7][1][0]).toBe(cracked[0].value)
  })

  test('at the board edge stays inside the grid', () => {
    const grid = board({ 6: '5......', 7: '5.....5' })
    const { cleared } = blast(grid, { x: 0, y: 6 }, createRng(1))
    expect(cleared.map(c => `${c.x},${c.y}`).sort()).toEqual(['0,6', '0,7'])
    expect(grid[7][6][0]).toBe(5)
  })
})

test.describe('strike', () => {
  test('clears rows 1-7 of the column, shells too, and nothing else', () => {
    const grid = board({ 5: '.5.....', 6: '.8.....', 7: '65.....' })
    const cleared = strike(grid, 1)
    expect(cleared.map(c => c.value)).toEqual([5, 8, 5])
    expect(rowsOf(grid)[7]).toBe('6......')
    expect(rowsOf(grid).slice(0, 7).join('')).toBe('.'.repeat(49))
  })

  test('an empty column clears nothing', () => {
    expect(strike(board({}), 2)).toEqual([])
  })
})

test.describe('scramble', () => {
  const values = (grid: Grid) =>
    grid
      .flat()
      .map(([n]) => n)
      .filter(n => n !== EMPTY && n !== UNBREAKABLE)
      .sort()

  test('keeps the multiset of numbers', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const grid = board({ 5: '.12....', 6: '3456...', 7: '1234567' })
      const before = values(grid)
      scramble(grid, createRng(seed))
      expect(values(grid)).toEqual(before)
    }
  })

  test('leaves shells and empty cells where they are', () => {
    const grid = board({ 6: '1.8.2..', 7: '38.4.8.' })
    const shape = (g: Grid) =>
      g.map(row => row.map(([n]) => (n === UNBREAKABLE ? 8 : n ? 1 : 0)))
    const before = shape(grid)
    scramble(grid, createRng(9))
    expect(shape(grid)).toEqual(before)
  })

  test('lists each changed cell with where its number came from', () => {
    const grid = board({ 7: '1234567' })
    const original = rowsOf(grid)[7]
    const moved = scramble(grid, createRng(4))
    expect(moved.length).toBeGreaterThan(0)
    for (const { from, to, value } of moved) {
      expect(grid[to.y][to.x][0]).toBe(value)
      expect(original[from.x]).toBe(String(value))
    }
  })

  test('the same seed shuffles the same way', () => {
    const run = () => {
      const grid = board({ 6: '1234...', 7: '5671234' })
      scramble(grid, createRng(8))
      return rowsOf(grid)
    }
    expect(run()).toEqual(run())
  })
})
