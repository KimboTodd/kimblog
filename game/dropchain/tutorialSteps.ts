/**
 * The first-run tutorial's script: a short list of preset boards and prompts.
 * Pure TS (no Phaser, no Next) so specs can import it.
 */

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

const EMPTY_ROWS = ['.......', '.......', '.......', '.......']

const same = (text: string): Record<InputMode, string> => ({
  keys: text,
  touch: text,
})

export const TUTORIAL: TutorialStep[] = [
  {
    id: 'move',
    title: 'MOVE',
    prompt: {
      keys: 'Press ← → to move the (3) over the marked column.',
      touch:
        'Tap the column you want to drop in (or swipe left or right). Tap the marked column to move the (3) over it.',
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
      touch:
        'Tap the same column again (or swipe down) to drop the link there.',
    },
    target: 1,
    goal: 'drop',
  },
  {
    id: 'one',
    title: 'RUN = NUMBER',
    prompt: same(
      'A link breaks when its row or column is a run of links as long as its number. A lone 1 is a run of 1. Drop it.',
    ),
    target: 3,
    goal: 'drop',
    preset: {
      grid: gridOf([...EMPTY_ROWS, '.......', '.......', '.......', '5.....6']),
      queue: [1],
    },
  },
  {
    id: 'pair',
    title: 'A PAIR',
    prompt: same('A 2 needs a run of 2. Drop the 2 beside the other 2.'),
    target: 1,
    goal: 'drop',
    preset: {
      grid: gridOf([...EMPTY_ROWS, '.......', '.......', '.......', '2......']),
      queue: [2],
    },
  },
  {
    id: 'any',
    title: 'ANY ORDER',
    prompt: same(
      'Numbers need not match, and place in the run does not matter. In [7][3][3] both 3s break and the 7 stays. Drop the 3.',
    ),
    target: 1,
    goal: 'drop',
    preset: {
      grid: gridOf([...EMPTY_ROWS, '.......', '.......', '.......', '7.3....']),
      queue: [3],
    },
  },
  {
    id: 'zero',
    title: '0 BLOCKS',
    prompt: same(
      'A 0 block counts toward the run. Break a link next to it and it cracks open. Drop the 2.',
    ),
    target: 1,
    goal: 'drop',
    preset: {
      grid: gridOf([...EMPTY_ROWS, '.......', '.......', '.......', '8......']),
      queue: [2],
    },
  },
  {
    id: 'crack',
    title: 'CRACKED',
    prompt: same(
      'The 0 block cracked into a 3. Now break it: drop the 3 to make a run of 3.',
    ),
    target: 2,
    goal: 'drop',
    preset: {
      grid: gridOf([...EMPTY_ROWS, '.......', '.......', '.......', '36.....']),
      queue: [3],
    },
  },
  {
    id: 'cascade',
    title: 'CASCADE',
    prompt: same(
      'Breaks make links fall, and a fall can break more: a cascade. Drop the 5.',
    ),
    target: 4,
    goal: 'drop',
    preset: {
      grid: gridOf([...EMPTY_ROWS, '.......', '.......', '...3...', '..63...']),
      queue: [5],
    },
  },
  {
    id: 'push',
    title: 'ROW PUSH',
    prompt: same(
      'Every 7 links a row of 0 blocks pushes up. If the stack tops out, game over. Drop the 4.',
    ),
    target: 5,
    goal: 'drop',
    preset: {
      grid: gridOf([...EMPTY_ROWS, '.......', '.......', '.......', '56.....']),
      queue: [4],
      linksDropped: 5,
    },
  },
]
