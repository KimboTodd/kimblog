import type * as Phaser from 'phaser'
import type { Orientation } from '../../../lib/dropchain/types'
import type { CameraRig } from './cameras'
import { orientationOf, WORLD } from './layout'
/**
 * Canvas pixels per logical px: what makes the canvas backing store match the
 * device pixels it is shown on (CSS size x devicePixelRatio), so strokes land
 * on pixels instead of being smeared by the browser's scaling. Scale.FIT shows
 * the world at the largest size that fits the parent. Clamped to 1-3 (never
 * fewer pixels than the logical size, and no more than 3x), and rounded to
 * two decimals so a resize does not re-create the canvas for tiny changes.
 */
export const renderScaleFor = (
  parent: { width: number; height: number },
  world: { width: number; height: number },
  devicePixelRatio: number,
): number => {
  const fit = Math.min(parent.width / world.width, parent.height / world.height)
  const ratio = fit * (devicePixelRatio || 1)
  return Math.round(Math.min(3, Math.max(1, ratio)) * 100) / 100
}

/**
 * Keeps the canvas in the world size that fits the screen: portrait or
 * landscape (see `WORLD`), from the parent's shape, on boot and on every
 * resize or rotation. Calls `onChange` with the orientation each time it
 * changes (and once now). Returns a getter for the current orientation.
 */
export const bindOrientation = (
  scene: Phaser.Scene,
  rig: CameraRig,
  onChange: (orientation: Orientation) => void,
): (() => Orientation) => {
  const { scale } = scene
  let current: Orientation | null = null
  let currentRatio = 0
  const apply = () => {
    const { width, height } = scale.parentSize
    // A hidden parent has no size yet: keep what we have.
    if (width <= 0 || height <= 0) return
    const next = orientationOf(width, height)
    const world = WORLD[next]
    const ratio = renderScaleFor(
      scale.parentSize,
      world,
      window.devicePixelRatio,
    )
    if (next === current && ratio === currentRatio) return
    const changed = next !== current
    current = next
    currentRatio = ratio
    // Fires 'resize' again; nothing has changed by then.
    scale.setGameSize(
      Math.round(world.width * ratio),
      Math.round(world.height * ratio),
    )
    rig.resize(world.width, world.height, world.scrollY, ratio)
    if (changed) onChange(next)
  }
  scale.on('resize', apply)
  scene.events.once('destroy', () => scale.off('resize', apply))
  apply()
  return () => current ?? 'portrait'
}
