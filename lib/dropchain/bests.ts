/**
 * Personal bests: pure record shape, defensive load/save and merge logic.
 * No DOM; storage is injected so it is testable without a browser. The
 * window.localStorage adapter lives at the edge (game code).
 *
 * `score` and `level` mirror EngineState. `longestChain` (links broken in one
 * cascade) and `bestDrop` (most points from one drop) are tracked per run by
 * the caller from engine events; the engine state does not hold them.
 */

export const BESTS_KEY = 'dropchain:best'

export type Bests = {
  score: number
  longestChain: number
  bestDrop: number
  level: number
}

export type BestField = keyof Bests

export type BestsStorage = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export type BestDelta = {
  /** This run's value minus the previous best (negative if it fell short). */
  delta: number
  isNewBest: boolean
}

export type MergeResult = {
  bests: Bests
  deltas: Record<BestField, BestDelta>
}

const FIELDS: BestField[] = ['score', 'longestChain', 'bestDrop', 'level']

export const emptyBests = (): Bests => ({
  score: 0,
  longestChain: 0,
  bestDrop: 0,
  level: 0,
})

const sanitize = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0

/** Never throws: missing, corrupt or wrong-typed data yields zeros per field. */
export const loadBests = (storage: BestsStorage): Bests => {
  try {
    const raw = storage.getItem(BESTS_KEY)
    if (!raw) return emptyBests()
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return emptyBests()
    const record = parsed as Record<string, unknown>
    return {
      score: sanitize(record.score),
      longestChain: sanitize(record.longestChain),
      bestDrop: sanitize(record.bestDrop),
      level: sanitize(record.level),
    }
  } catch {
    return emptyBests()
  }
}

/** Never throws (private mode or a full quota); returns whether it saved. */
export const saveBests = (storage: BestsStorage, bests: Bests): boolean => {
  try {
    storage.setItem(BESTS_KEY, JSON.stringify(bests))
    return true
  } catch {
    return false
  }
}

/** Keeps the higher value per field and reports each field's delta. */
export const mergeBests = (prev: Bests, run: Bests): MergeResult => {
  const bests = emptyBests()
  const deltas = {} as Record<BestField, BestDelta>
  for (const field of FIELDS) {
    const before = sanitize(prev[field])
    const value = sanitize(run[field])
    bests[field] = Math.max(before, value)
    deltas[field] = { delta: value - before, isNewBest: value > before }
  }
  return { bests, deltas }
}
