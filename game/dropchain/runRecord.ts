/**
 * The current run's records and the saved bests. Owner: run stats. Folds each
 * drop's events into the run (see lib runStats) and, at game over, merges and
 * saves the bests once per game.
 */
import { type Bests, emptyBests } from '../../lib/dropchain/bests'
import type { EngineEvent, EngineState } from '../../lib/dropchain/engine'
import { addDrop, bestLines } from '../../lib/dropchain/runStats'
import { saveRunBests } from './bestsStore'
import type { BestsInfo } from './testApi'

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
