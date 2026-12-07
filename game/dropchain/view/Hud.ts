import type * as Phaser from 'phaser'
import type { Action } from '../input/controls'
import { addButton, type Button } from './Button'
import {
  BOARD_BOTTOM,
  BOARD_LEFT,
  BOARD_TOP,
  BOARD_WIDTH,
  COLORS,
  GAME_WIDTH,
  START_BUTTON,
} from './layout'

export type Stats = { score: number; level: number; linksDropped: number }

export type HudHandlers = {
  act: (action: Action) => boolean
  showInstructions: () => void
}

const STAT_Y = 60
const HINT_Y = BOARD_BOTTOM + 56
const PAD_Y = BOARD_BOTTOM + 170
const PAD_HEIGHT = 150
const HELP_Y = BOARD_BOTTOM + 305

/**
 * In-canvas HUD: stats above the board, the ◀ DROP ▶ pad and help button
 * below it, and a title/game-over overlay with a start button.
 */
export class Hud {
  private readonly score: Phaser.GameObjects.Text
  private readonly stats: Phaser.GameObjects.Text
  private readonly overlay: Phaser.GameObjects.Container
  private readonly title: Phaser.GameObjects.Text
  private readonly subtitle: Phaser.GameObjects.Text
  private readonly startButton: Button

  constructor(scene: Phaser.Scene, { act, showInstructions }: HudHandlers) {
    const text = (size: number): Phaser.Types.GameObjects.Text.TextStyle => ({
      fontFamily: 'monospace',
      fontSize: `${size}px`,
      color: COLORS.greenText,
      align: 'center',
    })
    const right = BOARD_LEFT + BOARD_WIDTH
    const cx = GAME_WIDTH / 2

    this.score = scene.add
      .text(BOARD_LEFT, STAT_Y, '', text(34))
      .setOrigin(0, 0.5)
    this.stats = scene.add.text(right, STAT_Y, '', text(34)).setOrigin(1, 0.5)

    scene.add
      .text(
        cx,
        HINT_Y,
        'TAP A COLUMN TO AIM, TAP AGAIN TO DROP\nKEYS: ← → MOVE   ↓ DROP   S START',
        { ...text(22), lineSpacing: 10 },
      )
      .setOrigin(0.5)
      .setAlpha(0.75)

    const side = 180
    const gap = 20
    const dropWidth = BOARD_WIDTH - 2 * (side + gap)
    addButton(scene, BOARD_LEFT + side / 2, PAD_Y, side, PAD_HEIGHT, '◀', () =>
      act('left'),
    )
    addButton(scene, cx, PAD_Y, dropWidth, PAD_HEIGHT, 'DROP', () =>
      act('drop'),
    )
    addButton(scene, right - side / 2, PAD_Y, side, PAD_HEIGHT, '▶', () =>
      act('right'),
    )
    addButton(scene, cx, HELP_Y, 320, 70, 'HOW TO PLAY', showInstructions, 28)

    const height = BOARD_BOTTOM - BOARD_TOP
    // Interactive so taps on the overlay never reach the board underneath.
    const backdrop = scene.add
      .rectangle(cx, BOARD_TOP + height / 2, BOARD_WIDTH + 16, height + 16)
      .setFillStyle(COLORS.background, 0.9)
      .setStrokeStyle(4, COLORS.green, 1)
      .setInteractive()
    this.title = scene.add
      .text(cx, BOARD_TOP + 220, '', { ...text(72), fontStyle: 'bold' })
      .setOrigin(0.5)
    this.subtitle = scene.add
      .text(cx, BOARD_TOP + 330, '', text(36))
      .setOrigin(0.5)
    this.startButton = addButton(
      scene,
      START_BUTTON.x,
      START_BUTTON.y,
      360,
      120,
      '',
      () => act('start'),
    )
    this.overlay = scene.add
      .container(0, 0, [
        backdrop,
        this.title,
        this.subtitle,
        this.startButton.bg,
        this.startButton.label,
      ])
      .setDepth(10)
      .setVisible(false)
  }

  setStats({ score, level, linksDropped }: Stats): void {
    this.score.setText(`SCORE ${score}`)
    this.stats.setText(`LVL ${level}  LINK ${linksDropped}`)
  }

  showOverlay(title: string, subtitle: string, button: string): void {
    this.title.setText(title)
    this.subtitle.setText(subtitle)
    this.startButton.label.setText(button)
    this.overlay.setVisible(true)
  }

  hideOverlay(): void {
    this.overlay.setVisible(false)
  }
}
