/**
 * Layout and timing for the tutorial's demo strip, pure (no Phaser) so specs
 * can import it. Two frames side by side: the run before a drop, then the
 * same row as it breaks.
 */
import type { TutorialDemo } from '../../lib/dropchain/types'
import { splitPoints } from './score'

/** Width of one mini cell, the gap between cells, and the gap holding the arrow. */
export const DEMO_CELL = 60
export const DEMO_GAP = 4
export const DEMO_ARROW = 76

/** The loop of the second frame: its length, and how long the burst takes. */
export const DEMO_LOOP_MS = 1800
export const DEMO_BURST_MS = 700

export type DemoLayout = {
  /** Left edge of each frame, from the strip's centre. */
  before: number
  after: number
  /** Left edge of cell `i` within a frame. */
  cellLeft: (i: number) => number
  frameWidth: number
}

/** Where the two frames of a demo with `count` cells sit, centred on 0. */
export const demoLayout = (count: number): DemoLayout => {
  const frameWidth = count * DEMO_CELL + (count - 1) * DEMO_GAP
  const total = 2 * frameWidth + DEMO_ARROW
  return {
    before: -total / 2,
    after: total / 2 - frameWidth,
    cellLeft: i => i * (DEMO_CELL + DEMO_GAP),
    frameWidth,
  }
}

/** Points shown over each breaking cell, in `breaks` order (0 for none). */
export const demoShares = (demo: TutorialDemo): number[] =>
  splitPoints(demo.points, demo.breaks.length)

/** The caption under the first frame. */
export const runLabel = (demo: TutorialDemo): string =>
  `RUN OF ${demo.run[1] - demo.run[0] + 1}`

/**
 * Where the second frame's loop is `ms` into the demo: `burst` runs 0 to 1
 * over the first `DEMO_BURST_MS` of each loop, then stays at 1 until the
 * loop restarts.
 */
export const demoPhase = (ms: number): { burst: number } => ({
  burst: Math.min(1, (ms % DEMO_LOOP_MS) / DEMO_BURST_MS),
})
