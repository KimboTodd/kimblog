// Tailwind text classes for the instructions modal's example cells, by link
// value. Index 8 is the unbreakable block, which shows a 0.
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

export const LINK = COLOR_CLASSES.map((color, i) => ({
  content: i === 8 ? 0 : i,
  color,
}))
