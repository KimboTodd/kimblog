/**
 * Cue -> visual effect. Owner: graphics. Maps game cues to the board shake,
 * the level-up flash, the "+points" pops and the meter pulse, and applies the
 * reduced-effects rules to the shake and flash. Presets and pure maths stay in
 * `../effects.ts`; BoardView and Hud do the drawing. No scene logic: the scene
 * only emits cues (see `../cues.ts`).
 */
import * as Phaser from 'phaser'
import type { Cue, CueCell } from '../cues'
import {
  FLASH,
  glowActive,
  glowFor,
  MIN_FLASH_GAP_MS,
  reducedEffects,
  type ShakeKind,
  shakeFor,
  shakeVector,
} from '../effects'
import type { BoardView } from '../view/BoardView'
import type { CameraRig } from '../view/cameras'
import type { Hud } from '../view/Hud'
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../view/layout'

/** The cascade beat ("CHAIN ×n") that shakes the screen. */
export const CHAIN_SHAKE_AT = 3

export class CueFx {
  /** Camera shakes started so far (for the test API). */
  shakes = 0
  /** Level-up flashes shown so far (for the test API). */
  flashes = 0
  /** Scored-link glow groups shown so far (for the test API). */
  glows = 0
  private lastFlashAt = Number.NEGATIVE_INFINITY
  /** Faint tint over the canvas for the flash (under the pause cover). */
  private readonly flashCover: Phaser.GameObjects.Rectangle

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly rig: CameraRig,
    private readonly board: BoardView,
    private readonly hud: Hud,
  ) {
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

  /** Shows whatever `cue` calls for; most cues have no visual effect. */
  show(cue: Cue): void {
    switch (cue.type) {
      case 'beat':
        // One shake per cascade, when the chain reaches 3 links.
        if (cue.n === CHAIN_SHAKE_AT) this.shake('chain')
        break
      case 'popBeat':
        this.board.pop(cue.cells, cue.points, cue.n)
        this.glow(cue.cells, cue.n)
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
      default:
        break
    }
  }

  /**
   * A short camera shake. Skipped with reduced effects. `force` stays off, so
   * a shake already running is not restarted or stacked.
   */
  private shake(kind: ShakeKind): void {
    const camera = this.rig.board
    if (reducedEffects() || camera.shakeEffect.isRunning) return
    const { duration } = shakeFor(kind)
    const { x, y } = shakeVector(kind, camera.width, camera.height)
    camera.shake(duration, new Phaser.Math.Vector2(x, y), false)
    this.shakes += 1
  }

  /**
   * A soft glow on the scored cells: one filter group per beat, quieter on
   * early beats. Skipped when the glow setting is off or effects are reduced.
   */
  private glow(cells: CueCell[], n: number): void {
    if (!glowActive()) return
    const { strength, alpha } = glowFor(n)
    if (this.board.halo(cells, strength, alpha)) this.glows += 1
  }

  /** A brief faint flash over the canvas; at most 3 a second. */
  private flash(): void {
    if (reducedEffects()) return
    if (this.scene.time.now - this.lastFlashAt < MIN_FLASH_GAP_MS) return
    this.lastFlashAt = this.scene.time.now
    this.flashes += 1
    this.scene.tweens.killTweensOf(this.flashCover)
    this.flashCover.setAlpha(FLASH.alpha)
    this.scene.tweens.add({
      targets: this.flashCover,
      alpha: 0,
      duration: FLASH.duration,
    })
  }
}
