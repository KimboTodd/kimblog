import type * as Phaser from 'phaser'
import type { PipMeter as Meter } from '../../../lib/dropchain/pips'
import type { Action } from '../input/controls'
import { addButton, type Button } from './Button'
import {
  BOARD_BOTTOM,
  BOARD_LEFT,
  BOARD_TOP,
  BOARD_WIDTH,
  COLORS,
  GAME_WIDTH,
  HUD,
  type Orientation,
  START_BUTTON,
} from './layout'
import { PipMeter } from './PipMeter'

/** Overlay offsets from the board top (the button's top edge is at 440). */
const DETAIL_TOP = 270
const DETAIL_LIFT = 90

export type Stats = { score: number; level: number; linksDropped: number }

export type HudHandlers = {
  act: (action: Action) => boolean
  showInstructions: () => void
  toggleMute: () => void
  toggleEffects: () => void
}

/**
 * In-canvas HUD: stats, the ◀ DROP ▶ pad, the help button and a title or
 * game-over overlay with a start button. `place` lays it out for an
 * orientation: below the board in portrait, in a side column in landscape.
 */
export class Hud {
  private readonly score: Phaser.GameObjects.Text
  private readonly stats: Phaser.GameObjects.Text
  private readonly overlay: Phaser.GameObjects.Container
  private readonly title: Phaser.GameObjects.Text
  private readonly subtitle: Phaser.GameObjects.Text
  private readonly detail: Phaser.GameObjects.Text
  private readonly startButton: Button
  private readonly help: Button
  private readonly mute: Button
  private readonly fx: Button
  private readonly pips: PipMeter
  private readonly hint: Phaser.GameObjects.Text
  private readonly pad: { left: Button; drop: Button; right: Button }

  constructor(
    scene: Phaser.Scene,
    { act, showInstructions, toggleMute, toggleEffects }: HudHandlers,
  ) {
    const text = (size: number): Phaser.Types.GameObjects.Text.TextStyle => ({
      fontFamily: 'monospace',
      fontSize: `${size}px`,
      color: COLORS.greenText,
      align: 'center',
    })
    const cx = GAME_WIDTH / 2

    this.score = scene.add.text(0, 0, '', text(30))
    this.stats = scene.add.text(0, 0, '', text(30))
    // Low-key help in the top bar; opens the instructions overlay.
    this.help = addButton(scene, 0, 0, 1, 1, '?', showInstructions, 36)
    this.help.bg.setStrokeStyle(2, COLORS.green, 0.6)
    this.help.label.setAlpha(0.8)

    this.pips = new PipMeter(scene)
    this.mute = addButton(scene, 0, 0, 1, 1, '♪', toggleMute, 36)
    this.mute.bg.setStrokeStyle(2, COLORS.green, 0.6)

    this.fx = addButton(scene, 0, 0, 1, 1, 'FX ON', toggleEffects, 32)
    this.fx.bg.setStrokeStyle(2, COLORS.green, 0.6)

    this.hint = scene.add
      .text(0, 0, '', { ...text(22), lineSpacing: 10 })
      .setOrigin(0.5)
      .setAlpha(0.75)

    this.pad = {
      left: addButton(scene, 0, 0, 1, 1, '◀', () => act('left')),
      drop: addButton(scene, 0, 0, 1, 1, 'DROP', () => act('drop')),
      right: addButton(scene, 0, 0, 1, 1, '▶', () => act('right')),
    }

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
    // Game-over bests: four lines between the subtitle and the button.
    this.detail = scene.add
      .text(cx, BOARD_TOP + DETAIL_TOP, '', {
        ...text(24),
        lineSpacing: 8,
        align: 'left',
      })
      .setOrigin(0.5, 0)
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
        this.detail,
        this.startButton.bg,
        this.startButton.label,
      ])
      .setDepth(10)
      .setVisible(false)
    this.place('portrait')
  }

  /** Positions every HUD piece for `orientation`. */
  place(orientation: Orientation): void {
    const l = HUD[orientation]
    this.score.setPosition(l.score.x, l.score.y).setOrigin(l.score.originX, 0.5)
    this.stats.setPosition(l.stats.x, l.stats.y).setOrigin(l.stats.originX, 0.5)
    this.pips.place(orientation)
    this.help.place(l.help)
    this.mute.place(l.mute)
    this.fx.place(l.fx)
    this.hint
      .setText(l.hint.text)
      .setPosition(l.hint.x, l.hint.y)
      .setWordWrapWidth(l.hint.wrap)
    this.pad.left.place(l.left)
    this.pad.drop.place(l.drop)
    this.pad.right.place(l.right)
  }

  /** Shows the mute icon: a note, struck out while muted. */
  setMuted(muted: boolean): void {
    this.mute.label.setText(muted ? '♪×' : '♪').setAlpha(muted ? 0.5 : 0.8)
  }

  /** Shows the effects toggle: "FX ON", or "FX OFF" while reduced. */
  setReducedEffects(reduced: boolean): void {
    this.fx.label
      .setText(reduced ? 'FX OFF' : 'FX ON')
      .setAlpha(reduced ? 0.5 : 0.8)
  }

  setStats({ score, level, linksDropped }: Stats): void {
    this.score.setText(`SCORE ${score}`)
    this.stats.setText(`LVL ${level}  LINK ${linksDropped}`)
  }

  /** Draws the row-push fill meter. */
  setPips(meter: Meter): void {
    this.pips.set(meter)
  }

  /** Pulses the full meter (the push is due). */
  warnPush(): void {
    this.pips.pulse()
  }

  /** `detail` lines (optional) move the title up to make room. */
  showOverlay(
    title: string,
    subtitle: string,
    button: string,
    detail: string[] = [],
  ): void {
    const lift = detail.length > 0 ? DETAIL_LIFT : 0
    this.title.setText(title).setY(BOARD_TOP + 220 - lift)
    this.subtitle.setText(subtitle).setY(BOARD_TOP + 330 - lift)
    this.detail.setText(detail.join('\n'))
    this.startButton.label.setText(button)
    this.overlay.setVisible(true)
  }

  hideOverlay(): void {
    this.overlay.setVisible(false)
  }
}
