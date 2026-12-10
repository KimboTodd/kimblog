import type * as Phaser from 'phaser'
import { gridGreen } from './palette'

const WHITE = 0xffffff

/**
 * The bomb icon, as on the power wheel: a white ball and fuse on a
 * bracket-green outline. `size` is the icon's half-size in px (the wheel uses
 * 14); `stroke` is the line weight. Returns where the fuse tip is.
 */
export const drawBombIcon = (
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  size: number,
  stroke: number,
): { x: number; y: number } => {
  const k = size / 14
  const outline = stroke
  const wide = stroke + 2 * outline
  const r = size * 0.72
  const fuse = [cx + 4 * k, cy - 6 * k, cx + 8 * k, cy - 12 * k] as const
  const tip = { x: cx + 9 * k, y: cy - 13 * k }
  g.fillStyle(gridGreen, 1)
  g.lineStyle(wide, gridGreen, 1)
  g.fillCircle(cx, cy + 3 * k, r + outline)
  g.lineBetween(...fuse)
  g.fillCircle(tip.x, tip.y, 2.5 * k + outline)
  g.fillStyle(WHITE, 1)
  g.lineStyle(stroke, WHITE, 1)
  g.fillCircle(cx, cy + 3 * k, r)
  g.lineBetween(...fuse)
  g.fillCircle(tip.x, tip.y, 2.5 * k)
  return tip
}
