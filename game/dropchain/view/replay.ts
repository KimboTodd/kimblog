/**
 * Pure view model for BoardView: what the board shows between engine events.
 *
 * The engine returns only the final state plus an ordered event list. The
 * scene replays those events one at a time on this model so each step can be
 * drawn. After a full replay the model must equal the engine's final state;
 * `sameBoard` checks that. No Phaser imports: this file is unit-testable.
 */
import type {
  ActiveLink,
  EngineEvent,
  EngineState,
} from '../../../lib/dropchain/engine'
import { GRID_HEIGHT, GRID_WIDTH } from '../../../lib/dropchain/grid'
import { EMPTY, UNBREAKABLE } from '../../../lib/dropchain/links'

export type BoardModel = {
  /** Settled cell values, `grid[y][x]`; EMPTY (0) is an empty cell. */
  grid: number[][]
  /** The falling or waiting link, drawn on top of the grid. */
  active: ActiveLink | null
}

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
      m.grid[e.y][e.x] = e.value
      m.active = null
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
      break
  }
  return m
}

export const sameBoard = (a: BoardModel, b: BoardModel): boolean =>
  JSON.stringify(a) === JSON.stringify(b)
