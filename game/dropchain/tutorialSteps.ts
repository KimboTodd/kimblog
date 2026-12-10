/**
 * The first-run tutorial's script: a short list of preset boards and prompts.
 * Pure TS (no Phaser, no Next) so specs can import it.
 */

import { createState, drop, move } from '../../lib/dropchain/engine'
import { EMPTY } from '../../lib/dropchain/links'
import type { InputMode, Preset, TutorialStep } from '../../lib/dropchain/types'
import { type Cell, CellState, type Grid } from '../../lib/dropchain/types'

/** Seed for every tutorial board: fixes the number a cracked 0 block becomes (a 3 in the `zero` step). */
export const TUTORIAL_SEED = 12

/**
 * A grid from 8 strings of 7 characters, top (staging row) first:
 * `.` empty, `1`–`7` links, `8` a locked (0).
 */
export const gridOf = (rows: string[]): Grid =>
  rows.map(row =>
    [...row].map((ch): Cell => {
      const value = ch === '.' ? EMPTY : Number(ch)
      return value === EMPTY
        ? [EMPTY, CellState.Clear]
        : [value, CellState.Merged]
    }),
  )

/**
 * The points the engine scores when the step's drop is played from `preset`
 * at column `target` (the first scoring beat), so a demo shows the real number.
 */
export const stagedPoints = (preset: Preset, target: number): number => {
  let state = createState(TUTORIAL_SEED, preset)
  while (state.active && state.active.x !== target) {
    state = move(state, target - state.active.x).state
  }
  const scored = drop(state).events.find(e => e.type === 'scored')
  return scored?.type === 'scored' ? scored.points : 0
}

const EMPTY_ROWS = ['.......', '.......', '.......', '.......']

const same = (text: string): Record<InputMode, string> => ({
  keys: text,
  touch: text,
})

const ANY_PRESET: Preset = {
  grid: gridOf([...EMPTY_ROWS, '.......', '.......', '.......', '2.3....']),
  queue: [3],
}

const ZERO_PRESET: Preset = {
  grid: gridOf([...EMPTY_ROWS, '.......', '.......', '.......', '8......']),
  queue: [2],
}

export const TUTORIAL: TutorialStep[] = [
  {
    id: 'move',
    title: 'MOVE',
    prompt: {
      keys: 'Press ← → to put the (3) over the marked column.',
      touch: 'Tap the marked column to move the (3). Swipes work too.',
    },
    target: 1,
    goal: 'move',
    preset: {
      grid: gridOf([...EMPTY_ROWS, '.......', '.......', '.......', '....64.']),
      queue: [3],
    },
  },
  {
    id: 'drop',
    title: 'DROP',
    prompt: {
      keys: 'Press ↓ to drop it.',
      touch: 'Tap the same column again, or swipe down.',
    },
    target: 1,
    goal: 'drop',
  },
  {
    id: 'one',
    title: 'A 1 BREAKS ALONE',
    prompt: same('A 1 needs a run of 1: itself. Drop it.'),
    target: 3,
    goal: 'drop',
    preset: {
      grid: gridOf([...EMPTY_ROWS, '.......', '.......', '.......', '5.....6']),
      queue: [1],
    },
  },
  {
    id: 'pair',
    title: 'A 2 NEEDS A RUN OF 2',
    prompt: same('Drop the 2 beside the other 2.'),
    target: 1,
    goal: 'drop',
    preset: {
      grid: gridOf([...EMPTY_ROWS, '.......', '.......', '.......', '2......']),
      queue: [2],
    },
  },
  {
    id: 'any',
    title: 'THE WHOLE RUN BREAKS',
    prompt: same('Both break. Drop the 3.'),
    target: 1,
    goal: 'drop',
    preset: ANY_PRESET,
    demo: {
      cells: [2, 3, 3],
      run: [0, 2],
      breaks: [1, 2],
      points: stagedPoints(ANY_PRESET, 1),
      afterLabel: 'BOTH 3s BREAK',
    },
  },
  {
    id: 'zero',
    title: 'BREAK NEXT TO A 0',
    prompt: same('The 0 cracks into a number. Drop the 2.'),
    target: 1,
    goal: 'drop',
    preset: ZERO_PRESET,
    demo: {
      cells: [8, 2],
      run: [0, 1],
      breaks: [1],
      cracks: [{ index: 0, value: 3 }],
      points: stagedPoints(ZERO_PRESET, 1),
      afterLabel: 'THE 0 CRACKS OPEN',
    },
  },
  {
    id: 'crack',
    title: 'THE 0 BECAME A 3',
    prompt: same('Drop the 3 to make a run of 3.'),
    target: 2,
    goal: 'drop',
    preset: {
      grid: gridOf([...EMPTY_ROWS, '.......', '.......', '.......', '36.....']),
      queue: [3],
    },
  },
  {
    id: 'cascade',
    title: 'FALLS BREAK MORE',
    prompt: same('One break can set off the next. Drop the 5.'),
    target: 4,
    goal: 'drop',
    preset: {
      grid: gridOf([...EMPTY_ROWS, '.......', '.......', '...3...', '..63...']),
      queue: [5],
    },
  },
  {
    id: 'push',
    title: 'ROW PUSH EVERY 7',
    prompt: same('A full stack ends the game. Drop the 4.'),
    target: 5,
    goal: 'drop',
    preset: {
      grid: gridOf([...EMPTY_ROWS, '.......', '.......', '.......', '56.....']),
      queue: [4],
      linksDropped: 5,
    },
  },
]
