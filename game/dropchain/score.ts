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
