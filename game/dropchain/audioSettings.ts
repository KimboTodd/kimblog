/**
 * Audio settings and SFX variation: the pure part of the audio module
 * (no Phaser, no Next), so specs can import it.
 */

export type AudioSettings = {
  /** Overall volume, 0–1. */
  master: number
  /** Sound-effect volume, 0–1. */
  sfx: number
  /** Music volume, 0–1 (no music yet; stored for when it lands). */
  music: number
  muted: boolean
}

export const DEFAULT_AUDIO: Readonly<AudioSettings> = {
  master: 1,
  sfx: 1,
  music: 0.6,
  muted: false,
}

/** localStorage key for the persisted settings (JSON). */
export const AUDIO_KEY = 'dropchain:audio'

/** Largest random pitch shift for repeated SFX: 50 cents, about ±2.9%. */
export const MAX_DETUNE_CENTS = 50

const clamp01 = (n: number): number => Math.min(1, Math.max(0, n))

const level = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value)
    ? clamp01(value)
    : fallback

/** Fixes up any partial or out-of-range settings; bad fields use defaults. */
export const sanitizeAudio = (value: unknown): AudioSettings => {
  const v: Record<string, unknown> =
    typeof value === 'object' && value !== null
      ? (value as Record<string, unknown>)
      : {}
  return {
    master: level(v.master, DEFAULT_AUDIO.master),
    sfx: level(v.sfx, DEFAULT_AUDIO.sfx),
    music: level(v.music, DEFAULT_AUDIO.music),
    muted: typeof v.muted === 'boolean' ? v.muted : DEFAULT_AUDIO.muted,
  }
}

/** Parses stored text; null, bad JSON or the wrong shape give the defaults. */
export const parseAudioSettings = (raw: string | null): AudioSettings => {
  if (raw === null) return { ...DEFAULT_AUDIO }
  try {
    return sanitizeAudio(JSON.parse(raw))
  } catch {
    return { ...DEFAULT_AUDIO }
  }
}

/** Reads the saved settings. Unreadable storage (private mode) gives defaults. */
export const loadAudioSettings = (): AudioSettings => {
  try {
    return parseAudioSettings(window.localStorage.getItem(AUDIO_KEY))
  } catch {
    return { ...DEFAULT_AUDIO }
  }
}

/** Saves the settings; storage that can't be written is ignored. */
export const saveAudioSettings = (settings: AudioSettings): void => {
  try {
    window.localStorage.setItem(AUDIO_KEY, JSON.stringify(settings))
  } catch {
    // Settings still apply for this session.
  }
}

/** A random detune in cents, within ±`MAX_DETUNE_CENTS` (`random` is 0–1). */
export const sfxDetune = (random: () => number = Math.random): number =>
  (random() * 2 - 1) * MAX_DETUNE_CENTS
