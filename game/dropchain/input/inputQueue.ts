/**
 * Player input made while a cascade plays: kept in order and applied once the
 * replay ends. Pure: the scene decides what applying means (the engine runs
 * each action against the real state at that point).
 */

export type QueuedInput =
  | { type: 'move'; dx: -1 | 1 }
  | { type: 'aim'; column: number }
  | { type: 'drop' }

/** Short on purpose, so a mashed key cannot queue a run of drops. */
export const MAX_QUEUED = 3

export class InputQueue {
  private items: QueuedInput[] = []

  get size(): number {
    return this.items.length
  }

  /**
   * Adds at the end. When full the newest is refused (the queue stays a
   * coherent plan: moves, then the drop they were for). False if refused.
   */
  push(input: QueuedInput): boolean {
    if (this.items.length >= MAX_QUEUED) return false
    this.items.push(input)
    return true
  }

  clear(): void {
    this.items = []
  }

  /**
   * Applies queued inputs in order, each only while `ready()` (an applied drop
   * starts a new replay, which leaves the rest queued for its end).
   * A refused input (a move at a wall) is simply used up, as normal.
   */
  flush(ready: () => boolean, apply: (input: QueuedInput) => void): void {
    while (this.items.length > 0 && ready()) {
      const next = this.items.shift()
      if (next) apply(next)
    }
  }
}
