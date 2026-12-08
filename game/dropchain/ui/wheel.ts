/**
 * Dartboard geometry, pure (no Phaser): which wedge sits where, and where the
 * prize wheel must stop so its pointer lands on the power the engine chose.
 * Angles are degrees clockwise from the top; the pointer is fixed at the top.
 */

import type { Power } from '../../../lib/dropchain/types'

/** The wheel's wedges in order from the top, clockwise. One per power. */
export const WHEEL: readonly Power[] = ['bomb', 'bolt', 'die']

const WEDGE = 360 / WHEEL.length

const normalize = (degrees: number): number => ((degrees % 360) + 360) % 360

/** The power under the pointer when the wheel has turned `rotation` degrees clockwise. */
export const wedgeUnder = (rotation: number): Power =>
  WHEEL[Math.floor(normalize(-rotation) / WEDGE)]

/**
 * The rotation that stops the wheel with `power` under the pointer after
 * `turns` full turns. `offset` (degrees, within about half a wedge) shifts
 * the stop off the wedge's centre so spins do not all look alike.
 */
export const spinTarget = (power: Power, turns: number, offset = 0): number => {
  const centre = WHEEL.indexOf(power) * WEDGE + WEDGE / 2
  return turns * 360 - centre + offset
}

/** The sector (0-based) of `count` equal sectors that angle `degrees` is in. */
export const sectorAt = (degrees: number, count: number): number =>
  Math.floor(normalize(degrees) / (360 / count))

/**
 * True when a point at `radius` and angle `degrees` is within half of `gap`
 * (in the same unit as `radius`) of a sector boundary: the bold gaps.
 */
export const inSectorGap = (
  degrees: number,
  radius: number,
  count: number,
  gap: number,
): boolean => {
  const width = 360 / count
  const into = normalize(degrees) % width
  const edge = Math.min(into, width - into)
  return radius * ((edge * Math.PI) / 180) < gap / 2
}
