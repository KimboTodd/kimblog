import * as Phaser from 'phaser'
import type { Position } from '../../../lib/dropchain/types'
import { BRACKET_WIDTH } from '../ui/BoardView'
import { drawBombIcon } from '../ui/bombIcon'
import { CELL, cellCenterX, cellCenterY } from '../ui/layout'
import { cellFill, linkOrange, linkYellow } from '../ui/palette'
import { reducedEffects } from './effects'

/** Depth over the tiles, under the burst particles. */
const BOMB_DEPTH = 8
const WHITE = 0xffffff
const SPARK_COLORS = [linkYellow, linkOrange, WHITE]
const SPARK_EVERY_MS = 70
const POP_MS = 160
/** The icon's half-size: with its outline it fills about 78% of the cell. */
const ICON_HALF = CELL * 0.34

/**
 * The bomb that appears on the board before it blows: the target cell turns
 * into the wheel's bomb (white, green outline, sparking fuse). It is just a
 * change of the cell, no flight from the wheel.
 */
export class BombCell {
  private root: Phaser.GameObjects.Container | null = null
  private timer: Phaser.Time.TimerEvent | null = null

  constructor(private readonly scene: Phaser.Scene) {}

  /** Whether a bomb is showing (for the test API). */
  get showing(): boolean {
    return this.root !== null
  }

  /** The cell at `at` becomes a bomb. Reduced effects: no pop, no sparks. */
  show(at: Position): void {
    this.clear()
    const g = this.scene.add.graphics()
    // A dark cell over the link below, so only the bomb reads.
    g.fillStyle(cellFill, 1)
    g.fillRect(-CELL / 2, -CELL / 2, CELL, CELL)
    const tip = drawBombIcon(g, 0, 0, ICON_HALF, BRACKET_WIDTH)
    const root = this.scene.add
      .container(cellCenterX(at.x), cellCenterY(at.y), [g])
      .setDepth(BOMB_DEPTH)
    this.root = root
    if (reducedEffects()) return
    root.setScale(0.6)
    this.scene.tweens.add({
      targets: root,
      scale: 1,
      duration: POP_MS,
      ease: 'Back.easeOut',
    })
    this.timer = this.scene.time.addEvent({
      delay: SPARK_EVERY_MS,
      loop: true,
      callback: () => this.spark(root, tip),
    })
  }

  /** One spark flying up from the fuse tip, fading. */
  private spark(
    root: Phaser.GameObjects.Container,
    tip: { x: number; y: number },
  ): void {
    const color = SPARK_COLORS[Math.floor(Math.random() * SPARK_COLORS.length)]
    const dot = this.scene.add.circle(tip.x, tip.y, 3, color)
    root.add(dot)
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.4
    const reach = 14 + Math.random() * 12
    this.scene.tweens.add({
      targets: dot,
      x: tip.x + Math.cos(angle) * reach,
      y: tip.y + Math.sin(angle) * reach,
      alpha: 0,
      scale: 0.4,
      duration: 280,
      onComplete: () => dot.destroy(),
    })
  }

  /** The bomb goes (the blast takes the cell). */
  clear(): void {
    this.timer?.remove()
    this.timer = null
    if (!this.root) return
    this.scene.tweens.killTweensOf(this.root)
    this.root.destroy()
    this.root = null
  }
}
