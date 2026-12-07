import * as Phaser from 'phaser'
import {
  createState,
  drop,
  type EngineEvent,
  type EngineResult,
  type EngineState,
  move,
} from '../../../lib/dropchain/engine'
import { playBeat, playSound, resumeAudio } from '../audio'
import { EVENTS, EventBus } from '../EventBus'
import {
  type Action,
  bindControls,
  setKeyboardCapture,
} from '../input/controls'
import { REGISTRY } from '../options'
import {
  type BeatRecord,
  installTestApi,
  type Phase,
  type TestTarget,
} from '../testApi'
import {
  FAST_FORWARD,
  fallDuration,
  hitStop,
  scaleTiming,
  stepPeriod,
  type Timing,
} from '../timing'
import { BoardView } from '../view/BoardView'
import { Hud, type Stats } from '../view/Hud'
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

export const randomSeed = (): number => (Math.random() * 2 ** 32) >>> 0

type GravityEvent = Extract<EngineEvent, { type: 'gravity' }>

export class Play extends Phaser.Scene implements TestTarget {
  private board!: BoardView
  private hud!: Hud
  private timing!: Timing
  /** Engine state; always ahead of (or equal to) what the board shows. */
  private state: EngineState | null = null
  private model: BoardModel | null = null
  private timers: Phaser.Time.TimerEvent[] = []
  private busy = false
  phase: Phase = 'title'
  /** Replays whose last frame differed from the engine state (should stay 0). */
  mismatches = 0
  /** Accepted player actions (for the test API). */
  actions = 0
  /** Drops that fast-forwarded a replay (for the test API). */
  fastForwards = 0
  /** Inputs rejected with a nudge (for the test API). */
  rejected = 0
  /** Beats shown for the latest drop, in order (for the test API). */
  beats: BeatRecord[] = []
  /** True while the React instructions modal covers the game. */
  private locked = false
  private nextSeed: number | null = null

  constructor() {
    super('Play')
  }

  create() {
    this.timing = scaleTiming(this.registry.get(REGISTRY.timingScale) ?? 1)
    this.board = new BoardView(this, this.timing)
    this.hud = new Hud(this, {
      act: a => this.act(a),
      showInstructions: () => this.showInstructions(),
    })
    bindControls(this, {
      act: a => this.act(a),
      aim: c => this.aim(c),
      onInput: () => resumeAudio(this),
    })

    const onClosed = () => {
      this.locked = false
      setKeyboardCapture(this, true)
    }
    EventBus.on(EVENTS.instructionsClosed, onClosed)
    this.events.once(Phaser.Scenes.Events.DESTROY, () =>
      EventBus.off(EVENTS.instructionsClosed, onClosed),
    )

    this.showTitle()
    if (this.registry.get(REGISTRY.testApi)) {
      const uninstall = installTestApi(this)
      this.events.once(Phaser.Scenes.Events.DESTROY, uninstall)
    }
    EventBus.emit(EVENTS.sceneReady, this)
  }

  get idle(): boolean {
    return !this.busy
  }

  get engineState(): EngineState | null {
    return this.state
  }

  setNextSeed(seed: number): void {
    this.nextSeed = seed >>> 0
  }

  setTimingScale(scale: number): void {
    this.timing = scaleTiming(scale)
    this.board.timing = this.timing
  }

  private showTitle(): void {
    this.board.render(emptyModel())
    this.hud.setStats({ score: 0, level: 1, linksDropped: 0 })
    this.hud.showOverlay('DROPCHAIN', 'PRESS S OR TAP START', 'START')
    this.phase = 'title'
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
  }

  /** The single entry point for player actions (keys, buttons, test API). */
  /**
   * Input policy: moves apply at once, even while a drop is animating (they
   * only touch the staging row). A drop while busy fast-forwards the replay
   * and is never queued; a second one is rejected. Rejected moves and drops
   * nudge the staging link.
   */
  act(action: Action): boolean {
    if (this.locked) return false
    if (action === 'start') {
      if (this.busy) return false
      this.newGame(this.nextSeed ?? randomSeed())
      this.nextSeed = null
      this.actions += 1
      return true
    }
    if (this.phase !== 'playing' || !this.state) return false
    if (action === 'drop') {
      if (this.busy) return this.fastForward()
      return this.playDrop(drop(this.state))
    }
    const dx = action === 'left' ? -1 : 1
    return this.applyMoves(move(this.state, dx)) || this.reject(dx, 0)
  }

  /** Tap on a column: move the link there, or drop it if it's already there. */
  aim(column: number): boolean {
    if (this.locked || this.phase !== 'playing') return false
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
    this.state = state
    this.actions += 1
    for (const e of events) this.model = applyViewEvent(this.model, e)
    this.board.moveActive(state.active.x)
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
    for (const t of this.timers) t.remove(false)
    this.timers = []
    this.busy = false
    this.setSpeed(1)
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
    let cursor = 0
    // Beats so far in the current cascade (the row push starts a new one).
    let combo = 0

    for (let i = 0; i < ordered.length; i++) {
      const e = ordered[i]
      switch (e.type) {
        case 'spawned':
          // Shown first: the next link waits in the staging row (see viewOrder).
          // The dropped link leaves the row in the same frame.
          this.track(e)
          stats.linksDropped += 1
          this.hud.setStats(stats)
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
          const done = this.cascadeStep(
            cursor,
            combo,
            e,
            gravity,
            levelUp,
            stats,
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
          })
          break
        case 'rowPushed':
          this.at(cursor, () => {
            this.board.comboEnd()
            this.track(e)
            this.board.pushRow()
          })
          cursor += t.rowPush
          combo = 0
          break
        case 'gameOver':
          this.at(cursor, () => {
            playSound(this, 'gameOver')
            this.track(e)
            this.board.setActive(null, false)
            this.phase = 'over'
            this.hud.showOverlay('GAME OVER', `SCORE ${stats.score}`, 'RESTART')
          })
          break
      }
    }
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
  ): { end: number; combo: number } {
    const t = this.timing
    const beats = beatsOf(e)
    let cursor = start
    let breakAt = start
    beats.forEach((beat, i) => {
      const n = combo + i + 1
      const last = i === beats.length - 1
      this.at(cursor, () => this.board.glow(beat.cells, beat.unlocked, n))
      breakAt = cursor + t.glow + hitStop(t, n)
      this.at(breakAt, () => {
        playBeat(this, n)
        this.beats.push({
          combo: n,
          axis: beat.axis,
          points: beat.points,
          cells: beat.chain.map(({ x, y }) => ({ x, y })),
          at: this.time.now,
        })
        this.board.combo(n)
        this.board.break(beat.cells, n)
        this.board.pop(beat.chain, beat.points, n)
        stats.score += beat.points
        // The model drops the whole step at its last beat.
        if (last) {
          this.track(e)
          if (levelUp !== null) stats.level = levelUp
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
      this.board.fall(falls)
    })
    return { end: fallAt + fallDuration(t, longest), combo }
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
    this.timers = []
    this.busy = false
    this.setSpeed(1)
  }
}
