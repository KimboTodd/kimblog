/**
 * Cue -> sound. Owner: sound. The one place that maps game cues to samples,
 * rates and gains, and the one place that turns a beat number into a ladder
 * pitch. Low-level playback, loading and settings stay in `../audio.ts`.
 * No scene logic: the scene only emits cues (see `../cues.ts`).
 */
import type * as Phaser from 'phaser'
import { playBeat, playSound } from '../audio'
import type { Cue } from '../cues'
import { ladderRate, ladderStep } from '../ladder'
import type { LadderInfo } from '../testApi'

/**
 * The move tick: placeholder, the 'step' sound higher and quieter. The user
 * will author a real 8-bit move sound in ChipTone to replace it.
 */
export const MOVE_TICK_RATE = 1.6
export const MOVE_TICK_GAIN = 0.35

/** The full-meter warning: a short quiet tick. */
const WARN_GAIN = 0.6
const WARN_RATE = 1.8

/** A move ticks only when the link really changes column. */
export const shouldTickMove = (prevX: number, nextX: number): boolean =>
  prevX !== nextX

/** The ladder step and playback rate of cascade beat `n` (1-based). */
export const ladderFor = (n: number): LadderInfo => ({
  beat: n,
  step: ladderStep(n),
  rate: ladderRate(n),
})

/** Plays the sound for `cue`, if it has one. */
export const playCue = (scene: Phaser.Scene, cue: Cue): void => {
  switch (cue.type) {
    case 'move':
      if (shouldTickMove(cue.from, cue.to)) {
        playSound(scene, 'step', {
          gain: MOVE_TICK_GAIN,
          rate: MOVE_TICK_RATE,
          label: 'move',
        })
      }
      break
    case 'drop':
      playSound(scene, 'step')
      break
    case 'land':
      playSound(scene, 'land')
      break
    case 'fall':
      // One fall sound per falling group (the step's merged gravity).
      if (cue.groups > 0) playSound(scene, 'step')
      break
    case 'beat':
      playBeat(scene, ladderFor(cue.n).rate)
      break
    case 'scoreCommit':
      // The chime: the ladder note one above the last beat.
      playBeat(scene, ladderFor(cue.beat).rate)
      break
    case 'pushWarn':
      playSound(scene, 'step', {
        gain: WARN_GAIN,
        rate: WARN_RATE,
        label: 'warn',
      })
      break
    case 'gameOver':
      playSound(scene, 'gameOver')
      break
    case 'popBeat':
    case 'rowPush':
    case 'levelUp':
      break
  }
}
