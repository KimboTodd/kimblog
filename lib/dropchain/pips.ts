import { LINKS_PER_ROW_PUSH } from './engine'

/** Boxes in the meter: one per link in play between row pushes. */
export const PIP_COUNT = LINKS_PER_ROW_PUSH

export type PipMeter = { filled: number; total: number; full: boolean }

/**
 * The fill meter for the engine's `linksDropped`, which counts the staged
 * link. Link 1 fills box 1; the engine pushes a row on the spawn that makes
 * `linksDropped` a multiple of `LINKS_PER_ROW_PUSH`, which fills box 7. So
 * `full` is the instant box 7 fills. With `pushed`, that push has happened
 * and the meter is empty until the next link spawns. Before the first link
 * (`linksDropped` 0) it is empty.
 */
export const pipMeter = (linksDropped: number, pushed = false): PipMeter => {
  const filled = linksDropped < 1 ? 0 : ((linksDropped - 1) % PIP_COUNT) + 1
  const full = filled === PIP_COUNT
  if (full && pushed) return { filled: 0, total: PIP_COUNT, full: false }
  return { filled, total: PIP_COUNT, full }
}

/** Warn when the meter is full: once per cycle, as the push is due. */
export const isPushWarning = (meter: PipMeter): boolean => meter.full
