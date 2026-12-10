/**
 * Powers and the bonus meter: pure rules, no Phaser. Every 5 levels the meter
 * fills and, once the drop has settled, a power (bomb, bolt or die) is rolled
 * and fires on the board by itself. The grid
 * functions change the grid they are given (the engine's working copy) and
 * return what they did; randomness comes only from the seeded `Rng`.
 */

import { GRID_HEIGHT, GRID_WIDTH } from './grid'
import { EMPTY, randomLink, UNBREAKABLE } from './links'
import type {
  BonusMeter,
  Cell,
  CellValue,
  Grid,
  Position,
  Power,
  Rng,
} from './types'
import { CellState } from './types'

/** Pips on the die: one per level gained between powers. */
export const BONUS_PIPS = 5

export const POWERS: readonly Power[] = ['bomb', 'bolt', 'die']

/** Levels 6, 11, 16, ... bring a power. */
export const isPowerLevel = (level: number): boolean =>
  level > 1 && (level - 1) % BONUS_PIPS === 0

/**
 * The bonus meter at `level`. One pip fills per level gained; at a power level
 * it reads full only while the power is `armed` (due, not yet rolled) and is
 * empty once it has fired.
 */
export const bonusMeter = (level: number, armed = false): BonusMeter => {
  if (armed) return { filled: BONUS_PIPS, total: BONUS_PIPS, full: true }
  const filled = Math.max(0, level - 1) % BONUS_PIPS
  return { filled, total: BONUS_PIPS, full: false }
}

/** A power from the RNG, never the same as `last`. */
export const choosePower = (rng: Rng, last?: Power): Power => {
  const options = POWERS.filter(p => p !== last)
  return options[Math.floor(rng.next() * options.length)]
}

/** Powers 1-3 of a game are introduced one at a time; from the 4th on they spin. */
export const INTRO_POWERS: readonly Power[] = ['bolt', 'bomb', 'die']

/** Whether the `nth` (1-based) power of a game is rolled by the random spin. */
export const isSpinPower = (nth: number): boolean => nth > INTRO_POWERS.length

/**
 * The `nth` (1-based) power of a game: a fixed intro for 1-3, else the random
 * pick. Every call draws exactly one RNG value (an intro discards it), so the
 * seeded sequence after it is the same as when all powers were random.
 */
export const powerFor = (nth: number, rng: Rng, last?: Power): Power => {
  const random = choosePower(rng, last)
  return isSpinPower(nth) ? random : INTRO_POWERS[nth - 1]
}

const emptyCell = (): Cell => [EMPTY, CellState.Clear]

/**
 * Bomb centred on `at`: numbered cells (1-7) in the 3x3 around it are cleared and
 * shells (8s) crack into random numbers. The staging row is skipped.
 */
export const blast = (
  grid: Grid,
  at: Position,
  rng: Rng,
): { cleared: CellValue[]; cracked: CellValue[] } => {
  const cleared: CellValue[] = []
  const cracked: CellValue[] = []
  for (
    let y = Math.max(1, at.y - 1);
    y <= Math.min(GRID_HEIGHT - 1, at.y + 1);
    y++
  ) {
    for (
      let x = Math.max(0, at.x - 1);
      x <= Math.min(GRID_WIDTH - 1, at.x + 1);
      x++
    ) {
      const value = grid[y][x][0]
      if (value === EMPTY) continue
      if (value === UNBREAKABLE) {
        const next = randomLink(rng)
        grid[y][x] = [next, CellState.Merged]
        cracked.push({ x, y, value: next })
      } else {
        grid[y][x] = emptyCell()
        cleared.push({ x, y, value })
      }
    }
  }
  return { cleared, cracked }
}

/** Bolt in column `x`: every cell in rows 1-7 is cleared, shells too. */
export const strike = (grid: Grid, x: number): CellValue[] => {
  const cleared: CellValue[] = []
  for (let y = 1; y < GRID_HEIGHT; y++) {
    const value = grid[y][x][0]
    if (value === EMPTY) continue
    grid[y][x] = emptyCell()
    cleared.push({ x, y, value })
  }
  return cleared
}

/**
 * Die: the numbers (1-7) on the board are shuffled among the cells that hold
 * one (Fisher-Yates). Shells and empty cells stay. Returns the cells whose
 * number changed, each with where its new number came from.
 */
export const scramble = (
  grid: Grid,
  rng: Rng,
): { from: Position; to: Position; value: number }[] => {
  const spots: Position[] = []
  for (let y = 1; y < GRID_HEIGHT; y++) {
    for (let x = 0; x < GRID_WIDTH; x++) {
      const value = grid[y][x][0]
      if (value !== EMPTY && value !== UNBREAKABLE) spots.push({ x, y })
    }
  }
  const order = spots.map((_, i) => i)
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  const values = spots.map(({ x, y }) => grid[y][x][0])
  const moved: { from: Position; to: Position; value: number }[] = []
  spots.forEach((to, i) => {
    const source = order[i]
    const value = values[source]
    if (value === values[i]) return
    grid[to.y][to.x] = [value, CellState.Merged]
    moved.push({ from: spots[source], to, value })
  })
  return moved
}
