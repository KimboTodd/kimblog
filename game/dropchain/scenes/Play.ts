import * as Phaser from 'phaser'
import {
  createState,
  drop,
  type EngineEvent,
  type EngineResult,
  type EngineState,
  move,
} from '../../../lib/dropchain/engine'
import { playSound, resumeAudio, type SoundKey } from '../audio'
import { EVENTS, EventBus } from '../EventBus'
import {
  type Action,
  bindControls,
  setKeyboardCapture,
} from '../input/controls'
import { REGISTRY } from '../options'
import { installTestApi, type Phase, type TestTarget } from '../testApi'
import { BoardView, PULSE_TOTAL_MS } from '../view/BoardView'
import { Hud, type Stats } from '../view/Hud'
import {
  applyEvent,
  type BoardModel,
  emptyModel,
  modelFromState,
  sameBoard,
} from '../view/replay'

/** Delays (ms) before each engine event is shown. Phase 2 swaps in tweens. */
const TIMING = {
  dropStep: 60,
  landed: 60,
  gravity: 160,
  rowPushed: 220,
} as const

type Step = { wait: number; run: () => void }

export const randomSeed = (): number => (Math.random() * 2 ** 32) >>> 0

export class Play extends Phaser.Scene implements TestTarget {
  private board!: BoardView
  private hud!: Hud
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
  /** True while the React instructions modal covers the game. */
  private locked = false
  private nextSeed: number | null = null

  constructor() {
    super('Play')
  }

  create() {
    this.board = new BoardView(this)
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
  act(action: Action): boolean {
    if (this.locked || this.busy) return false
    if (action === 'start') {
      this.newGame(this.nextSeed ?? randomSeed())
      this.nextSeed = null
      this.actions += 1
      return true
    }
    if (this.phase !== 'playing' || !this.state) return false
    if (action === 'drop') return this.apply(drop(this.state))
    return this.apply(move(this.state, action === 'left' ? -1 : 1))
  }

  /** Tap on a column: move the link there, or drop it if it's already there. */
  aim(column: number): boolean {
    if (this.locked || this.busy || this.phase !== 'playing') return false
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
    return this.apply(result)
  }

  private cancelReplay(): void {
    for (const t of this.timers) t.remove(false)
    this.timers = []
    this.busy = false
  }

  /**
   * Advance to `result.state` at once and replay its events on the board.
   * Logic never waits on the view; the view is busy until the replay ends.
   */
  protected apply({ state, events }: EngineResult): boolean {
    const prev = this.state
    if (!prev || events.length === 0) return false
    this.state = state
    this.busy = true
    this.actions += 1

    const stats: Stats = {
      score: prev.score,
      level: prev.level,
      linksDropped: prev.linksDropped,
    }
    const steps = events.flatMap(e => this.stepsFor(e, stats))
    steps.push({ wait: 0, run: () => this.finishReplay(state) })
    this.schedule(steps)
    return true
  }

  /** Runs steps in order; zero-wait steps run together with the previous one. */
  private schedule(steps: Step[]): void {
    let at = 0
    let batch: (() => void)[] = []
    const flush = () => {
      const runs = batch
      batch = []
      if (runs.length === 0) return
      const go = () => {
        for (const run of runs) run()
      }
      if (at === 0) go()
      else this.timers.push(this.time.delayedCall(at, go))
    }
    for (const { wait, run } of steps) {
      if (wait > 0) {
        flush()
        at += wait
      }
      batch.push(run)
    }
    flush()
  }

  private show(e: EngineEvent, sound?: SoundKey): void {
    if (sound) playSound(this, sound)
    if (!this.model) return
    this.model = applyEvent(this.model, e)
    this.board.render(this.model)
  }

  private stepsFor(e: EngineEvent, stats: Stats): Step[] {
    switch (e.type) {
      case 'moved':
        return [{ wait: 0, run: () => this.show(e) }]
      case 'dropStep':
        return [{ wait: TIMING.dropStep, run: () => this.show(e, 'step') }]
      case 'landed':
        return [{ wait: TIMING.landed, run: () => this.show(e, 'land') }]
      case 'scored':
        return [
          {
            wait: 0,
            run: () => {
              // Show unlocked 8s first, pulse the scorers, then clear them.
              if (this.model) {
                for (const u of e.unlocked) this.model.grid[u.y][u.x] = u.value
                this.board.render(this.model)
              }
              this.board.pulse(e.cells)
              playSound(this, 'score')
              stats.score += e.points
              this.hud.setStats(stats)
            },
          },
          { wait: PULSE_TOTAL_MS, run: () => this.show(e) },
        ]
      case 'levelUp':
        return [
          {
            wait: 0,
            run: () => {
              stats.level = e.level
              this.hud.setStats(stats)
            },
          },
        ]
      case 'gravity':
        return [{ wait: TIMING.gravity, run: () => this.show(e) }]
      case 'spawned':
        return [
          {
            wait: 0,
            run: () => {
              this.show(e)
              stats.linksDropped += 1
              this.hud.setStats(stats)
            },
          },
        ]
      case 'rowPushed':
        return [{ wait: TIMING.rowPushed, run: () => this.show(e) }]
      case 'gameOver':
        return [
          {
            wait: 0,
            run: () => {
              this.show(e, 'gameOver')
              this.phase = 'over'
              this.hud.showOverlay(
                'GAME OVER',
                `SCORE ${stats.score}`,
                'RESTART',
              )
            },
          },
        ]
    }
  }

  private finishReplay(state: EngineState): void {
    const target = modelFromState(state)
    if (this.model && !sameBoard(this.model, target)) this.mismatches += 1
    this.model = target
    this.board.render(target)
    this.hud.setStats(state)
    this.timers = []
    this.busy = false
  }
}
