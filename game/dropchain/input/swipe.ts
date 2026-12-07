/** Distance a finger must travel to count as a swipe (CSS px). */
export const SWIPE_MIN_DISTANCE = 40
/** A swipe is quick; slower drags are neither swipes nor taps. */
export const SWIPE_MAX_MS = 300

export type Gesture =
  | { kind: 'tap' }
  | { kind: 'swipe'; direction: 'left' | 'right' | 'down'; steps: number }
  | { kind: 'none' }

/**
 * Classifies a finished press from how far (`dx`, `dy`, CSS px) and how long
 * (`ms`) it moved. A short, still press is a tap; a quick, long, mostly
 * horizontal or downward one is a swipe. Horizontal swipes cover `steps`
 * columns, one per `columnPitch` of distance (the board's column spacing in
 * CSS px), at least one. Anything else (a slow drag, an upward flick) is
 * 'none', so a swipe can never also count as a tap.
 */
export const classifyGesture = (
  dx: number,
  dy: number,
  ms: number,
  columnPitch: number,
): Gesture => {
  const distance = Math.hypot(dx, dy)
  if (distance < SWIPE_MIN_DISTANCE) return { kind: 'tap' }
  if (ms >= SWIPE_MAX_MS) return { kind: 'none' }
  if (Math.abs(dx) > Math.abs(dy)) {
    const steps = Math.max(1, Math.round(Math.abs(dx) / columnPitch))
    return { kind: 'swipe', direction: dx < 0 ? 'left' : 'right', steps }
  }
  return dy > 0
    ? { kind: 'swipe', direction: 'down', steps: 1 }
    : { kind: 'none' }
}
