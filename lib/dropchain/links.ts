import { mathRandomRng, type Rng } from './rng'
import type { Link } from './types'

// Colors are the Tailwind v3 palette hexes of the classes the React game uses.
export const LINK: Link[] = [
  { content: 0, color: '#0f172a' }, // slate-900
  { content: 1, color: '#ca8a04' }, // yellow-600
  { content: 2, color: '#dc2626' }, // red-600
  { content: 3, color: '#2563eb' }, // blue-600
  { content: 4, color: '#db2777' }, // pink-600
  { content: 5, color: '#9333ea' }, // purple-600
  { content: 6, color: '#ea580c' }, // orange-600
  { content: 7, color: '#0d9488' }, // teal-600
  { content: 0, color: '#16a34a' }, // green-600; index 8 = unbreakable
]

export const UNBREAKABLE = 8
export const EMPTY = 0

/** A random breakable link (values 1-7; never empty or unbreakable). */
export const randomLink = (rng: Rng = mathRandomRng): Link =>
  LINK[Math.floor(rng.next() * (LINK.length - 2) + 1)]
