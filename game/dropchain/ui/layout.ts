import { GRID_HEIGHT, GRID_WIDTH } from '../../../lib/dropchain/grid'
import type { Box, Orientation } from '../../../lib/dropchain/types'
import { background, cellFill, css, gridGreen } from './palette'

/** Logical game size (portrait). Scale.FIT maps it onto the screen. */
export const GAME_WIDTH = 720
export const GAME_HEIGHT = 1180

export const COLS = GRID_WIDTH
export const ROWS = GRID_HEIGHT
export const CELL = 92
export const GAP = 6
/** Extra space between the staging row (row 0) and the board. */
export const STAGING_GAP = 24

export const BOARD_WIDTH = COLS * CELL + (COLS - 1) * GAP
export const BOARD_LEFT = (GAME_WIDTH - BOARD_WIDTH) / 2
export const BOARD_TOP = 120
export const BOARD_BOTTOM = BOARD_TOP + ROWS * (CELL + GAP) - GAP + STAGING_GAP
/** Portrait top bar: label centre line; the value sits `STAT_VALUE_DY` below. */
const STAT_LABEL_Y = 26
/** Distance from a stat's label centre to its value centre. */
export const STAT_VALUE_DY = 40
/** Centre line of the gear in the top bar. */
const GEAR_Y = 52

/** One top-bar stat: small dim label over a large value. */
type StatSlot = { x: number; y: number; originX: number }
export type StatName = 'score' | 'best' | 'level' | 'link'

/** Where the HUD pieces sit; the board never moves (see `WORLD`). */
type HudLayout = {
  /** Label centre of each stat; the value is `STAT_VALUE_DY` below it. */
  stats: Record<StatName, StatSlot>
  /** The CHAIN readout: just under the score (move it here to move it). */
  combo: { x: number; y: number; originX: number }
  /** Row-push fill meter: left edge, vertical center, width and bar height. */
  meter: { x: number; y: number; width: number; height: number; gap: number }
  /** The gear (top bar, far right) that opens the settings panel. */
  settings: Box
  hint: { x: number; y: number; wrap: number; text: string }
}

/**
 * The canvas size per orientation; Scale.FIT maps it onto the screen, so
 * the board is always the same size in the world. Landscape crops the
 * empty top band (`scrollY`) and adds a side column for the HUD.
 */
export const WORLD = {
  portrait: { width: GAME_WIDTH, height: GAME_HEIGHT, scrollY: 0 },
  landscape: {
    width: BOARD_LEFT + BOARD_WIDTH + 40 + 400 + BOARD_LEFT,
    height: BOARD_BOTTOM + 30 - 70,
    scrollY: 70,
  },
} as const

/**
 * Row-push meter: a bar the board's width, just under the bottom row (row 7
 * ends at BOARD_BOTTOM). Same in both orientations, since the board never
 * moves. It spans BOARD_BOTTOM+10..+22, inside the landscape crop (+30) and
 * above the portrait hint (about +31).
 */
const METER = {
  x: BOARD_LEFT,
  y: BOARD_BOTTOM + 16,
  width: BOARD_WIDTH,
  height: 12,
  gap: GAP,
} as const

// Mobile-first: the on-screen hint is touch only. Keyboard still works.
const TOUCH_HINT = 'SELECT THE COLUMN TO DROP A LINK IN'

const portraitHud = (): HudLayout => {
  // 88 logical px stays ≥ 44 CSS px down to a 360 px wide screen.
  const size = 88
  const settings = {
    x: BOARD_LEFT + BOARD_WIDTH - 44,
    y: GEAR_Y,
    width: size,
    height: size,
  }
  const y = STAT_LABEL_Y
  return {
    stats: {
      score: { x: BOARD_LEFT, y, originX: 0 },
      best: { x: 260, y, originX: 0 },
      level: { x: 450, y, originX: 0 },
      link: { x: 530, y, originX: 0 },
    },
    // A thin line under the score value; the gap above the board is ~16 px.
    combo: { x: BOARD_LEFT, y: STAT_LABEL_Y + STAT_VALUE_DY + 34, originX: 0 },
    meter: METER,
    settings,
    hint: {
      x: GAME_WIDTH / 2,
      y: BOARD_BOTTOM + 56,
      wrap: BOARD_WIDTH,
      text: TOUCH_HINT,
    },
  }
}

const landscapeHud = (): HudLayout => {
  const { width, scrollY } = WORLD.landscape
  const left = BOARD_LEFT + BOARD_WIDTH + 40
  const right = width - BOARD_LEFT
  const colWidth = right - left
  // 110 logical px stays ≥ 44 CSS px down to a 360 px tall screen.
  const size = 110
  const settings = {
    x: right - size / 2,
    y: scrollY + 20 + size / 2,
    width: size,
    height: size,
  }
  const top = scrollY + 28
  const row2 = top + 120
  return {
    stats: {
      score: { x: left, y: top, originX: 0 },
      best: { x: left, y: row2, originX: 0 },
      level: { x: left + 150, y: row2, originX: 0 },
      link: { x: left + 250, y: row2, originX: 0 },
    },
    combo: { x: left, y: top + STAT_VALUE_DY + 34, originX: 0 },
    meter: METER,
    settings,
    hint: {
      x: left + colWidth / 2,
      y: scrollY + 340,
      wrap: colWidth,
      text: TOUCH_HINT,
    },
  }
}

export const HUD: Record<Orientation, HudLayout> = {
  portrait: portraitHud(),
  landscape: landscapeHud(),
}

/**
 * Settings panel over the middle of the board (the board never moves, so one
 * layout serves both orientations). Rows are 110 logical px tall: ≥ 44 CSS px
 * down to a 412 px tall landscape screen.
 */
export const SETTINGS_PANEL = (() => {
  const width = 560
  const rowHeight = 110
  const rowGap = 16
  const pad = 24
  const titleHeight = 70
  const height = pad + titleHeight + 3 * rowHeight + 2 * rowGap + pad
  const x = GAME_WIDTH / 2
  const y = (BOARD_TOP + BOARD_BOTTOM) / 2
  const top = y - height / 2
  const rowWidth = width - 2 * pad
  const firstRowY = top + pad + titleHeight + rowHeight / 2
  return {
    x,
    y,
    width,
    height,
    title: { x, y: top + pad + titleHeight / 2 },
    rows: {
      fx: { x, y: firstRowY, width: rowWidth, height: rowHeight },
      sound: {
        x,
        y: firstRowY + rowHeight + rowGap,
        width: rowWidth,
        height: rowHeight,
      },
      help: {
        x,
        y: firstRowY + 2 * (rowHeight + rowGap),
        width: rowWidth,
        height: rowHeight,
      },
    },
  } as const
})()

/** Landscape when the screen is wider than tall. */
export const orientationOf = (width: number, height: number): Orientation =>
  width > height ? 'landscape' : 'portrait'

/**
 * Tutorial prompt panel over board rows 1–3 (tutorial boards keep them
 * empty), with SKIP in its top right corner (≥ 44 CSS px on phones).
 */
export const TUTORIAL_PANEL = (() => {
  const top = BOARD_TOP + CELL + STAGING_GAP + GAP
  const height = 3 * (CELL + GAP) - GAP
  const width = 170
  const skipHeight = 80
  return {
    top,
    height,
    skip: {
      x: BOARD_LEFT + BOARD_WIDTH - 12 - width / 2,
      y: top + 12 + skipHeight / 2,
      width,
      height: skipHeight,
    },
  } as const
})()
/** Center of the overlay's START/RESTART button. */
export const START_BUTTON = { x: GAME_WIDTH / 2, y: BOARD_TOP + 500 } as const

/**
 * Overlay buttons. The board never moves, so portrait and landscape share
 * them. 360 x 120 logical px (the START size) is 51 CSS px tall on the
 * smallest landscape phone (375 px high), above the 44 minimum. The title
 * has no buttons: its target is the overlay backdrop, the whole board frame
 * (696 x 818 logical px: 296 x 348 CSS px on that phone, 348 x 409 on a
 * 360 px wide portrait phone). On a daily game over SHARE sits below RESTART
 * with its note under it, inside the board frame.
 */
export const SHARE_BUTTON = {
  x: GAME_WIDTH / 2,
  y: BOARD_TOP + 625,
  width: 360,
  height: 110,
} as const
/** Top of the share note (clipboard fallback text) under SHARE. */
export const SHARE_NOTE_TOP = BOARD_TOP + 695

export const COLORS = {
  background,
  backgroundText: css(background),
  green: gridGreen,
  greenText: css(gridGreen),
  cellFill,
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
