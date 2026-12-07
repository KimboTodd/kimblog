/**
 * The reduced-effects setting and the shake and flash presets: no Phaser, no
 * Next, so specs can import it. Screen shake and flashes do nothing while
 * reduced effects is on.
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

export type ShakeKind = 'rowPush' | 'chain' | 'gameOver'
export type Shake = { duration: number; intensity: number }

/** Hard ceilings: a shake is at most this strong (fraction of the canvas) and long. */
export const MAX_SHAKE_INTENSITY = 0.012
export const MAX_SHAKE_MS = 320

/**
 * A shake moves the board at most this many logical px (CSS px at 1×) on each
 * axis, whatever the canvas size (research-game-feel: about 6 px at 1×).
 */
export const MAX_SHAKE_PX = 6

const SHAKES: Record<ShakeKind, Shake> = {
  rowPush: { duration: 160, intensity: 0.006 },
  chain: { duration: 140, intensity: 0.005 },
  gameOver: { duration: 300, intensity: 0.01 },
}

/** The camera shake for `kind`, clamped to the ceilings. */
export const shakeFor = (kind: ShakeKind): Shake => {
  const { duration, intensity } = SHAKES[kind]
  return {
    duration: Math.min(MAX_SHAKE_MS, duration),
    intensity: Math.min(MAX_SHAKE_INTENSITY, intensity),
  }
}

/** The level-up flash: short and faint (a tint over the whole canvas). */
export const FLASH = { duration: 160, alpha: 0.16 } as const

/** Flashes are at least this far apart: at most 3 a second. */
export const MIN_FLASH_GAP_MS = 334

/**
 * Per-axis shake intensity (fraction of each canvas side) for `kind`: the
 * preset, but never more than `MAX_SHAKE_PX` of offset on either axis.
 */
export const shakeVector = (
  kind: ShakeKind,
  width: number,
  height: number,
): { x: number; y: number } => {
  const { intensity } = shakeFor(kind)
  return {
    x: Math.min(intensity, MAX_SHAKE_PX / width),
    y: Math.min(intensity, MAX_SHAKE_PX / height),
  }
}
