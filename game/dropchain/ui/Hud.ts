import type * as Phaser from 'phaser'
import { bonusMeter } from '../../../lib/dropchain/powers'
import type {
  Action,
  PipMeter as Meter,
  Orientation,
  Power,
  Stats,
} from '../../../lib/dropchain/types'
import { bestView } from '../score'
import { addButton, type Button } from './Button'
import { Dartboard } from './Dartboard'
import {
  BOARD_BOTTOM,
  BOARD_LEFT,
  BOARD_TOP,
  BOARD_WIDTH,
  COLORS,
  GAME_HEIGHT,
  GAME_WIDTH,
  HUD,
  SETTINGS_PANEL,
  SHARE_BUTTON,
  SHARE_NOTE_TOP,
  START_BUTTON,
  STAT_TEXT_SCALE,
  STAT_VALUE_DY,
  type StatName,
} from './layout'
import { css, linkYellow } from './palette'
import { SettingsView } from './SettingsView'

/** Overlay offsets from the board top (the button's top edge is at 440). */
const DETAIL_TOP = 270
const DETAIL_LIFT = 90
/** Title layout: a centered block; the whole box is the start target. */
const TITLE_Y = 260
const TITLE_SUBTITLE_Y = 370
const TITLE_STATUS_TOP = 440

/**
 * The gear, hand-pixelled on a 14 x 14 grid (3 px a pixel, 42 px): six square
 * teeth (top, bottom and the four diagonals), a round body and a centre hole.
 */
const GEAR = [
  '......##......',
  '......##......',
  '.....####.....',
  '.##.######.##.',
  '.############.',
  '..####..####..',
  '..###....###..',
  '..###....###..',
  '..####..####..',
  '.############.',
  '.##.######.##.',
  '.....####.....',
  '......##......',
  '......##......',
]
const GEAR_PIXEL = 3

/** A gear centered on the origin. */
const drawGear = (g: Phaser.GameObjects.Graphics): void => {
  const half = (GEAR.length * GEAR_PIXEL) / 2
  g.fillStyle(COLORS.green, 1)
  GEAR.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === '#')
        g.fillRect(
          x * GEAR_PIXEL - half,
          y * GEAR_PIXEL - half,
          GEAR_PIXEL,
          GEAR_PIXEL,
        )
    }
  })
}

type HudHandlers = {
  act: (action: Action) => boolean
  showInstructions: () => void
  toggleMute: () => void
  toggleEffects: () => void
  /** SHARE on a daily game over. */
  share: () => void
  /** The settings panel opened (true) or closed (false). */
  onSettings: (open: boolean) => void
}

/**
 * In-canvas HUD: stats, the settings gear (FX, sound, how to play) and a title or
 * game-over overlay with a start button. `place` lays it out for an
 * orientation: below the board in portrait, in a side column in landscape.
 */
export class Hud {
  private readonly statLabels: Record<StatName, Phaser.GameObjects.Text>
  private readonly statValues: Record<StatName, Phaser.GameObjects.Text>
  /** The saved high score the BEST column shows (read at game start). */
  private best = 0
  private readonly overlay: Phaser.GameObjects.Container
  private readonly title: Phaser.GameObjects.Text
  private readonly subtitle: Phaser.GameObjects.Text
  private readonly detail: Phaser.GameObjects.Text
  private readonly startButton: Button
  /** True while the title shows: a tap on the box starts the game. */
  private titleShown = false
  private readonly shareButton: Button
  private readonly shareNote: Phaser.GameObjects.Text
  private readonly gear: Button
  private readonly gearIcon: Phaser.GameObjects.Graphics
  private readonly settings: SettingsView
  private readonly dartboard: Dartboard
  /** True from a power level-up until its roll: the bonus disc reads full. */
  private bonusArmed = false
  private level = 1
  private readonly hint: Phaser.GameObjects.Text

  constructor(
    scene: Phaser.Scene,
    {
      act,
      share,
      showInstructions,
      toggleMute,
      toggleEffects,
      onSettings,
    }: HudHandlers,
  ) {
    const text = (size: number): Phaser.Types.GameObjects.Text.TextStyle => ({
      fontFamily: 'VT323, monospace',
      fontSize: `${size}px`,
      color: COLORS.greenText,
      align: 'center',
    })
    const cx = GAME_WIDTH / 2

    const column = (name: StatName, label: string) => {
      this.statLabels[name] = scene.add
        .text(0, 0, label, {
          ...text(Math.round(22 * STAT_TEXT_SCALE)),
          color: COLORS.greenText,
        })
        .setAlpha(0.6)
      this.statValues[name] = scene.add.text(0, 0, '0', {
        ...text(Math.round(56 * STAT_TEXT_SCALE)),
        fontStyle: 'bold',
      })
    }
    this.statLabels = {} as Record<StatName, Phaser.GameObjects.Text>
    this.statValues = {} as Record<StatName, Phaser.GameObjects.Text>
    column('score', 'SCORE')
    column('best', 'BEST')
    column('level', 'LVL')
    column('link', 'LINK')

    this.dartboard = new Dartboard(scene)
    // Gear in the top bar; opens the settings panel (FX and sound).
    this.gear = addButton(scene, 0, 0, 1, 1, '', () => this.settings.toggle())
    // No box: the tap target is invisible.
    this.gear.bg.setFillStyle(COLORS.background, 0)
    this.gear.bg.setStrokeStyle()
    this.gearIcon = scene.add.graphics()
    drawGear(this.gearIcon)
    this.settings = new SettingsView(scene, {
      toggleEffects,
      toggleSound: toggleMute,
      showInstructions,
      onToggle: onSettings,
    })

    this.hint = scene.add
      .text(0, 0, '', { ...text(44), lineSpacing: 10 })
      .setOrigin(0.5)
      .setAlpha(0.75)

    const height = BOARD_BOTTOM - BOARD_TOP
    // Interactive so taps on the overlay never reach the board underneath.
    const backdrop = scene.add
      .rectangle(cx, BOARD_TOP + height / 2, BOARD_WIDTH + 16, height + 16)
      .setFillStyle(COLORS.background, 0.9)
      .setStrokeStyle(2, COLORS.green, 1)
      .setInteractive()
      .on('pointerdown', () => {
        if (this.titleShown) act('start')
      })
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
    for (const name of ['score', 'best', 'level', 'link'] as const) {
      const { x, y, originX } = l.stats[name]
      this.statLabels[name].setPosition(x, y).setOrigin(originX, 0.5)
      this.statValues[name]
        .setPosition(x, y + STAT_VALUE_DY)
        .setOrigin(originX, 0.5)
    }
    this.dartboard.place(orientation)
    this.gear.place(l.settings)
    this.gearIcon.setPosition(l.settings.x, l.settings.y)
    this.hint
      .setText(l.hint.text)
      .setPosition(l.hint.x, l.hint.y)
      .setWordWrapWidth(l.hint.wrap)
  }

  /** Shows the sound row: "SOUND ON", or "SOUND OFF" while muted. */
  setMuted(muted: boolean): void {
    this.settings.setMuted(muted)
  }

  /** Shows the effects row: "FX ON", or "FX OFF" while reduced. */
  setReducedEffects(reduced: boolean): void {
    this.settings.setReducedEffects(reduced)
  }

  /** Closes the settings panel if it is open. */
  closeSettings(): void {
    this.settings.setOpen(false)
  }

  get settingsOpen(): boolean {
    return this.settings.isOpen
  }

  /** The score as drawn (it lags the engine's while shares are in flight). */
  shownScore = 0
  /** The engine's score: BEST and NEW BEST read this, never the drawn one. */
  private realScore = 0
  /** While true `setStats` leaves the drawn score to the score display. */
  private scoreFloating = false

  /** Where the score text's centre is (the cascade total flies here). */
  get scorePosition(): { x: number; y: number } {
    const b = this.statValues.score.getBounds()
    return { x: b.centerX, y: b.centerY }
  }

  /** Draws `score` alone (the count-up calls this each frame). */
  setScore(score: number): void {
    this.shownScore = score
    this.statValues.score.setText(`${score}`)
  }

  /**
   * True while the score display owns the drawn score (shares in flight):
   * `setStats` then only records the engine's score. Turning it off draws
   * the engine's score.
   */
  floatScore(on: boolean): void {
    this.scoreFloating = on
    if (!on) this.setScore(this.realScore)
  }

  /** The engine's score, as last set. */
  get engineScore(): number {
    return this.realScore
  }

  /** The saved high score to beat (read at game start). */
  setBest(best: number): void {
    this.best = best
    this.showBest()
  }

  /** BEST turns gold and reads NEW BEST once the score passes it. */
  private showBest(): void {
    const { label, isNew } = bestView(this.realScore, this.best)
    const color = isNew ? css(linkYellow) : COLORS.greenText
    this.statLabels.best.setText(label).setColor(color)
    this.statValues.best.setText(`${this.best}`).setColor(color)
  }

  /** The BEST column as drawn (for the test API). */
  get bestShown(): { label: string; value: number } {
    return { label: this.statLabels.best.text, value: this.best }
  }

  /** A short scale punch as the count-up lands. */
  punchScore(duration: number): void {
    const { score } = this.statValues
    score.scene.tweens.killTweensOf(score)
    score.setScale(1.2)
    score.scene.tweens.add({
      targets: score,
      scale: 1,
      duration,
      ease: 'Quad.easeOut',
    })
  }

  setStats({ score, level, linksDropped }: Stats): void {
    this.realScore = score
    if (!this.scoreFloating) this.setScore(score)
    this.showBest()
    this.level = level
    this.dartboard.setBonus(bonusMeter(level, this.bonusArmed))
    this.statValues.level.setText(`${level}`)
    this.statValues.link.setText(`${linksDropped}`)
  }

  /** Draws the row-push ring. */
  setPips(meter: Meter): void {
    this.dartboard.setRing(meter)
  }

  /** A new run: the saved best to beat, and the bonus disc unarmed. */
  startRun(best: number): void {
    this.bonusArmed = false
    this.setBest(best)
  }

  /** The bonus is due (a power level, or a staged power): the disc reads full. */
  armBonus(): void {
    this.bonusArmed = true
    this.dartboard.setBonus(bonusMeter(this.level, true))
  }

  /** Forgets the dartboard's landing and spin count (the test API's reset). */
  resetDartboardCounts(): void {
    this.dartboard.resetCounts()
  }

  /** The dartboard's last landing and spin count (for the test API). */
  get dartboardState(): { landed: Power | null; spins: number } {
    return { landed: this.dartboard.landed, spins: this.dartboard.spins }
  }

  /**
   * Reveals a rolled power: the dartboard's disc spins like a prize wheel and
   * stops on it (the wheel is the whole reveal: no wording). The bonus empties
   * as the wheel gives way to the disc, `ms` after the spin starts.
   */
  revealPower(power: Power, spin: boolean, ms: number, hold: number): void {
    this.bonusArmed = false
    this.dartboard.setBonus(bonusMeter(this.level, false))
    this.dartboard.spin(power, spin, ms, hold)
  }

  /** Pulses the full meter (the push is due). */
  warnPush(): void {
    this.dartboard.pulse()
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
    this.setTitleShown(false)
    this.setShareShown(share)
    this.overlay.setVisible(true)
  }

  /**
   * The title. The whole box is the start target (no buttons): `prompt` says
   * what a tap does and `status` adds lines under it (the daily's state or
   * the stored result).
   */
  showTitle(prompt: string, status: string[]): void {
    this.title.setText('DROPCHAIN').setY(BOARD_TOP + TITLE_Y)
    this.subtitle.setText(prompt).setY(BOARD_TOP + TITLE_SUBTITLE_Y)
    this.detail
      .setAlign('center')
      .setY(BOARD_TOP + TITLE_STATUS_TOP)
      .setText(status.join('\n'))
    this.setTitleShown(true)
    this.setShareShown(false)
    this.overlay.setVisible(true)
  }

  /** The title's text lines as drawn (prompt, then status). */
  get titleLines(): string[] {
    return this.titleShown
      ? [this.subtitle.text, ...this.detail.text.split('\n')]
      : []
  }

  /** Text under SHARE: "COPIED" or, without a clipboard, the share text. */
  setShareNote(note: string): void {
    this.shareNote.setText(note)
  }

  /** The title has no start button: the box is the target. */
  private setTitleShown(shown: boolean): void {
    this.titleShown = shown
    this.startButton.bg.setVisible(!shown)
    this.startButton.label.setVisible(!shown)
  }

  private setShareShown(shown: boolean): void {
    this.shareButton.bg.setVisible(shown)
    this.shareButton.label.setVisible(shown)
    this.shareNote.setText('')
  }

  hideOverlay(): void {
    this.titleShown = false
    this.overlay.setVisible(false)
  }
}
