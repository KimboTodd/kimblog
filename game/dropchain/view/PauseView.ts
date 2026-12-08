import type * as Phaser from 'phaser'
import {
  BOARD_BOTTOM,
  BOARD_TOP,
  COLORS,
  GAME_HEIGHT,
  GAME_WIDTH,
} from './layout'

/**
 * "Tap to resume" cover drawn over the whole canvas (above the HUD, so a
 * tap anywhere resumes and never reaches a button underneath).
 */
export class PauseView {
  private readonly root: Phaser.GameObjects.Container

  constructor(scene: Phaser.Scene, onResume: () => void) {
    const cx = GAME_WIDTH / 2
    const cy = (BOARD_TOP + BOARD_BOTTOM) / 2
    const text = (size: number): Phaser.Types.GameObjects.Text.TextStyle => ({
      fontFamily: 'VT323, monospace',
      fontSize: `${size}px`,
      color: COLORS.greenText,
      align: 'center',
    })
    // Larger than any layout's world, so it covers the canvas in both orientations.
    const cover = scene.add
      .rectangle(cx, GAME_HEIGHT / 2, 4 * GAME_WIDTH, 4 * GAME_HEIGHT)
      .setFillStyle(COLORS.background, 0.88)
      .setInteractive()
    cover.on('pointerdown', onResume)
    const title = scene.add
      .text(cx, cy - 50, 'PAUSED', { ...text(72), fontStyle: 'bold' })
      .setOrigin(0.5)
    const hint = scene.add
      .text(cx, cy + 50, 'TAP TO RESUME', text(40))
      .setOrigin(0.5)
    this.root = scene.add
      .container(0, 0, [cover, title, hint])
      .setDepth(20)
      .setVisible(false)
  }

  show(): void {
    this.root.setVisible(true)
  }

  hide(): void {
    this.root.setVisible(false)
  }
}
