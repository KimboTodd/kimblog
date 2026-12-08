import * as Phaser from 'phaser'
import {
  attemptToday,
  dailyDate,
  dailySeed,
  loadDaily,
  saveDaily,
  shareText,
} from '../../../lib/dropchain/daily'
import { createState, drop, move } from '../../../lib/dropchain/engine'
import { pipMeter } from '../../../lib/dropchain/pips'
import type {
  Action,
  BoardModel,
  Cue,
  DailyInfo,
  DailyResult,
  DailyStorage,
  EngineEvent,
  EngineResult,
  EngineState,
  Orientation,
  Phase,
  PipMeter,
  Preset,
  RunMode,
  Stats,
} from '../../../lib/dropchain/types'
import { bindBus, EVENTS, EventBus, markSceneReady } from '../EventBus'
import { requestFullscreen, shouldRequestFullscreen } from '../fullscreen'
import { CueFx } from '../fx/CueFx'
import { reducedEffects, setReducedEffects } from '../fx/effects'
import { classifyGesture } from '../input/swipe'
import { REGISTRY } from '../options'
import { bindAutoPause, freezeReplay, nextPaused, thawReplay } from '../pause'
import { ReplayDirector } from '../ReplayDirector'
import {
  applyAudio,
  audioSettings,
  onAudioChange,
  resetSoundCounts,
  resumeAudio,
  toggleMute,
} from '../sound/audio'
import { playCue } from '../sound/cueSound'
import { RunRecord } from '../storage/RunRecord'
import { TutorialFlow, tutorialDone } from '../TutorialFlow'
import { FAST_FORWARD, scaleTiming, type Timing } from '../timing'
import { TUTORIAL_SEED } from '../tutorialSteps'
import { BoardView } from '../ui/BoardView'
import { CameraRig } from '../ui/CameraRig'
import { Hud } from '../ui/Hud'
import {
  BOARD_BOTTOM,
  BOARD_TOP,
  CELL,
  COLORS,
  columnAt,
  GAME_HEIGHT,
  GAME_WIDTH,
  GAP,
  orientationOf,
  WORLD,
} from '../ui/layout'
import {
  applyViewEvent,
  emptyModel,
  modelFromState,
  sameBoard,
} from '../ui/replay'
import { TutorialView } from '../ui/TutorialView'

/**
 * Steps the link one column at a time toward `column` until it arrives or a
 * move does nothing. Events are empty when it cannot move at all.
 */
const walkTo = (state: EngineState, column: number): EngineResult => {
  let result: EngineResult = { state, events: [] }
  if (!state.active) return result
  const dx = Math.sign(column - state.active.x)
  while (result.state.active && result.state.active.x !== column) {
    const step = move(result.state, dx)
    if (step.events.length === 0) break
    result = { state: step.state, events: [...result.events, ...step.events] }
  }
  return result
}

type ControlHandlers = {
  /** Returns false when the action was ignored (busy, wrong phase, locked). */
  act: (action: Action) => boolean
  /** Tap on a board column: aim there, or drop if already aimed there. */
  aim: (column: number) => boolean
  /** The `M` key. */
  onMute?: () => void
  /** Runs first on every key or pointer press (used to resume audio). */
  onInput?: () => void
}

/**
 * Keyboard: ←/→ move, ↓ drop, S start, M mute (arrow keys are captured so the page
 * doesn't scroll). Pointer: a tap on the board aims or drops (on release, so
 * a swipe never also taps); a quick swipe anywhere off the buttons moves
 * (one column per column-width travelled) or drops (downward). Presses on
 * buttons are handled by the buttons themselves.
 */
const bindControls = (scene: Phaser.Scene, handlers: ControlHandlers): void => {
  const { act, aim, onInput, onMute } = handlers
  const kb = scene.input.keyboard
  if (kb) {
    kb.addCapture('LEFT,RIGHT,DOWN')
    const onKey =
      (action: Action, allowRepeat: boolean) => (e: KeyboardEvent) => {
        if (e.metaKey || e.ctrlKey || e.altKey) return
        if (e.repeat && !allowRepeat) return
        onInput?.()
        act(action)
      }
    kb.on('keydown-LEFT', onKey('left', true))
    kb.on('keydown-RIGHT', onKey('right', true))
    // No auto-repeat for drop/start: holding ↓ must not chain drops.
    kb.on('keydown-DOWN', onKey('drop', false))
    kb.on('keydown-S', onKey('start', false))
    kb.on('keydown-M', (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      onInput?.()
      onMute?.()
    })
  }

  // Where the current press started: a board column, or neither.
  let pressed: { column: number | null } | null = null
  scene.input.on(
    'pointerdown',
    (pointer: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      onInput?.()
      pressed =
        over.length > 0
          ? null
          : { column: columnAt(pointer.worldX, pointer.worldY) }
    },
  )
  scene.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
    const start = pressed
    pressed = null
    if (!start) return
    // Logical px per CSS px, to judge distance on the screen (the canvas has
    // `zoom` canvas px per logical px).
    const { zoom } = scene.cameras.main
    const { x: toCanvas, y: toCanvasY } = scene.scale.displayScale
    const toLogical = toCanvas / zoom
    const gesture = classifyGesture(
      (pointer.upX - pointer.downX) / toCanvas,
      (pointer.upY - pointer.downY) / toCanvasY,
      pointer.getDuration(),
      (CELL + GAP) / toLogical,
    )
    if (gesture.kind === 'tap') {
      if (start.column !== null) aim(start.column)
    } else if (gesture.kind === 'swipe') {
      if (gesture.direction === 'down') act('drop')
      else {
        for (let i = 0; i < gesture.steps; i++) {
          if (!act(gesture.direction)) break
        }
      }
    }
  })
}

/** Turn keyboard capture off while a DOM overlay (instructions) is open. */
const setKeyboardCapture = (scene: Phaser.Scene, on: boolean): void => {
  const kb = scene.input.keyboard
  if (!kb) return
  if (on) kb.enableGlobalCapture()
  else kb.disableGlobalCapture()
}

/**
 * "Tap to resume" cover drawn over the whole canvas (above the HUD, so a
 * tap anywhere resumes and never reaches a button underneath).
 */
class PauseView {
  private readonly root: Phaser.GameObjects.Container

  constructor(scene: Phaser.Scene, onResume: () => void) {
    const cx = GAME_WIDTH / 2
    const cy = (BOARD_TOP + BOARD_BOTTOM) / 2
    const text = (size: number): Phaser.Types.GameObjects.Text.TextStyle => ({
      fontFamily: 'VT323, monospace',
      fontSize: `${size}px`,
      color: COLORS.greenText,
      align: 'center',
    })
    // Larger than any layout's world, so it covers the canvas in both orientations.
    const cover = scene.add
      .rectangle(cx, GAME_HEIGHT / 2, 4 * GAME_WIDTH, 4 * GAME_HEIGHT)
      .setFillStyle(COLORS.background, 0.88)
      .setInteractive()
    cover.on('pointerdown', onResume)
    const title = scene.add
      .text(cx, cy - 50, 'PAUSED', { ...text(72), fontStyle: 'bold' })
      .setOrigin(0.5)
    const hint = scene.add
      .text(cx, cy + 50, 'TAP TO RESUME', text(40))
      .setOrigin(0.5)
    this.root = scene.add
      .container(0, 0, [cover, title, hint])
      .setDepth(20)
      .setVisible(false)
  }

  show(): void {
    this.root.setVisible(true)
  }

  hide(): void {
    this.root.setVisible(false)
  }
}

/**
 * Canvas pixels per logical px: what makes the canvas backing store match the
 * device pixels it is shown on (CSS size x devicePixelRatio), so strokes land
 * on pixels instead of being smeared by the browser's scaling. Scale.FIT shows
 * the world at the largest size that fits the parent. Clamped to 1-3 (never
 * fewer pixels than the logical size, and no more than 3x), and rounded to
 * two decimals so a resize does not re-create the canvas for tiny changes.
 */
const renderScaleFor = (
  parent: { width: number; height: number },
  world: { width: number; height: number },
  devicePixelRatio: number,
): number => {
  const fit = Math.min(parent.width / world.width, parent.height / world.height)
  const ratio = fit * (devicePixelRatio || 1)
  return Math.round(Math.min(3, Math.max(1, ratio)) * 100) / 100
}

/**
 * Keeps the canvas in the world size that fits the screen: portrait or
 * landscape (see `WORLD`), from the parent's shape, on boot and on every
 * resize or rotation. Calls `onChange` with the orientation each time it
 * changes (and once now). Returns a getter for the current orientation.
 */
const bindOrientation = (
  scene: Phaser.Scene,
  rig: CameraRig,
  onChange: (orientation: Orientation) => void,
): (() => Orientation) => {
  const { scale } = scene
  let current: Orientation | null = null
  let currentRatio = 0
  const apply = () => {
    const { width, height } = scale.parentSize
    // A hidden parent has no size yet: keep what we have.
    if (width <= 0 || height <= 0) return
    const next = orientationOf(width, height)
    const world = WORLD[next]
    const ratio = renderScaleFor(
      scale.parentSize,
      world,
      window.devicePixelRatio,
    )
    if (next === current && ratio === currentRatio) return
    const changed = next !== current
    current = next
    currentRatio = ratio
    // Fires 'resize' again; nothing has changed by then.
    scale.setGameSize(
      Math.round(world.width * ratio),
      Math.round(world.height * ratio),
    )
    rig.resize(world.width, world.height, world.scrollY, ratio)
    if (changed) onChange(next)
  }
  scale.on('resize', apply)
  scene.events.once('destroy', () => scale.off('resize', apply))
  apply()
  return () => current ?? 'portrait'
}

const noStore: DailyStorage = { getItem: () => null, setItem: () => {} }

/**
 * `window.localStorage` for the daily result, or a no-op store where it is
 * missing or throws on access (private mode, blocked cookies).
 */
const browserDailyStorage = (): DailyStorage => {
  try {
    const { localStorage } = window
    return localStorage
      ? {
          getItem: key => localStorage.getItem(key),
          setItem: (key, value) => localStorage.setItem(key, value),
        }
      : noStore
  } catch {
    return noStore
  }
}

/** The stored daily result, whatever day it is for; null if none. */
const storedDaily = (): DailyResult | null => loadDaily(browserDailyStorage())

/**
 * Saves `result` unless today's attempt is already stored (one attempt per
 * day). Returns whether it wrote.
 */
const saveDailyOnce = (result: DailyResult): boolean => {
  const storage = browserDailyStorage()
  if (attemptToday(loadDaily(storage), result.date)) return false
  return saveDaily(storage, result)
}

export const randomSeed = (): number => (Math.random() * 2 ** 32) >>> 0

export class Play extends Phaser.Scene {
  private board!: BoardView
  rig!: CameraRig
  hud!: Hud
  fx!: CueFx
  director!: ReplayDirector
  tutorial!: TutorialFlow
  private orientationNow: () => Orientation = () => 'portrait'
  private timing!: Timing
  /** Engine state; always ahead of (or equal to) what the board shows. */
  private state: EngineState | null = null
  private model: BoardModel | null = null
  private busy = false
  /**
   * True from START until the first link appears (`TIMING.firstLinkDelay`).
   * The board is blank and takes no input meanwhile.
   */
  private intro = false
  private introTimer: Phaser.Time.TimerEvent | null = null
  phase: Phase = 'title'
  /** Replays whose last frame differed from the engine state (should stay 0). */
  mismatches = 0
  /** Accepted player actions (for the test API). */
  actions = 0
  /** Drops that fast-forwarded a replay (for the test API). */
  fastForwards = 0
  /** Inputs rejected with a nudge (for the test API). */
  rejected = 0
  /** Fullscreen requests made this page load (at most one). */
  fullscreenRequests = 0
  /** The fill meter as drawn (for the test API). */
  shownMeter: PipMeter = pipMeter(0)
  readonly record = new RunRecord()
  /** True while the React instructions modal covers the game. */
  private locked = false
  /**
   * True while the settings panel is open. Like the modal it blocks the
   * board's input, and (also like the modal) it leaves pause alone: opening
   * it never pauses or resumes. Its backdrop already stops pointer taps.
   */
  settingsOpen = false
  private nextSeed: number | null = null
  /** The current game's mode and seed (null before the first game). */
  private mode: RunMode | null = null
  private seed: number | null = null
  /** The mode the next game starts in (a daily waits out the tutorial). */
  private pendingMode: RunMode = 'practice'
  /** True while the title shows (S and a tap on its box start the title's mode). */
  private atTitle = false
  /** Day of the current daily game, taken when it starts. */
  private dailyDay = ''
  /** This session's daily result, for when storage is unavailable. */
  private dailyDone: DailyResult | null = null
  /** The last SHARE press: the text and whether the clipboard took it. */
  private shared: DailyInfo['share'] = null
  private pauseView!: PauseView
  /** True while the page is hidden or blurred until the player resumes. */
  paused = false
  /** Run the tutorial on the first Start until it's done (GameOptions). */
  private autoTutorial = true

  constructor() {
    super('Play')
  }

  create() {
    this.timing = scaleTiming(this.registry.get(REGISTRY.timingScale) ?? 1)
    this.rig = new CameraRig(this)
    this.board = this.rig.build('board', () => new BoardView(this, this.timing))
    this.hud = this.rig.build(
      'hud',
      () =>
        new Hud(this, {
          act: a => this.act(a),
          share: () => this.share(),
          showInstructions: () => this.showInstructions(),
          toggleMute: () => toggleMute(this),
          toggleEffects: () => this.toggleEffects(),
          onSettings: open => {
            this.settingsOpen = open
          },
        }),
    )
    this.hud.setReducedEffects(reducedEffects())
    this.director = new ReplayDirector(this, this.rig, {
      board: this.board,
      hud: this.hud,
      timing: () => this.timing,
      inTutorial: () => this.tutorial.active,
      model: () => this.model,
      cue: c => this.cue(c),
      track: e => this.track(e),
      showMeter: m => this.showMeter(m),
      settleMeter: n => this.settleMeter(n),
      gameOver: (e, stats) => this.gameOver(e, stats),
      finish: fallback => this.finishReplay(this.state ?? fallback),
    })
    this.fx = new CueFx(this, this.rig, this.board, this.hud)
    applyAudio(this)
    this.hud.setMuted(audioSettings().muted)
    const offAudio = onAudioChange(s => this.hud.setMuted(s.muted))
    this.tutorial = new TutorialFlow(
      this.rig.build(
        'hud',
        () => new TutorialView(this, () => this.skipTutorial()),
      ),
      {
        loadPreset: preset => this.loadTutorialBoard(preset),
        finished: () => {
          this.phase = 'title'
          this.hud.showOverlay('READY!', 'TUTORIAL COMPLETE', 'PLAY')
        },
      },
    )
    this.pauseView = this.rig.build(
      'hud',
      () => new PauseView(this, () => this.resume()),
    )
    bindAutoPause(this, () => this.pause())
    this.orientationNow = bindOrientation(this, this.rig, o =>
      this.hud.place(o),
    )
    this.autoTutorial = this.registry.get(REGISTRY.tutorial) ?? true
    // Before bindControls, so a prompt reads right when the input advances it.
    this.input.keyboard?.on('keydown', () => this.tutorial.setInputMode('keys'))
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (p.wasTouch) this.tutorial.setInputMode('touch')
    })
    bindControls(this, {
      act: a => this.act(a),
      aim: c => this.aim(c),
      onInput: () => resumeAudio(this),
      onMute: () => {
        if (!this.locked) toggleMute(this)
      },
    })

    const onClosed = () => {
      this.locked = false
      setKeyboardCapture(this, true)
    }
    bindBus(this, {
      [EVENTS.instructionsClosed]: onClosed,
      [EVENTS.replayTutorial]: () => {
        onClosed()
        this.startTutorial()
      },
    })
    this.events.once(Phaser.Scenes.Events.DESTROY, offAudio)

    this.showTitle()
    if (this.registry.get(REGISTRY.testApi)) {
      // Test-only code: its own chunk, fetched only in e2e mode. The scene
      // is marked ready once the API is installed.
      void import('../testApi').then(({ installTestApi }) => {
        const uninstall = installTestApi(this)
        this.events.once(Phaser.Scenes.Events.DESTROY, uninstall)
        markSceneReady(this)
      })
    } else {
      markSceneReady(this)
    }
  }

  /** Something happened: play its sound and show its effect (see `Cue`). */
  private cue(cue: Cue): void {
    playCue(this, cue)
    this.fx.show(cue)
  }

  // Read by the test API (its TestTarget type).
  get orientation(): Orientation {
    return this.orientationNow()
  }

  get idle(): boolean {
    return !this.busy && !this.intro
  }

  get engineState(): EngineState | null {
    return this.state
  }

  get dailyInfo(): DailyInfo {
    return {
      mode: this.mode,
      seed: this.seed,
      played: this.todayResult() !== null,
      stored: storedDaily(),
      share: this.shared ? { ...this.shared } : null,
      title: this.hud.titleLines,
    }
  }

  /** Today's daily result, if the player already has one. */
  private todayResult(): DailyResult | null {
    const today = dailyDate(new Date())
    const stored = storedDaily()
    if (attemptToday(stored, today)) return stored
    return attemptToday(this.dailyDone, today) ? this.dailyDone : null
  }

  private showMeter(meter: PipMeter): void {
    this.shownMeter = meter
    this.hud.setPips(meter)
  }

  /** The meter at rest: a push, if one was due, has already happened. */
  private settleMeter(linksDropped: number): void {
    this.showMeter(pipMeter(linksDropped, true))
  }

  setNextSeed(seed: number): void {
    this.nextSeed = seed >>> 0
  }

  setTimingScale(scale: number): void {
    this.timing = scaleTiming(scale)
    this.board.timing = this.timing
  }

  /**
   * Back to a fresh title, as after a page load: counts zero, timing at its
   * default, no game, pause, panel, modal lock or tutorial. Saved settings
   * and results stay (the test API's reset; a test that needs them clean
   * uses its own page).
   */
  resetForTest(): void {
    this.cancelReplay()
    this.paused = false
    this.pauseView.hide()
    thawReplay(this)
    this.rig.board.shakeEffect.reset()
    this.hud.closeSettings()
    this.locked = false
    setKeyboardCapture(this, true)
    this.tutorial.abandon()
    this.state = null
    this.model = null
    this.mode = null
    this.seed = null
    this.shared = null
    this.nextSeed = null
    this.pendingMode = 'practice'
    this.dailyDone = null
    this.mismatches = 0
    this.actions = 0
    this.fastForwards = 0
    this.rejected = 0
    this.fullscreenRequests = 0
    this.fx.resetCounts()
    this.director.resetRecords()
    this.record.reset()
    resetSoundCounts()
    this.setTimingScale(this.registry.get(REGISTRY.timingScale) ?? 1)
    this.showTitle()
  }

  private toggleEffects(): void {
    if (this.locked) return
    setReducedEffects(!reducedEffects())
    this.hud.setReducedEffects(reducedEffects())
  }

  private showTitle(): void {
    this.board.render(emptyModel())
    this.hud.setStats({ score: 0, level: 1, linksDropped: 0 })
    this.settleMeter(0)
    const played = this.todayResult()
    this.hud.showTitle(
      played ? 'PLAY ON' : 'PRESS START',
      played
        ? [
            'DAILY CLEARED',
            `SCORE ${played.score}  LVL ${played.level}  CHAIN ${played.longestChain}`,
          ]
        : ['DAILY CHALLENGE'],
    )
    this.atTitle = true
    this.phase = 'title'
  }

  /**
   * Freezes the replay (timers and tweens keep their progress) and covers
   * the board. Engine state is untouched.
   */
  private pause(): void {
    const paused = nextPaused(this.paused, 'interrupt', {
      phase: this.phase,
      locked: this.locked,
    })
    if (paused === this.paused) return
    this.paused = paused
    freezeReplay(this, this.rig.board)
    this.pauseView.show()
  }

  /** Continues exactly where the replay stopped: nothing skipped or repeated. */
  private resume(): void {
    if (!this.paused) return
    this.paused = nextPaused(this.paused, 'resume', {
      phase: this.phase,
      locked: this.locked,
    })
    thawReplay(this)
    this.pauseView.hide()
  }

  private showInstructions(): void {
    this.locked = true
    setKeyboardCapture(this, false)
    EventBus.emit(EVENTS.showInstructions)
  }

  private newGame(seed: number, mode: RunMode): void {
    this.cancelReplay()
    this.mode = mode
    this.seed = seed
    this.shared = null
    this.state = createState(seed)
    this.model = modelFromState(this.state)
    this.board.render(this.model)
    this.hud.setStats(this.state)
    this.hud.hideOverlay()
    this.phase = 'playing'
    this.record.reset()
    this.beginIntro(this.state)
  }

  /**
   * The start beat: a blank board and an empty meter, then the first link
   * and box 1 appear together. The delay is a Clock event, so pause freezes it.
   */
  private beginIntro(state: EngineState): void {
    this.board.setActive(null, false)
    this.settleMeter(0)
    this.intro = true
    this.introTimer = this.time.delayedCall(this.timing.firstLinkDelay, () => {
      this.intro = false
      this.introTimer = null
      this.board.setActive(this.model?.active ?? null)
      this.showMeter(pipMeter(state.linksDropped))
    })
  }

  /**
   * Game over, at its place in the replay: the board stops, the run's bests
   * are merged and saved (at most once per game; the tutorial saves nothing),
   * and the overlay shows them.
   */
  private gameOver(e: EngineEvent, stats: Stats): void {
    this.track(e)
    this.board.setActive(null, false)
    this.phase = 'over'
    const lines = this.tutorial.active ? [] : this.record.finish()
    const daily = this.mode === 'daily' && !this.tutorial.active
    if (daily) this.saveDaily()
    this.hud.showOverlay(
      'GAME OVER',
      lines.length > 0 ? 'THIS RUN' : `SCORE ${stats.score}`,
      'RESTART',
      lines,
      daily,
    )
  }

  /**
   * A daily game over: store the result (one attempt per day, so a repeat
   * writes nothing) and keep it for SHARE. `record.info` is set once per game,
   * so this runs once per game over.
   */
  private saveDaily(): void {
    const run = this.record.info?.run
    if (!run) return
    const result: DailyResult = {
      date: this.dailyDay,
      score: run.score,
      level: run.level,
      longestChain: run.longestChain,
    }
    saveDailyOnce(result)
    this.dailyDone = result
  }

  /**
   * SHARE: copy the spoiler-free text, or show it when the clipboard is
   * missing or refuses. Never throws.
   */
  private share(): void {
    if (this.blocked() || this.mode !== 'daily' || !this.dailyDone) return
    const text = shareText(this.dailyDone)
    const show = (copied: boolean) => {
      this.shared = { text, copied }
      this.hud.setShareNote(copied ? 'COPIED TO CLIPBOARD' : text)
    }
    try {
      const write = navigator.clipboard?.writeText(text)
      if (!write) return show(false)
      write.then(
        () => show(true),
        () => show(false),
      )
    } catch {
      show(false)
    }
  }

  /**
   * True while input is blocked (modal, settings, intro). The first press
   * while paused only resumes. Pause and these locks are not changed by the
   * daily flow.
   */
  private blocked(): boolean {
    if (this.locked || this.settingsOpen) return true
    if (this.paused) {
      this.resume()
      return true
    }
    return this.intro
  }

  /**
   * Input policy: moves apply at once, even while a drop is animating (they
   * only touch the staging row). A drop while busy fast-forwards the replay
   * and is never queued; a second one is rejected. Rejected moves and drops
   * nudge the staging link. The single entry point for player actions (keys,
   * buttons, test API).
   */
  act(action: Action): boolean {
    // The first press while paused only resumes; it must not also move or drop.
    if (this.blocked()) return false
    if (action === 'start') {
      // Synchronously in the tap or key handler: that is the user gesture.
      if (shouldRequestFullscreen(this.fullscreenRequests > 0, true)) {
        const dryRun = Boolean(this.registry.get(REGISTRY.testApi))
        if (requestFullscreen(dryRun)) this.fullscreenRequests += 1
      }
      return this.begin(this.startMode())
    }
    if (this.phase !== 'playing' || !this.state) return false
    if (action === 'drop') {
      if (this.busy) return this.fastForward()
      if (!this.tutorial.allowsDrop(this.state.active?.x))
        return this.reject(0, 1)
      return this.playDrop(drop(this.state))
    }
    const dx = action === 'left' ? -1 : 1
    return this.applyMoves(move(this.state, dx)) || this.reject(dx, 0)
  }

  /** Tap on a column: move the link there, or drop it if it's already there. */
  aim(column: number): boolean {
    if (this.paused) {
      this.resume()
      return false
    }
    if (this.locked || this.settingsOpen || this.phase !== 'playing') {
      return false
    }
    if (this.intro) return false
    const { state } = this
    if (!state?.active) return false
    if (column === state.active.x) return this.act('drop')
    return this.applyMoves(walkTo(state, column))
  }

  /** Moves only touch the staging row, so they show at once. */
  private applyMoves({ state, events }: EngineResult): boolean {
    if (events.length === 0 || !this.model || !state.active) return false
    const prevX = this.state?.active?.x ?? state.active.x
    this.state = state
    this.actions += 1
    for (const e of events) this.model = applyViewEvent(this.model, e)
    this.board.moveActive(state.active.x)
    this.cue({ type: 'move', from: prevX, to: state.active.x })
    this.tutorial.moved(state.active.x, this.busy)
    return true
  }

  /** Plays the rest of the current replay `FAST_FORWARD` times faster. */
  private fastForward(): boolean {
    if (this.time.timeScale !== 1) return this.reject(0, 1)
    this.setSpeed(FAST_FORWARD)
    this.fastForwards += 1
    return true
  }

  /** Visible feedback for an input that did nothing. */
  private reject(dx: number, dy: number): false {
    this.rejected += 1
    this.board.nudge(dx, dy)
    return false
  }

  private setSpeed(scale: number): void {
    this.time.timeScale = scale
    this.tweens.timeScale = scale
  }

  private cancelReplay(): void {
    this.introTimer?.remove(false)
    this.introTimer = null
    this.intro = false
    this.director.cancel()
    this.busy = false
    this.setSpeed(1)
  }

  private track(e: EngineEvent): void {
    if (this.model) this.model = applyViewEvent(this.model, e)
  }

  /**
   * Advances to the drop's final state at once, then hands its events to the
   * director to replay. Logic never waits on the view; the view is busy until
   * the replay ends.
   */
  private playDrop(result: EngineResult): boolean {
    const prev = this.state
    if (!prev?.active || result.events.length === 0) return false
    this.state = result.state
    if (!this.tutorial.active) {
      this.record.add(result.events, result.state)
    }
    this.busy = true
    this.actions += 1
    this.director.play(prev, result)
    return true
  }

  private finishReplay(state: EngineState): void {
    const target = modelFromState(state)
    // The replayed model and the drawn tiles must both match the engine.
    const drifted =
      !this.model || !sameBoard(this.model, target) || !this.board.shows(target)
    if (drifted) {
      this.mismatches += 1
      this.board.render(target)
    }
    this.model = target
    this.hud.setStats(state)
    this.settleMeter(state.linksDropped)
    this.director.clearTimers()
    this.busy = false
    this.setSpeed(1)
    if (this.tutorial.active) {
      // Let the result sink in, then show the next step's board.
      this.busy = true
      this.director.at(this.timing.tutorialPause, () => {
        this.director.clearTimers()
        this.busy = false
        this.tutorial.next()
      })
    }
  }

  /**
   * What S, a tap on the title box and START start. On the title: today's
   * daily, or practice once it is played (a daily is once per day). Test
   * seeds are for practice, so a seeded title start is practice. Elsewhere
   * (RESTART, the tutorial's PLAY): the pending mode, practice by default.
   */
  private startMode(): RunMode {
    if (!this.atTitle) return this.pendingMode
    return this.todayResult() || this.nextSeed !== null ? 'practice' : 'daily'
  }

  /** Starts a game in `mode`, after the tutorial on the first run. */
  private begin(mode: RunMode): boolean {
    // During the tutorial only SKIP leaves it.
    if (this.busy || this.tutorial.active) return false
    this.atTitle = false
    if (this.autoTutorial && !tutorialDone()) {
      this.startTutorial()
      this.pendingMode = mode
    } else this.startGame(mode)
    this.actions += 1
    return true
  }

  /**
   * A daily is seeded by the player's local date and never uses the test
   * API's seed; practice uses it once, else a random seed.
   */
  private startGame(mode: RunMode = this.pendingMode): void {
    this.pendingMode = 'practice'
    if (mode === 'daily' && !this.todayResult()) {
      this.dailyDay = dailyDate(new Date())
      this.newGame(dailySeed(this.dailyDay), 'daily')
      return
    }
    this.newGame(this.nextSeed ?? randomSeed(), 'practice')
    this.nextSeed = null
  }

  /** Starts (or restarts) the tutorial from its first step. */
  startTutorial(): void {
    this.atTitle = false
    this.cancelReplay()
    this.hud.hideOverlay()
    this.phase = 'playing'
    this.tutorial.start()
  }

  /** A tutorial step's fresh board. */
  private loadTutorialBoard(preset: Preset): void {
    this.state = createState(TUTORIAL_SEED, preset)
    this.model = modelFromState(this.state)
    this.board.render(this.model)
    this.hud.setStats(this.state)
    this.settleMeter(this.state.linksDropped)
  }

  /** SKIP: remember it and go straight to a real game. */
  private skipTutorial(): void {
    if (!this.tutorial.active || this.locked) return
    this.tutorial.end()
    this.startGame()
    this.actions += 1
  }
}
