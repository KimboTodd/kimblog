/**
 * The chain ladder: each cascade beat plays the break sample one step higher
 * on a major-pentatonic scale. Pure (no Phaser), so specs can import it.
 */

/** Semitones above the sample's pitch, one per beat (two octaves of the scale). */
export const LADDER_SEMITONES: readonly number[] = [
  0, 2, 4, 7, 9, 12, 14, 16, 19, 21,
]

/**
 * Semitones added to every step: the ladder starts a fourth below the sample
 * so big combos have headroom before the top of the sound range.
 */
export const LADDER_BASE_SEMITONES = -5

/** The ladder's step count; later beats hold the top note. */
export const LADDER_STEPS = LADDER_SEMITONES.length

/** Playback-rate bounds (the top step is about 2.5×). */
export const MIN_RATE = 0.5
export const MAX_RATE = 4

/** Ladder step (0-based) of beat `beat` (1-based): capped, never below 0 (NaN is 0). */
export const ladderStep = (beat: number): number =>
  Number.isNaN(beat)
    ? 0
    : Math.min(LADDER_STEPS - 1, Math.max(0, Math.floor(beat) - 1))

/** Playback rate for `beat`: 2^((base + semitones)/12), within the rate bounds. */
export const ladderRate = (beat: number): number => {
  const rate =
    2 ** ((LADDER_BASE_SEMITONES + LADDER_SEMITONES[ladderStep(beat)]) / 12)
  return Math.min(MAX_RATE, Math.max(MIN_RATE, rate))
}
