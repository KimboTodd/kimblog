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
import type { CameraRig } from './ui/CameraRig'
import type { Hud } from './ui/Hud'
import { COLORS } from './ui/layout'
import { beatsOf, mergeFalls, viewOrder } from './ui/replay'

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
  /** True while a cascade's total flies or counts into the score. */
  counting = false
  /** Full-meter warnings shown so far (for the test API). */
  pushWarnings = 0
  /** The replay's steps; advanced by `tick` on the scene's one clock. */
  private readonly steps = new Scheduler()
  private timers: Step[] = []
  /**
   * The last cascade's score tail (hold, fly, count) when it outlives the
   * replay: it runs on, so the player is never kept waiting for it.
   */
  private tail: Step[] = []
  /** When the latest beat broke, in ms from the replay's start. */
  private lastBreakAt = 0
  private countTween: Phaser.Tweens.Tween | null = null
  private readonly flyText: Phaser.GameObjects.Text

  constructor(
    private readonly scene: Phaser.Scene,
    rig: CameraRig,
    private readonly host: DirectorHost,
  ) {
    // The cascade total flies from the board to the HUD score: HUD layer.
    this.flyText = rig.build('hud', () =>
      scene.add
        .text(0, 0, '', {
          fontFamily: 'VT323, monospace',
          fontSize: '40px',
          fontStyle: 'bold',
          color: '#ffffff',
          stroke: COLORS.backgroundText,
          strokeThickness: 6,
        })
        .setOrigin(0.5)
        .setDepth(5)
        .setVisible(false),
    )
  }

  /** Moves the replay on by one frame (`delta` from `frameStep`). */
  tick(delta: number): void {
    this.steps.advance(delta)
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

  /**
   * Ends a score tail left running by the last drop at once: its total lands
   * in the score (`score`, the engine's) and the tally clears.
   */
  private flushTail(score: number): void {
    if (!this.counting) return
    this.cancel()
    this.host.board.comboClear()
    this.host.hud.setScore(score)
  }

  /** Stops the scheduled steps and the score fly-out. */
  cancel(): void {
    for (const t of [...this.timers, ...this.tail]) t.cancel()
    this.timers = []
    this.tail = []
    this.countTween?.remove()
    this.countTween = null
    this.counting = false
    this.flyText.setVisible(false)
    this.scene.tweens.killTweensOf(this.flyText)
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
    this.flushTail(prev.score)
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
    // Step points of the open cascade; committed to the score when it ends.
    let open: number[] | null = null
    // The last commit may outlive the replay; one with events after it may not.
    const commit = (last = false) => {
      if (!open) return
      cursor = this.commitCascade(
        cursor,
        stats,
        cascadeTotal(open),
        last && !host.inTutorial(),
      )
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
          cursor = this.rollPower(cursor, e.power)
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
            board.comboEnd()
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
    commit(true)
    this.at(cursor, () => {
      // A tally still waiting to fly is the tail's to clear.
      if (!this.counting) board.comboEnd()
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
        board.combo(n, cascadeTotal(this.cascadeSteps))
        board.break(beat.cells, n)
        host.cue({
          type: 'popBeat',
          n,
          points: beat.points,
          cells: beat.chain,
        })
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
    this.lastBreakAt = breakAt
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
   * Ends a cascade at `start`: the tally and COMBO label linger (`comboHold`
   * after the last beat), then the running total flies to the HUD score and
   * the score counts up to the new value (visual only: the per-beat ladder
   * notes are the only score sound). Returns when the replay may end: the
   * fly and count, as if there were no hold. With `detach` the hold past that
   * runs on after the replay (the next drop flushes it), so lingering never
   * delays input; otherwise the replay waits for it.
   * With reduced effects there is no hold, fly or punch and the score updates
   * at once (the pops and the total already carried the information).
   */
  private commitCascade(
    start: number,
    stats: Stats,
    total: number,
    detach: boolean,
  ): number {
    const { host, flyText } = this
    const { board, hud } = host
    const { tweens } = this.scene
    const t = host.timing()
    // `stats.score` is what the HUD shows; it only changes when a count lands.
    let from = 0
    const to = () => from + total
    const applyScore = () => {
      stats.score = to()
      hud.setScore(stats.score)
      this.counting = false
      this.countTween = null
    }
    if (reducedEffects()) {
      this.at(start, () => {
        from = stats.score
        board.comboClear()
        applyScore()
      })
      return start
    }
    const target = hud.scorePosition
    const source = board.comboPosition
    const flyAt = Math.max(start, this.lastBreakAt + t.comboHold)
    const end = flyAt + t.scoreFly + t.scoreCount
    const run = (ms: number, fn: () => void) => {
      if (!detach) return this.at(ms, fn)
      this.tail.push(this.steps.after(ms, fn))
    }
    // Counting from the replay's end on, so the test API sees the tail.
    this.at(start, () => {
      this.counting = true
    })
    run(flyAt, () => {
      from = stats.score
      board.comboClear()
      tweens.killTweensOf(flyText)
      flyText
        .setText(`+${total}`)
        .setPosition(source.x, source.y)
        .setAlpha(1)
        .setScale(1)
        .setVisible(true)
      tweens.add({
        targets: flyText,
        x: target.x,
        y: target.y,
        scale: 0.6,
        duration: t.scoreFly,
        ease: 'Cubic.easeIn',
        onComplete: () => flyText.setVisible(false),
      })
    })
    run(flyAt + t.scoreFly, () => {
      hud.punchScore(t.scoreCount)
      this.countTween = tweens.addCounter({
        from,
        to: to(),
        duration: t.scoreCount,
        ease: 'Quad.easeOut',
        onUpdate: tween => hud.setScore(Math.round(tween.getValue() ?? to())),
      })
    })
    run(end, () => {
      this.countTween?.remove()
      applyScore()
    })
    return detach ? start + t.scoreFly + t.scoreCount : end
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
    this.at(start, () => {
      host.track(e)
      if (e.type === 'blast') {
        board.clearByPower(e.cleared, e.cracked, t.blast)
        host.cue({ type: 'blast', cells: e.cleared })
      } else if (e.type === 'strike') {
        board.clearByPower(e.cleared, [], t.strike)
        host.cue({ type: 'strike', x: e.x, cells: e.cleared })
      } else {
        board.scramble(e.cells)
        host.cue({ type: 'scramble' })
      }
    })
    if (gravity.length === 0) return start + powerDuration(t, e.type)
    const falls = mergeFalls(gravity)
    const longest = Math.max(...falls.map(f => f.rows))
    this.at(start + t[e.type], () => {
      for (const g of gravity) host.track(g)
      if (!host.inTutorial()) host.cue({ type: 'fall', groups: falls.length })
      board.fall(falls)
    })
    return start + powerDuration(t, e.type, longest)
  }

  /**
   * The roll: a brief pause after the drop settles, then the rolled power is
   * revealed over the board (a banner for now) before it fires.
   */
  private rollPower(start: number, power: Power): number {
    const { host } = this
    const t = effectTiming(host.timing(), reducedEffects())
    this.at(start, () => {
      host.cue({ type: 'powerRoll', power })
      host.hud.revealPower(power, t.roll, t.rollHold)
    })
    return start + t.roll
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
