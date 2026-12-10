/**
 * Animation timing for DropChain, in milliseconds. Starting values come from
 * the timing table in `.claude/plans/research-game-feel.md` §2; tune them by
 * playtest. Every animation duration reads from here, so the E2E mode can
 * scale all of them at once (`scaleTiming`).
 *
 * Cascade rhythm: each round is a quick glow and break, the blocks fall
 * straight away, then a short breath (`settle`, the longest gap) before the
 * next round. The beat does not speed up (the audio volume carries the
 * build). Tune here.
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
  dropRow: 29.75,
  /** Land: a vertical squash 1 → 0.85 → 1. */
  land: 90,
  /** Anticipation: scored cells glow before they break. */
  glow: 70,
  /** Hit-stop before each break: base + perStep × step, capped. */
  hitStopBase: 42,
  hitStopPerStep: 8,
  hitStopMax: 120,
  /** Break: scored cells grow and fade. */
  break: 180,
  /** Reduced-effects pop of a share: its whole life (it rises, holds, then fades over the last `scorePop - popHold`). */
  scorePop: 2000,
  popHold: 1000,
  /** The CHAIN tally and COMBO label stay up this long after the last share lands. */
  comboHold: 1000,
  /** The tally and label fade out (a cascade ended with no total to fly). */
  comboFade: 1000,
  /** Score build-up: the cascade total flies to the HUD score, then the score counts up. */
  scoreFly: 350,
  /** Shares of one beat leave the blocks this far apart. */
  shareGap: 70,
  scoreCount: 450,
  /** Gravity: first row of a fall; each extra row adds `gravityRow`. */
  gravity: 204,
  gravityRow: 51,
  /** The breath after a fall lands, before the next round's glow: the longest gap. */
  settle: 320,
  /** Chains of one step (a row and a column) break this far apart. */
  stepPeriod: 340,
  /** Power roll: the wheel spins, lands and holds (`rollHold`) before the power fires. */
  roll: 5850,
  rollHold: 900,
  /** No-spin power reveal (powers 1-3): the pop in, before the same `rollHold`. */
  revealPop: 380,
  /** Row push: the board slides up one row. */
  rowPush: 220,
  /** Full meter: wait after the warning tick so it reads before the push. */
  pushWarn: 400,
  /** Power steps: the effect itself, before any gravity (bomb, bolt, die). */
  /** The bomb shows on its cell this long before it blows. */
  bombBeat: 650,
  blast: 800,
  strike: 900,
  scramble: 1050,
  /** Game start: the board stays blank this long before the first link and box 1 appear. */
  firstLinkDelay: 700,
  /** Tutorial: pause after a step's drop before the next board. */
  tutorialPause: 700,
} as const

export type Timing = { readonly [K in keyof typeof TIMING]: number }

/**
 * The short roll and power timings that reduced effects keep (no spin to
 * watch, so nothing to wait for).
 */
const REDUCED_POWER = {
  roll: 2200,
  rollHold: 550,
  revealPop: 200,
  bombBeat: 350,
  blast: 320,
  strike: 360,
  scramble: 420,
} as const

/** `t`, with the roll and the power effects at their short reduced-effects lengths when `reduced`. */
export const effectTiming = (t: Timing, reduced: boolean): Timing => {
  if (!reduced) return t
  const out = { ...t }
  for (const key of Object.keys(
    REDUCED_POWER,
  ) as (keyof typeof REDUCED_POWER)[]) {
    out[key] = REDUCED_POWER[key] * (t[key] / TIMING[key])
  }
  return out
}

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

/** Gap between chains of one step; constant, no speed-up. */
export const stepPeriod = (t: Timing, _step: number): number => t.stepPeriod

/** Duration of a gravity fall of `rows` rows. */
export const fallDuration = (t: Timing, rows: number): number =>
  t.gravity + Math.max(0, rows - 1) * t.gravityRow

/**
 * Length of a cascade of `beats` single-chain steps, each followed by a
 * one-row gravity fall (or none, when `fall` is false). Mirrors the schedule in `Play.cascadeStep`; used to
 * check that longer cascades take longer.
 */
export const cascadeDuration = (
  t: Timing,
  beats: number,
  fall = true,
): number => {
  let total = 0
  for (let n = 1; n <= beats; n++) {
    const breakAt = t.glow + hitStop(t, n)
    if (!fall) {
      total += breakAt + t.break
      continue
    }
    // The fall starts as the break ends; the breath comes after it.
    total += breakAt + t.break + fallDuration(t, 1) + t.settle
  }
  return total
}

/**
 * Length of a power step: its effect, then, when cells fall `fallRows` rows
 * (0 for none), the gravity fall and the settle pause. Mirrors the schedule in
 * `ReplayDirector.powerStep`; the cascade it sets up follows after it.
 */
export const powerDuration = (
  t: Timing,
  kind: 'blast' | 'strike' | 'scramble',
  fallRows = 0,
): number =>
  (kind === 'blast' ? t.bombBeat : 0) +
  t[kind] +
  (fallRows > 0 ? fallDuration(t, fallRows) + t.settle : 0)
