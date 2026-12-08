import * as Phaser from 'phaser'
import {
  attemptToday,
  dailyDate,
  dailySeed,
  shareText,
} from '../../../lib/dropchain/daily'
import { createState, drop, move } from '../../../lib/dropchain/engine'
import { pipMeter } from '../../../lib/dropchain/pips'
import { diceMeter } from '../../../lib/dropchain/powers'
import type {
  Action,
  BoardModel,
  Cue,
  DailyInfo,
  DailyResult,
  DiceMeter,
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
import { walkTo } from '../input/aim'
import { bindControls, setKeyboardCapture } from '../input/controls'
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
import { saveDailyOnce, storedDaily } from '../storage/dailyStore'
import { RunRecord } from '../storage/RunRecord'
import { TutorialFlow, tutorialDone } from '../TutorialFlow'
import { FAST_FORWARD, scaleTiming, type Timing } from '../timing'
import { TUTORIAL_SEED } from '../tutorialSteps'
import { BoardView } from '../ui/BoardView'
import { CameraRig } from '../ui/CameraRig'
import { Hud } from '../ui/Hud'
import { bindOrientation } from '../ui/orientation'
import { PauseView } from '../ui/PauseView'
import {
  applyViewEvent,
  emptyModel,
  modelFromState,
  sameBoard,
} from '../ui/replay'
import { TutorialView } from '../ui/TutorialView'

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
  /** The dice meter as drawn (for the test API). */
  shownDice: DiceMeter = diceMeter(1)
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
      showDice: m => this.showDice(m),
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

  private showDice(meter: DiceMeter): void {
    this.shownDice = meter
    this.hud.setDice(meter)
  }

  /** The dice meter at rest: full while a power piece is due or staged. */
  private settleDice(state: EngineState | null): void {
    const armed = Boolean(state?.pendingPower || state?.active?.power)
    this.showDice(diceMeter(state?.level ?? 1, armed))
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
    this.settleDice(null)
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
    this.settleDice(null)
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
    this.settleDice(state)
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

  /**
   * Starts a practice game from `preset` (the test API's way to stage a power
   * piece or a level without playing there). Uses the next seed, else 1.
   */
  stageForTest(preset: Preset): void {
    this.cancelReplay()
    this.atTitle = false
    this.mode = 'practice'
    this.seed = this.nextSeed ?? 1
    this.nextSeed = null
    this.shared = null
    this.state = createState(this.seed, preset)
    this.model = modelFromState(this.state)
    this.board.render(this.model)
    this.hud.setStats(this.state)
    this.hud.hideOverlay()
    this.settleMeter(this.state.linksDropped)
    this.settleDice(this.state)
    this.phase = 'playing'
    this.record.reset()
  }

  /** A tutorial step's fresh board. */
  private loadTutorialBoard(preset: Preset): void {
    this.state = createState(TUTORIAL_SEED, preset)
    this.model = modelFromState(this.state)
    this.board.render(this.model)
    this.hud.setStats(this.state)
    this.settleMeter(this.state.linksDropped)
    this.settleDice(this.state)
  }

  /** SKIP: remember it and go straight to a real game. */
  private skipTutorial(): void {
    if (!this.tutorial.active || this.locked) return
    this.tutorial.end()
    this.startGame()
    this.actions += 1
  }
}
