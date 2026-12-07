import { LINK as LIB_LINK } from '../../lib/dropchain/links'
import type { Link } from '../../lib/dropchain/types'

export { EMPTY, randomLink, UNBREAKABLE } from '../../lib/dropchain/links'

// Tailwind text classes for the React game's cells, by link index.
const COLOR_CLASSES = [
  'text-slate-900',
  'text-yellow-600',
  'text-red-600',
  'text-blue-600',
  'text-pink-600',
  'text-purple-600',
  'text-orange-600',
  'text-teal-600',
  'text-green-600',
]

/** LINK with Tailwind class names as `color` (the lib version uses hex). */
export const LINK: Link[] = LIB_LINK.map((link, i) => ({
  ...link,
  color: COLOR_CLASSES[i],
}))
