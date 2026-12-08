import type * as Phaser from 'phaser'
import type { Phase } from '../../lib/dropchain/types'

type PauseEvent = 'interrupt' | 'resume'

/** What decides whether the game may pause. */
type PauseContext = {
  phase: Phase
  /** The instructions modal covers the game and owns the input. */
  locked: boolean
}

/**
 * The paused flag after `event`. Only a game in play pauses: the title and
 * game-over screens already wait for the player, and the instructions modal
 * is left alone. Resuming is always allowed.
 */
export const nextPaused = (
  paused: boolean,
  event: PauseEvent,
  { phase, locked }: PauseContext,
): boolean => {
  if (event === 'resume') return false
  return paused || (phase === 'playing' && !locked)
}

/**
 * The one place that listens for the page being hidden or the window losing
 * focus (explicitly, not relying on Phaser's loop pause). Coming back never
 * resumes by itself: the player taps. Removed when the scene shuts down.
 */
export const bindAutoPause = (
  scene: Phaser.Scene,
  onInterrupt: () => void,
): void => {
  const onVisibility = () => {
    if (document.hidden) onInterrupt()
  }
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('blur', onInterrupt)
  const off = () => {
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('blur', onInterrupt)
  }
  scene.events.once('shutdown', off)
  scene.events.once('destroy', off)
}

/**
 * Freezes the replay: timers and tweens keep their progress. Camera effects
 * keep their own clock, so an unfinished shake is ended to leave the board at
 * rest.
 */
export const freezeReplay = (
  scene: Phaser.Scene,
  board: Phaser.Cameras.Scene2D.Camera,
): void => {
  scene.time.paused = true
  scene.tweens.pauseAll()
  board.shakeEffect.reset()
}

/** Continues exactly where `freezeReplay` stopped. */
export const thawReplay = (scene: Phaser.Scene): void => {
  scene.time.paused = false
  scene.tweens.resumeAll()
}
