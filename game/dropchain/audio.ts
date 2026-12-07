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

/** Plays a sound if it loaded. A missing or undecodable file stays silent. */
export const playSound = (scene: Phaser.Scene, key: SoundKey): void => {
  if (scene.cache.audio.exists(key)) scene.sound.play(key)
}

/**
 * The sound of cascade beat `beat` (1-based): the break sample, a little
 * higher each beat. Phase 3's pentatonic chain ladder replaces this body.
 */
export const playBeat = (scene: Phaser.Scene, beat: number): void => {
  if (!scene.cache.audio.exists('score')) return
  scene.sound.play('score', { rate: Math.min(2, 1 + 0.08 * (beat - 1)) })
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
