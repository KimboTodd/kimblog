import * as Phaser from 'phaser'
import {
  type Bests,
  emptyBests,
  loadBests,
  mergeBests,
  saveBests,
} from '../../../lib/dropchain/bests'
import {
  createState,
  drop,
  type EngineEvent,
  type EngineResult,
  type EngineState,
  move,
} from '../../../lib/dropchain/engine'
import {
  isPushWarning,
  type PipMeter,
  pipMeter,
} from '../../../lib/dropchain/pips'
import { addDrop, bestLines } from '../../../lib/dropchain/runStats'
import {
  applyAudio,
  audioSettings,
  onAudioChange,
  playBeat,
  playMoveTick,
  playSound,
  resumeAudio,
  type SoundLabel,
  shouldTickMove,
  soundCounts,
  toggleMute,
} from '../audio'
import { browserBestsStorage } from '../bestsStore'
import { EVENTS, EventBus } from '../EventBus'
import {
  FLASH,
  MIN_FLASH_GAP_MS,
  reducedEffects,
  type ShakeKind,
  setReducedEffects,
  shakeFor,
  shakeVector,
} from '../effects'
import {
  type Action,
  bindControls,
  setKeyboardCapture,
} from '../input/controls'
import { ladderRate, ladderStep } from '../ladder'
import { REGISTRY } from '../options'
import { bindAutoPause, nextPaused } from '../pause'
import { cascadeTotal, runningTotals } from '../score'
import {
  type AudioInfo,
  type BeatRecord,
  type BestsInfo,
  type CameraOffsets,
  type EffectsInfo,
  installTestApi,
  type LadderInfo,
  type Phase,
  type PipsInfo,
  type ScoreInfo,
  type TestTarget,
  type TutorialInfo,
} from '../testApi'
import {
  FAST_FORWARD,
  fallDuration,
  hitStop,
  scaleTiming,
  stepPeriod,
  type Timing,
} from '../timing'
import {
  type InputMode,
  markTutorialDone,
  TUTORIAL,
  TUTORIAL_SEED,
  type TutorialStep,
  tutorialDone,
} from '../tutorial'
import { BoardView } from '../view/BoardView'
import { CameraRig } from '../view/cameras'
import { Hud, type Stats } from '../view/Hud'
import {
  COLORS,
  GAME_HEIGHT,
  GAME_WIDTH,
  type Orientation,
} from '../view/layout'
import { PauseView } from '../view/PauseView'
import {
  applyViewEvent,
  type BoardModel,
  beatsOf,
  emptyModel,
  mergeFalls,
  modelFromState,
  type ScoredEvent,
  sameBoard,
  viewOrder,
} from '../view/replay'
import { bindOrientation } from '../view/responsive'
import { TutorialView } from '../view/TutorialView'

/** A camera's current shake offset (logical px); zero when it is not shaking. */
const shakeOffset = (camera: Phaser.Cameras.Scene2D.Camera) => {
  const { _offsetX: x, _offsetY: y } = camera.shakeEffect as unknown as {
    _offsetX: number
    _offsetY: number
  }
  return { x, y }
}

export const randomSeed = (): number => (Math.random() * 2 ** 32) >>> 0

/** First guess at the input before any key or tap: touch on phones. */
const guessInputMode = (): InputMode => {
  try {
    return window.matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys'
  } catch {
    return 'keys'
  }
}

/** The cascade beat ("CHAIN ×n") that shakes the screen. */
const CHAIN_SHAKE_AT = 3

type GravityEvent = Extract<EngineEvent, { type: 'gravity' }>

export class Play extends Phaser.Scene implements TestTarget {
  private board!: BoardView
  private rig!: CameraRig
  private hud!: Hud
  private orientationNow: () => Orientation = () => 'portrait'
  private timing!: Timing
  /** Engine state; always ahead of (or equal to) what the board shows. */
  private state: EngineState | null = null
  private model: BoardModel | null = null
  private timers: Phaser.Time.TimerEvent[] = []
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
  /** Full-meter warnings shown so far (for the test API). */
  pushWarnings = 0
  /** The fill meter as drawn (for the test API). */
  private shownMeter: PipMeter = pipMeter(0)
  /** Camera shakes started so far (for the test API). */
  shakes = 0
  /** The latest beat's ladder step and rate (for the test API). */
  ladderInfo: LadderInfo | null = null
  /** Level-up flashes shown so far (for the test API). */
  flashes = 0
  private lastFlashAt = Number.NEGATIVE_INFINITY
  private flashCover!: Phaser.GameObjects.Rectangle
  /** Step points of the current (or last) cascade, in order (for the test API). */
  private cascadeSteps: number[] = []
  /** True while a cascade's total flies or counts into the score. */
  private counting = false
  private flyText!: Phaser.GameObjects.Text
  private countTween: Phaser.Tweens.Tween | null = null
  /** Beats shown for the latest drop, in order (for the test API). */
  beats: BeatRecord[] = []
  /** This run's records, folded from each drop's events (see runStats). */
  private run: Bests = emptyBests()
  /** The game over's merged bests; set once (the save guard), reset by a new game. */
  bestsInfo: BestsInfo | null = null
  /** True while the React instructions modal covers the game. */
  private locked = false
  /**
   * True while the settings panel is open. Like the modal it blocks the
   * board's input, and (also like the modal) it leaves pause alone: opening
   * it never pauses or resumes. Its backdrop already stops pointer taps.
   */
  settingsOpen = false
  private nextSeed: number | null = null
  private tutorialView!: TutorialView
  private pauseView!: PauseView
  /** True while the page is hidden or blurred until the player resumes. */
  paused = false
  /** Index of the tutorial step on screen; null outside the tutorial. */
  private tutorialStep: number | null = null
  /** Run the tutorial on the first Start until it's done (GameOptions). */
  private autoTutorial = true
  /** The last input used, for the tutorial's wording. */
  private inputMode: InputMode = 'keys'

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
          showInstructions: () => this.showInstructions(),
          toggleMute: () => toggleMute(this),
          toggleEffects: () => this.toggleEffects(),
          onSettings: open => {
            this.settingsOpen = open
          },
        }),
    )
    this.hud.setReducedEffects(reducedEffects())
    // Faint tint over the canvas for the level-up flash (under the pause cover).
    // The cascade total flies from the board to the HUD score: HUD layer.
    this.flyText = this.rig.build('hud', () =>
      this.add
        .text(0, 0, '', {
          fontFamily: 'monospace',
          fontSize: '40px',
          fontStyle: 'bold',
          color: '#ffffff',
          stroke: '#0f172a',
          strokeThickness: 6,
        })
        .setOrigin(0.5)
        .setDepth(5)
        .setVisible(false),
    )
    this.flashCover = this.rig.build('hud', () =>
      this.add
        .rectangle(
          GAME_WIDTH / 2,
          GAME_HEIGHT / 2,
          4 * GAME_WIDTH,
          4 * GAME_HEIGHT,
        )
        .setFillStyle(COLORS.green, 1)
        .setAlpha(0)
        .setDepth(15),
    )
    applyAudio(this)
    this.hud.setMuted(audioSettings().muted)
    const offAudio = onAudioChange(s => this.hud.setMuted(s.muted))
    this.tutorialView = this.rig.build(
      'hud',
      () => new TutorialView(this, () => this.skipTutorial()),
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
    this.inputMode = guessInputMode()
    // Before bindControls, so a prompt reads right when the input advances it.
    this.input.keyboard?.on('keydown', () => this.setInputMode('keys'))
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (p.wasTouch) this.setInputMode('touch')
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
    const onReplay = () => {
      onClosed()
      this.startTutorial()
    }
    EventBus.on(EVENTS.instructionsClosed, onClosed)
    EventBus.on(EVENTS.replayTutorial, onReplay)
    this.events.once(Phaser.Scenes.Events.DESTROY, () => {
      EventBus.off(EVENTS.instructionsClosed, onClosed)
      EventBus.off(EVENTS.replayTutorial, onReplay)
      offAudio()
    })

    this.showTitle()
    if (this.registry.get(REGISTRY.testApi)) {
      const uninstall = installTestApi(this)
      this.events.once(Phaser.Scenes.Events.DESTROY, uninstall)
    }
    // Ready marker for E2E waits (ships in prod; no test API needed).
    const container = this.scale.parent
    container.dataset.scene = 'play'
    this.events.once(Phaser.Scenes.Events.DESTROY, () => {
      delete container.dataset.scene
    })
    EventBus.emit(EVENTS.sceneReady, this)
  }

  get orientation(): Orientation {
    return this.orientationNow()
  }

  get idle(): boolean {
    return !this.busy && !this.intro
  }

  get effectsInfo(): EffectsInfo {
    return {
      reduced: reducedEffects(),
      shakes: this.shakes,
      flashes: this.flashes,
    }
  }

  get scoreInfo(): ScoreInfo {
    const totals = runningTotals(this.cascadeSteps)
    return {
      displayed: this.hud.shownScore,
      cascadeTotal: totals[totals.length - 1] ?? 0,
      steps: [...this.cascadeSteps],
      counting: this.counting,
    }
  }

  get cameraOffsets(): CameraOffsets {
    return {
      board: shakeOffset(this.rig.board),
      hud: shakeOffset(this.rig.hud),
    }
  }

  get soundInfo(): Record<SoundLabel, number> {
    return soundCounts()
  }

  get audioInfo(): AudioInfo {
    return { ...audioSettings(), applied: this.sound.mute }
  }

  get engineState(): EngineState | null {
    return this.state
  }

  get tutorialInfo(): TutorialInfo | null {
    const step = this.currentStep()
    if (!step || this.tutorialStep === null) return null
    return {
      id: step.id,
      index: this.tutorialStep,
      total: TUTORIAL.length,
      prompt: step.prompt[this.inputMode],
    }
  }

  get pips(): PipsInfo {
    const { filled, total } = this.shownMeter
    return { filled, total, warnings: this.pushWarnings }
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

  private toggleEffects(): void {
    if (this.locked) return
    setReducedEffects(!reducedEffects())
    this.hud.setReducedEffects(reducedEffects())
  }

  /**
   * A short camera shake. Skipped with reduced effects. `force` stays off, so
   * a shake already running is not restarted or stacked.
   */
  private shake(kind: ShakeKind): void {
    const camera = this.rig.board
    if (reducedEffects() || camera.shakeEffect.isRunning) return
    const { duration } = shakeFor(kind)
    const { x, y } = shakeVector(kind, camera.width, camera.height)
    camera.shake(duration, new Phaser.Math.Vector2(x, y), false)
    this.shakes += 1
  }

  /** A brief faint flash over the canvas; at most 3 a second. */
  private flash(): void {
    if (reducedEffects()) return
    if (this.time.now - this.lastFlashAt < MIN_FLASH_GAP_MS) return
    this.lastFlashAt = this.time.now
    this.flashes += 1
    this.tweens.killTweensOf(this.flashCover)
    this.flashCover.setAlpha(FLASH.alpha)
    this.tweens.add({
      targets: this.flashCover,
      alpha: 0,
      duration: FLASH.duration,
    })
  }

  private showTitle(): void {
    this.board.render(emptyModel())
    this.hud.setStats({ score: 0, level: 1, linksDropped: 0 })
    this.settleMeter(0)
    this.hud.showOverlay('DROPCHAIN', 'PRESS S OR TAP START', 'START')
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
    this.time.paused = true
    this.tweens.pauseAll()
    // Camera effects keep their own clock; end a shake so the board is at rest.
    this.rig.board.shakeEffect.reset()
    this.pauseView.show()
  }

  /** Continues exactly where the replay stopped: nothing skipped or repeated. */
  private resume(): void {
    if (!this.paused) return
    this.paused = nextPaused(this.paused, 'resume', {
      phase: this.phase,
      locked: this.locked,
    })
    this.time.paused = false
    this.tweens.resumeAll()
    this.pauseView.hide()
  }

  private showInstructions(): void {
    this.locked = true
    setKeyboardCapture(this, false)
    EventBus.emit(EVENTS.showInstructions)
  }

  private newGame(seed: number): void {
    this.cancelReplay()
    this.state = createState(seed)
    this.model = modelFromState(this.state)
    this.board.render(this.model)
    this.hud.setStats(this.state)
    this.hud.hideOverlay()
    this.phase = 'playing'
    this.run = emptyBests()
    this.bestsInfo = null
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
   * Merges the finished run into the saved bests and returns the overlay
   * lines. Runs at most once per game; a repeat shows the same result.
   */
  private saveRun(): string[] {
    if (!this.bestsInfo) {
      const storage = browserBestsStorage()
      const merged = mergeBests(loadBests(storage), this.run)
      saveBests(storage, merged.bests)
      this.bestsInfo = { run: { ...this.run }, ...merged }
    }
    const info = this.bestsInfo
    return info ? bestLines(info.run, info) : []
  }

  /** The single entry point for player actions (keys, buttons, test API). */
  /**
   * Input policy: moves apply at once, even while a drop is animating (they
   * only touch the staging row). A drop while busy fast-forwards the replay
   * and is never queued; a second one is rejected. Rejected moves and drops
   * nudge the staging link.
   */
  act(action: Action): boolean {
    if (this.locked || this.settingsOpen) return false
    // The first press only resumes; it must not also move or drop.
    if (this.paused) {
      this.resume()
      return false
    }
    if (this.intro) return false
    if (action === 'start') {
      // During the tutorial only SKIP leaves it.
      if (this.busy || this.tutorialStep !== null) return false
      if (this.autoTutorial && !tutorialDone()) this.startTutorial()
      else this.startGame()
      this.actions += 1
      return true
    }
    if (this.phase !== 'playing' || !this.state) return false
    if (action === 'drop') {
      if (this.busy) return this.fastForward()
      if (!this.tutorialAllowsDrop()) return this.reject(0, 1)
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
    let result: EngineResult = { state, events: [] }
    const dx = Math.sign(column - state.active.x)
    while (result.state.active && result.state.active.x !== column) {
      const step = move(result.state, dx)
      if (step.events.length === 0) break
      result = { state: step.state, events: [...result.events, ...step.events] }
    }
    return this.applyMoves(result)
  }

  /** Moves only touch the staging row, so they show at once. */
  private applyMoves({ state, events }: EngineResult): boolean {
    if (events.length === 0 || !this.model || !state.active) return false
    const prevX = this.state?.active?.x ?? state.active.x
    this.state = state
    this.actions += 1
    for (const e of events) this.model = applyViewEvent(this.model, e)
    this.board.moveActive(state.active.x)
    if (shouldTickMove(prevX, state.active.x)) playMoveTick(this)
    const step = this.currentStep()
    if (step?.goal === 'move' && state.active.x === step.target && !this.busy) {
      this.nextTutorialStep()
    }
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
    for (const t of this.timers) t.remove(false)
    this.timers = []
    this.busy = false
    this.setSpeed(1)
    this.countTween?.remove()
    this.countTween = null
    this.counting = false
    this.flyText.setVisible(false)
    this.tweens.killTweensOf(this.flyText)
  }

  /** Runs `run` at `ms` after the replay started (now if `ms` is 0). */
  private at(ms: number, run: () => void): void {
    if (ms <= 0) run()
    else this.timers.push(this.time.delayedCall(ms, run))
  }

  private track(e: EngineEvent): void {
    if (this.model) this.model = applyViewEvent(this.model, e)
  }

  /**
   * Advance to the drop's final state at once, then replay its events:
   * the drop and landing, each cascade step (glow → hit-stop → break →
   * gravity) on a beat that tightens per step, row pushes and game over.
   * Logic never waits on the view; the view is busy until the replay ends.
   */
  private playDrop({ state, events }: EngineResult): boolean {
    const prev = this.state
    if (!prev?.active || events.length === 0) return false
    this.state = state
    if (this.tutorialStep === null) this.run = addDrop(this.run, events, state)
    this.busy = true
    this.actions += 1
    this.beats = []
    const t = this.timing
    const stats: Stats = {
      score: prev.score,
      level: prev.level,
      linksDropped: prev.linksDropped,
    }
    const ordered = viewOrder(events)
    const pushes = ordered.some(e => e.type === 'rowPushed')
    let cursor = 0
    // Beats so far in the current cascade (the row push starts a new one).
    let combo = 0
    // Step points of the open cascade; committed to the score when it ends.
    let open: number[] | null = null
    const commit = () => {
      if (!open) return
      cursor = this.commitCascade(cursor, stats, cascadeTotal(open), combo)
      open = null
    }

    for (let i = 0; i < ordered.length; i++) {
      const e = ordered[i]
      if (e.type !== 'scored' && e.type !== 'gravity' && e.type !== 'levelUp') {
        commit()
      }
      switch (e.type) {
        case 'spawned':
          // Shown first: the next link waits in the staging row (see viewOrder).
          // The dropped link leaves the row in the same frame.
          this.track(e)
          stats.linksDropped += 1
          this.hud.setStats(stats)
          // A push-triggering spawn fills box 7 with its warning (rowPushed).
          if (!pushes) this.showMeter(pipMeter(stats.linksDropped))
          break
        case 'dropStep':
          break
        case 'landed': {
          const rows = e.y - prev.active.y
          playSound(this, 'step')
          this.board.drop(e.x, e.y, rows)
          this.board.setActive(this.model?.active ?? null)
          cursor += rows * t.dropRow
          this.at(cursor, () => {
            playSound(this, 'land')
            this.board.land(e.x, e.y)
            this.track(e)
          })
          cursor += t.land
          break
        }
        case 'scored': {
          // Gravity and level-ups that belong to this step follow it.
          const gravity: GravityEvent[] = []
          let levelUp: number | null = null
          while (i + 1 < ordered.length) {
            const next = ordered[i + 1]
            if (next.type === 'gravity') gravity.push(next)
            else if (next.type === 'levelUp') levelUp = next.level
            else break
            i += 1
          }
          if (!open) {
            open = []
            this.at(cursor, () => {
              this.cascadeSteps = []
            })
          }
          const done = this.cascadeStep(
            cursor,
            combo,
            e,
            gravity,
            levelUp,
            stats,
            open,
          )
          cursor = done.end
          combo = done.combo
          break
        }
        case 'gravity':
          // Only reachable without a preceding `scored` (not emitted today).
          this.at(cursor, () => this.track(e))
          break
        case 'levelUp':
          this.at(cursor, () => {
            stats.level = e.level
            this.hud.setStats(stats)
            this.flash()
          })
          break
        case 'rowPushed':
          // Full strip: warn, hold a beat so the tick reads, then push.
          this.at(cursor, () => this.warnPush(pipMeter(state.linksDropped)))
          cursor += t.pushWarn
          this.at(cursor, () => {
            this.board.comboEnd()
            this.track(e)
            this.settleMeter(state.linksDropped)
            this.board.pushRow()
            this.shake('rowPush')
          })
          cursor += t.rowPush
          combo = 0
          break
        case 'gameOver':
          this.at(cursor, () => {
            playSound(this, 'gameOver')
            this.shake('gameOver')
            this.track(e)
            this.board.setActive(null, false)
            this.phase = 'over'
            const lines = this.tutorialStep === null ? this.saveRun() : []
            this.hud.showOverlay(
              'GAME OVER',
              lines.length > 0 ? 'THIS RUN' : `SCORE ${stats.score}`,
              'RESTART',
              lines,
            )
          })
          break
      }
    }
    commit()
    this.at(cursor, () => {
      this.board.comboEnd()
      // Moves during the replay advanced this.state past the drop's state.
      this.finishReplay(this.state ?? state)
    })
    return true
  }

  /**
   * Schedules one cascade step from `start` and returns when it ends. Each
   * chain in the step is its own beat (glow → hit-stop → break, sound and
   * "+points"), on a beat period that tightens with the combo count; then
   * the step's gravity falls.
   */
  private cascadeStep(
    start: number,
    combo: number,
    e: ScoredEvent,
    gravity: GravityEvent[],
    levelUp: number | null,
    stats: Stats,
    steps: number[],
  ): { end: number; combo: number } {
    const t = this.timing
    const beats = beatsOf(e)
    let cursor = start
    let breakAt = start
    beats.forEach((beat, i) => {
      const n = combo + i + 1
      const last = i === beats.length - 1
      steps.push(beat.points)
      this.at(cursor, () => this.board.glow(beat.cells, beat.unlocked, n))
      breakAt = cursor + t.glow + hitStop(t, n)
      this.at(breakAt, () => {
        playBeat(this, n)
        this.ladderInfo = { beat: n, step: ladderStep(n), rate: ladderRate(n) }
        this.beats.push({
          combo: n,
          axis: beat.axis,
          points: beat.points,
          cells: beat.chain.map(({ x, y }) => ({ x, y })),
          at: this.time.now,
        })
        this.cascadeSteps.push(beat.points)
        this.board.combo(n, cascadeTotal(this.cascadeSteps))
        // One shake per cascade, when the chain reaches 3 links.
        if (n === CHAIN_SHAKE_AT) this.shake('chain')
        this.board.break(beat.cells, n)
        this.board.pop(beat.chain, beat.points, n)
        // The model drops the whole step at its last beat.
        if (last) {
          this.track(e)
          if (levelUp !== null) {
            stats.level = levelUp
            this.flash()
          }
        }
        this.hud.setStats(stats)
      })
      // Next beat's break lands one beat period after this one.
      const next = n + 1
      cursor = Math.max(
        breakAt,
        breakAt + stepPeriod(t, n) - t.glow - hitStop(t, next),
      )
    })
    combo += beats.length
    if (gravity.length === 0) return { end: breakAt + t.break, combo }
    // Cells start falling while the last break fades, so the break-to-fall
    // gap is the beat period too.
    const fallAt = breakAt + Math.max(0, stepPeriod(t, combo) - t.gravity)
    const falls = mergeFalls(gravity)
    const longest = Math.max(...falls.map(f => f.rows))
    this.at(fallAt, () => {
      for (const g of gravity) this.track(g)
      // One fall sound per falling group (this step's merged gravity).
      if (this.tutorialStep === null && falls.length > 0) {
        playSound(this, 'step')
      }
      this.board.fall(falls)
    })
    return { end: fallAt + fallDuration(t, longest), combo }
  }

  /**
   * Ends a cascade at `start`: its running total flies to the HUD score and
   * the score counts up to the new value, then a chime. Returns when it ends.
   * With reduced effects there is no fly or punch and the score updates at
   * once (the pops and the total already carried the information).
   */
  private commitCascade(
    start: number,
    stats: Stats,
    total: number,
    combo: number,
  ): number {
    const t = this.timing
    // `stats.score` is what the HUD shows; it only changes when a count lands.
    let from = 0
    const to = () => from + total
    const chime = () => {
      stats.score = to()
      this.hud.setScore(stats.score)
      this.counting = false
      this.countTween = null
      if (this.tutorialStep === null) playBeat(this, combo + 1)
    }
    if (reducedEffects()) {
      this.at(start, () => {
        from = stats.score
        this.board.comboClear()
        chime()
      })
      return start
    }
    const target = this.hud.scorePosition
    const source = this.board.comboPosition
    this.at(start, () => {
      from = stats.score
      this.counting = true
      this.board.comboClear()
      this.tweens.killTweensOf(this.flyText)
      this.flyText
        .setText(`+${total}`)
        .setPosition(source.x, source.y)
        .setAlpha(1)
        .setScale(1)
        .setVisible(true)
      this.tweens.add({
        targets: this.flyText,
        x: target.x,
        y: target.y,
        scale: 0.6,
        duration: t.scoreFly,
        ease: 'Cubic.easeIn',
        onComplete: () => this.flyText.setVisible(false),
      })
    })
    this.at(start + t.scoreFly, () => {
      this.hud.punchScore(t.scoreCount)
      this.countTween = this.tweens.addCounter({
        from,
        to: to(),
        duration: t.scoreCount,
        ease: 'Quad.easeOut',
        onUpdate: tween =>
          this.hud.setScore(Math.round(tween.getValue() ?? to())),
      })
    })
    this.at(start + t.scoreFly + t.scoreCount, () => {
      this.countTween?.remove()
      chime()
    })
    return start + t.scoreFly + t.scoreCount
  }

  /** Meter full: a short quiet tick and a pulse; the push follows. */
  private warnPush(meter: PipMeter): void {
    if (!isPushWarning(meter)) return
    this.showMeter(meter)
    if (this.tutorialStep !== null) return
    this.pushWarnings += 1
    playSound(this, 'step', { gain: 0.6, rate: 1.8, label: 'warn' })
    this.hud.warnPush()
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
    this.timers = []
    this.busy = false
    this.setSpeed(1)
    if (this.tutorialStep !== null) {
      // Let the result sink in, then show the next step's board.
      this.busy = true
      this.at(this.timing.tutorialPause, () => {
        this.timers = []
        this.busy = false
        this.nextTutorialStep()
      })
    }
  }

  private startGame(): void {
    this.newGame(this.nextSeed ?? randomSeed())
    this.nextSeed = null
  }

  private currentStep(): TutorialStep | null {
    return this.tutorialStep === null ? null : TUTORIAL[this.tutorialStep]
  }

  /** Outside the tutorial, always; in it, only over the marked column. */
  private tutorialAllowsDrop(): boolean {
    const step = this.currentStep()
    if (!step) return true
    return step.goal === 'drop' && this.state?.active?.x === step.target
  }

  /** Starts (or restarts) the tutorial from its first step. */
  startTutorial(): void {
    this.cancelReplay()
    this.hud.hideOverlay()
    this.phase = 'playing'
    this.showTutorialStep(0)
  }

  private showTutorialStep(index: number): void {
    const step = TUTORIAL[index]
    this.tutorialStep = index
    if (step.preset) {
      this.state = createState(TUTORIAL_SEED, step.preset)
      this.model = modelFromState(this.state)
      this.board.render(this.model)
      this.hud.setStats(this.state)
      this.settleMeter(this.state.linksDropped)
    }
    this.tutorialView.show(step, index, TUTORIAL.length, this.inputMode)
  }

  private nextTutorialStep(): void {
    if (this.tutorialStep === null) return
    const next = this.tutorialStep + 1
    if (next < TUTORIAL.length) {
      this.showTutorialStep(next)
      return
    }
    this.endTutorial()
    this.phase = 'title'
    this.hud.showOverlay('READY!', 'TUTORIAL COMPLETE', 'PLAY')
  }

  /** SKIP: remember it and go straight to a real game. */
  private skipTutorial(): void {
    if (this.tutorialStep === null || this.locked) return
    this.endTutorial()
    this.startGame()
    this.actions += 1
  }

  private endTutorial(): void {
    markTutorialDone()
    this.tutorialStep = null
    this.tutorialView.hide()
  }

  private setInputMode(mode: InputMode): void {
    if (mode === this.inputMode) return
    this.inputMode = mode
    const step = this.currentStep()
    if (step) this.tutorialView.setPrompt(step, mode)
  }
}
