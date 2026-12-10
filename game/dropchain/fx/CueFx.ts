/**
 * Cue -> visual effect. Owner: graphics. Maps game cues to the board shake,
 * the level-up flash, the meter pulse, and applies the
 * reduced-effects rules to the shake and flash. Presets and pure maths stay in
 * `../effects.ts`; BoardView and Hud do the drawing. No scene logic: the scene
 * only emits cues (see `Cue`).
 */

import * as Phaser from 'phaser'
import type { Cue, Position, ShakeKind } from '../../../lib/dropchain/types'
import type { BoardView } from '../ui/BoardView'
import type { CameraRig } from '../ui/CameraRig'
import type { Hud } from '../ui/Hud'
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../ui/layout'
import { BombCell } from './BombCell'
import {
  CHAIN_SHAKE_AT,
  escalation,
  FLASH,
  glowActive,
  glowFor,
  MAX_SHAKE_PX,
  MIN_FLASH_GAP_MS,
  reducedEffects,
  shakeFor,
  shakeVector,
} from './effects'
import { hapticFor, vibrate } from './haptics'

/**
 * The chain shake's ceiling at beat 10: the 6 px offset cap on the width, so
 * the shake grows until the cap rather than past it.
 */
const CHAIN_SHAKE_TOP = MAX_SHAKE_PX / GAME_WIDTH

/** A power's white flash, and the burst size it gets (a mid-chain burst). */
const WHITE = 0xffffff
const BLAST_BURST_BEAT = 4

export class CueFx {
  /** Camera shakes started so far (for the test API). */
  shakes = 0
  /** Level-up flashes shown so far (for the test API). */
  flashes = 0
  /** Scored-link glow groups shown so far (for the test API). */
  glows = 0
  /** Particles launched so far (for the test API). */
  particles = 0
  /** Haptic buzzes fired so far, whether or not the device vibrates (for the test API). */
  vibrations = 0
  /** Power cues shown so far, by type (for the test API). */
  powerCues = { powerRoll: 0, blast: 0, strike: 0, scramble: 0 }
  /** Whether the current cascade has buzzed already. */
  private buzzed = false
  private lastFlashAt = Number.NEGATIVE_INFINITY
  private readonly bomb: BombCell
  /** Faint tint over the canvas for the flash (under the pause cover). */
  private readonly flashCover: Phaser.GameObjects.Rectangle

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly rig: CameraRig,
    private readonly board: BoardView,
    private readonly hud: Hud,
  ) {
    this.bomb = new BombCell(scene)
    this.flashCover = rig.build('hud', () =>
      scene.add
        .rectangle(
          GAME_WIDTH / 2,
          GAME_HEIGHT / 2,
          4 * GAME_WIDTH,
          4 * GAME_HEIGHT,
        )
        .setFillStyle(COLORS.green, 1)
        .setAlpha(0)
        .setDepth(15),
    )
  }

  /** Zeroes every count and the buzz and flash state (for the test API's reset). */
  resetCounts(): void {
    this.shakes = 0
    this.flashes = 0
    this.glows = 0
    this.particles = 0
    this.vibrations = 0
    this.powerCues = { powerRoll: 0, blast: 0, strike: 0, scramble: 0 }
    this.buzzed = false
    this.lastFlashAt = Number.NEGATIVE_INFINITY
    this.bomb.clear()
  }

  /** Shows whatever `cue` calls for; most cues have no visual effect. */
  show(cue: Cue): void {
    this.buzz(cue)
    switch (cue.type) {
      case 'beat':
        // A shake from the third link on, a little harder each beat to beat 10.
        if (cue.n >= CHAIN_SHAKE_AT)
          this.shake('chain', this.chainIntensity(cue.n))
        break
      case 'popBeat':
        this.glow(cue.cells, cue.n)
        this.burst(cue.cells, cue.n)
        break
      case 'pushWarn':
        this.hud.warnPush()
        break
      case 'rowPush':
        this.shake('rowPush')
        break
      case 'gameOver':
        this.shake('gameOver')
        break
      case 'levelUp':
        this.flash()
        break
      case 'powerRoll':
        this.powerCues.powerRoll += 1
        break
      case 'bomb':
        this.bomb.show(cue.at)
        break
      case 'blast':
        this.bomb.clear()
        this.powerCues.blast += 1
        this.shake('blast')
        this.flash(WHITE)
        this.burst(cue.cells, BLAST_BURST_BEAT)
        break
      case 'strike':
        this.powerCues.strike += 1
        this.shake('strike')
        if (!reducedEffects()) this.board.strikeBolt(cue.x)
        this.flash(WHITE)
        this.burst(cue.cells, BLAST_BURST_BEAT)
        break
      case 'scramble':
        this.powerCues.scramble += 1
        break
      default:
        break
    }
  }

  /** A short buzz for a big chain or a level-up; skipped with reduced effects. */
  private buzz(cue: Cue): void {
    const { ms, buzzed } = hapticFor(cue, this.buzzed)
    this.buzzed = buzzed
    if (ms === 0 || reducedEffects()) return
    this.vibrations += 1
    vibrate(ms)
  }

  /** The chain shake for beat `n`: the preset at CHAIN_SHAKE_AT, rising to the top by beat 10. */
  private chainIntensity(n: number): number {
    const low = shakeFor('chain').intensity
    return low + (CHAIN_SHAKE_TOP - low) * escalation(n, CHAIN_SHAKE_AT)
  }

  /**
   * A short camera shake. Skipped with reduced effects. `force` stays off, so
   * a shake already running is not restarted or stacked.
   */
  private shake(kind: ShakeKind, intensity?: number): void {
    const camera = this.rig.board
    if (reducedEffects() || camera.shakeEffect.isRunning) return
    const { duration } = shakeFor(kind)
    const { x, y } = shakeVector(kind, camera.width, camera.height, intensity)
    camera.shake(duration, new Phaser.Math.Vector2(x, y), false)
    this.shakes += 1
  }

  /**
   * A soft glow on the scored cells: one filter group per beat, quieter on
   * early beats. Skipped when the glow setting is off or effects are reduced.
   */
  private glow(cells: Position[], n: number): void {
    if (!glowActive()) return
    const { strength, alpha } = glowFor(n)
    if (this.board.halo(cells, strength, alpha)) this.glows += 1
  }

  /**
   * A particle burst per scored cell. Follows the glow gate: off with reduced
   * effects, and off on a low-end device unless the glow setting is on.
   */
  private burst(cells: Position[], n: number): void {
    if (!glowActive()) return
    this.particles += this.board.burst(cells, n)
  }

  /** A brief faint flash over the canvas (green, or `color`); at most 3 a second. */
  private flash(color: number = COLORS.green): void {
    if (reducedEffects()) return
    if (this.scene.time.now - this.lastFlashAt < MIN_FLASH_GAP_MS) return
    this.lastFlashAt = this.scene.time.now
    this.flashes += 1
    this.scene.tweens.killTweensOf(this.flashCover)
    this.flashCover.setFillStyle(color, 1).setAlpha(FLASH.alpha)
    this.scene.tweens.add({
      targets: this.flashCover,
      alpha: 0,
      duration: FLASH.duration,
    })
  }
}
