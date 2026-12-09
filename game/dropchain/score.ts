/**
 * Score build-up maths, pure (no Phaser) so specs can import it.
 * A cascade's steps are shown one at a time; the running total after each
 * step is what the "CHAIN" readout shows, and the last one is what flies
 * to the HUD score.
 */

/** Running sums of `points`, in order: `[a, b, c]` → `[a, a+b, a+b+c]`. */
export const runningTotals = (points: readonly number[]): number[] => {
  let sum = 0
  return points.map(p => {
    sum += p
    return sum
  })
}

/** The cascade total: the last running total (0 for no steps). */
export const cascadeTotal = (points: readonly number[]): number =>
  points.reduce((sum, p) => sum + p, 0)

/**
 * Splits a beat's `points` over its `n` breaking blocks: whole numbers that
 * sum to `points`, as even as they can be, the extra going to the earlier
 * blocks. Fewer points than blocks leaves the later shares at 0.
 */
export const splitPoints = (points: number, n: number): number[] => {
  if (n <= 0) return []
  const base = Math.floor(points / n)
  const extra = points - base * n
  return Array.from({ length: n }, (_, i) => base + (i < extra ? 1 : 0))
}

/**
 * The BEST column: the saved high score, and whether the running score has
 * passed it. A first game (no saved best) never calls it a new best.
 */
export const bestView = (
  score: number,
  best: number,
): { label: 'BEST' | 'NEW BEST'; isNew: boolean } => {
  const isNew = best > 0 && score > best
  return { label: isNew ? 'NEW BEST' : 'BEST', isNew }
}
