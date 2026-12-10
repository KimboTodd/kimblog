export type Position = {
  x: number
  y: number
}

export type Grid = Cell[][]

export type Cell = [content: number, cellState: CellState]

export enum CellState {
  Clear = 'clear',
  Merged = 'merged',
  Score = 'score',
}

export type Action = 'left' | 'right' | 'drop' | 'start'

/** A power the bonus roll fires on the board when the bonus meter fills. */
export type Power = 'bomb' | 'bolt' | 'die'

/** The staged or falling link. */
export type ActiveLink = {
  x: number
  y: number
  value: number
}

/** The bonus meter: one pip per level gained, full when a power is due. */
export type BonusMeter = { filled: number; total: number; full: boolean }

export type AudioSettings = {
  /** Overall volume, 0–1. */
  master: number
  /** Sound-effect volume, 0–1. */
  sfx: number
  /** Music volume, 0–1 (no music yet; stored for when it lands). */
  music: number
  muted: boolean
}

/** One cascade beat as shown: a single chain breaking. */
export type BeatRecord = {
  /** Beat number in its cascade (the "CHAIN ×n" count). */
  combo: number
  axis: 'row' | 'column'
  /** Points shown for this beat ("+points"). */
  points: number
  cells: Position[]
  /** Scene time (ms) when the beat broke. */
  at: number
}

export type BestDelta = {
  /** This run's value minus the previous best (negative if it fell short). */
  delta: number
  isNewBest: boolean
}

export type BestField = keyof Bests

export type Bests = {
  score: number
  longestChain: number
  bestDrop: number
  level: number
}

/** The finished run's records and the bests after merging it. */
export type BestsInfo = MergeResult & { run: Bests }

export type BestsStorage = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export type BoardModel = {
  /** Settled cell values, `grid[y][x]`; EMPTY (0) is an empty cell. */
  grid: number[][]
  /** The falling or waiting link, drawn on top of the grid. */
  active: ActiveLink | null
}

/** A button's center and size (logical px). */
export type Box = { x: number; y: number; width: number; height: number }

export type CellValue = Position & { value: number }

/** One scoring run: the cells of a row or column run that matched its length. */
export type Chain = { axis: 'row' | 'column'; cells: CellValue[] }

/**
 * A game event, as plain data: a tagged union keyed by `type`. The Play scene
 * and ReplayDirector emit one per moment and decide only WHEN; `sound/cueSound.ts`
 * maps each to a sound, `fx/CueFx.ts` to shake, flash, pops and the meter
 * pulse, `haptics.ts` to a buzz. To add a moment, add a variant here and emit it.
 */
export type Cue =
  /** The staged link moved from column `from` to `to` (a tick if they differ). */
  | { type: 'move'; from: number; to: number }
  /** The dropped link starts to fall. */
  | { type: 'drop' }
  /** The dropped link hit its cell. */
  | { type: 'land' }
  /** Blocks fall after a score or row push: `groups` merged falling groups. */
  | { type: 'fall'; groups: number }
  /** Cascade beat `n` (1-based) breaks: its ladder note (the only score sound), the 3-chain shake. */
  | { type: 'beat'; n: number }
  /** Beat `n`'s burst over its chain `cells`. */
  | { type: 'popBeat'; n: number; cells: Position[] }
  /** The pip meter is full: the row push is due. */
  | { type: 'pushWarn' }
  /** A row was pushed up from below. */
  | { type: 'rowPush' }
  | { type: 'gameOver' }
  /** The level went up. */
  | { type: 'levelUp' }
  /** The power roll reveals `power`; it fires next. */
  | { type: 'powerRoll'; power: Power; spin: boolean }
  /** A bomb appears on the board cell `at` (the blast follows after a beat). */
  | { type: 'bomb'; at: Position }
  /** A bomb blew up: `cells` are the numbered cells it cleared. */
  | { type: 'blast'; cells: CellValue[] }
  /** A bolt struck column `x`, clearing `cells`. */
  | { type: 'strike'; x: number; cells: CellValue[] }
  /** A die shuffled the numbers on the board. */
  | { type: 'scramble' }

/** The daily puzzle: the current game's mode and seed, and the stored result. */
export type DailyInfo = {
  /** The current (or last) game's mode; null before the first game. */
  mode: RunMode | null
  seed: number | null
  /** Today's daily has been played (the title offers practice). */
  played: boolean
  /** The stored daily result (any day), or null. */
  stored: DailyResult | null
  /** The last SHARE press: the share text, and whether the clipboard took it. */
  share: { text: string; copied: boolean } | null
  /** The title's text lines as drawn (empty off the title). */
  title: string[]
}

export type DailyResult = {
  /** 'YYYY-MM-DD', the player's local day. */
  date: string
  score: number
  level: number
  longestChain: number
  /**
   * The playfield at game over for the share: rows 1-7 (no staging row) of
   * link values, `board[y][x]`. Absent on results stored before the grid.
   */
  board?: number[][]
}

export type DailyStorage = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export type EngineEvent =
  | { type: 'moved'; from: number; to: number }
  | { type: 'dropStep'; x: number; y: number }
  | { type: 'landed'; x: number; y: number; value: number }
  | {
      type: 'scored'
      /** Unique scored cells (removed from the grid). */
      cells: CellValue[]
      /**
       * The same hits grouped by run, in scan order (rows, then columns). A
       * cell scoring in both its row and its column is in two chains.
       */
      chains: Chain[]
      /** 8s next to scored cells that became breakable links. */
      unlocked: CellValue[]
      /** Cumulative scored-cell count in this cascade (row+column hits). */
      linksBroken: number
      points: number
    }
  | { type: 'gravity'; moves: { from: Position; to: Position }[] }
  | { type: 'spawned'; x: number; y: number; value: number }
  | { type: 'rowPushed' }
  | { type: 'levelUp'; level: number }
  /** The meter filled and rolled: `power` fires next (no points). */
  | { type: 'powerRoll'; power: Power; spin: boolean }
  /** A bomb centred at `at`: numbered cells around it cleared, shells cracked. */
  | {
      type: 'blast'
      at: Position
      cleared: CellValue[]
      /** Shells that became numbers (with their new values). */
      cracked: CellValue[]
    }
  /** A bolt struck column `x`: every cell in it cleared, shells too. */
  | { type: 'strike'; x: number; cleared: CellValue[] }
  /** A die shuffled the numbers: each entry sets `to` to `value` (taken from `from`). */
  | {
      type: 'scramble'
      cells: { from: Position; to: Position; value: number }[]
    }
  | { type: 'gameOver'; reason: GameOverReason }

export type EngineResult = { state: EngineState; events: EngineEvent[] }

export type EngineState = {
  /** Settled cells only: `[value, Merged]` or `[EMPTY, Clear]`. */
  grid: Grid
  /** The link waiting in the staging row (row 0); null once the game is over. */
  active: ActiveLink | null
  score: number
  level: number
  /** Links put in play this game, including the active one. */
  linksDropped: number
  gameOver: boolean
  rngState: number
  /**
   * Upcoming link values that come before the seeded RNG (preset boards such
   * as the tutorial). Absent in normal games.
   */
  queue?: number[]
  /** The power to roll after the drop settles, set when the bonus meter fills. */
  pendingPower?: Power
  /** The last power chosen, so the next one differs. */
  lastPower?: Power
  /** Powers chosen this game; the first three are fixed, no spin. */
  powersChosen?: number
}

export type Fall = { from: Position; to: Position; rows: number }

/** Options for `createGame`. Nothing here depends on Next or React. */
export type GameOptions = {
  /** URL prefix of the game's audio files, without a trailing slash. */
  assetBase?: string
  /** Install `window.__DROPCHAIN__` for E2E tests. Off by default. */
  testApi?: boolean
  /** Multiplies every animation duration (E2E runs use < 1). Default 1. */
  timingScale?: number
  /**
   * Run the tutorial on the first Start until it was completed or skipped
   * (remembered in localStorage). Default true.
   */
  tutorial?: boolean
}

type GameOverReason = 'blocked' | 'overflow'

export type InputMode = 'keys' | 'touch'

/** The latest cascade beat's place on the pentatonic ladder. */
export type LadderInfo = { beat: number; step: number; rate: number }

export type MergeResult = {
  bests: Bests
  deltas: Record<BestField, BestDelta>
}

export type Orientation = 'portrait' | 'landscape'

export type Phase = 'title' | 'playing' | 'over'

export type PipMeter = { filled: number; total: number; full: boolean }

/** A preset start: settled cells, fixed upcoming links, links already played. */
export type Preset = {
  grid?: Grid
  /** Link values to play first (the first is the active link). */
  queue?: number[]
  /** Roll this power after the first drop settles (as if the meter filled). */
  pendingPower?: Power
  /** Links already put in play before the active one (default 0). */
  linksDropped?: number
  /** Start at this level (default 1). */
  level?: number
}

/** A random source returning floats in [0, 1). `state` resumes the sequence. */
export type Rng = {
  next: () => number
  readonly state: number
}

/** A game's mode: today's seeded daily, or a random practice game. */
export type RunMode = 'daily' | 'practice'

export type ScoredEvent = Extract<EngineEvent, { type: 'scored' }>

export type ShakeKind = 'rowPush' | 'chain' | 'gameOver' | 'blast' | 'strike'

export type Stats = { score: number; level: number; linksDropped: number }

/** The tutorial step on screen. */
export type TutorialInfo = {
  id: string
  /** 0-based. */
  index: number
  total: number
  /** The prompt as worded for the current input (keys or touch). */
  prompt: string
}

/**
 * A step's demo strip: a row of links before a drop and after it. Values are
 * link numbers, 8 for a locked (0) block.
 */
export type TutorialDemo = {
  cells: number[]
  /** First and last cell (inclusive) of the run that breaks. */
  run: [number, number]
  /** Cells that break. */
  breaks: number[]
  /** Locked cells that crack open into a number. */
  cracks?: { index: number; value: number }[]
  /** Points shown split over the breaking cells (illustrative). */
  points: number
  /** Caption under the second frame. */
  afterLabel: string
}

export type TutorialStep = {
  id:
    | 'move'
    | 'drop'
    | 'one'
    | 'pair'
    | 'any'
    | 'zero'
    | 'crack'
    | 'cascade'
    | 'push'
  title: string
  /** The prompt, worded for keys or touch. */
  prompt: Record<InputMode, string>
  /** The column to aim at; drops anywhere else are rejected. */
  target: number
  /**
   * `move` steps finish when the link is over `target`; `drop` steps when
   * the drop's replay ends.
   */
  goal: 'move' | 'drop'
  /** A fresh board for this step; without one the step continues the last. */
  preset?: Preset
  /** A demo strip shown in the panel before the player drops. */
  demo?: TutorialDemo
}
