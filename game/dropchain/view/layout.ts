import { GRID_HEIGHT, GRID_WIDTH } from '../../../lib/dropchain/grid'

/** Logical game size (portrait). Scale.FIT maps it onto the screen. */
export const GAME_WIDTH = 720
export const GAME_HEIGHT = 1180

export const COLS = GRID_WIDTH
export const ROWS = GRID_HEIGHT
export const CELL = 92
export const GAP = 6
export const RADIUS = 12
/** Extra space between the staging row (row 0) and the board. */
export const STAGING_GAP = 24

export const BOARD_WIDTH = COLS * CELL + (COLS - 1) * GAP
export const BOARD_LEFT = (GAME_WIDTH - BOARD_WIDTH) / 2
export const BOARD_TOP = 120
export const BOARD_BOTTOM = BOARD_TOP + ROWS * (CELL + GAP) - GAP + STAGING_GAP
/** ◀ DROP ▶ pad metrics. Side buttons stay ≥ 44 CSS px on phones. */
export const PAD = {
  y: BOARD_BOTTOM + 150,
  height: 110,
  side: 120,
  gap: 16,
} as const
/** Portrait top bar: score, level and link count, and the small "?" button. */
const STAT_Y = 56

export type Orientation = 'portrait' | 'landscape'

/** A button's center and size (logical px). */
export type Box = { x: number; y: number; width: number; height: number }

/** Where the HUD pieces sit; the board never moves (see `WORLD`). */
export type HudLayout = {
  score: { x: number; y: number; originX: number }
  stats: { x: number; y: number; originX: number }
  /** Row-push fill meter: left edge, vertical center, width and bar height. */
  meter: { x: number; y: number; width: number; height: number; gap: number }
  /** The gear (top bar, far right) that opens the settings panel. */
  settings: Box
  hint: { x: number; y: number; wrap: number; text: string }
  left: Box
  drop: Box
  right: Box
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

const TOUCH_HINT = 'TAP OR SWIPE ◀ ▶ TO AIM, ▼ TO DROP'
const KEYS_HINT = 'KEYS: ← → MOVE   ↓ DROP   S START   M MUTE'

const portraitHud = (): HudLayout => {
  // 88 logical px stays ≥ 44 CSS px down to a 360 px wide screen.
  const size = 88
  const settings = {
    x: BOARD_LEFT + BOARD_WIDTH - 44,
    y: STAT_Y,
    width: size,
    height: size,
  }
  const { side, gap, height } = PAD
  const dropWidth = BOARD_WIDTH - 2 * (side + gap)
  return {
    score: { x: BOARD_LEFT, y: STAT_Y, originX: 0 },
    stats: { x: settings.x - size / 2 - 14, y: STAT_Y, originX: 1 },
    meter: METER,
    settings,
    hint: {
      x: GAME_WIDTH / 2,
      y: BOARD_BOTTOM + 56,
      wrap: BOARD_WIDTH,
      text: `${TOUCH_HINT}\n${KEYS_HINT}`,
    },
    left: { x: BOARD_LEFT + side / 2, y: PAD.y, width: side, height },
    drop: { x: GAME_WIDTH / 2, y: PAD.y, width: dropWidth, height },
    right: {
      x: BOARD_LEFT + BOARD_WIDTH - side / 2,
      y: PAD.y,
      width: side,
      height,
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
  const { side, height } = PAD
  const gap = 12
  const padY = BOARD_BOTTOM - height / 2
  return {
    score: { x: left, y: scrollY + 60, originX: 0 },
    stats: { x: left, y: scrollY + 110, originX: 0 },
    meter: METER,
    settings,
    hint: {
      x: left + colWidth / 2,
      y: scrollY + 340,
      wrap: colWidth,
      text: `${TOUCH_HINT}\n\n${KEYS_HINT}`,
    },
    left: { x: left + side / 2, y: padY, width: side, height },
    drop: {
      x: left + colWidth / 2,
      y: padY,
      width: colWidth - 2 * (side + gap),
      height,
    },
    right: { x: right - side / 2, y: padY, width: side, height },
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
 * Title and game-over overlay buttons. The board never moves, so portrait and
 * landscape share them. 360 x 120 logical px (the START size) is 51 CSS px
 * tall on the smallest landscape phone (375 px high), above the 44 minimum.
 * On the title DAILY sits 20 px above PRACTICE (the START_BUTTON); the title
 * text ends above DAILY's top edge (BOARD_TOP + 300). On a daily game over
 * SHARE sits below RESTART with its note under it, inside the board frame.
 */
export const DAILY_BUTTON = {
  x: GAME_WIDTH / 2,
  y: BOARD_TOP + 360,
  width: 360,
  height: 120,
} as const
export const SHARE_BUTTON = {
  x: GAME_WIDTH / 2,
  y: BOARD_TOP + 625,
  width: 360,
  height: 110,
} as const
/** Top of the share note (clipboard fallback text) under SHARE. */
export const SHARE_NOTE_TOP = BOARD_TOP + 695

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
