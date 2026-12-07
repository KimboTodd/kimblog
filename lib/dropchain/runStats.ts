import { type BestField, type Bests, type MergeResult } from './bests'
import type { EngineEvent } from './engine'

/**
 * What one drop's events add to the run's records. `points` sums every
 * `scored` event of the drop (including a row push's cascade); `chain` is the
 * largest cumulative `linksBroken` of any cascade in it (0 if nothing broke).
 */
export const dropStats = (
  events: EngineEvent[],
): { points: number; chain: number } => {
  let points = 0
  let chain = 0
  for (const e of events) {
    if (e.type !== 'scored') continue
    points += e.points
    chain = Math.max(chain, e.linksBroken)
  }
  return { points, chain }
}

/** Folds one drop into the run's records; `state` is the state after it. */
export const addDrop = (
  run: Bests,
  events: EngineEvent[],
  state: { score: number; level: number },
): Bests => {
  const { points, chain } = dropStats(events)
  return {
    score: state.score,
    level: Math.max(run.level, state.level),
    longestChain: Math.max(run.longestChain, chain),
    bestDrop: Math.max(run.bestDrop, points),
  }
}

const LINES: [BestField, string][] = [
  ['score', 'SCORE'],
  ['longestChain', 'LONGEST CHAIN'],
  ['bestDrop', 'BEST DROP'],
  ['level', 'LEVEL'],
]

/** One game-over line per field: this run's value and its best marker. */
export const bestLines = (
  run: Bests,
  { bests, deltas }: MergeResult,
): string[] =>
  LINES.map(([field, label]) => {
    const { delta, isNewBest } = deltas[field]
    const gain = delta < run[field] ? ` (+${delta})` : ''
    const tag = isNewBest ? `NEW BEST${gain}` : `BEST ${bests[field]}`
    return `${label.padEnd(14)}${String(run[field]).padStart(5)}  ${tag}`
  })
