/**
 * DropChain engine rules (no browser page; runs in the Playwright runner).
 *
 * These specs pin the rules of the original React game (useBoard.ts helpers,
 * useScore.ts scoring, dropchain.tsx drop step). Intentional behavior changes
 * vs. the React game (decision D6 and effect-ordering artifacts) are marked
 * "BEHAVIOR CHANGE" below:
 *
 * 1. Drop count: every spawned link is counted. The React game counted links
 *    in an effect keyed on `player.content`, so two consecutive links with the
 *    same value were counted once, which also delayed row pushes and levels.
 * 2. Level starts at 1. The React game started at 0 on page load and reset
 *    to 1 on Start.
 * 3. Level-up adds the step's points once. In the React game the score effect
 *    re-ran when `level` changed, adding the same points a second time.
 * 4. After a row push the active link is kept. In the React game the push
 *    cascade ended with `resetPlayer()`, replacing the waiting link (and
 *    usually counting an extra link).
 *
 * Unchanged on purpose: cascade scoring adds fib(linksBroken) * 10 per
 * scoring step, where linksBroken accumulates over the whole cascade and a
 * cell that scores in both its row and its column counts twice.
 */

import { expect, test } from '@playwright/test'
import { createState, drop, move, pointsFor } from './engine'
import { GRID_HEIGHT, GRID_WIDTH } from './grid'
import { EMPTY, UNBREAKABLE } from './links'
import type { EngineEvent, EngineState, Power } from './types'
import { type Cell, CellState, type Grid } from './types'

/** Build a grid from 8 strings of 7 chars: '.' is empty, digits are links. */
const parseGrid = (rows: string[]): Grid => {
  expect(rows).toHaveLength(GRID_HEIGHT)
  return rows.map(row => {
    expect(row).toHaveLength(GRID_WIDTH)
    return [...row].map(
      (ch): Cell =>
        ch === '.' ? [EMPTY, CellState.Clear] : [Number(ch), CellState.Merged],
    )
  })
}

const gridToStrings = (grid: Grid): string[] =>
  grid.map(row => row.map(([n]) => (n === EMPTY ? '.' : String(n))).join(''))

/** A state with a custom board and active link (in the staging row). */
const withBoard = (
  rows: string[],
  value: number,
  x: number,
  overrides: Partial<EngineState> = {},
): EngineState => ({
  ...createState(1),
  grid: parseGrid(rows),
  active: { x, y: 0, value },
  ...overrides,
})

const ofType = <T extends EngineEvent['type']>(
  events: EngineEvent[],
  type: T,
): Extract<EngineEvent, { type: T }>[] =>
  events.filter((e): e is Extract<EngineEvent, { type: T }> => e.type === type)

const deepFreeze = <T>(obj: T): T => {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj)
    for (const value of Object.values(obj)) deepFreeze(value)
  }
  return obj
}

const EMPTY_ROWS = [
  '.......',
  '.......',
  '.......',
  '.......',
  '.......',
  '.......',
  '.......',
  '.......',
]

test.describe('createState', () => {
  test('starts a game: empty 7x8 grid, link in staging row center', () => {
    const state = createState(7)
    expect(state.grid).toHaveLength(8)
    expect(state.grid[0]).toHaveLength(7)
    expect(gridToStrings(state.grid)).toEqual(EMPTY_ROWS)
    expect(state.active?.x).toBe(3)
    expect(state.active?.y).toBe(0)
    expect(state.active?.value).toBeGreaterThanOrEqual(1)
    expect(state.active?.value).toBeLessThanOrEqual(7)
    expect(state.score).toBe(0)
    // BEHAVIOR CHANGE 2: level starts at 1
    expect(state.level).toBe(1)
    // linksDropped counts links put in play, including the active one
    // (the React HUD's "LINK: n")
    expect(state.linksDropped).toBe(1)
    expect(state.gameOver).toBe(false)
  })
})

test.describe('move', () => {
  test('moves within the staging row and stops at the walls', () => {
    let state = withBoard(EMPTY_ROWS, 4, 1)
    let result = move(state, -1)
    expect(result.events).toEqual([{ type: 'moved', from: 1, to: 0 }])
    state = result.state
    expect(state.active?.x).toBe(0)

    result = move(state, -1)
    expect(result.events).toEqual([])
    expect(result.state.active?.x).toBe(0)

    state = withBoard(EMPTY_ROWS, 4, 6)
    result = move(state, 1)
    expect(result.events).toEqual([])
    expect(result.state.active?.x).toBe(6)
  })
})

test.describe('drop', () => {
  test('falls one row per dropStep until it lands on the floor', () => {
    const { state, events } = drop(withBoard(EMPTY_ROWS, 5, 2))
    const steps = ofType(events, 'dropStep')
    expect(steps.map(s => s.y)).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(ofType(events, 'landed')).toEqual([
      { type: 'landed', x: 2, y: 7, value: 5 },
    ])
    expect(gridToStrings(state.grid)[7]).toBe('..5....')
    expect(ofType(events, 'scored')).toEqual([])
  })

  test('lands on top of a settled link', () => {
    const rows = [...EMPTY_ROWS]
    rows[7] = '..6....'
    const { events } = drop(withBoard(rows, 5, 2))
    expect(ofType(events, 'landed')).toEqual([
      { type: 'landed', x: 2, y: 6, value: 5 },
    ])
  })

  test('a lone 1 scores in both its row and column (counts twice)', () => {
    const { state, events } = drop(withBoard(EMPTY_ROWS, 1, 0))
    const scored = ofType(events, 'scored')
    expect(scored).toHaveLength(1)
    expect(scored[0].cells).toEqual([{ x: 0, y: 7, value: 1 }])
    expect(scored[0].linksBroken).toBe(2)
    expect(scored[0].points).toBe(10)
    expect(state.score).toBe(10)
    expect(gridToStrings(state.grid)).toEqual(EMPTY_ROWS)
  })

  test('chain of 2: both 2s score', () => {
    const rows = [...EMPTY_ROWS]
    rows[7] = '..2....'
    const { state, events } = drop(withBoard(rows, 2, 3))
    const scored = ofType(events, 'scored')
    expect(scored).toHaveLength(1)
    expect(scored[0].cells).toEqual([
      { x: 2, y: 7, value: 2 },
      { x: 3, y: 7, value: 2 },
    ])
    expect(scored[0].linksBroken).toBe(2)
    expect(scored[0].points).toBe(10)
    expect(state.score).toBe(10)
    expect(gridToStrings(state.grid)).toEqual(EMPTY_ROWS)
  })

  test('scored lists each chain separately (two at once)', () => {
    const rows = [...EMPTY_ROWS]
    rows[7] = '22.2...'
    const { state, events } = drop(withBoard(rows, 2, 3))
    const scored = ofType(events, 'scored')
    expect(scored).toHaveLength(1)
    expect(scored[0].chains).toEqual([
      {
        axis: 'row',
        cells: [
          { x: 0, y: 7, value: 2 },
          { x: 1, y: 7, value: 2 },
        ],
      },
      {
        axis: 'column',
        cells: [
          { x: 3, y: 6, value: 2 },
          { x: 3, y: 7, value: 2 },
        ],
      },
    ])
    expect(scored[0].linksBroken).toBe(4)
    expect(scored[0].points).toBe(pointsFor(4))
    expect(state.score).toBe(30)
    expect(gridToStrings(state.grid)).toEqual(EMPTY_ROWS)
  })

  test('chain of 3: only the 3 in the middle scores', () => {
    const rows = [...EMPTY_ROWS]
    rows[7] = '..5.6..'
    const { state, events } = drop(withBoard(rows, 3, 3))
    const scored = ofType(events, 'scored')
    expect(scored).toHaveLength(1)
    expect(scored[0].cells).toEqual([{ x: 3, y: 7, value: 3 }])
    expect(scored[0].points).toBe(10)
    expect(state.score).toBe(10)
    expect(gridToStrings(state.grid)[7]).toBe('..5.6..')
  })

  test('an 8 next to a scored link unlocks into a random 1-7 link', () => {
    const rows = [...EMPTY_ROWS]
    rows[7] = '8888888'
    const start = withBoard(rows, 2, 3)
    const { events } = drop(start)
    const [first] = ofType(events, 'scored')
    // column chain [2, 8] has length 2, so the 2 scores
    expect(first.cells).toEqual([{ x: 3, y: 6, value: 2 }])
    expect(first.unlocked).toHaveLength(1)
    const [unlocked] = first.unlocked
    expect(unlocked.x).toBe(3)
    expect(unlocked.y).toBe(7)
    expect(unlocked.value).toBeGreaterThanOrEqual(1)
    expect(unlocked.value).toBeLessThanOrEqual(7)
    expect(unlocked.value).not.toBe(UNBREAKABLE)
    // seeded: the same state unlocks the same value
    expect(drop(start).events).toEqual(events)
  })

  test('gravity cascade: falling links re-score, linksBroken accumulates', () => {
    const rows = [
      '.......',
      '.......',
      '.......',
      '.......',
      '.5.....',
      '.6.....',
      '.3.....',
      '73.....',
    ]
    const { state, events } = drop(withBoard(rows, 6, 2))
    const types = events
      .map(e => e.type)
      .filter(t => t !== 'dropStep' && t !== 'spawned')
    expect(types).toEqual(['landed', 'scored', 'gravity', 'scored', 'gravity'])

    const [step1, step2] = ofType(events, 'scored')
    // row [7,3,6]: the 3 scores
    expect(step1.cells).toEqual([{ x: 1, y: 7, value: 3 }])
    expect(step1.linksBroken).toBe(1)
    expect(step1.points).toBe(10)
    // after falling, the 3 scores in its row AND its column (counted twice)
    expect(step2.cells).toEqual([{ x: 1, y: 7, value: 3 }])
    expect(step2.linksBroken).toBe(3)
    expect(step2.points).toBe(20)

    const [fall1] = ofType(events, 'gravity')
    expect(fall1.moves).toEqual([
      { from: { x: 1, y: 6 }, to: { x: 1, y: 7 } },
      { from: { x: 1, y: 5 }, to: { x: 1, y: 6 } },
      { from: { x: 1, y: 4 }, to: { x: 1, y: 5 } },
    ])

    expect(state.score).toBe(30)
    expect(gridToStrings(state.grid)).toEqual([
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      '.5.....',
      '766....',
    ])
  })

  test('move and drop never mutate their input', () => {
    const rows = [...EMPTY_ROWS]
    rows[7] = '8888888'
    const state = deepFreeze(withBoard(rows, 2, 3, { linksDropped: 6 }))
    const before = structuredClone(state)
    move(state, 1)
    drop(state)
    expect(state).toEqual(before)
  })
})

test.describe('spawning and row push', () => {
  test('BEHAVIOR CHANGE 1: every drop counts, then a new link spawns', () => {
    let state = createState(99)
    const counts = [state.linksDropped]
    for (let i = 0; i < 5; i++) {
      // spread drops over columns 0..4 so the board cannot overflow
      while (state.active && state.active.x !== i) {
        state = move(state, state.active.x < i ? 1 : -1).state
      }
      const { state: next, events } = drop(state)
      const [spawned] = ofType(events, 'spawned')
      expect(spawned.x).toBe(3)
      expect(spawned.y).toBe(0)
      expect(next.active).toEqual({
        x: 3,
        y: 0,
        value: spawned.value,
      })
      state = next
      counts.push(state.linksDropped)
    }
    expect(counts).toEqual([1, 2, 3, 4, 5, 6])
  })

  test('a row of 8s is pushed in when the 7th link spawns', () => {
    const before = withBoard(EMPTY_ROWS, 5, 0, { linksDropped: 6 })
    const { state, events } = drop(before)
    expect(state.linksDropped).toBe(7)
    expect(ofType(events, 'rowPushed')).toHaveLength(1)
    // spawn happens before the push
    const types = events.map(e => e.type)
    expect(types.indexOf('spawned')).toBeLessThan(types.indexOf('rowPushed'))
    expect(gridToStrings(state.grid)).toEqual([
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      '5......',
      '8888888',
    ])

    // no push on the 8th, push again on the 14th
    expect(
      ofType(
        drop(withBoard(EMPTY_ROWS, 5, 0, { linksDropped: 7 })).events,
        'rowPushed',
      ),
    ).toHaveLength(0)
    expect(
      ofType(
        drop(withBoard(EMPTY_ROWS, 5, 0, { linksDropped: 13 })).events,
        'rowPushed',
      ),
    ).toHaveLength(1)
  })

  test('a push can trigger scoring; BEHAVIOR CHANGE 4: active link is kept', () => {
    const rows = [...EMPTY_ROWS]
    rows[7] = '2......'
    // drop a 5 in column 6; then the push lifts the 2 onto an 8: [2, 8]
    const { state, events } = drop(withBoard(rows, 5, 6, { linksDropped: 6 }))
    const [spawned] = ofType(events, 'spawned')
    const pushIndex = events.findIndex(e => e.type === 'rowPushed')
    const scoredAfterPush = events
      .slice(pushIndex)
      .filter(e => e.type === 'scored')
    expect(scoredAfterPush.length).toBeGreaterThanOrEqual(1)
    expect(scoredAfterPush[0]).toMatchObject({
      cells: [{ x: 0, y: 6, value: 2 }],
      linksBroken: 1,
      points: 10,
    })
    expect(state.active).toEqual({ x: 3, y: 0, value: spawned.value })
    expect(state.linksDropped).toBe(7)
    expect(ofType(events, 'spawned')).toHaveLength(1)
  })
})

test.describe('level', () => {
  test('levels up on a scoring step once linksDropped >= level * 7', () => {
    const rows = [...EMPTY_ROWS]
    rows[7] = '..2....'
    const { state, events } = drop(
      withBoard(rows, 2, 3, { linksDropped: 8, level: 1 }),
    )
    expect(ofType(events, 'levelUp')).toEqual([{ type: 'levelUp', level: 2 }])
    expect(state.level).toBe(2)
    // BEHAVIOR CHANGE 3: points added once
    expect(state.score).toBe(10)
  })

  test('no level-up without scoring, or below the threshold', () => {
    expect(
      ofType(
        drop(withBoard(EMPTY_ROWS, 5, 0, { linksDropped: 8 })).events,
        'levelUp',
      ),
    ).toEqual([])
    const rows = [...EMPTY_ROWS]
    rows[7] = '..2....'
    expect(
      ofType(
        drop(withBoard(rows, 2, 3, { linksDropped: 6 })).events,
        'levelUp',
      ),
    ).toEqual([])
  })
})

test.describe('game over', () => {
  test('blocked: the drop cannot leave the staging row', () => {
    const rows = [
      '.......',
      '...5...',
      '...6...',
      '...5...',
      '...6...',
      '...5...',
      '...6...',
      '...5...',
    ]
    const { state, events } = drop(withBoard(rows, 4, 3))
    expect(events).toEqual([{ type: 'gameOver', reason: 'blocked' }])
    expect(state.gameOver).toBe(true)
    expect(state.active).toBeNull()
    expect(gridToStrings(state.grid)).toEqual(rows)

    // a finished game ignores input
    expect(move(state, -1)).toEqual({ state, events: [] })
    expect(drop(state)).toEqual({ state, events: [] })
  })

  test('overflow: a row push while row 1 is occupied', () => {
    const rows = [
      '.......',
      '2......',
      '3......',
      '4......',
      '5......',
      '6......',
      '2......',
      '3......',
    ]
    const { state, events } = drop(withBoard(rows, 5, 6, { linksDropped: 6 }))
    expect(ofType(events, 'scored')).toEqual([])
    expect(ofType(events, 'rowPushed')).toEqual([])
    expect(events.at(-1)).toEqual({ type: 'gameOver', reason: 'overflow' })
    expect(state.gameOver).toBe(true)
    expect(state.active).toBeNull()
  })
})

test.describe('scoring', () => {
  test('points are fib(linksBroken) * 10', () => {
    expect([1, 2, 3, 4, 5, 6, 7].map(pointsFor)).toEqual([
      10, 10, 20, 30, 50, 80, 130,
    ])
  })
})

test.describe('determinism', () => {
  test('same seed and inputs give identical states and events', () => {
    const play = () => {
      let state = createState(2024)
      const log: EngineEvent[] = []
      const inputs: Array<-1 | 1 | 'drop'> = [
        -1,
        'drop',
        1,
        1,
        'drop',
        'drop',
        -1,
        -1,
        -1,
        'drop',
        1,
        'drop',
        'drop',
        'drop',
      ]
      for (const input of inputs) {
        const r = input === 'drop' ? drop(state) : move(state, input)
        state = r.state
        log.push(...r.events)
      }
      return { state, log }
    }
    expect(play()).toEqual(play())
  })
})

/** A state with a custom board and a power piece staged in column `x`. */
const withPower = (
  rows: string[],
  power: Power,
  x: number,
  overrides: Partial<EngineState> = {},
): EngineState => ({
  ...createState(1),
  grid: parseGrid(rows),
  active: { x, y: 0, value: EMPTY, power },
  ...overrides,
})

const rowsWith = (at: Record<number, string>): string[] =>
  EMPTY_ROWS.map((row, y) => at[y] ?? row)

test.describe('power pieces', () => {
  test('a bomb clears numbers around its landing cell and is gone', () => {
    const rows = rowsWith({ 6: '..575..', 7: '.7.8.7.' })
    const { state, events } = drop(withPower(rows, 'bomb', 3, { level: 1 }))
    expect(ofType(events, 'landed')[0]).toMatchObject({
      x: 3,
      y: 5,
      power: 'bomb',
    })
    const [blast] = ofType(events, 'blast')
    expect(blast.at).toEqual({ x: 3, y: 5 })
    expect(blast.cleared.map(c => c.value).sort()).toEqual([5, 5, 7])
    expect(blast.points).toBe(pointsFor(3))
    expect(state.score).toBeGreaterThanOrEqual(pointsFor(3))
    expect(state.grid[5][3][0]).toBe(EMPTY)
  })

  test('a bomb cracks shells into numbers and counts them as cracked, not cleared', () => {
    const rows = rowsWith({ 7: '.8.....' })
    const { events } = drop(withPower(rows, 'bomb', 1))
    const [blast] = ofType(events, 'blast')
    expect(blast.cleared).toEqual([])
    expect(blast.cracked).toHaveLength(1)
    expect(blast.cracked[0]).toMatchObject({ x: 1, y: 7 })
    expect(blast.points).toBe(0)
  })

  test('a bomb at the board edge stays on the board', () => {
    const rows = rowsWith({ 7: '5......' })
    const { state, events } = drop(withPower(rows, 'bomb', 0))
    expect(ofType(events, 'blast')[0].cleared).toEqual([
      { x: 0, y: 7, value: 5 },
    ])
    expect(state.gameOver).toBe(false)
  })

  test('cells a bomb clears raise the points of the chain that follows', () => {
    // The bomb clears the 5 under the 1: the 1 falls to the floor beside a 2
    // and scores in a cascade that starts with 1 link already broken.
    const rows = rowsWith({ 5: '...1...', 6: '...5...', 7: '.8.7.2.' })
    const { events } = drop(withPower(rows, 'bomb', 0, { level: 1 }))
    const scored = ofType(events, 'scored')
    expect(scored.length).toBeGreaterThan(0)
    const first = scored[0]
    expect(first.linksBroken).toBeGreaterThan(first.cells.length)
    expect(first.points).toBe(pointsFor(first.linksBroken))
  })

  test('a bolt clears the whole column, shells too, and only that column', () => {
    const rows = rowsWith({ 5: '.5.6...', 6: '.8.5...', 7: '.7.8...' })
    const { state, events } = drop(withPower(rows, 'bolt', 1))
    const [strike] = ofType(events, 'strike')
    expect(strike.x).toBe(1)
    expect(strike.cleared.map(c => c.value)).toEqual([5, 8, 7])
    expect(strike.points).toBe(pointsFor(3))
    expect(state.grid.map(row => row[1][0])).toEqual(Array(8).fill(EMPTY))
    expect(state.grid[7][3][0]).toBe(UNBREAKABLE)
  })

  test('a bolt into a full column strikes and does not end the game', () => {
    const full = rowsWith({
      1: '5......',
      2: '6......',
      3: '5......',
      4: '6......',
      5: '5......',
      6: '6......',
      7: '5......',
    })
    const { state, events } = drop(withPower(full, 'bolt', 0))
    expect(ofType(events, 'strike')[0].cleared).toHaveLength(7)
    expect(ofType(events, 'gameOver')).toEqual([])
    expect(state.gameOver).toBe(false)
    expect(state.active).not.toBeNull()
  })

  test('a bomb or die blocked at the staging row ends the game, like a link', () => {
    const full = rowsWith({
      1: '5......',
      2: '6......',
      3: '5......',
      4: '6......',
      5: '5......',
      6: '6......',
      7: '5......',
    })
    for (const power of ['bomb', 'die'] as const) {
      const { state, events } = drop(withPower(full, power, 0))
      expect(ofType(events, 'gameOver')).toEqual([
        { type: 'gameOver', reason: 'blocked' },
      ])
      expect(state.gameOver).toBe(true)
    }
  })

  test('a die shuffles the numbers among their cells and vanishes', () => {
    const rows = rowsWith({ 5: '.12....', 6: '.34....', 7: '.5.8...' })
    const { state, events } = drop(withPower(rows, 'die', 6))
    const [scrambled] = ofType(events, 'scramble')
    expect(scrambled.cells.length).toBeGreaterThan(0)
    expect(state.grid[7][6][0]).toBe(EMPTY)
  })

  test('a power piece counts as a link, so the row push cadence holds', () => {
    const { state } = drop(withPower(EMPTY_ROWS, 'die', 3, { linksDropped: 3 }))
    expect(state.linksDropped).toBe(4)
  })

  test('a power piece stays in its column bounds in the staging row', () => {
    const state = withPower(EMPTY_ROWS, 'bolt', 0)
    expect(move(state, -1).events).toEqual([])
    expect(move(state, 1).state.active?.x).toBe(1)
  })

  test('power moves and drops never mutate their input', () => {
    const state = deepFreeze(withPower(rowsWith({ 7: '5.8....' }), 'bomb', 1))
    expect(() => drop(state)).not.toThrow()
  })
})

test.describe('power cadence', () => {
  /** Level 5 with a lone 1 staged: dropping it scores and reaches level 6. */
  const atLevelUp = (seed: number, level = 5): EngineState => ({
    ...createState(seed),
    level,
    linksDropped: level * 7,
    active: { x: 3, y: 0, value: 1 },
  })

  test('reaching level 6 readies a power and the next link is that piece', () => {
    const { state, events } = drop(atLevelUp(1))
    expect(ofType(events, 'levelUp')).toEqual([{ type: 'levelUp', level: 6 }])
    const [ready] = ofType(events, 'powerReady')
    expect(state.active?.power).toBe(ready.power)
    expect(state.active?.value).toBe(EMPTY)
    expect(ofType(events, 'spawned')[0].power).toBe(ready.power)
  })

  test('other levels bring plain numbered links', () => {
    for (const level of [1, 2, 3, 4, 6, 7]) {
      const { state, events } = drop(atLevelUp(1, level))
      expect(ofType(events, 'powerReady')).toEqual([])
      expect(state.active?.power).toBeUndefined()
    }
  })

  test('only one power piece per level-up: the link after it is plain', () => {
    const first = drop(atLevelUp(1)).state
    const { state } = drop(first)
    expect(state.active?.power).toBeUndefined()
  })

  test('level rises only on a scoring drop, with powers too', () => {
    // A bomb that clears cells but starts no chain does not level up,
    // even past the links-per-level threshold.
    const rows = rowsWith({ 7: '5......' })
    const { state, events } = drop(
      withPower(rows, 'bomb', 0, { level: 1, linksDropped: 20 }),
    )
    expect(ofType(events, 'scored')).toEqual([])
    expect(ofType(events, 'levelUp')).toEqual([])
    expect(state.level).toBe(1)
  })

  test('the same seed gives the same powers, level after level', () => {
    const run = (seed: number): Power[] => {
      let state = createState(seed)
      const powers: Power[] = []
      for (const level of [5, 10, 15]) {
        state = {
          ...state,
          level,
          linksDropped: level * 7,
          active: { x: 3, y: 0, value: 1 },
        }
        state = { ...state, grid: createState(seed).grid }
        const result = drop(state)
        powers.push(...ofType(result.events, 'powerReady').map(e => e.power))
        state = drop(result.state).state
      }
      return powers
    }
    for (const seed of [1, 2, 3, 99]) {
      expect(run(seed)).toEqual(run(seed))
      expect(run(seed)).toHaveLength(3)
    }
  })

  test('a power is never the same as the one before it', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const first = drop(atLevelUp(seed))
      const p1 = ofType(first.events, 'powerReady')[0].power
      // Fire the piece, then reach level 11.
      const fired = drop(first.state).state
      const second = drop({
        ...fired,
        level: 10,
        linksDropped: 70,
        active: { x: 3, y: 0, value: 1 },
        grid: createState(seed).grid,
      })
      const p2 = ofType(second.events, 'powerReady')[0].power
      expect(p2).not.toBe(p1)
    }
  })
})
