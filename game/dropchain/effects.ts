/**
 * The reduced-effects setting: no Phaser, no Next, so specs can import it.
 * Screen shake and flashes do nothing while it is on.
 */

/** localStorage key for the saved choice ("true" or "false"). */
export const EFFECTS_KEY = 'dropchain:effects'

/** The saved choice: null when nothing usable is stored. */
export const parseStoredEffects = (raw: string | null): boolean | null => {
  if (raw === 'true') return true
  if (raw === 'false') return false
  return null
}

/** A stored choice wins; otherwise follow the system motion preference. */
export const resolveReducedEffects = (
  stored: boolean | null,
  prefersReducedMotion: boolean,
): boolean => stored ?? prefersReducedMotion

/** True when the system asks for reduced motion (false if unsupported). */
export const systemPrefersReducedMotion = (): boolean => {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

const readStored = (): boolean | null => {
  try {
    return parseStoredEffects(window.localStorage.getItem(EFFECTS_KEY))
  } catch {
    return null
  }
}

let reduced: boolean | null = null

/** Whether reduced effects is on (saved choice, else the system default). */
export const reducedEffects = (): boolean => {
  reduced ??= resolveReducedEffects(readStored(), systemPrefersReducedMotion())
  return reduced
}

/** Sets and saves the choice; unwritable storage still applies this session. */
export const setReducedEffects = (value: boolean): void => {
  reduced = value
  try {
    window.localStorage.setItem(EFFECTS_KEY, String(value))
  } catch {
    // Applies for this session only.
  }
}
