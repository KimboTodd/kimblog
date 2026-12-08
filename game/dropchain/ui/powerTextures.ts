import type * as Phaser from 'phaser'
import type { Power } from '../../../lib/dropchain/types'
import { bevelTints } from '../fx/effects'
import { BLOCK } from './cellTextures'
import {
  powerBolt,
  powerBoltBlock,
  powerBombBlock,
  powerBombBody,
  powerBombShine,
  powerDieBlock,
  powerFuse,
  powerPip,
  powerSpark,
} from './palette'

/** Edge widths (logical px), the same bevel language as the number blocks. */
const OUTLINE = 2
const BEVEL = 6
/** The icon is a 12 x 12 pixel picture, each pixel this many logical px. */
const PIXEL = 6
const ICON = 12

/** Texture key of a power's block. */
export const powerTextureKey = (power: Power): string => `power-${power}`

/** A power's accent colour: the ring on its staged piece and its effects. */
export const powerColor = (power: Power): number =>
  power === 'bomb' ? powerSpark : power === 'bolt' ? powerBolt : powerDieBlock

const BLOCKS: Record<Power, number> = {
  bomb: powerBombBlock,
  bolt: powerBoltBlock,
  die: powerDieBlock,
}

/** Pixel art, one string per row: a letter picks a colour, '.' is the block. */
const ART: Record<Power, string[]> = {
  bomb: [
    '........S.S.',
    '.......SFS..',
    '......F.....',
    '....KKKK....',
    '..KKKKKKKK..',
    '.KKHHKKKKKK.',
    '.KKHKKKKKKK.',
    '.KKKKKKKKKK.',
    '.KKKKKKKKKK.',
    '..KKKKKKKK..',
    '...KKKKKK...',
    '............',
  ],
  bolt: [
    '......YYYY..',
    '.....YYYY...',
    '....YYYY....',
    '...YYYY.....',
    '..YYYYYYYY..',
    '....YYYYYY..',
    '.......YYY..',
    '......YYY...',
    '.....YYY....',
    '....YY......',
    '...YY.......',
    '..Y.........',
  ],
  die: [
    '............',
    '.KK......KK.',
    '.KK......KK.',
    '............',
    '....KKKK....',
    '....KKKK....',
    '............',
    '.KK......KK.',
    '.KK......KK.',
    '............',
    '............',
    '............',
  ],
}

const INK: Record<string, number> = {
  K: powerBombBody,
  H: powerBombShine,
  F: powerFuse,
  S: powerSpark,
  Y: powerBolt,
}

/** The ink of a die's pips differs from the bomb's body only by name. */
const inkOf = (power: Power, letter: string): number | null => {
  if (power === 'die' && letter === 'K') return powerPip
  return INK[letter] ?? null
}

/**
 * Draws one bevelled block per power into the texture cache, once: the block
 * of the number cells with a pixel icon on it. Skipped quietly if the
 * renderer cannot generate textures (the board then draws a plain block).
 */
export function generatePowerTextures(scene: Phaser.Scene): void {
  for (const power of Object.keys(ART) as Power[]) {
    const key = powerTextureKey(power)
    if (scene.textures.exists(key)) continue
    try {
      const { body, light, dark } = bevelTints(BLOCKS[power])
      const g = scene.make.graphics({}, false)
      const inner = BLOCK - OUTLINE * 2
      g.fillStyle(0x000000, 1)
      g.fillRect(0, 0, BLOCK, BLOCK)
      g.fillStyle(body, 1)
      g.fillRect(OUTLINE, OUTLINE, inner, inner)
      g.fillStyle(dark, 1)
      g.fillRect(OUTLINE, BLOCK - OUTLINE - BEVEL, inner, BEVEL)
      g.fillRect(BLOCK - OUTLINE - BEVEL, OUTLINE, BEVEL, inner)
      g.fillStyle(light, 1)
      g.fillRect(OUTLINE, OUTLINE, inner, BEVEL)
      g.fillRect(OUTLINE, OUTLINE, BEVEL, inner)
      const origin = (BLOCK - ICON * PIXEL) / 2
      ART[power].forEach((row, py) => {
        for (let px = 0; px < ICON; px++) {
          const ink = inkOf(power, row[px])
          if (ink === null) continue
          g.fillStyle(ink, 1)
          g.fillRect(origin + px * PIXEL, origin + py * PIXEL, PIXEL, PIXEL)
        }
      })
      g.generateTexture(key, BLOCK, BLOCK)
      g.destroy()
    } catch {
      return
    }
  }
}
