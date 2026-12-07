import * as Phaser from 'phaser'
import {
  createState,
  type EngineEvent,
  type EngineResult,
  type EngineState,
} from '../../../lib/dropchain/engine'
import { EVENTS, EventBus } from '../EventBus'
import { BoardView, PULSE_TOTAL_MS } from '../view/BoardView'
import { Hud, type Stats } from '../view/Hud'
import {
  applyEvent,
  type BoardModel,
  modelFromState,
  sameBoard,
} from '../view/replay'

export type Phase = 'title' | 'playing' | 'over'

/** Delays (ms) before each engine event is shown. Phase 2 swaps in tweens. */
const TIMING = {
  dropStep: 60,
  landed: 60,
  gravity: 160,
  rowPushed: 220,
} as const

type Step = { wait: number; run: () => void }

export const randomSeed = (): number => (Math.random() * 2 ** 32) >>> 0

export class Play extends Phaser.Scene {
  private board!: BoardView
  private hud!: Hud
  /** Engine state; always ahead of (or equal to) what the board shows. */
  private state: EngineState | null = null
  private model: BoardModel | null = null
  private timers: Phaser.Time.TimerEvent[] = []
  private busy = false
  private phase: Phase = 'title'
  /** Replays whose last frame differed from the engine state (should stay 0). */
  private mismatches = 0

  constructor() {
    super('Play')
  }

  create() {
    this.board = new BoardView(this)
    this.hud = new Hud(this)
    this.newGame(randomSeed())
    EventBus.emit(EVENTS.sceneReady, this)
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

  private show(e: EngineEvent): void {
    if (!this.model) return
    this.model = applyEvent(this.model, e)
    this.board.render(this.model)
  }

  private stepsFor(e: EngineEvent, stats: Stats): Step[] {
    switch (e.type) {
      case 'moved':
        return [{ wait: 0, run: () => this.show(e) }]
      case 'dropStep':
        return [{ wait: TIMING.dropStep, run: () => this.show(e) }]
      case 'landed':
        return [{ wait: TIMING.landed, run: () => this.show(e) }]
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
              this.show(e)
              this.phase = 'over'
              this.hud.showOverlay('GAME OVER', `SCORE ${stats.score}`)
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
