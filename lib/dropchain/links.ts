import { mathRandomRng } from './rng'
import type { Rng } from './types'

export const UNBREAKABLE = 8
export const EMPTY = 0

/** The number of breakable link values (1-7). */
const BREAKABLE = 7

/** A random breakable link value (1-7; never empty or unbreakable). */
export const randomLink = (rng: Rng = mathRandomRng): number =>
  Math.floor(rng.next() * BREAKABLE + 1)
