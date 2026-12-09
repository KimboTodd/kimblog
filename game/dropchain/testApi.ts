import type * as Phaser from 'phaser'
import type {
  Action,
  AudioSettings,
  BeatRecord,
  Bests,
  BestsInfo,
  DailyInfo,
  DailyResult,
  EngineState,
  LadderInfo,
  MergeResult,
  Orientation,
  Phase,
  PipMeter,
  Power,
  Preset,
  TutorialInfo,
} from '../../lib/dropchain/types'
import type { CueFx } from './fx/CueFx'
import { reducedEffects } from './fx/effects'
import type { ReplayDirector } from './ReplayDirector'
import { runningTotals } from './score'
import { audioSettings, type SoundLabel, soundCounts } from './sound/audio'
import type { RunRecord } from './storage/RunRecord'
import type { TutorialFlow } from './TutorialFlow'
import type { CameraRig } from './ui/CameraRig'
import type { Hud } from './ui/Hud'
import { WORLD } from './ui/layout'

/** The saved audio settings, and whether the sound manager is muted now. */
type AudioInfo = AudioSettings & { applied: boolean }

/** The row-push fill meter as drawn, and warnings shown so far. */
type PipsInfo = { filled: number; total: number; warnings: number }

/** Reduced-effects state, and the shakes, flashes and glows started. */
type EffectsInfo = {
  reduced: boolean
  shakes: number
  flashes: number
  glows: number
  particles: number
  /** Haptic buzzes fired (counted even where the device cannot vibrate). */
  vibrations: number
}

/** The score build-up: what the HUD shows and the running cascade sum. */
type ScoreInfo = {
  /** The score as the HUD shows it (lags the engine's while counting up). */
  displayed: number
  /** Running total of the current (or last) cascade's step points. */
  cascadeTotal: number
  /** That cascade's step points, in order. */
  steps: number[]
  /** A cascade total is flying to the score or the score is counting up. */
  counting: boolean
  /** The BEST column: its label and the saved high score it shows. */
  best: { label: string; value: number }
}

/** Power cues shown so far, by type. */
type PowerCues = {
  powerRoll: number
  blast: number
  strike: number
  scramble: number
}

/**
 * `window.__DROPCHAIN__`: a read-mostly handle for E2E tests. Installed only
 * when `createGame` gets `testApi: true` (the page passes it for `?e2e=1`).
 */
type DropchainTestApi = {
  /** The Play scene has been created and accepts input. */
  readonly ready: boolean
  /** No engine events are still being shown (safe to read and act). */
  readonly idle: boolean
  readonly phase: Phase
  /** The game is frozen behind the "Tap to resume" cover. */
  readonly paused: boolean
  readonly settingsOpen: boolean
  /** Replays whose final board differed from the engine state (expect 0). */
  readonly mismatches: number
  /**
   * Accepted actions so far. Phaser queues key events until the next frame,
   * so wait for this to grow before waiting for `idle`.
   */
  readonly actions: number
  /** Inputs refused with visible feedback (a blocked move). */
  readonly rejected: number
  /** The layout on screen: the HUD sits below the board (portrait) or beside it. */
  readonly orientation: Orientation
  /** The canvas's logical size and the world y at its top edge. */
  readonly world: { width: number; height: number; scrollY: number }
  /** A copy of the engine state, or null before the first game. */
  state(): EngineState | null
  /** The tutorial step on screen, or null outside the tutorial. */
  tutorial(): TutorialInfo | null
  /** Moves a running tutorial forward to step `index` (no-op outside it). */
  tutorialJump(index: number): void
  /** Beats shown so far for the latest drop, in order. */
  beats(): BeatRecord[]
  /** Drops left until the next row push, and last-drop warnings shown. */
  pips(): PipsInfo
  /** Power cues shown so far (roll, blast, strike, scramble). */
  powerCues(): PowerCues
  /** The power the dartboard wheel last stopped on, and spins started. */
  dartboard(): { landed: Power | null; spins: number }
  /**
   * Starts a practice game from a preset (a board, a level, a power to
   * roll), or with `daily` today's daily on that board. Practice uses the seed
   * from `seed`, else 1.
   */
  stage(preset: Preset, daily?: boolean): void
  /** The latest game over's run, merged bests and deltas; null before one. */
  bests(): BestsInfo | null
  /** The daily puzzle's mode, seed, stored result and last share. */
  daily(): DailyInfo
  /** Audio settings in effect; `applied` is the sound manager's mute flag. */
  audio(): AudioInfo
  /** Sound plays requested so far, per label (move tick, fall = step, land, ...). */
  sounds(): Record<SoundLabel, number>
  /** Fullscreen requests made this page load. */
  fullscreen(): { requested: number }
  /** Reduced effects on/off, and the shakes and flashes started so far. */
  effects(): EffectsInfo
  /** The board camera's current shake offset (logical px). */
  boardOffset(): { x: number; y: number }
  /** The HUD camera's current shake offset: stays zero (only the board shakes). */
  hudOffset(): { x: number; y: number }
  /** The displayed score, the cascade's running total and its step points. */
  score(): ScoreInfo
  /** The last beat's ladder step and playback rate; null before one. */
  ladder(): LadderInfo | null
  /**
   * Seed for the next `start` (otherwise random). A seeded title start is a
   * practice game: a daily always uses the date seed.
   */
  seed(n: number): void
  /** Same path as keys and buttons; false when ignored or rejected. */
  act(action: Action): boolean
  /** Multiplies animation durations from now on (1 = real speed). */
  setTimingScale(scale: number): void
  /**
   * Back to the title with every count at zero and the e2e default timing
   * scale, so tests can share one page. Saved settings and results stay.
   */
  reset(): void
}

/** What the Play scene exposes to the test API. */
type TestTarget = {
  readonly phase: Phase
  readonly paused: boolean
  readonly settingsOpen: boolean
  readonly idle: boolean
  readonly mismatches: number
  readonly actions: number
  readonly rejected: number
  readonly fullscreenRequests: number
  readonly orientation: Orientation
  readonly engineState: EngineState | null
  readonly dailyInfo: DailyInfo
  readonly fx: CueFx
  readonly director: ReplayDirector
  readonly hud: Hud
  readonly rig: CameraRig
  readonly tutorial: TutorialFlow
  readonly sound: { mute: boolean }
  /** The pip meter as drawn. */
  readonly shownMeter: PipMeter
  readonly record: RunRecord
  setNextSeed(n: number): void
  stageForTest(preset: Preset, daily?: boolean): void
  setTimingScale(scale: number): void
  resetForTest(): void
  act(action: Action): boolean
}

declare global {
  interface Window {
    __DROPCHAIN__?: DropchainTestApi
  }
}

/** A camera's current shake offset (logical px); zero when it is not shaking. */
const shakeOffset = (camera: Phaser.Cameras.Scene2D.Camera) => {
  const { _offsetX: x, _offsetY: y } = camera.shakeEffect as unknown as {
    _offsetX: number
    _offsetY: number
  }
  return { x, y }
}

/** Installs the API; returns an uninstaller. */
export const installTestApi = (target: TestTarget): (() => void) => {
  const api: DropchainTestApi = {
    ready: true,
    get idle() {
      return target.idle
    },
    get phase() {
      return target.phase
    },
    get paused() {
      return target.paused
    },
    get settingsOpen() {
      return target.settingsOpen
    },
    get mismatches() {
      return target.mismatches
    },
    get actions() {
      return target.actions
    },
    get rejected() {
      return target.rejected
    },
    get orientation() {
      return target.orientation
    },
    get world() {
      return { ...WORLD[target.orientation] }
    },
    state: () =>
      target.engineState ? structuredClone(target.engineState) : null,
    beats: () => structuredClone(target.director.beats),
    pips: () => {
      const { filled, total } = target.shownMeter
      return { filled, total, warnings: target.director.pushWarnings }
    },
    powerCues: () => ({ ...target.fx.powerCues }),
    stage: (preset, daily) =>
      target.stageForTest(structuredClone(preset), daily),
    fullscreen: () => ({ requested: target.fullscreenRequests }),
    effects: () => ({
      reduced: reducedEffects(),
      shakes: target.fx.shakes,
      flashes: target.fx.flashes,
      glows: target.fx.glows,
      particles: target.fx.particles,
      vibrations: target.fx.vibrations,
    }),
    dartboard: () => target.hud.dartboardState,
    boardOffset: () => shakeOffset(target.rig.board),
    hudOffset: () => shakeOffset(target.rig.hud),
    score: () => {
      const { cascadeSteps, counting } = target.director
      const totals = runningTotals(cascadeSteps)
      return {
        displayed: target.hud.shownScore,
        cascadeTotal: totals[totals.length - 1] ?? 0,
        steps: [...cascadeSteps],
        counting,
        best: target.hud.bestShown,
      }
    },
    ladder: () =>
      target.director.ladderInfo ? { ...target.director.ladderInfo } : null,
    bests: () => structuredClone(target.record.info),
    daily: () => structuredClone(target.dailyInfo),
    audio: () => ({ ...audioSettings(), applied: target.sound.mute }),
    sounds: () => soundCounts(),
    tutorial: () => structuredClone(target.tutorial.info),
    tutorialJump: index => {
      while ((target.tutorial.info?.index ?? index) < index) {
        target.tutorial.next()
      }
    },
    seed: n => target.setNextSeed(n),
    act: action => target.act(action),
    setTimingScale: scale => target.setTimingScale(scale),
    reset: () => target.resetForTest(),
  }
  window.__DROPCHAIN__ = api
  return () => {
    if (window.__DROPCHAIN__ === api) delete window.__DROPCHAIN__
  }
}
