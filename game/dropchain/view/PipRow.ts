import type * as Phaser from 'phaser'
import { PIP_COUNT } from '../../../lib/dropchain/pips'
import { COLORS, HUD, type Orientation } from './layout'

/** Pulse: scale up and back, twice (about 2 s^-1 pulses, well under 3 flashes/s). */
const PULSE_SCALE = 1.2
const PULSE_MS = 160

/**
 * The row-push countdown: one pip per drop left until the next push, filled
 * while the drop is still to come. Drawn in a container centered on the row
 * so the warning pulse scales it in place.
 */
export class PipRow {
  private readonly row: Phaser.GameObjects.Container
  private readonly gfx: Phaser.GameObjects.Graphics
  private remaining = PIP_COUNT
  private orientation: Orientation = 'portrait'

  constructor(private readonly scene: Phaser.Scene) {
    this.gfx = scene.add.graphics()
    this.row = scene.add.container(0, 0, [this.gfx])
  }

  place(orientation: Orientation): void {
    this.orientation = orientation
    const { x, y, radius, spacing } = HUD[orientation].pips
    const width = (PIP_COUNT - 1) * spacing
    this.row.setPosition(x + width / 2, y)
    this.draw(radius, spacing)
  }

  /** Fills `remaining` pips, from the left. */
  set(remaining: number): void {
    this.remaining = remaining
    const { radius, spacing } = HUD[this.orientation].pips
    this.draw(radius, spacing)
  }

  /** A brief pulse. Tween-driven, so pausing the scene freezes it. */
  pulse(): void {
    this.scene.tweens.killTweensOf(this.row)
    this.row.setScale(1)
    this.scene.tweens.add({
      targets: this.row,
      scale: PULSE_SCALE,
      duration: PULSE_MS,
      yoyo: true,
      repeat: 1,
      ease: 'Sine.easeInOut',
    })
  }

  private draw(radius: number, spacing: number): void {
    const half = ((PIP_COUNT - 1) * spacing) / 2
    this.gfx.clear()
    for (let i = 0; i < PIP_COUNT; i++) {
      const x = i * spacing - half
      if (i < this.remaining) {
        this.gfx.fillStyle(COLORS.green, 1).fillCircle(x, 0, radius)
      } else {
        this.gfx.lineStyle(2, COLORS.green, 0.4).strokeCircle(x, 0, radius - 1)
      }
    }
  }
}
