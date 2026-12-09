/**
 * The score display's own timeline, pure (no Phaser). The replay only says
 * "beat n broke worth these shares"; everything after that (the hold, each
 * share's flight, the tally's life) is planned here, in ms from that beat's
 * break, and never touches how long the board replay takes.
 */

type PlanTiming = {
  popHold: number
  shareGap: number
  scoreFly: number
  scoreCount: number
  comboHold: number
}

export type Flight = {
  /** Leaves its block this long after the break. */
  flyAt: number
  /** Reaches the score this long after the break. */
  landAt: number
}

/** One flight per share: all hold `popHold`, then leave `shareGap` apart. */
export const flightPlan = (
  shares: number,
  t: Pick<PlanTiming, 'popHold' | 'shareGap' | 'scoreFly'>,
): Flight[] =>
  Array.from({ length: shares }, (_, i) => {
    const flyAt = t.popHold + i * t.shareGap
    return { flyAt, landAt: flyAt + t.scoreFly }
  })

/**
 * When the tally may fade, from the break: `comboHold` after the last share
 * lands (or after the break itself when nothing flies).
 */
export const tallyFadeAt = (
  flights: readonly Flight[],
  t: Pick<PlanTiming, 'comboHold' | 'scoreCount'>,
): number => {
  const last = flights.reduce((m, f) => Math.max(m, f.landAt), 0)
  return last + (last > 0 ? t.scoreCount : 0) + t.comboHold
}
