import type * as Phaser from 'phaser'
import type { CameraRig } from './cameras'
import { type Orientation, orientationOf, WORLD } from './layout'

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
  const apply = () => {
    const { width, height } = scale.parentSize
    // A hidden parent has no size yet: keep what we have.
    if (width <= 0 || height <= 0) return
    const next = orientationOf(width, height)
    if (next === current) return
    current = next
    const world = WORLD[next]
    // Fires 'resize' again; the orientation is unchanged by then.
    scale.setGameSize(world.width, world.height)
    rig.resize(world.width, world.height, world.scrollY)
    onChange(next)
  }
  scale.on('resize', apply)
  scene.events.once('destroy', () => scale.off('resize', apply))
  apply()
  return () => current ?? 'portrait'
}
