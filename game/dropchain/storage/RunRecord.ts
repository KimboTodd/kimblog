/**
 * The current run's records and the saved bests. Owner: run stats. Folds each
 * drop's events into the run (see lib runStats) and, at game over, merges and
 * saves the bests once per game.
 */

import {
  emptyBests,
  loadBests,
  mergeBests,
  saveBests,
} from '../../../lib/dropchain/bests'
import { addDrop, bestLines } from '../../../lib/dropchain/runStats'
import type {
  Bests,
  BestsInfo,
  BestsStorage,
  EngineEvent,
  EngineState,
  MergeResult,
} from '../../../lib/dropchain/types'

const noStore: BestsStorage = { getItem: () => null, setItem: () => {} }

/**
 * `window.localStorage` for personal bests, or a no-op store where it is
 * missing or throws on access (private mode, blocked cookies).
 */
const browserBestsStorage = (): BestsStorage => {
  try {
    const { localStorage } = window
    return localStorage
      ? {
          getItem: key => localStorage.getItem(key),
          setItem: (key, value) => localStorage.setItem(key, value),
        }
      : noStore
  } catch {
    return noStore
  }
}

/** Merges a finished run into the saved bests, saves them and returns the result. */
const saveRunBests = (run: Bests): MergeResult => {
  const storage = browserBestsStorage()
  const merged = mergeBests(loadBests(storage), run)
  saveBests(storage, merged.bests)
  return merged
}

export class RunRecord {
  private run: Bests = emptyBests()
  /** The game over's merged bests; set once (the save guard) per game. */
  info: BestsInfo | null = null

  /** A new game: empty records. */
  reset(): void {
    this.run = emptyBests()
    this.info = null
  }

  add(events: EngineEvent[], state: EngineState): void {
    this.run = addDrop(this.run, events, state)
  }

  /**
   * Merges the finished run into the saved bests (at most once per game; a
   * repeat shows the same result) and returns the overlay lines.
   */
  finish(): string[] {
    this.info ??= { run: { ...this.run }, ...saveRunBests(this.run) }
    return bestLines(this.info.run, this.info)
  }
}
