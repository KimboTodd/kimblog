/**
 * Animation timing for DropChain, in milliseconds. Starting values come from
 * the timing table in `.claude/plans/research-game-feel.md` §2; tune them by
 * playtest. Every animation duration reads from here, so the E2E mode can
 * scale all of them at once (`scaleTiming`).
 *
 * The engine never waits on these: it advances at once and the scene replays
 * its events on this schedule.
 */
export const TIMING = {
  /** Staging link slides one column. */
  move: 80,
  /** Rejected input: a short nudge out and back. */
  nudge: 70,
  /** The next link fades into the staging row. */
  spawn: 120,
  /** Drop: per row fallen (the whole fall eases in, so it accelerates). */
  dropRow: 35,
  /** Land: a vertical squash 1 → 0.85 → 1. */
  land: 90,
  /** Anticipation: scored cells glow before they break. */
  glow: 60,
  /** Hit-stop before each break: base + perStep × step, capped. */
  hitStopBase: 40,
  hitStopPerStep: 15,
  hitStopMax: 100,
  /** Break: scored cells grow and fade. */
  break: 180,
  /** "+points" pop rises and fades. */
  scorePop: 600,
  /** Gravity: first row of a fall; each extra row adds `gravityRow`. */
  gravity: 120,
  gravityRow: 35,
  /** Cascade beat: break-to-next-glow period, shrinking per step to a floor. */
  stepPeriod: 240,
  stepPeriodPerStep: 15,
  stepPeriodMin: 160,
  /** Row push: the board slides up one row. */
  rowPush: 220,
  /** Tutorial: pause after a step's drop before the next board. */
  tutorialPause: 700,
} as const

export type Timing = { readonly [K in keyof typeof TIMING]: number }

/** Drop during a cascade speeds the remaining animation up by this factor. */
export const FAST_FORWARD = 4

/** Every duration multiplied by `scale` (E2E runs use < 1). */
export const scaleTiming = (scale: number): Timing => {
  const out = { ...TIMING } as Record<keyof Timing, number>
  for (const key of Object.keys(out) as (keyof Timing)[]) {
    out[key] = TIMING[key] * scale
  }
  return out
}

/** Hit-stop before cascade step `step` (1-based). */
export const hitStop = (t: Timing, step: number): number =>
  Math.min(t.hitStopMax, t.hitStopBase + t.hitStopPerStep * step)

/** Beat period of cascade step `step` (1-based). */
export const stepPeriod = (t: Timing, step: number): number =>
  Math.max(t.stepPeriodMin, t.stepPeriod - t.stepPeriodPerStep * (step - 1))

/** Duration of a gravity fall of `rows` rows. */
export const fallDuration = (t: Timing, rows: number): number =>
  t.gravity + Math.max(0, rows - 1) * t.gravityRow
