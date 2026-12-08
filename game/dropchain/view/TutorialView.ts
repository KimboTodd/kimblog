import type * as Phaser from 'phaser'
import type { InputMode, TutorialStep } from '../../../lib/dropchain/types'
import { addButton } from './Button'
import {
  BOARD_LEFT,
  BOARD_WIDTH,
  CELL,
  COLORS,
  cellCenterX,
  cellTop,
  GAP,
  ROWS,
  TUTORIAL_PANEL,
} from './layout'

const PAD_X = 24

/**
 * Tutorial overlay: a panel over the (empty) top rows of the board with the
 * step count, a SKIP button and the prompt, plus a pulsing outline on the
 * column to aim at. Not interactive except SKIP, so column taps still aim.
 */
export class TutorialView {
  private readonly scene: Phaser.Scene
  private readonly root: Phaser.GameObjects.Container
  private readonly header: Phaser.GameObjects.Text
  private readonly prompt: Phaser.GameObjects.Text
  private readonly marker: Phaser.GameObjects.Rectangle

  constructor(scene: Phaser.Scene, onSkip: () => void) {
    this.scene = scene
    const { top, height, skip } = TUTORIAL_PANEL
    const style = (size: number): Phaser.Types.GameObjects.Text.TextStyle => ({
      fontFamily: 'VT323, monospace',
      fontSize: `${size}px`,
      color: COLORS.greenText,
    })

    const markerTop = cellTop(0) - GAP
    const markerHeight = cellTop(ROWS - 1) + CELL + GAP - markerTop
    this.marker = scene.add
      .rectangle(0, markerTop + markerHeight / 2, CELL + 2 * GAP, markerHeight)
      .setFillStyle(COLORS.green, 0.12)
      .setStrokeStyle(3, COLORS.green, 1)
      .setDepth(4)
      .setVisible(false)

    const bg = scene.add
      .rectangle(
        BOARD_LEFT + BOARD_WIDTH / 2,
        top + height / 2,
        BOARD_WIDTH,
        height,
      )
      .setFillStyle(COLORS.background, 0.94)
      .setStrokeStyle(2, COLORS.green, 1)
    this.header = scene.add
      .text(BOARD_LEFT + PAD_X, skip.y, '', {
        ...style(28),
        fontStyle: 'bold',
      })
      .setOrigin(0, 0.5)
    const button = addButton(
      scene,
      skip.x,
      skip.y,
      skip.width,
      skip.height,
      'SKIP',
      onSkip,
      30,
    )
    this.prompt = scene.add.text(
      BOARD_LEFT + PAD_X,
      skip.y + skip.height / 2 + 16,
      '',
      {
        ...style(28),
        lineSpacing: 8,
        wordWrap: { width: BOARD_WIDTH - 2 * PAD_X, useAdvancedWrap: true },
      },
    )
    this.root = scene.add
      .container(0, 0, [bg, this.header, button.bg, button.label, this.prompt])
      .setDepth(5)
      .setVisible(false)
  }

  /** Shows step `index` (0-based) of `total`, worded for `mode`. */
  show(step: TutorialStep, index: number, total: number, mode: InputMode) {
    this.header.setText(`TUTORIAL ${index + 1}/${total}  ${step.title}`)
    this.setPrompt(step, mode)
    this.root.setVisible(true)
    this.marker.setX(cellCenterX(step.target)).setVisible(true).setAlpha(1)
    // Board renders kill all tweens, so (re)start the pulse on every step.
    this.scene.tweens.killTweensOf(this.marker)
    this.scene.tweens.add({
      targets: this.marker,
      alpha: 0.45,
      duration: 500,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    })
  }

  setPrompt(step: TutorialStep, mode: InputMode): void {
    this.prompt.setText(step.prompt[mode].toUpperCase())
  }

  hide(): void {
    this.scene.tweens.killTweensOf(this.marker)
    this.marker.setVisible(false)
    this.root.setVisible(false)
  }
}
