import {
  css,
  linkBlack,
  linkBlue,
  linkOrange,
  linkPink,
  linkPurple,
  linkRed,
  linkTeal,
  linkYellow,
  unbreakable,
} from '../../game/dropchain/view/palette'
import { mathRandomRng, type Rng } from './rng'
import type { Link } from './types'

// Colours come from the NES palette (see game/dropchain/view/palette.ts).
export const LINK: Link[] = [
  { content: 0, color: css(linkBlack) },
  { content: 1, color: css(linkYellow) },
  { content: 2, color: css(linkRed) },
  { content: 3, color: css(linkBlue) },
  { content: 4, color: css(linkPink) },
  { content: 5, color: css(linkPurple) },
  { content: 6, color: css(linkOrange) },
  { content: 7, color: css(linkTeal) },
  { content: 0, color: css(unbreakable) }, // index 8 = unbreakable
]

export const UNBREAKABLE = 8
export const EMPTY = 0

/** A random breakable link (values 1-7; never empty or unbreakable). */
export const randomLink = (rng: Rng = mathRandomRng): Link =>
  LINK[Math.floor(rng.next() * (LINK.length - 2) + 1)]
