import type * as Phaser from 'phaser'
import type { AudioSettings } from '../../../lib/dropchain/types'
import {
  loadAudioSettings,
  sanitizeAudio,
  saveAudioSettings,
  sfxDetune,
} from './audioSettings'
/** Sound keys → file names (without extension) under the asset base. */
export const SOUNDS = {
  step: 'glass_002',
  land: 'glass_006',
  score: 'confirmation_001',
  gameOver: 'error_003',
} as const

type SoundKey = keyof typeof SOUNDS

/** What a play is counted as: the sound key, or a variant that reuses one. */
export type SoundLabel = SoundKey | 'move' | 'warn' | 'power'

const counts: Record<SoundLabel, number> = {
  step: 0,
  land: 0,
  score: 0,
  gameOver: 0,
  move: 0,
  warn: 0,
  power: 0,
}

/** Plays requested so far per label (for the test API; counts even when muted). */
export const soundCounts = (): Record<SoundLabel, number> => ({ ...counts })

/** Zeroes the play counts (for the test API's reset). */
export const resetSoundCounts = (): void => {
  for (const label of Object.keys(counts) as SoundLabel[]) counts[label] = 0
}

/**
 * Formats to offer the loader, in preference order; Phaser picks the first one
 * the browser can play. m4a covers iOS Safari before 18.4 (no Ogg).
 */
export const AUDIO_FORMATS: readonly string[] = ['ogg', 'm4a']

export const loadSounds = (scene: Phaser.Scene, base: string): void => {
  for (const [key, file] of Object.entries(SOUNDS)) {
    scene.load.audio(
      key,
      AUDIO_FORMATS.map(ext => `${base}/${file}.${ext}`),
    )
  }
}

let settings: AudioSettings | null = null
const listeners = new Set<(settings: AudioSettings) => void>()

/** The current settings (a copy), loaded from storage on first use. */
export const audioSettings = (): AudioSettings => {
  settings ??= loadAudioSettings()
  return { ...settings }
}

/**
 * Puts the settings on the sound manager: master volume and mute. SFX volume
 * is applied per sound in `playSound`. Call when a scene starts.
 */
export const applyAudio = (scene: Phaser.Scene): void => {
  const { master, muted } = audioSettings()
  scene.sound.volume = master
  scene.sound.mute = muted
}

/** Changes and saves the settings, applies them, and tells subscribers. */
export const setAudio = (
  scene: Phaser.Scene,
  patch: Partial<AudioSettings>,
): void => {
  settings = sanitizeAudio({ ...audioSettings(), ...patch })
  saveAudioSettings(settings)
  applyAudio(scene)
  for (const listener of listeners) listener({ ...settings })
}

export const toggleMute = (scene: Phaser.Scene): void =>
  setAudio(scene, { muted: !audioSettings().muted })

/** Calls `listener` after each change; returns the unsubscriber. */
export const onAudioChange = (
  listener: (settings: AudioSettings) => void,
): (() => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/**
 * Plays a sound if it loaded, at the SFX volume. A missing or undecodable
 * file stays silent. Repeated sounds get a small random detune so they don't
 * sound machine-gunned (WebAudio only; HTML5 audio ignores it). `gain` scales
 * the SFX volume and `rate` the pitch/speed.
 */
export const playSound = (
  scene: Phaser.Scene,
  key: SoundKey,
  {
    gain = 1,
    rate = 1,
    label = key,
  }: { gain?: number; rate?: number; label?: SoundLabel } = {},
): void => {
  counts[label] += 1
  if (!scene.cache.audio.exists(key)) return
  scene.sound.play(key, {
    volume: audioSettings().sfx * gain,
    rate,
    detune: sfxDetune(),
  })
}

/**
 * The break sample at playback `rate` (the cascade ladder note, chosen by
 * `sound/cueSound.ts`). No detune, so the notes stay in tune; mute and the SFX
 * volume still apply.
 */
export const playBeat = (scene: Phaser.Scene, rate: number): void => {
  counts.score += 1
  if (!scene.cache.audio.exists('score')) return
  scene.sound.play('score', { volume: audioSettings().sfx, rate })
}

/**
 * Resumes a suspended WebAudio context. Call from input handlers: Phaser
 * processes DOM input synchronously, so this runs inside the user gesture
 * that iOS requires. Phaser also tries this itself on the first touch.
 */
export const resumeAudio = (scene: Phaser.Scene): void => {
  const { context } = scene.sound as Phaser.Sound.WebAudioSoundManager
  if (context && context.state !== 'running') void context.resume()
}
