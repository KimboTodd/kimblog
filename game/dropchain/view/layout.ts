import { GRID_HEIGHT, GRID_WIDTH } from '../../../lib/dropchain/grid'

/** Logical game size (portrait). Scale.FIT maps it onto the screen. */
export const GAME_WIDTH = 720
export const GAME_HEIGHT = 1280

export const COLS = GRID_WIDTH
export const ROWS = GRID_HEIGHT
export const CELL = 88
export const GAP = 8
export const RADIUS = 12
/** Extra space between the staging row (row 0) and the board. */
export const STAGING_GAP = 24

export const BOARD_WIDTH = COLS * CELL + (COLS - 1) * GAP
export const BOARD_LEFT = (GAME_WIDTH - BOARD_WIDTH) / 2
export const BOARD_TOP = 120
export const BOARD_BOTTOM = BOARD_TOP + ROWS * (CELL + GAP) - GAP + STAGING_GAP
/** Center of the overlay's START/RESTART button. */
export const START_BUTTON = { x: GAME_WIDTH / 2, y: BOARD_TOP + 500 } as const

export const COLORS = {
  background: 0x0f172a, // slate-900
  green: 0x22c55e, // green-500
  greenText: '#22c55e',
  stagingFill: 0x1e293b, // slate-800
  cellFill: 0x020617, // slate-950
} as const

export const cellLeft = (col: number): number => BOARD_LEFT + col * (CELL + GAP)
export const cellTop = (row: number): number =>
  BOARD_TOP + row * (CELL + GAP) + (row > 0 ? STAGING_GAP : 0)
export const cellCenterX = (col: number): number => cellLeft(col) + CELL / 2
export const cellCenterY = (row: number): number => cellTop(row) + CELL / 2

/** The board column under a logical point, or null outside the board. */
export const columnAt = (x: number, y: number): number | null => {
  if (y < BOARD_TOP - GAP || y > BOARD_BOTTOM + GAP) return null
  const col = Math.floor((x - BOARD_LEFT + GAP / 2) / (CELL + GAP))
  return col >= 0 && col < COLS ? col : null
}
