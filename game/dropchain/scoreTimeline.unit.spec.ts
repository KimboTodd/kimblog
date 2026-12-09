import { expect, test } from '@playwright/test'
import { flightPlan, tallyFadeAt } from './scoreTimeline'

const t = {
  popHold: 1000,
  shareGap: 70,
  scoreFly: 350,
  scoreCount: 450,
  comboHold: 1000,
}

test.describe('flightPlan (pure)', () => {
  test('every share holds, then flies one gap after the last', () => {
    expect(flightPlan(3, t)).toEqual([
      { flyAt: 1000, landAt: 1350 },
      { flyAt: 1070, landAt: 1420 },
      { flyAt: 1140, landAt: 1490 },
    ])
  })

  test('no shares, no flights', () => {
    expect(flightPlan(0, t)).toEqual([])
  })
})

test.describe('tallyFadeAt (pure)', () => {
  test('the tally stays comboHold after the last share has counted in', () => {
    expect(tallyFadeAt(flightPlan(2, t), t)).toBe(1420 + 450 + 1000)
  })

  test('with nothing flying it stays comboHold after the break', () => {
    expect(tallyFadeAt([], t)).toBe(1000)
  })
})
