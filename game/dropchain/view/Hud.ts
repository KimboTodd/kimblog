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
  DAILY_BUTTON,
  GAME_WIDTH,
  HUD,
  type Orientation,
  SHARE_BUTTON,
  SHARE_NOTE_TOP,
  START_BUTTON,
} from './layout'
import { PipMeter } from './PipMeter'
import { SettingsView } from './SettingsView'

/** Overlay offsets from the board top (the button's top edge is at 440). */
const DETAIL_TOP = 270
const DETAIL_LIFT = 90
/** Title layout: the title block rises to leave room for DAILY and PRACTICE. */
const TITLE_Y = 90
const TITLE_SUBTITLE_Y = 165
const TITLE_STATUS_TOP = 215

/** A gear centered on the origin: a ring with eight teeth. */
const drawGear = (g: Phaser.GameObjects.Graphics): void => {
  const ring = 16
  g.lineStyle(5, COLORS.green, 0.9)
  g.strokeCircle(0, 0, ring)
  g.lineStyle(8, COLORS.green, 0.9)
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4
    g.lineBetween(
      Math.cos(a) * (ring + 2),
      Math.sin(a) * (ring + 2),
      Math.cos(a) * (ring + 12),
      Math.sin(a) * (ring + 12),
    )
  }
}

export type Stats = { score: number; level: number; linksDropped: number }

export type HudHandlers = {
  act: (action: Action) => boolean
  showInstructions: () => void
  toggleMute: () => void
  toggleEffects: () => void
  /** DAILY on the title. */
  startDaily: () => void
  /** SHARE on a daily game over. */
  share: () => void
  /** The settings panel opened (true) or closed (false). */
  onSettings: (open: boolean) => void
}

/**
 * In-canvas HUD: stats, the ◀ DROP ▶ pad, the settings gear (FX, sound, how to play) and a title or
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
  private readonly dailyButton: Button
  private readonly shareButton: Button
  private readonly shareNote: Phaser.GameObjects.Text
  private readonly gear: Button
  private readonly gearIcon: Phaser.GameObjects.Graphics
  private readonly settings: SettingsView
  private readonly pips: PipMeter
  private readonly hint: Phaser.GameObjects.Text
  private readonly pad: { left: Button; drop: Button; right: Button }

  constructor(
    scene: Phaser.Scene,
    {
      act,
      startDaily,
      share,
      showInstructions,
      toggleMute,
      toggleEffects,
      onSettings,
    }: HudHandlers,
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

    this.pips = new PipMeter(scene)
    // Gear in the top bar; opens the settings panel (FX and sound).
    this.gear = addButton(scene, 0, 0, 1, 1, '', () => this.settings.toggle())
    this.gear.bg.setStrokeStyle(2, COLORS.green, 0.6)
    this.gearIcon = scene.add.graphics()
    drawGear(this.gearIcon)
    this.settings = new SettingsView(scene, {
      toggleEffects,
      toggleSound: toggleMute,
      showInstructions,
      onToggle: onSettings,
    })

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
    this.dailyButton = addButton(
      scene,
      DAILY_BUTTON.x,
      DAILY_BUTTON.y,
      DAILY_BUTTON.width,
      DAILY_BUTTON.height,
      'DAILY',
      startDaily,
    )
    this.shareButton = addButton(
      scene,
      SHARE_BUTTON.x,
      SHARE_BUTTON.y,
      SHARE_BUTTON.width,
      SHARE_BUTTON.height,
      'SHARE',
      share,
    )
    this.shareNote = scene.add
      .text(cx, SHARE_NOTE_TOP, '', {
        ...text(22),
        lineSpacing: 6,
        wordWrap: { width: BOARD_WIDTH - 40 },
      })
      .setOrigin(0.5, 0)
    this.overlay = scene.add
      .container(0, 0, [
        backdrop,
        this.title,
        this.subtitle,
        this.detail,
        this.startButton.bg,
        this.startButton.label,
        this.dailyButton.bg,
        this.dailyButton.label,
        this.shareButton.bg,
        this.shareButton.label,
        this.shareNote,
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
    this.gear.place(l.settings)
    this.gearIcon.setPosition(l.settings.x, l.settings.y)
    this.hint
      .setText(l.hint.text)
      .setPosition(l.hint.x, l.hint.y)
      .setWordWrapWidth(l.hint.wrap)
    this.pad.left.place(l.left)
    this.pad.drop.place(l.drop)
    this.pad.right.place(l.right)
  }

  /** Shows the sound row: "SOUND ON", or "SOUND OFF" while muted. */
  setMuted(muted: boolean): void {
    this.settings.setMuted(muted)
  }

  /** Shows the effects row: "FX ON", or "FX OFF" while reduced. */
  setReducedEffects(reduced: boolean): void {
    this.settings.setReducedEffects(reduced)
  }

  get settingsOpen(): boolean {
    return this.settings.isOpen
  }

  /** The score as drawn (it lags the engine's while counting up). */
  shownScore = 0

  /** Where the score text's centre is (the cascade total flies here). */
  get scorePosition(): { x: number; y: number } {
    const b = this.score.getBounds()
    return { x: b.centerX, y: b.centerY }
  }

  /** Draws `score` alone (the count-up calls this each frame). */
  setScore(score: number): void {
    this.shownScore = score
    this.score.setText(`SCORE ${score}`)
  }

  /** A short scale punch as the count-up lands. */
  punchScore(duration: number): void {
    this.score.scene.tweens.killTweensOf(this.score)
    this.score.setScale(1.2)
    this.score.scene.tweens.add({
      targets: this.score,
      scale: 1,
      duration,
      ease: 'Quad.easeOut',
    })
  }

  setStats({ score, level, linksDropped }: Stats): void {
    this.setScore(score)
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

  /**
   * `detail` lines (optional) move the title up to make room. `share` adds
   * the SHARE button (a daily game over).
   */
  showOverlay(
    title: string,
    subtitle: string,
    button: string,
    detail: string[] = [],
    share = false,
  ): void {
    const lift = detail.length > 0 ? DETAIL_LIFT : 0
    this.title.setText(title).setY(BOARD_TOP + 220 - lift)
    this.subtitle.setText(subtitle).setY(BOARD_TOP + 330 - lift)
    this.detail
      .setAlign('left')
      .setY(BOARD_TOP + DETAIL_TOP)
      .setText(detail.join('\n'))
    this.startButton.label.setText(button)
    this.setDailyShown(false, false)
    this.setShareShown(share)
    this.overlay.setVisible(true)
  }

  /**
   * The title: DAILY above PRACTICE. `status` (the daily's state or the
   * stored result) sits between the title and DAILY; `played` dims DAILY.
   */
  showTitle(status: string[], played: boolean): void {
    this.title.setText('DROPCHAIN').setY(BOARD_TOP + TITLE_Y)
    this.subtitle
      .setText('PRESS S TO PRACTICE')
      .setY(BOARD_TOP + TITLE_SUBTITLE_Y)
    this.detail
      .setAlign('center')
      .setY(BOARD_TOP + TITLE_STATUS_TOP)
      .setText(status.join('\n'))
    this.startButton.label.setText('PRACTICE')
    this.setDailyShown(true, played)
    this.setShareShown(false)
    this.overlay.setVisible(true)
  }

  /** Text under SHARE: "COPIED" or, without a clipboard, the share text. */
  setShareNote(note: string): void {
    this.shareNote.setText(note)
  }

  private setDailyShown(shown: boolean, played: boolean): void {
    const alpha = played ? 0.5 : 1
    this.dailyButton.bg.setVisible(shown).setAlpha(alpha)
    this.dailyButton.label.setVisible(shown).setAlpha(alpha)
    this.dailyButton.label.setText(played ? 'DAILY DONE' : 'DAILY')
  }

  private setShareShown(shown: boolean): void {
    this.shareButton.bg.setVisible(shown)
    this.shareButton.label.setVisible(shown)
    this.shareNote.setText('')
  }

  hideOverlay(): void {
    this.overlay.setVisible(false)
  }
}
