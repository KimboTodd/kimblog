/**
 * Pure view model for BoardView: what the board shows between engine events.
 *
 * The engine returns only the final state plus an ordered event list. The
 * scene replays those events one at a time on this model so each step can be
 * drawn. After a full replay the model must equal the engine's final state;
 * `sameBoard` checks that. No Phaser imports: this file is unit-testable.
 */

import { pointsFor } from '../../../lib/dropchain/engine'
import { GRID_HEIGHT, GRID_WIDTH } from '../../../lib/dropchain/grid'
import { EMPTY, UNBREAKABLE } from '../../../lib/dropchain/links'
import type {
  ActiveLink,
  BoardModel,
  CellValue,
  Chain,
  EngineEvent,
  EngineState,
  Fall,
  Position,
  ScoredEvent,
} from '../../../lib/dropchain/types'

export const modelFromState = (state: EngineState): BoardModel => ({
  grid: state.grid.map(row => row.map(([value]) => value)),
  active: state.active ? { ...state.active } : null,
})

export const emptyModel = (): BoardModel => ({
  grid: Array.from({ length: GRID_HEIGHT }, () =>
    Array.from({ length: GRID_WIDTH }, () => EMPTY),
  ),
  active: null,
})

const copyModel = (m: BoardModel): BoardModel => ({
  grid: m.grid.map(row => [...row]),
  active: m.active ? { ...m.active } : null,
})

/** The model after one engine event. Never mutates `model`. */
export const applyEvent = (model: BoardModel, e: EngineEvent): BoardModel => {
  const m = copyModel(model)
  switch (e.type) {
    case 'moved':
      if (m.active) m.active.x = e.to
      break
    case 'dropStep':
      if (m.active) m.active = { ...m.active, x: e.x, y: e.y }
      break
    case 'landed':
      if (!e.power) m.grid[e.y][e.x] = e.value
      m.active = null
      break
    case 'blast':
      for (const c of e.cleared) m.grid[c.y][c.x] = EMPTY
      for (const c of e.cracked) m.grid[c.y][c.x] = c.value
      break
    case 'strike':
      for (const c of e.cleared) m.grid[c.y][c.x] = EMPTY
      break
    case 'scramble':
      for (const { to, value } of e.cells) m.grid[to.y][to.x] = value
      break
    case 'scored':
      for (const u of e.unlocked) m.grid[u.y][u.x] = u.value
      for (const c of e.cells) m.grid[c.y][c.x] = EMPTY
      break
    case 'gravity':
      // Same order as the engine's gravity pass, so applying sequentially
      // reproduces it.
      for (const { from, to } of e.moves) {
        m.grid[to.y][to.x] = m.grid[from.y][from.x]
        m.grid[from.y][from.x] = EMPTY
      }
      break
    case 'spawned':
      m.active = { x: e.x, y: e.y, value: e.value }
      if (e.power) m.active.power = e.power
      break
    case 'rowPushed':
      m.grid = [
        m.grid[0],
        ...m.grid.slice(2),
        Array.from({ length: GRID_WIDTH }, () => UNBREAKABLE),
      ]
      break
    case 'gameOver':
      m.active = null
      break
    case 'levelUp':
    case 'powerReady':
      break
  }
  return m
}

export const sameBoard = (a: BoardModel, b: BoardModel): boolean =>
  JSON.stringify(a) === JSON.stringify(b)

/**
 * The order the scene shows a drop's events in: `spawned` first, so the next
 * link waits in the staging row (and can be moved) while the dropped link
 * falls and the cascade plays. The staging row never holds settled cells, so
 * this hides nothing from the player.
 */
export const viewOrder = (events: EngineEvent[]): EngineEvent[] => [
  ...events.filter(e => e.type === 'spawned'),
  ...events.filter(e => e.type !== 'spawned'),
]

/**
 * `applyEvent` for `viewOrder`: `active` is only ever the staging link, so
 * `dropStep` is drawn by the view alone and `landed` only fills the grid.
 */
export const applyViewEvent = (
  model: BoardModel,
  e: EngineEvent,
): BoardModel => {
  if (e.type === 'dropStep') return model
  if (e.type === 'landed') {
    const m = copyModel(model)
    if (!e.power) m.grid[e.y][e.x] = e.value
    return m
  }
  return applyEvent(model, e)
}

/**
 * Collapses consecutive gravity passes (each moves cells one row) into one
 * fall per cell, so a cell dropping three rows animates as one motion.
 */
export const mergeFalls = (
  passes: { moves: { from: Position; to: Position }[] }[],
): Fall[] => {
  const key = ({ x, y }: Position) => `${x},${y}`
  const falls = new Map<string, Fall>()
  for (const { moves } of passes) {
    for (const { from, to } of moves) {
      const fall = falls.get(key(from)) ?? { from, to, rows: 0 }
      falls.delete(key(from))
      falls.set(key(to), { ...fall, to, rows: fall.rows + 1 })
    }
  }
  return [...falls.values()]
}

/** One beat of a cascade: a single scoring chain breaking. */
type Beat = {
  axis: Chain['axis']
  /** Every cell of the chain (for placing the "+points" pop). */
  chain: CellValue[]
  /** Cells this beat removes: the chain minus cells an earlier beat took. */
  cells: CellValue[]
  /** 8s this beat unlocks (next to one of its chain cells). */
  unlocked: CellValue[]
  /** This beat's share of the step's points; the shares sum to `points`. */
  points: number
}

const readingOrder = (a: Chain, b: Chain): number => {
  const top = (c: Chain) =>
    c.cells.reduce((m, p) => (p.y < m.y || (p.y === m.y && p.x < m.x) ? p : m))
  const [pa, pb] = [top(a), top(b)]
  if (pa.y !== pb.y) return pa.y - pb.y
  if (pa.x !== pb.x) return pa.x - pb.x
  return a.axis === b.axis ? 0 : a.axis === 'row' ? -1 : 1
}

/**
 * Splits one `scored` step into beats, one per chain, in reading order (by
 * each chain's top-left cell; a row before a column on a tie). Points are
 * split so the running total after beat k is the score the rules give for
 * the hits so far: beat 1 shows `pointsFor(before + n1)`, beat k shows
 * `pointsFor(before + n1..k) - pointsFor(before + n1..k-1)`. The shares sum
 * to the step's real `points`.
 */
export const beatsOf = (e: ScoredEvent): Beat[] => {
  const chains = [...e.chains].sort(readingOrder)
  let broken = e.linksBroken - chains.reduce((n, c) => n + c.cells.length, 0)
  let shown = 0
  const taken = new Set<string>()
  const unlockedLeft = [...e.unlocked]
  const key = ({ x, y }: Position) => `${x},${y}`
  const adjacent = (a: Position, b: Position) =>
    Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1
  return chains.map(chain => {
    broken += chain.cells.length
    const total = pointsFor(broken)
    const points = total - shown
    shown = total
    const cells = chain.cells.filter(c => !taken.has(key(c)))
    for (const c of cells) taken.add(key(c))
    const unlocked = unlockedLeft.filter(u =>
      chain.cells.some(c => adjacent(c, u)),
    )
    for (const u of unlocked) unlockedLeft.splice(unlockedLeft.indexOf(u), 1)
    return { axis: chain.axis, chain: chain.cells, cells, unlocked, points }
  })
}
