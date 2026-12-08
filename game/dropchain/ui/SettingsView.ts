import type * as Phaser from 'phaser'
import { addButton, type Button } from './Button'
import { COLORS, GAME_HEIGHT, GAME_WIDTH, SETTINGS_PANEL } from './layout'

export type SettingsHandlers = {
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
export class SettingsView {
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
