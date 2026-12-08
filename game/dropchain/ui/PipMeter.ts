import type * as Phaser from 'phaser'
import { pipMeter } from '../../../lib/dropchain/pips'
import type {
  PipMeter as Meter,
  Orientation,
} from '../../../lib/dropchain/types'
import { COLORS, HUD } from './layout'

/** Pulse: the bar swells vertically and back, twice (well under 3 flashes/s). */
const PULSE_SCALE_Y = 1.7
const PULSE_MS = 160

/**
 * The row-push fill meter under the board: a segmented bar of seven
 * boxes, one per column, that fills as links enter play. Drawn in a
 * container centered on the bar so the warning pulse scales it in place.
 */
export class PipMeter {
  private readonly bar: Phaser.GameObjects.Container
  private readonly gfx: Phaser.GameObjects.Graphics
  private meter: Meter = pipMeter(0)
  private orientation: Orientation = 'portrait'

  constructor(private readonly scene: Phaser.Scene) {
    this.gfx = scene.add.graphics()
    this.bar = scene.add.container(0, 0, [this.gfx])
  }

  place(orientation: Orientation): void {
    this.orientation = orientation
    const { x, y, width } = HUD[orientation].meter
    this.bar.setPosition(x + width / 2, y)
    this.draw()
  }

  /** Draws `filled` of `total` segments, from the left. */
  set(meter: Meter): void {
    this.meter = meter
    this.draw()
  }

  /** A brief pulse. Tween-driven, so pausing the scene freezes it. */
  pulse(): void {
    this.scene.tweens.killTweensOf(this.bar)
    this.bar.setScale(1)
    this.scene.tweens.add({
      targets: this.bar,
      scaleY: PULSE_SCALE_Y,
      duration: PULSE_MS,
      yoyo: true,
      repeat: 1,
      ease: 'Sine.easeInOut',
    })
  }

  private draw(): void {
    const { width, height, gap } = HUD[this.orientation].meter
    const { filled, total } = this.meter
    const slot = (width - (total - 1) * gap) / total
    this.gfx.clear()
    for (let i = 0; i < total; i++) {
      const x = -width / 2 + i * (slot + gap)
      if (i < filled) {
        this.gfx
          .fillStyle(COLORS.green, 1)
          .fillRect(x, -height / 2, slot, height)
      } else {
        this.gfx
          .lineStyle(2, COLORS.green, 0.4)
          .strokeRect(x + 1, -height / 2 + 1, slot - 2, height - 2)
      }
    }
  }
}
