import { expect, test } from '@playwright/test'
import {
  DEMO_ARROW,
  DEMO_BURST_MS,
  DEMO_LOOP_MS,
  demoLayout,
  demoPhase,
  demoShares,
  runLabel,
} from './tutorialDemo'

const demo = {
  cells: [2, 3, 3],
  run: [0, 2] as [number, number],
  breaks: [1, 2],
  points: 30,
  afterLabel: 'BOTH BREAK',
}

test.describe('tutorial demo strip', () => {
  test('two frames sit symmetric about the centre, the arrow between', () => {
    const { before, after, frameWidth } = demoLayout(3)
    expect(before).toBe(-after - frameWidth)
    expect(after - (before + frameWidth)).toBe(DEMO_ARROW)
  })

  test('the points are split over the breaking cells', () => {
    expect(demoShares(demo)).toEqual([15, 15])
  })

  test('the first frame is captioned with the length of the run', () => {
    expect(runLabel(demo)).toBe('RUN OF 3')
  })

  test('the burst runs once per loop and then holds', () => {
    expect(demoPhase(0).burst).toBe(0)
    expect(demoPhase(DEMO_BURST_MS).burst).toBe(1)
    expect(demoPhase(DEMO_LOOP_MS - 1).burst).toBe(1)
    expect(demoPhase(DEMO_LOOP_MS).burst).toBe(0)
  })
})
