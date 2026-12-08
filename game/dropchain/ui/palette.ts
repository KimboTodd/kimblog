/**
 * The NES palette: single source of truth for every colour in DropChain.
 * Pure data (no Phaser), so the engine, the view and the specs share it.
 *
 * Entries 0x00-0x1F are the ones supplied. 0x20-0x3F are not supplied yet and
 * are `null` in `NES`; do not invent them. Role names at the bottom alias the
 * entries; code reads roles, not raw entries or hex literals.
 */

/** A palette entry as a 0xRRGGBB number. */
export const NES_00 = 0x7c7c7c
export const NES_01 = 0x0000fc
export const NES_02 = 0x0000bc
export const NES_03 = 0x4428bc
export const NES_04 = 0x940084
export const NES_05 = 0xa80020
export const NES_06 = 0xa81000
export const NES_07 = 0x881400
export const NES_08 = 0x503000
export const NES_09 = 0x007800
export const NES_0A = 0x006800
export const NES_0B = 0x005800
export const NES_0C = 0x004058
export const NES_0D = 0x000000
export const NES_0E = 0x000000
export const NES_0F = 0x000000
export const NES_10 = 0xbcbcbc
export const NES_11 = 0x0078f8
export const NES_12 = 0x0058f8
export const NES_13 = 0x6844fc
export const NES_14 = 0xd800cc
export const NES_15 = 0xe40058
export const NES_16 = 0xf83800
export const NES_17 = 0xe45c10
export const NES_18 = 0xac7c00
export const NES_19 = 0x00b800
export const NES_1A = 0x00a800
export const NES_1B = 0x00a844
export const NES_1C = 0x008888
export const NES_1D = 0x000000
export const NES_1E = 0x000000
export const NES_1F = 0x000000

/** All 64 slots by index; 0x20-0x3F are not supplied (`null`). */
export const NES: readonly (number | null)[] = [
  NES_00,
  NES_01,
  NES_02,
  NES_03,
  NES_04,
  NES_05,
  NES_06,
  NES_07,
  NES_08,
  NES_09,
  NES_0A,
  NES_0B,
  NES_0C,
  NES_0D,
  NES_0E,
  NES_0F,
  NES_10,
  NES_11,
  NES_12,
  NES_13,
  NES_14,
  NES_15,
  NES_16,
  NES_17,
  NES_18,
  NES_19,
  NES_1A,
  NES_1B,
  NES_1C,
  NES_1D,
  NES_1E,
  NES_1F,
  // 0x20-0x3F: not supplied
  ...Array.from({ length: 32 }, () => null),
]

/** A colour as a lowercase CSS hex string, e.g. `'#00b800'`. */
export const css = (color: number): string =>
  `#${color.toString(16).padStart(6, '0')}`

// Roles.
export const background = NES_0F
export const cellFill = NES_0F
export const gridGreen = NES_19 // grid lines, HUD, text and score accent
export const linkBlack = NES_0F
export const linkYellow = NES_18 // no clean yellow without 0x28
export const linkRed = NES_06
export const linkBlue = NES_11
export const linkPink = NES_15
export const linkPurple = NES_13
export const linkOrange = NES_17
export const linkTeal = NES_1C
/** The unbreakable (0) block: the same green as the grid. */
export const unbreakable = gridGreen

// Power pieces. The numbered links own the saturated hues, so powers use
// grays, black and yellow, which read as "different" at a glance.
/** The bomb: black body on a gray block, orange fuse, yellow spark. */
export const powerBombBlock = NES_00
export const powerBombBody = NES_0F
export const powerBombShine = NES_10
export const powerFuse = NES_17
export const powerSpark = NES_18
/** The bolt: yellow zigzag on a dark blue block. */
export const powerBoltBlock = NES_02
export const powerBolt = NES_18
/** The die: light cube, black pips. */
export const powerDieBlock = NES_10
export const powerPip = NES_0F
