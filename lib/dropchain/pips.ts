import { LINKS_PER_ROW_PUSH } from './engine'

/** Slots in a full cycle between row pushes. */
export const PIP_COUNT = LINKS_PER_ROW_PUSH

/**
 * Slots in the first cycle. The engine counts the opening link in
 * `linksDropped` and pushes when that reaches a multiple of
 * `LINKS_PER_ROW_PUSH`, so the first push comes after one drop fewer.
 */
export const FIRST_CYCLE = PIP_COUNT - 1

export type PipMeter = { filled: number; total: number; full: boolean }

/**
 * The fill meter after `landed` drops have landed. `full` is the instant a
 * landing fills the last slot: the row push is due. With `pushed`, the push
 * has happened and the meter starts the next cycle empty.
 */
export const pipMeter = (landed: number, pushed = false): PipMeter => {
  if (landed < FIRST_CYCLE)
    return { filled: landed, total: FIRST_CYCLE, full: false }
  const into = (landed - FIRST_CYCLE) % PIP_COUNT
  if (into === 0) {
    if (pushed) return { filled: 0, total: PIP_COUNT, full: false }
    const total = landed === FIRST_CYCLE ? FIRST_CYCLE : PIP_COUNT
    return { filled: total, total, full: true }
  }
  return { filled: into, total: PIP_COUNT, full: false }
}

/** Drops landed so far, from the engine's `linksDropped` (it counts the staged link). */
export const landedDrops = (linksDropped: number): number =>
  Math.max(0, linksDropped - 1)

/** Warn when the meter is full: once per cycle, as the push is due. */
export const isPushWarning = (meter: PipMeter): boolean => meter.full
