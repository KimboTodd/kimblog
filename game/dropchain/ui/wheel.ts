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
 * The start and end angle (degrees clockwise from the top) of sector `index`
 * of `count`, drawn at `radius`, pulled in on each side by half of `gap` (in
 * the same unit as `radius`) so the bold gaps stay a fixed width there.
 */
export const sectorSpan = (
  index: number,
  count: number,
  radius: number,
  gap: number,
): [number, number] => {
  const width = 360 / count
  const inset = ((gap / 2 / radius) * 180) / Math.PI
  return [index * width + inset, (index + 1) * width - inset]
}
