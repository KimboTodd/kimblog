import type * as Phaser from 'phaser'
import {
  BOARD_BOTTOM,
  BOARD_LEFT,
  BOARD_TOP,
  BOARD_WIDTH,
  COLORS,
  GAME_WIDTH,
} from './layout'

export type Stats = { score: number; level: number; linksDropped: number }

const STAT_Y = 60

/** In-canvas HUD: stats above the board and a title/game-over overlay. */
export class Hud {
  private readonly score: Phaser.GameObjects.Text
  private readonly level: Phaser.GameObjects.Text
  private readonly links: Phaser.GameObjects.Text
  private readonly overlay: Phaser.GameObjects.Container
  private readonly title: Phaser.GameObjects.Text
  private readonly subtitle: Phaser.GameObjects.Text

  constructor(scene: Phaser.Scene) {
    const stat: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: 'monospace',
      fontSize: '34px',
      color: COLORS.greenText,
    }
    this.score = scene.add.text(BOARD_LEFT, STAT_Y, '', stat).setOrigin(0, 0.5)
    this.level = scene.add.text(GAME_WIDTH / 2, STAT_Y, '', stat).setOrigin(0.5)
    this.links = scene.add
      .text(BOARD_LEFT + BOARD_WIDTH, STAT_Y, '', stat)
      .setOrigin(1, 0.5)

    const cx = GAME_WIDTH / 2
    const height = BOARD_BOTTOM - BOARD_TOP
    const backdrop = scene.add
      .rectangle(cx, BOARD_TOP + height / 2, BOARD_WIDTH + 16, height + 16)
      .setFillStyle(COLORS.background, 0.88)
      .setStrokeStyle(4, COLORS.green, 1)
    this.title = scene.add
      .text(cx, BOARD_TOP + 220, '', {
        fontFamily: 'monospace',
        fontSize: '72px',
        fontStyle: 'bold',
        color: COLORS.greenText,
      })
      .setOrigin(0.5)
    this.subtitle = scene.add
      .text(cx, BOARD_TOP + 330, '', {
        fontFamily: 'monospace',
        fontSize: '36px',
        color: COLORS.greenText,
        align: 'center',
      })
      .setOrigin(0.5)
    this.overlay = scene.add
      .container(0, 0, [backdrop, this.title, this.subtitle])
      .setDepth(10)
      .setVisible(false)
  }

  /** The overlay container, so callers can add their own children. */
  get overlayLayer(): Phaser.GameObjects.Container {
    return this.overlay
  }

  setStats({ score, level, linksDropped }: Stats): void {
    this.score.setText(`SCORE ${score}`)
    this.level.setText(`LVL ${level}`)
    this.links.setText(`LINK ${linksDropped}`)
  }

  showOverlay(title: string, subtitle: string): void {
    this.title.setText(title)
    this.subtitle.setText(subtitle)
    this.overlay.setVisible(true)
  }

  hideOverlay(): void {
    this.overlay.setVisible(false)
  }
}
