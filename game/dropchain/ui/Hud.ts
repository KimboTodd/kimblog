import type * as Phaser from 'phaser'
import { pipMeter } from '../../../lib/dropchain/pips'
import type {
  Action,
  PipMeter as Meter,
  Orientation,
  Stats,
} from '../../../lib/dropchain/types'
import { addButton, type Button } from './Button'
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
} from './layout'

/** Pulse: the bar swells vertically and back, twice (well under 3 flashes/s). */
const PULSE_SCALE_Y = 1.7
const PULSE_MS = 160

/**
 * The row-push fill meter under the board: a segmented bar of seven
 * boxes, one per column, that fills as links enter play. Drawn in a
 * container centered on the bar so the warning pulse scales it in place.
 */
class PipMeter {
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

type SettingsHandlers = {
  toggleEffects: () => void
  toggleSound: () => void
  /** HOW TO PLAY row: opens the instructions (and the tutorial replay). */
  showInstructions: () => void
  /** Called after the panel opened or closed. */
  onToggle: (open: boolean) => void
}

/**
 * The settings panel drawn over the board: FX, SOUND and HOW TO PLAY rows. Its backdrop
 * covers the whole canvas and is interactive, so while it is open no tap
 * reaches the board or the HUD underneath; tapping it closes the panel.
 */
class SettingsView {
  private readonly root: Phaser.GameObjects.Container
  private readonly fx: Button
  private readonly sound: Button
  private open = false

  constructor(
    scene: Phaser.Scene,
    {
      toggleEffects,
      toggleSound,
      showInstructions,
      onToggle,
    }: SettingsHandlers,
  ) {
    const { x, y, width, height, title, rows } = SETTINGS_PANEL
    // Larger than any layout's world, like the pause cover.
    const backdrop = scene.add
      .rectangle(
        GAME_WIDTH / 2,
        GAME_HEIGHT / 2,
        4 * GAME_WIDTH,
        4 * GAME_HEIGHT,
      )
      .setFillStyle(COLORS.background, 0.7)
      .setInteractive()
    backdrop.on('pointerdown', () => this.setOpen(false))
    // Interactive so a tap on the panel's own margins doesn't close it.
    const panel = scene.add
      .rectangle(x, y, width, height, COLORS.background, 1)
      .setStrokeStyle(2, COLORS.green, 1)
      .setInteractive()
    const heading = scene.add
      .text(title.x, title.y, 'SETTINGS', {
        fontFamily: 'VT323, monospace',
        fontSize: '40px',
        fontStyle: 'bold',
        color: COLORS.greenText,
      })
      .setOrigin(0.5)
    this.fx = addButton(scene, 0, 0, 1, 1, '', toggleEffects, 40)
    this.sound = addButton(scene, 0, 0, 1, 1, '', toggleSound, 40)
    const help = addButton(
      scene,
      0,
      0,
      1,
      1,
      'HOW TO PLAY',
      () => {
        this.setOpen(false)
        showInstructions()
      },
      40,
    )
    help.place(rows.help)
    this.fx.place(rows.fx)
    this.sound.place(rows.sound)
    this.root = scene.add
      .container(0, 0, [
        backdrop,
        panel,
        heading,
        this.fx.bg,
        this.fx.label,
        this.sound.bg,
        this.sound.label,
        help.bg,
        help.label,
      ])
      .setDepth(12)
      .setVisible(false)
    this.onToggle = onToggle
  }

  private readonly onToggle: (open: boolean) => void

  get isOpen(): boolean {
    return this.open
  }

  setOpen(open: boolean): void {
    if (open === this.open) return
    this.open = open
    this.root.setVisible(open)
    this.onToggle(open)
  }

  toggle(): void {
    this.setOpen(!this.open)
  }

  setReducedEffects(reduced: boolean): void {
    this.fx.label
      .setText(reduced ? 'FX  OFF' : 'FX  ON')
      .setAlpha(reduced ? 0.5 : 1)
  }

  setMuted(muted: boolean): void {
    this.sound.label
      .setText(muted ? 'SOUND  OFF' : 'SOUND  ON')
      .setAlpha(muted ? 0.5 : 1)
  }
}

/** Overlay offsets from the board top (the button's top edge is at 440). */
const DETAIL_TOP = 270
const DETAIL_LIFT = 90
/** Title layout: a centered block; the whole box is the start target. */
const TITLE_Y = 260
const TITLE_SUBTITLE_Y = 370
const TITLE_STATUS_TOP = 440

/** A gear centered on the origin: a ring with eight teeth. */
const drawGear = (g: Phaser.GameObjects.Graphics): void => {
  const ring = 16
  g.lineStyle(2, COLORS.green, 0.9)
  g.strokeCircle(0, 0, ring)
  g.lineStyle(2, COLORS.green, 0.9)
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
  private readonly score: Phaser.GameObjects.Text
  private readonly stats: Phaser.GameObjects.Text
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
  private readonly pips: PipMeter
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
    this.score.setPosition(l.score.x, l.score.y).setOrigin(l.score.originX, 0.5)
    this.stats.setPosition(l.stats.x, l.stats.y).setOrigin(l.stats.originX, 0.5)
    this.pips.place(orientation)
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
