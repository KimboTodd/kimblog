import type * as Phaser from 'phaser'
import { LINK } from '../../../lib/dropchain/links'
import { bevelTints } from '../effects'
import { CELL } from './layout'

/** Edge widths (logical px): the black outline, and each bevel band inside it. */
const OUTLINE = 2
const BEVEL = 6

/** Texture key of the bevelled block for a link value. */
export const cellTextureKey = (value: number): string => `cell-${value}`

const hexOf = (value: number): number =>
  Number.parseInt(LINK[value].color.slice(1), 16)

/**
 * Draws one bevelled block per link colour into the texture cache, once.
 * Full link colour, a lit top-left band, a shaded bottom-right band, and a
 * black outline. Skipped quietly if the renderer cannot generate textures
 * (the board then falls back to drawing cells with Graphics).
 */
export function generateCellTextures(scene: Phaser.Scene): void {
  for (let value = 1; value < LINK.length; value++) {
    const key = cellTextureKey(value)
    if (scene.textures.exists(key)) continue
    try {
      const { light, dark } = bevelTints(hexOf(value))
      const g = scene.make.graphics({}, false)
      const inner = CELL - OUTLINE * 2
      g.fillStyle(0x000000, 1)
      g.fillRect(0, 0, CELL, CELL)
      g.fillStyle(hexOf(value), 1)
      g.fillRect(OUTLINE, OUTLINE, inner, inner)
      g.fillStyle(dark, 1)
      g.fillRect(OUTLINE, CELL - OUTLINE - BEVEL, inner, BEVEL)
      g.fillRect(CELL - OUTLINE - BEVEL, OUTLINE, BEVEL, inner)
      g.fillStyle(light, 1)
      g.fillRect(OUTLINE, OUTLINE, inner, BEVEL)
      g.fillRect(OUTLINE, OUTLINE, BEVEL, inner)
      g.generateTexture(key, CELL, CELL)
      g.destroy()
    } catch {
      return
    }
  }
}
