import { LINKS_PER_ROW_PUSH } from './engine'

/** Pips in the countdown row: one per drop in a full cycle between pushes. */
export const PIP_COUNT = LINKS_PER_ROW_PUSH

/**
 * Drops left (counting the link waiting in the staging row) until the next
 * row push, from the engine's `linksDropped`. The engine pushes when that
 * count reaches a multiple of `LINKS_PER_ROW_PUSH`, so this is 1..PIP_COUNT;
 * the first cycle starts at 6 because the opening link already counts.
 */
export const dropsUntilPush = (linksDropped: number): number =>
  PIP_COUNT - (linksDropped % PIP_COUNT)

/** One pip left: the next drop pushes a row. */
export const isPushWarning = (remaining: number): boolean => remaining === 1
