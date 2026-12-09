/**
 * The replay's one clock, as pure maths (no Phaser). The scene feeds every
 * frame's delta through `frameStep`, then to both this scheduler (the
 * director's steps) and the tween manager (the animation durations), so the
 * two can never drift apart.
 *
 * A step is due a fixed offset after the moment it was scheduled, on the
 * scheduler's own time, and that time only moves by the clamped delta. A slow
 * frame therefore stalls the whole cascade by the same amount: steps keep
 * their order and their spacing instead of piling up on the frame that ends
 * the hitch.
 */

/**
 * The most one frame may advance the replay. Below it (a 10 fps phone still
 * passes whole) time is exact; above it a hitch stretches the cascade
 * instead of skipping ahead.
 */
export const MAX_FRAME_MS = 200

/** The replay time one frame of `delta` ms advances; none while `paused`. */
export const frameStep = (delta: number, paused: boolean): number =>
  paused ? 0 : Math.min(MAX_FRAME_MS, Math.max(0, delta))

export type Step = { cancel(): void }

type Entry = { due: number; run: () => void; seq: number }

export class Scheduler {
  private entries: Entry[] = []
  private seq = 0
  private time = 0

  /** Replay time so far, in ms. */
  get now(): number {
    return this.time
  }

  /** Steps still waiting. */
  get pending(): number {
    return this.entries.length
  }

  /** Runs `run` `offset` ms from now (replay time). */
  after(offset: number, run: () => void): Step {
    const entry = { due: this.time + Math.max(0, offset), run, seq: this.seq++ }
    this.entries.push(entry)
    return {
      cancel: () => {
        this.entries = this.entries.filter(e => e !== entry)
      },
    }
  }

  /**
   * Moves replay time on by `delta` (already clamped, see `frameStep`) and
   * runs what became due, earliest first, each at its own due time so a step
   * it schedules is spaced from it, not from the end of the frame.
   */
  advance(delta: number): void {
    const target = this.time + delta
    for (;;) {
      let next: Entry | null = null
      for (const e of this.entries) {
        if (e.due > target) continue
        if (
          !next ||
          e.due < next.due ||
          (e.due === next.due && e.seq < next.seq)
        )
          next = e
      }
      if (!next) break
      this.entries = this.entries.filter(e => e !== next)
      this.time = Math.max(this.time, next.due)
      next.run()
    }
    this.time = target
  }
}
