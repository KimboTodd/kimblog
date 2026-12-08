/**
 * The reduced-effects setting and the shake and flash presets: no Phaser, no
 * Next, so specs can import it. Screen shake and flashes do nothing while
 * reduced effects is on.
 */
import type { ShakeKind } from '../../../lib/dropchain/types'
import {
  css,
  linkOrange,
  linkPink,
  linkPurple,
  linkYellow,
} from '../ui/palette'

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

/** The first cascade beat ("CHAIN ×n") that shakes the screen and buzzes. */
export const CHAIN_SHAKE_AT = 3

type Shake = { duration: number; intensity: number }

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
  blast: { duration: 240, intensity: 0.01 },
  strike: { duration: 200, intensity: 0.008 },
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
  intensity = shakeFor(kind).intensity,
): { x: number; y: number } => {
  return {
    x: Math.min(intensity, MAX_SHAKE_PX / width),
    y: Math.min(intensity, MAX_SHAKE_PX / height),
  }
}

/** localStorage key for the saved glow choice ("true" or "false"). */
export const GLOW_KEY = 'dropchain:glow'

/**
 * True for a device likely to struggle with filters: two or fewer cores, or
 * two GB of memory or less (unknown values count as capable).
 */
export const isLowEndDevice = (
  cores: number | undefined,
  memoryGb: number | undefined,
): boolean =>
  (cores !== undefined && cores <= 2) ||
  (memoryGb !== undefined && memoryGb <= 2)

/** The glow setting: a stored choice wins; otherwise on unless low-end. */
export const resolveGlowSetting = (
  stored: boolean | null,
  lowEnd: boolean,
): boolean => stored ?? !lowEnd

/** Glow shows only when its setting is on and effects are not reduced. */
export const glowEnabled = (reduced: boolean, setting: boolean): boolean =>
  !reduced && setting

const readStoredGlow = (): boolean | null => {
  try {
    return parseStoredEffects(window.localStorage.getItem(GLOW_KEY))
  } catch {
    return null
  }
}

const detectLowEnd = (): boolean => {
  try {
    const nav = navigator as Navigator & { deviceMemory?: number }
    return isLowEndDevice(nav.hardwareConcurrency, nav.deviceMemory)
  } catch {
    return false
  }
}

let glowSetting: boolean | null = null

/** The glow setting alone (saved choice, else on unless low-end). */
export const glowSettingOn = (): boolean => {
  glowSetting ??= resolveGlowSetting(readStoredGlow(), detectLowEnd())
  return glowSetting
}

/** Sets and saves the glow choice; unwritable storage applies this session. */
export const setGlowSetting = (value: boolean): void => {
  glowSetting = value
  try {
    window.localStorage.setItem(GLOW_KEY, String(value))
  } catch {
    // Applies for this session only.
  }
}

/** Whether to draw the glow now: the setting, and effects not reduced. */
export const glowActive = (): boolean =>
  glowEnabled(reducedEffects(), glowSettingOn())

type Glow = { strength: number; alpha: number }

/** Beat at which every cascade ramp reaches its top; later beats hold there. */
export const ESCALATION_BEATS = 10

/**
 * Progress through the cascade ramps for beat `n` (1-based): 0 at `from`,
 * 1 at `ESCALATION_BEATS`, clamped at both ends. Every ramp reads this, so
 * beat 10 is the top of each one.
 */
export const escalation = (n: number, from = 1): number => {
  const t = (n - from) / (ESCALATION_BEATS - from)
  return Math.min(1, Math.max(0, t))
}

/** Ceiling for the glow so a long chain stays soft (reached at beat 10). */
export const MAX_GLOW_STRENGTH = 4

/**
 * The scored-link glow for beat `n` (1-based): a 1-chain is faint and tight,
 * rising to the ceiling at beat 10.
 */
export const glowFor = (n: number): Glow => {
  const t = escalation(n)
  return {
    strength: 1 + (MAX_GLOW_STRENGTH - 1) * t,
    alpha: 0.3 + 0.7 * t,
  }
}

/** How far the scored-cell halo sits toward white from the link colour. */
export const HALO_TINT = 0.55

/** Mixes a 0xRRGGBB colour toward white by `amount` (0 keeps it, 1 is white). */
export const lightenHex = (hex: number, amount: number): number => {
  const mix = (c: number) => Math.round(c + (255 - c) * amount)
  return (
    (mix(hex >> 16) << 16) | (mix((hex >> 8) & 0xff) << 8) | mix(hex & 0xff)
  )
}

/** Mixes a 0xRRGGBB colour toward black by `amount` (0 keeps it, 1 is black). */
export const darkenHex = (hex: number, amount: number): number => {
  const mix = (c: number) => Math.round(c * (1 - amount))
  return (
    (mix(hex >> 16) << 16) | (mix((hex >> 8) & 0xff) << 8) | mix(hex & 0xff)
  )
}

/** Cell bevel tints: how far the lit edge sits toward white, the shade toward black. */
export const BEVEL_LIGHT = 0.3
export const BEVEL_DARK = 0.4
/** The block body is the link colour at 70% over black. */
export const BEVEL_BODY = 0.3

/** The body, lit (top-left) and shaded (bottom-right) colours of a bevelled cell. */
export const bevelTints = (
  hex: number,
): { body: number; light: number; dark: number } => ({
  body: darkenHex(hex, BEVEL_BODY),
  light: lightenHex(hex, BEVEL_LIGHT),
  dark: darkenHex(hex, BEVEL_DARK),
})

/** Particles per scored cell: a small burst, then bigger from this beat on. */
export const BIG_BURST_AT = 3
export const SMALL_BURST = 4
/** Ceiling per cell (reached at beat 10), per beat, and live on screen. */
export const MAX_BURST_PER_CELL = 12
export const MAX_BURST_PER_BEAT = 48
export const MAX_LIVE_PARTICLES = 60

/** How long a particle lives (ms). */
export const PARTICLE_LIFE_MS = 600

/** The side of a particle for beat `n`: 6 px early, 7 px from beat 3 rising to 10 px at beat 10. */
export const particleSize = (n: number): number =>
  n < BIG_BURST_AT ? 6 : Math.round(7 + 3 * escalation(n))

/** Particles each of `cells` scored cells emits on beat `n`, before the caps. */
export const burstPerCell = (n: number): number =>
  n < BIG_BURST_AT
    ? SMALL_BURST
    : Math.round(6 + (MAX_BURST_PER_CELL - 6) * escalation(n))

/**
 * Particles per cell for a beat of `cells` cells with `live` already on
 * screen: the beat's wish, held to the per-cell, per-beat and live caps.
 */
export const burstPlan = (n: number, cells: number, live: number): number => {
  if (cells <= 0) return 0
  const room = Math.max(0, MAX_LIVE_PARTICLES - live)
  const budget = Math.min(MAX_BURST_PER_BEAT, room)
  return Math.min(
    burstPerCell(n),
    MAX_BURST_PER_CELL,
    Math.floor(budget / cells),
  )
}

/**
 * Tint of particle `i` of `count` from the link colour: alternately the
 * colour and its lighter tint; on a chain of 3 or more the last one is the
 * white peak.
 */
export const particleTint = (
  link: number,
  i: number,
  count: number,
  n: number,
): number => {
  if (n >= BIG_BURST_AT && i === count - 1 && count > 1) return 0xffffff
  return i % 2 === 0 ? link : lightenHex(link, HALO_TINT)
}

/** NES colours for the COMBO label, one step per combo from the second beat. */
const COMBO_COLORS = [linkYellow, linkOrange, linkPink, linkPurple]

/**
 * The COMBO label for beat `n` (2 or more): its text, font size (30 px,
 * rising to 42 px at beat 10) and colour (a hotter NES colour per beat).
 */
export const comboLabelFor = (
  n: number,
): { text: string; size: number; color: string } => ({
  text: `COMBO ×${n}`,
  size: Math.round(30 + 12 * escalation(n, 2)),
  color: css(
    COMBO_COLORS[Math.min(Math.max(n - 2, 0), COMBO_COLORS.length - 1)],
  ),
})
