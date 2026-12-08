/**
 * Haptics: which cue buzzes the device, and for how long. Pure (no Phaser, no
 * DOM) apart from `vibrate`, which is a guarded no-op where the Vibration API
 * is missing (iOS, desktop). Sparing by design: chains, level-ups and the power blasts only.
 */
import type { Cue } from '../../../lib/dropchain/types'
import { CHAIN_SHAKE_AT } from './effects'

/** A chain buzz: one short tick, in ms. */
export const HAPTIC_CHAIN_MS = 12
/** A level-up buzz: a little longer than the chain tick, in ms. */
export const HAPTIC_LEVEL_UP_MS = 25

/** A power's blast or strike: the same length as a level-up buzz, in ms. */
export const HAPTIC_POWER_MS = 25

/**
 * What a cue does to the buzz state: the pattern in ms (0 for none) and
 * whether this cascade has buzzed already. The chain buzzes once, on the
 * first beat to reach CHAIN_SHAKE_AT; a beat below it starts a new cascade.
 */
export const hapticFor = (
  cue: Cue,
  buzzed: boolean,
): { ms: number; buzzed: boolean } => {
  if (cue.type === 'levelUp') return { ms: HAPTIC_LEVEL_UP_MS, buzzed }
  if (cue.type === 'blast' || cue.type === 'strike') {
    return { ms: HAPTIC_POWER_MS, buzzed }
  }
  if (cue.type === 'beat') {
    if (cue.n < CHAIN_SHAKE_AT) return { ms: 0, buzzed: false }
    if (!buzzed) return { ms: HAPTIC_CHAIN_MS, buzzed: true }
  }
  return { ms: 0, buzzed }
}

/**
 * Vibrates for `ms`; true when the device took it. Never throws: no navigator,
 * no vibrate, a refusal (false) or an error all return false.
 */
export const vibrate = (ms: number): boolean => {
  if (ms <= 0) return false
  try {
    return (
      typeof navigator !== 'undefined' &&
      typeof navigator.vibrate === 'function' &&
      navigator.vibrate(ms)
    )
  } catch {
    return false
  }
}
