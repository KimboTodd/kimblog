import type * as Phaser from 'phaser'

/** Sound keys → file names (without extension) under the asset base. */
export const SOUNDS = {
  step: 'glass_002',
  land: 'glass_006',
  score: 'confirmation_001',
  gameOver: 'error_003',
} as const

export type SoundKey = keyof typeof SOUNDS

/**
 * Formats to offer the loader, in preference order; Phaser picks the first one
 * the browser can play. Add 'm4a' here once m4a siblings exist (iOS < 18.4).
 */
export const AUDIO_FORMATS: readonly string[] = ['ogg']

export const loadSounds = (scene: Phaser.Scene, base: string): void => {
  for (const [key, file] of Object.entries(SOUNDS)) {
    scene.load.audio(
      key,
      AUDIO_FORMATS.map(ext => `${base}/${file}.${ext}`),
    )
  }
}

/** Plays a sound if it loaded. A missing or undecodable file stays silent. */
export const playSound = (scene: Phaser.Scene, key: SoundKey): void => {
  if (scene.cache.audio.exists(key)) scene.sound.play(key)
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
