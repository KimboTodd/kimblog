import type * as Phaser from 'phaser'
import type {
  DiceMeter as Meter,
  Orientation,
} from '../../../lib/dropchain/types'
import { reducedEffects } from '../fx/effects'
import { COLORS, HUD } from './layout'
import { powerDieBlock, powerPip } from './palette'

/** Pip centres on the die's face (fractions of half its size): the "5". */
const QUINCUNX: readonly [number, number][] = [
  [-0.5, -0.5],
  [0.5, -0.5],
  [0, 0],
  [-0.5, 0.5],
  [0.5, 0.5],
]
const POP_SCALE = 1.25
const POP_MS = 140
const ROLL_MS = 90

/**
 * The dice meter: a die face with five pip slots (the "5"). One pip fills per
 * level gained; when all five fill the die rolls and the next link is a power
 * piece. Drawn in a container centred on the die so pops and rolls scale it
 * in place. Tween-driven, so pausing the scene freezes it.
 */
export class DiceMeter {
  private readonly die: Phaser.GameObjects.Container
  private readonly gfx: Phaser.GameObjects.Graphics
  private meter: Meter = { filled: 0, total: QUINCUNX.length, full: false }
  private orientation: Orientation = 'portrait'

  constructor(private readonly scene: Phaser.Scene) {
    this.gfx = scene.add.graphics()
    this.die = scene.add.container(0, 0, [this.gfx])
  }

  place(orientation: Orientation): void {
    this.orientation = orientation
    const { x, y } = HUD[orientation].dice
    this.die.setPosition(x, y)
    this.draw()
  }

  /** Draws `meter`; a pip filled since the last call pops. */
  set(meter: Meter): void {
    const grew = meter.filled > this.meter.filled
    this.meter = meter
    this.draw()
    if (grew) this.pop()
  }

  /** The die rolls: a quick flip about its vertical axis, twice. */
  roll(): void {
    this.scene.tweens.killTweensOf(this.die)
    this.die.setScale(1)
    if (reducedEffects()) {
      this.pop()
      return
    }
    this.scene.tweens.add({
      targets: this.die,
      scaleX: 0.05,
      duration: ROLL_MS,
      yoyo: true,
      repeat: 1,
      ease: 'Sine.easeInOut',
    })
  }

  private pop(): void {
    this.scene.tweens.killTweensOf(this.die)
    this.die.setScale(POP_SCALE)
    this.scene.tweens.add({
      targets: this.die,
      scale: 1,
      duration: POP_MS,
      ease: 'Back.easeOut',
    })
  }

  private draw(): void {
    const { size } = HUD[this.orientation].dice
    const half = size / 2
    const radius = size * 0.09
    this.gfx.clear()
    this.gfx
      .fillStyle(this.meter.full ? powerDieBlock : COLORS.background, 1)
      .fillRoundedRect(-half, -half, size, size, size * 0.18)
      .lineStyle(2, COLORS.green, 0.9)
      .strokeRoundedRect(-half, -half, size, size, size * 0.18)
    QUINCUNX.forEach(([fx, fy], i) => {
      const filled = i < this.meter.filled
      if (filled) {
        this.gfx
          .fillStyle(this.meter.full ? powerPip : COLORS.green, 1)
          .fillCircle(fx * half, fy * half, radius)
      } else {
        this.gfx
          .lineStyle(2, COLORS.green, 0.4)
          .strokeCircle(fx * half, fy * half, radius)
      }
    })
  }
}
