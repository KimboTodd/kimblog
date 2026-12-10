/**
 * Pure DropChain rules engine: no Phaser, no React, no timers.
 *
 * Every action takes a state and returns a new state plus an ordered list of
 * events for a view to animate. Inputs are never mutated. All randomness comes
 * from a seeded PRNG whose position is stored in `state.rngState`. Covers
 * chains, gravity, row pushes, scoring and levels; the rules are pinned in
 * `engine.unit.spec.ts`.
 */

import { checkCollision } from './checkCollision'
import { createGrid, GRID_HEIGHT, GRID_WIDTH, newMergedRow } from './grid'
import { EMPTY, randomLink, UNBREAKABLE } from './links'
import {
  blast,
  isPowerLevel,
  isSpinPower,
  powerFor,
  scramble,
  strike,
} from './powers'
import { createRng } from './rng'
import type {
  ActiveLink,
  CellValue,
  Chain,
  EngineEvent,
  EngineResult,
  EngineState,
  Power,
  Preset,
  Rng,
} from './types'
import { type Cell, CellState, type Grid, type Position } from './types'

/** Links put in play between row pushes. */
export const LINKS_PER_ROW_PUSH = 7
/** Links put in play per level. */
export const LINKS_PER_LEVEL = 7

const SPAWN_X = Math.floor(GRID_WIDTH / 2)

export const fibonacci = (n: number): number => {
  let [a, b] = [0, 1]
  for (let i = 0; i < n; i++) [a, b] = [b, a + b]
  return a
}

/** Points for one scoring step, given the cascade's cumulative linksBroken. */
export const pointsFor = (linksBroken: number): number =>
  fibonacci(linksBroken) * 10

const copyGrid = (grid: Grid): Grid =>
  grid.map(row => row.map(([n, s]): Cell => [n, s]))

const emptyCell = (): Cell => [EMPTY, CellState.Clear]

/** The next link: from the queue while it lasts (consuming it), else the RNG. */
const spawn = (rng: Rng, queue?: number[]): ActiveLink => ({
  x: SPAWN_X,
  y: 0,
  value: queue?.shift() ?? randomLink(rng),
})

/**
 * A new game. `preset` starts from a given board and fixed upcoming links
 * (used by the tutorial); the rules are the same either way.
 */
export const createState = (seed: number, preset: Preset = {}): EngineState => {
  const rng = createRng(seed)
  const queue = preset.queue && [...preset.queue]
  const active = spawn(rng, queue)
  const grid = preset.grid
    ? copyGrid(preset.grid)
    : createGrid().map(row => row.map(emptyCell))
  return {
    grid,
    active,
    score: 0,
    level: preset.level ?? 1,
    linksDropped: (preset.linksDropped ?? 0) + 1,
    gameOver: false,
    rngState: rng.state,
    ...(queue ? { queue } : {}),
    ...(preset.pendingPower
      ? { pendingPower: preset.pendingPower, lastPower: preset.pendingPower }
      : {}),
  }
}

const asPlayer = (active: ActiveLink) => ({
  pos: { x: active.x, y: active.y },
  content: active.value,
  collided: false,
})

export const move = (state: EngineState, dx: number): EngineResult => {
  const { active } = state
  if (state.gameOver || !active || dx === 0) return { state, events: [] }
  const step = Math.sign(dx)
  if (checkCollision(asPlayer(active), state.grid, { x: step, y: 0 })) {
    return { state, events: [] }
  }
  const to = active.x + step
  return {
    state: { ...state, active: { ...active, x: to } },
    events: [{ type: 'moved', from: active.x, to }],
  }
}

/**
 * Find chains (contiguous non-empty runs in a row or column) and return, per
 * run, every cell whose value equals the run's length. Rows come first (top
 * to bottom), then columns (left to right). A cell that scores in both its
 * row and its column appears in both, as in the original game.
 */
const findScoringChains = (grid: Grid): Chain[] => {
  const chains: Chain[] = []
  const scan = (
    axis: Chain['axis'],
    length: number,
    at: (i: number) => Position,
  ) => {
    let start: number | null = null
    for (let i = 0; i <= length; i++) {
      const p = i < length ? at(i) : null
      const filled = p !== null && grid[p.y][p.x][0] !== EMPTY
      if (filled && start === null) start = i
      if (!filled && start !== null) {
        const chainLength = i - start
        const cells: CellValue[] = []
        for (let j = start; j < i; j++) {
          const c = at(j)
          const value = grid[c.y][c.x][0]
          if (value === chainLength) cells.push({ ...c, value })
        }
        if (cells.length > 0) chains.push({ axis, cells })
        start = null
      }
    }
  }
  for (let y = 0; y < GRID_HEIGHT; y++) scan('row', GRID_WIDTH, x => ({ x, y }))
  for (let x = 0; x < GRID_WIDTH; x++) {
    scan('column', GRID_HEIGHT, y => ({ x, y }))
  }
  return chains
}

/** One gravity pass (each gap pulls its column down one row). Mutates `grid`. */
const gravityPass = (grid: Grid): { from: Position; to: Position }[] => {
  const moves: { from: Position; to: Position }[] = []
  for (let x = 0; x < GRID_WIDTH; x++) {
    for (let y = GRID_HEIGHT - 1; y > 0; y--) {
      if (grid[y][x][0] === EMPTY && grid[y - 1][x][0] !== EMPTY) {
        grid[y][x] = grid[y - 1][x]
        grid[y - 1][x] = emptyCell()
        moves.push({ from: { x, y: y - 1 }, to: { x, y } })
      }
    }
  }
  return moves
}

type Working = {
  grid: Grid
  queue?: number[]
  score: number
  level: number
  linksDropped: number
  rng: Rng
  events: EngineEvent[]
  pendingPower?: Power
  lastPower?: Power
  powersChosen?: number
}

/** Gravity passes until nothing falls, each as a `gravity` event. Mutates `w`. */
const settle = (w: Working): void => {
  for (;;) {
    const moves = gravityPass(w.grid)
    if (moves.length === 0) return
    w.events.push({ type: 'gravity', moves })
  }
}

/** Score → remove → gravity until the board is stable. Mutates `w`. */
const resolveCascade = (w: Working): void => {
  let linksBroken = 0
  for (;;) {
    const chains = findScoringChains(w.grid)
    if (chains.length === 0) return
    const hits: Position[] = chains.flatMap(c => c.cells)

    const seen = new Set<string>()
    const cells: CellValue[] = []
    for (const { x, y } of hits) {
      const key = `${x},${y}`
      if (seen.has(key)) continue
      seen.add(key)
      cells.push({ x, y, value: w.grid[y][x][0] })
    }

    // Unlock orthogonal 8s (the row-0 staging row is never unlocked).
    const unlocked: CellValue[] = []
    for (const { x, y } of hits) {
      const neighbors: Position[] = [
        { x: x - 1, y },
        { x: x + 1, y },
        { x, y: y - 1 },
        { x, y: y + 1 },
      ]
      for (const n of neighbors) {
        if (n.x < 0 || n.x >= GRID_WIDTH || n.y < 1 || n.y >= GRID_HEIGHT) {
          continue
        }
        if (w.grid[n.y][n.x][0] === UNBREAKABLE) {
          const value = randomLink(w.rng)
          w.grid[n.y][n.x] = [value, CellState.Merged]
          unlocked.push({ ...n, value })
        }
      }
    }

    linksBroken += hits.length
    const points = pointsFor(linksBroken)
    w.score += points
    w.events.push({
      type: 'scored',
      cells,
      chains,
      unlocked,
      linksBroken,
      points,
    })

    if (w.linksDropped >= w.level * LINKS_PER_LEVEL) {
      w.level += 1
      w.events.push({ type: 'levelUp', level: w.level })
      if (isPowerLevel(w.level)) {
        w.powersChosen = (w.powersChosen ?? 0) + 1
        w.pendingPower = powerFor(w.powersChosen, w.rng, w.lastPower)
        w.lastPower = w.pendingPower
      }
    }

    for (const { x, y } of cells) w.grid[y][x] = emptyCell()
    settle(w)
  }
}

/** Columns (0-6) that hold at least one cell in rows 1-7. */
const filledColumns = (grid: Grid): number[] =>
  Array.from({ length: GRID_WIDTH }, (_, x) => x).filter(x =>
    grid.some((row, y) => y > 0 && row[x][0] !== EMPTY),
  )

/**
 * Rolls and fires a power on the board by itself: bolt and bomb pick a
 * non-empty column with the seeded RNG (nothing to hit: the roll fizzles).
 * The power scores nothing and seeds no chain count; the cascade it sets up
 * is a fresh one that scores normally. Mutates `w`.
 */
const firePower = (w: Working, power: Power): void => {
  w.events.push({
    type: 'powerRoll',
    power,
    spin: isSpinPower(w.powersChosen ?? 0),
  })
  if (power === 'die') {
    w.events.push({ type: 'scramble', cells: scramble(w.grid, w.rng) })
    resolveCascade(w)
    return
  }
  const columns = filledColumns(w.grid)
  if (columns.length === 0) return
  const x = columns[Math.floor(w.rng.next() * columns.length)]
  if (power === 'bomb') {
    // Centred on the top cell of the column.
    const y = w.grid.findIndex((row, i) => i > 0 && row[x][0] !== EMPTY)
    const { cleared, cracked } = blast(w.grid, { x, y }, w.rng)
    w.events.push({ type: 'blast', at: { x, y }, cleared, cracked })
  } else {
    w.events.push({ type: 'strike', x, cleared: strike(w.grid, x) })
  }
  settle(w)
  resolveCascade(w)
}

const omitOptional = ({
  queue: _queue,
  pendingPower: _pendingPower,
  lastPower: _lastPower,
  powersChosen: _powersChosen,
  ...rest
}: EngineState): EngineState => rest

const finish = (
  state: EngineState,
  w: Working,
  active: ActiveLink | null,
  gameOver: boolean,
): EngineResult => ({
  state: {
    // The optional fields are rebuilt from `w` below: spreading them from
    // `state` would keep a spent `pendingPower` forever.
    ...omitOptional(state),
    grid: w.grid,
    active,
    score: w.score,
    level: w.level,
    linksDropped: w.linksDropped,
    gameOver,
    rngState: w.rng.state,
    ...(w.queue ? { queue: w.queue } : {}),
    ...(w.pendingPower ? { pendingPower: w.pendingPower } : {}),
    ...(w.lastPower ? { lastPower: w.lastPower } : {}),
    ...(w.powersChosen ? { powersChosen: w.powersChosen } : {}),
  },
  events: w.events,
})

/**
 * Drop the active link to the bottom of its column, then resolve scoring,
 * spawn the next link and, every 7th link, push in a row of 8s.
 */
export const drop = (state: EngineState): EngineResult => {
  const { active } = state
  if (state.gameOver || !active) return { state, events: [] }

  const w: Working = {
    grid: copyGrid(state.grid),
    score: state.score,
    level: state.level,
    linksDropped: state.linksDropped,
    rng: createRng(state.rngState),
    events: [],
    ...(state.queue ? { queue: [...state.queue] } : {}),
    ...(state.pendingPower ? { pendingPower: state.pendingPower } : {}),
    ...(state.lastPower ? { lastPower: state.lastPower } : {}),
    ...(state.powersChosen ? { powersChosen: state.powersChosen } : {}),
  }

  // Fall one row at a time until the next row is the floor or a settled cell.
  let { y } = active
  const { x, value } = active
  while (!checkCollision(asPlayer({ ...active, y }), w.grid, { x: 0, y: 1 })) {
    y += 1
    w.events.push({ type: 'dropStep', x, y })
  }
  if (y < 1) {
    w.events.push({ type: 'gameOver', reason: 'blocked' })
    return finish(state, w, null, true)
  }

  w.grid[y][x] = [value, CellState.Merged]
  w.events.push({ type: 'landed', x, y, value })
  resolveCascade(w)

  const next = spawn(w.rng, w.queue)
  w.linksDropped += 1
  w.events.push({ type: 'spawned', ...next })

  if (w.linksDropped % LINKS_PER_ROW_PUSH === 0) {
    if (w.grid[1].some(([n]) => n !== EMPTY)) {
      w.events.push({ type: 'gameOver', reason: 'overflow' })
      return finish(state, w, null, true)
    }
    w.grid = [w.grid[0], ...w.grid.slice(2), newMergedRow()]
    w.events.push({ type: 'rowPushed' })
    resolveCascade(w)
  }

  // The meter filled: the roll comes after everything else has settled.
  if (w.pendingPower) {
    const power = w.pendingPower
    w.pendingPower = undefined
    firePower(w, power)
  }

  return finish(state, w, next, false)
}
