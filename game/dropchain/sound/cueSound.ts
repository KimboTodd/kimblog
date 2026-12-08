/**
 * Cue -> sound. Owner: sound. The one place that maps game cues to samples,
 * rates and gains, and the one place that turns a beat number into a ladder
 * pitch. Low-level playback, loading and settings stay in `../audio.ts`.
 * No scene logic: the scene only emits cues (see `Cue`).
 */

import type * as Phaser from 'phaser'
import type { Cue, LadderInfo } from '../../../lib/dropchain/types'
import { playBeat, playSound } from './audio'
import { ladderRate, ladderStep } from './ladder'
/**
 * The move tick: placeholder, the 'step' sound higher and quieter. The user
 * will author a real 8-bit move sound in ChipTone to replace it.
 */
export const MOVE_TICK_RATE = 1.6
export const MOVE_TICK_GAIN = 0.35

/** The full-meter warning: a short quiet tick. */
const WARN_GAIN = 0.6
const WARN_RATE = 1.8

/**
 * Power sounds reuse the closest existing samples until new ones are authored:
 * the ready fanfare and the blast are the break sample (high and at the
 * ladder's lowest note), the strike a fast zap of the step sound, and the
 * scramble a rattle of three quick ticks.
 */
export const POWER_READY_RATE = 2.2
export const STRIKE_RATE = 2.4
export const RATTLE_RATES: readonly number[] = [1.5, 1.9, 1.7]
export const RATTLE_GAP_MS = 60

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
    case 'powerReady':
      playSound(scene, 'score', { rate: POWER_READY_RATE, label: 'power' })
      break
    case 'blast':
      playSound(scene, 'score', { rate: ladderRate(1), label: 'power' })
      break
    case 'strike':
      playSound(scene, 'step', { rate: STRIKE_RATE, label: 'power' })
      break
    case 'scramble':
      // The clock is the scene's, so a pause freezes the rattle.
      RATTLE_RATES.forEach((rate, i) => {
        scene.time.delayedCall(i * RATTLE_GAP_MS, () =>
          playSound(scene, 'step', { rate, label: 'power' }),
        )
      })
      break
    case 'popBeat':
    case 'rowPush':
    case 'levelUp':
      break
  }
}
