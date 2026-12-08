/**
 * The first-run tutorial: a short script of preset boards and the flag that
 * remembers it was done. Pure TS (no Phaser, no Next) so specs can import it.
 */
import type { Preset } from '../../lib/dropchain/engine'
import { EMPTY } from '../../lib/dropchain/links'
import { type Cell, CellState, type Grid } from '../../lib/dropchain/types'

export type InputMode = 'keys' | 'touch'

export type TutorialStep = {
  id: 'move' | 'drop' | 'chain' | 'unlock' | 'combo' | 'push'
  title: string
  /** The prompt, worded for keys or touch. */
  prompt: Record<InputMode, string>
  /** The column to aim at; drops anywhere else are rejected. */
  target: number
  /**
   * `move` steps finish when the link is over `target`; `drop` steps when
   * the drop's replay ends.
   */
  goal: 'move' | 'drop'
  /** A fresh board for this step; without one the step continues the last. */
  preset?: Preset
}

/** Seed for every tutorial board: fixes the values of unlocked (0)s. */
export const TUTORIAL_SEED = 1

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
    id: 'chain',
    title: 'CHAINS',
    prompt: same(
      'Links in a row (or column) form a chain. A link breaks when its number equals the chain length. Drop the (3) to make a chain of 3.',
    ),
    target: 2,
    goal: 'drop',
    preset: {
      grid: gridOf([...EMPTY_ROWS, '.......', '.......', '.......', '64.....']),
      queue: [3],
    },
  },
  {
    id: 'unlock',
    title: 'LOCKED LINKS',
    prompt: same(
      '(0) links are locked. Break a link next to one to unlock it. Drop the (2) on a (0) to make a column chain of 2.',
    ),
    target: 2,
    goal: 'drop',
    preset: {
      grid: gridOf([...EMPTY_ROWS, '.......', '.......', '.......', '8888888']),
      queue: [2],
    },
  },
  {
    id: 'combo',
    title: 'COMBOS',
    prompt: same(
      'Links fall into gaps and can break again: a combo. Drop the (5) in the marked column.',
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
      'Every 7th link pushes a row of locked (0) links up from the bottom. If the stack reaches the top, game over. Drop the (4).',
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

/** localStorage key; '1' once the tutorial was completed or skipped. */
export const TUTORIAL_DONE_KEY = 'dropchain:tutorialDone'

/** True once done. Storage that can't be read (private mode) reads as false. */
export const tutorialDone = (): boolean => {
  try {
    return window.localStorage.getItem(TUTORIAL_DONE_KEY) === '1'
  } catch {
    return false
  }
}

/** Remembers the tutorial was done; does nothing if storage is unavailable. */
export const markTutorialDone = (): void => {
  try {
    window.localStorage.setItem(TUTORIAL_DONE_KEY, '1')
  } catch {
    // No storage (private mode, blocked): the tutorial shows again next time.
  }
}
