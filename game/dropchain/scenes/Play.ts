import * as Phaser from 'phaser'
import { EVENTS, EventBus } from '../EventBus'

// Placeholder board until the engine (task 1a) lands. Mirrors GRID_WIDTH/HEIGHT
// from lib/dropchain/grid.ts without importing it, so 1a and 1b stay independent.
const COLS = 7
const ROWS = 8
const CELL = 88
const GAP = 8
const RADIUS = 12
const STAGING_GAP = 24

const GREEN = 0x22c55e
const STAGING_FILL = 0x1e293b // slate-800
const CELL_FILL = 0x020617 // slate-950

export class Play extends Phaser.Scene {
  constructor() {
    super('Play')
  }

  create() {
    const { width } = this.scale
    const boardWidth = COLS * CELL + (COLS - 1) * GAP
    const left = (width - boardWidth) / 2
    const top = 96

    const g = this.add.graphics()
    for (let row = 0; row < ROWS; row++) {
      const y = top + row * (CELL + GAP) + (row > 0 ? STAGING_GAP : 0)
      const staging = row === 0
      for (let col = 0; col < COLS; col++) {
        const x = left + col * (CELL + GAP)
        g.fillStyle(staging ? STAGING_FILL : CELL_FILL, 1)
        g.fillRoundedRect(x, y, CELL, CELL, RADIUS)
        g.lineStyle(2, GREEN, staging ? 0.35 : 0.8)
        g.strokeRoundedRect(x, y, CELL, CELL, RADIUS)
      }
    }

    const boardBottom = top + ROWS * (CELL + GAP) + STAGING_GAP
    this.add
      .text(width / 2, boardBottom + 80, 'DROPCHAIN — press S', {
        fontFamily: 'monospace',
        fontSize: '44px',
        color: '#22c55e',
      })
      .setOrigin(0.5)

    EventBus.emit(EVENTS.sceneReady, this)
  }
}
