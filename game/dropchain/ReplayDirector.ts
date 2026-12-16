/**
 * Replay choreography: turns one drop's engine events into timed view steps
 * (drop, landing, each cascade beat, score count-up, row push, game over).
 * Owner: gameplay sequencing. It decides WHEN things happen and emits cues
 * (see `Cue`) for sound and effects; it never picks a sound or an effect.
 * Phaser objects it drives: BoardView, Hud and the score fly-out text. The
 * Play scene owns input, pause, the tutorial and engine state, and supplies
 * them through `DirectorHost`.
 */

import * as Phaser from 'phaser'
import { isPushWarning, pipMeter } from '../../lib/dropchain/pips'
import { isPowerLevel } from '../../lib/dropchain/powers'
import type {
  BeatRecord,
  BoardModel,
  Cue,
  EngineEvent,
  EngineResult,
  EngineState,
  LadderInfo,
  PipMeter,
  Position,
  Power,
  ScoredEvent,
  Stats,
} from '../../lib/dropchain/types'
import { reducedEffects } from './fx/effects'
import { Scheduler, type Step } from './scheduler'
import { cascadeTotal } from './score'
import { ladderFor } from './sound/cueSound'
import {
  effectTiming,
  fallDuration,
  hitStop,
  powerDuration,
  stepPeriod,
  type Timing,
} from './timing'
import type { BoardView } from './ui/BoardView'
import type { Hud } from './ui/Hud'
import { COLORS } from './ui/layout'
import { beatsOf, mergeFalls, viewOrder } from './ui/replay'
import { ScoreDisplay } from './ui/ScoreDisplay'

type GravityEvent = Extract<EngineEvent, { type: 'gravity' }>

/** What the director needs from the scene. */
type DirectorHost = {
  board: BoardView
  hud: Hud
  timing(): Timing
  inTutorial(): boolean
  /** The replayed model, for the staging link. */
  model(): BoardModel | null
  /** Sound and effects for a moment (see `Cue`). */
  cue(cue: Cue): void
  /** Applies a view event to the replayed model. */
  track(e: EngineEvent): void
  showMeter(meter: PipMeter): void
  settleMeter(linksDropped: number): void
  /** Game over: track it, show the overlay, save the run. */
  gameOver(e: EngineEvent, stats: Stats): void
  /** The replay ended; `fallback` is the drop's final engine state. */
  finish(fallback: EngineState): void
}

export class ReplayDirector {
  /** Beats shown for the latest drop, in order (for the test API). */
  beats: BeatRecord[] = []
  /** The latest beat's ladder step and rate (for the test API). */
  ladderInfo: LadderInfo | null = null
  /** Step points of the current (or last) cascade, in order (for the test API). */
  cascadeSteps: number[] = []
  /** Full-meter warnings shown so far (for the test API). */
  pushWarnings = 0
  /** The replay's steps; advanced by `tick` on the scene's one clock. */
  private readonly steps = new Scheduler()
  private timers: Step[] = []
  /** Every score display; it runs on its own clock, apart from the replay. */
  private readonly score: ScoreDisplay

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly host: DirectorHost,
  ) {
    this.score = new ScoreDisplay(scene, host.board, host.hud, () =>
      host.timing(),
    )
  }

  /** True while a share is in the air or the score is counting up. */
  get counting(): boolean {
    return this.score.counting
  }

  /** Moves the replay and the score display on by one frame. */
  tick(delta: number): void {
    this.steps.advance(delta)
    this.score.tick(delta)
  }

  /** Runs `run` at `ms` after the replay started (now if `ms` is 0). */
  at(ms: number, run: () => void): void {
    if (ms <= 0) run()
    else this.timers.push(this.steps.after(ms, run))
  }

  /** Forgets finished timers (the replay ended). */
  clearTimers(): void {
    this.timers = []
  }

  /** Forgets the beats, steps and warnings shown so far (for the test API's reset). */
  resetRecords(): void {
    this.beats = []
    this.ladderInfo = null
    this.cascadeSteps = []
    this.pushWarnings = 0
  }

  /** Stops the scheduled steps and every score display (a new run). */
  cancel(): void {
    for (const t of this.timers) t.cancel()
    this.timers = []
    this.score.cancel()
  }

  /**
   * Replays a drop whose engine result is already applied: the drop and
   * landing, each cascade step (glow → hit-stop → break → gravity) on a beat
   * that tightens per step, row pushes and game over.
   */
  play(prev: EngineState, { state, events }: EngineResult): void {
    const { host } = this
    const { board, hud } = host
    const t = host.timing()
    this.beats = []
    const active = prev.active
    if (!active) return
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
    // Step points of the open cascade (a non-scoring event closes it).
    let open: number[] | null = null
    const commit = () => {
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
          host.track(e)
          stats.linksDropped += 1
          hud.setStats(stats)
          // A push-triggering spawn fills box 7 with its warning (rowPushed).
          if (!pushes) host.showMeter(pipMeter(stats.linksDropped))
          break
        case 'dropStep':
          break
        case 'landed': {
          const rows = e.y - active.y
          host.cue({ type: 'drop' })
          board.drop(e.x, e.y, rows)
          board.setActive(host.model()?.active ?? null)
          cursor += rows * t.dropRow
          this.at(cursor, () => {
            host.cue({ type: 'land' })
            board.land(e.x, e.y)
            host.track(e)
          })
          cursor += t.land
          break
        }
        case 'blast':
        case 'strike':
        case 'scramble': {
          const gravity: GravityEvent[] = []
          while (ordered[i + 1]?.type === 'gravity') {
            gravity.push(ordered[i + 1] as GravityEvent)
            i += 1
          }
          cursor = this.powerStep(cursor, e, gravity)
          break
        }
        case 'powerRoll':
          cursor = this.rollPower(cursor, e.power, e.spin)
          // The cascade after the power is a fresh one.
          combo = 0
          break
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
          this.at(cursor, () => host.track(e))
          break
        case 'levelUp':
          this.at(cursor, () => {
            stats.level = e.level
            if (isPowerLevel(e.level)) hud.armBonus()
            hud.setStats(stats)
            host.cue({ type: 'levelUp' })
          })
          break
        case 'rowPushed':
          // Full strip: warn, hold a beat so the tick reads, then push.
          this.at(cursor, () => this.warnPush(pipMeter(state.linksDropped)))
          cursor += t.pushWarn
          this.at(cursor, () => {
            host.track(e)
            host.settleMeter(state.linksDropped)
            board.pushRow()
            host.cue({ type: 'rowPush' })
          })
          cursor += t.rowPush
          combo = 0
          break
        case 'gameOver':
          this.at(cursor, () => {
            host.cue({ type: 'gameOver' })
            host.gameOver(e, stats)
          })
          break
      }
    }
    this.at(cursor, () => {
      // A tally still waiting to fly is the tail's to clear.
      host.finish(state)
    })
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
    const { host } = this
    const { board, hud } = host
    const t = host.timing()
    const beats = beatsOf(e)
    let cursor = start
    let breakAt = start
    beats.forEach((beat, i) => {
      const n = combo + i + 1
      const last = i === beats.length - 1
      steps.push(beat.points)
      this.at(cursor, () => board.glow(beat.cells, beat.unlocked, n))
      breakAt = cursor + t.glow + hitStop(t, n)
      this.at(breakAt, () => {
        host.cue({ type: 'beat', n })
        this.ladderInfo = ladderFor(n)
        this.beats.push({
          combo: n,
          axis: beat.axis,
          points: beat.points,
          cells: beat.chain.map(({ x, y }) => ({ x, y })),
          at: this.scene.time.now,
        })
        this.cascadeSteps.push(beat.points)
        board.break(beat.cells, n)
        host.cue({
          type: 'popBeat',
          n,
          cells: beat.chain,
        })
        // Real score now; the display plays it out on its own clock.
        stats.score += beat.points
        this.score.beat(
          beat.cells,
          beat.points,
          n,
          cascadeTotal(this.cascadeSteps),
        )
        // The model drops the whole step at its last beat.
        if (last) {
          host.track(e)
          if (levelUp !== null) {
            stats.level = levelUp
            if (isPowerLevel(levelUp)) hud.armBonus()
            host.cue({ type: 'levelUp' })
          }
        }
        hud.setStats(stats)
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
    // The fall follows the break straight away; the breath comes after it.
    const fallAt = breakAt + t.break
    const falls = mergeFalls(gravity)
    const longest = Math.max(...falls.map(f => f.rows))
    this.at(fallAt, () => {
      for (const g of gravity) host.track(g)
      if (!host.inTutorial()) host.cue({ type: 'fall', groups: falls.length })
      board.fall(falls)
    })
    return { end: fallAt + fallDuration(t, longest) + t.settle, combo }
  }

  /**
   * Fires a rolled power at `start` and returns when its step ends: the
   * effect (cleared cells break, or the numbers flip), then the fall of what
   * was above. Powers score nothing; the cascade after them is a fresh one.
   */
  private powerStep(
    start: number,
    e: Extract<EngineEvent, { type: 'blast' | 'strike' | 'scramble' }>,
    gravity: GravityEvent[],
  ): number {
    const { host } = this
    const { board } = host
    const t = effectTiming(host.timing(), reducedEffects())
    // A bomb shows on its cell first; the blast follows after that beat.
    const lead = e.type === 'blast' ? t.bombBeat : 0
    if (e.type === 'blast') {
      this.at(start, () => host.cue({ type: 'bomb', at: e.at }))
    }
    this.at(start + lead, () => {
      host.track(e)
      if (e.type === 'blast') {
        board.clearByPower(e.cleared, e.cracked, t.blast)
        host.cue({ type: 'blast', cells: e.cleared })
      } else if (e.type === 'strike') {
        board.clearByPower(e.cleared, [], t.strike)
        host.cue({ type: 'strike', x: e.x, cells: e.cleared })
      } else {
        board.scramble(e.cells, (ms, run) => this.at(ms, run))
        host.cue({ type: 'scramble' })
      }
    })
    if (gravity.length === 0) return start + powerDuration(t, e.type)
    const falls = mergeFalls(gravity)
    const longest = Math.max(...falls.map(f => f.rows))
    this.at(start + lead + t[e.type], () => {
      for (const g of gravity) host.track(g)
      if (!host.inTutorial()) host.cue({ type: 'fall', groups: falls.length })
      board.fall(falls)
    })
    return start + powerDuration(t, e.type, longest)
  }

  /**
   * The roll: a brief pause after the drop settles, then the rolled power is
   * revealed (spun on the wheel, or popped for the intro powers) before it fires.
   */
  private rollPower(start: number, power: Power, spin: boolean): number {
    const { host } = this
    const t = effectTiming(host.timing(), reducedEffects())
    // The intro powers skip the spin: a short pop, then the same hold.
    const length = spin ? t.roll : t.revealPop + t.rollHold
    this.at(start, () => {
      host.cue({ type: 'powerRoll', power, spin })
      host.hud.revealPower(power, spin, length, t.rollHold)
    })
    return start + length
  }

  /** Meter full: a short quiet tick and a pulse; the push follows. */
  private warnPush(meter: PipMeter): void {
    if (!isPushWarning(meter)) return
    this.host.showMeter(meter)
    if (this.host.inTutorial()) return
    this.pushWarnings += 1
    this.host.cue({ type: 'pushWarn' })
  }
}
