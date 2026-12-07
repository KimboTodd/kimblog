import * as Phaser from 'phaser'
import { EMPTY, LINK, UNBREAKABLE } from '../../../lib/dropchain/links'
import type { Position } from '../../../lib/dropchain/types'
import {
  CELL,
  COLORS,
  COLS,
  cellCenterX,
  cellCenterY,
  cellLeft,
  cellTop,
  RADIUS,
  ROWS,
} from './layout'
import type { BoardModel } from './replay'

const PULSE_MS = 150
/** Full length of the score pulse (grow + shrink). */
export const PULSE_TOTAL_MS = PULSE_MS * 2

const colorOf = (value: number): string => LINK[value]?.color ?? LINK[0].color
/** Mix a hex color toward white so labels stay readable on the dark board. */
const lighten = (hex: number, amount: number): string => {
  const mix = (c: number) => Math.round(c + (255 - c) * amount)
  const [r, g, b] = [hex >> 16, (hex >> 8) & 0xff, hex & 0xff].map(mix)
  return `rgb(${r},${g},${b})`
}
const hexOf = (value: number): number =>
  Number.parseInt(colorOf(value).slice(1), 16)
// Unbreakable links show "(0)", as in the React game and its instructions.
const labelOf = (value: number): string =>
  `(${value === UNBREAKABLE ? 0 : value})`

/** Draws a BoardModel: slots, settled links, the active link and its column. */
export class BoardView {
  private readonly scene: Phaser.Scene
  private readonly fills: Phaser.GameObjects.Graphics
  private readonly labels: Phaser.GameObjects.Text[][]
  private readonly activeLabel: Phaser.GameObjects.Text

  constructor(scene: Phaser.Scene) {
    this.scene = scene
    this.drawSlots()
    this.fills = scene.add.graphics()
    const style: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: 'monospace',
      fontSize: '36px',
      fontStyle: 'bold',
    }
    this.labels = Array.from({ length: ROWS }, (_, y) =>
      Array.from({ length: COLS }, (_, x) =>
        scene.add
          .text(cellCenterX(x), cellCenterY(y), '', style)
          .setOrigin(0.5),
      ),
    )
    this.activeLabel = scene.add.text(0, 0, '', style).setOrigin(0.5)
  }

  private drawSlots(): void {
    const g = this.scene.add.graphics()
    for (let y = 0; y < ROWS; y++) {
      const staging = y === 0
      for (let x = 0; x < COLS; x++) {
        g.fillStyle(staging ? COLORS.stagingFill : COLORS.cellFill, 1)
        g.fillRoundedRect(cellLeft(x), cellTop(y), CELL, CELL, RADIUS)
        g.lineStyle(2, COLORS.green, staging ? 0.35 : 0.8)
        g.strokeRoundedRect(cellLeft(x), cellTop(y), CELL, CELL, RADIUS)
      }
    }
  }

  /** Snap the board to `model` (Phase 1 has no movement tweens). */
  render(model: BoardModel): void {
    const g = this.fills
    g.clear()

    const { active } = model
    if (active) {
      // Aim guide: a faint stripe under the active link's column.
      g.fillStyle(COLORS.green, 0.08)
      g.fillRect(
        cellLeft(active.x),
        cellTop(1),
        CELL,
        cellTop(ROWS - 1) + CELL - cellTop(1),
      )
    }

    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const value = model.grid[y][x]
        const label = this.labels[y][x]
        if (value === EMPTY) {
          label.setText('')
          continue
        }
        this.fillCell(x, y, value)
        label.setText(labelOf(value)).setColor(lighten(hexOf(value), 0.35))
      }
    }

    if (active) {
      this.fillCell(active.x, active.y, active.value)
      this.activeLabel
        .setPosition(cellCenterX(active.x), cellCenterY(active.y))
        .setText(labelOf(active.value))
        .setColor(lighten(hexOf(active.value), 0.35))
        .setVisible(true)
    } else {
      this.activeLabel.setVisible(false)
    }
  }

  private fillCell(x: number, y: number, value: number): void {
    const color = hexOf(value)
    this.fills.fillStyle(color, 0.22)
    this.fills.fillRoundedRect(cellLeft(x), cellTop(y), CELL, CELL, RADIUS)
    this.fills.lineStyle(3, color, 1)
    this.fills.strokeRoundedRect(cellLeft(x), cellTop(y), CELL, CELL, RADIUS)
  }

  /** Short scale pulse on scored cells (parity with the React `animate-ping`). */
  pulse(cells: Position[]): void {
    for (const { x, y } of cells) {
      const label = this.labels[y][x]
      this.scene.tweens.add({
        targets: label,
        scale: 1.6,
        duration: PULSE_MS,
        yoyo: true,
        onComplete: () => label.setScale(1),
      })
    }
  }
}
