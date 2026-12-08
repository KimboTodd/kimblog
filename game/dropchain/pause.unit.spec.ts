import { expect, test } from '@playwright/test'
import { nextPaused } from './pause'

test.describe('nextPaused (pure)', () => {
  const playing = { phase: 'playing', locked: false } as const

  test('an interruption pauses a game in play', () => {
    expect(nextPaused(false, 'interrupt', playing)).toBe(true)
  })

  test('an interruption stays paused when already paused', () => {
    expect(nextPaused(true, 'interrupt', playing)).toBe(true)
  })

  for (const phase of ['title', 'over'] as const) {
    test(`an interruption on the ${phase} screen does not pause`, () => {
      expect(nextPaused(false, 'interrupt', { phase, locked: false })).toBe(
        false,
      )
    })
  }

  test('an interruption leaves the instructions modal alone', () => {
    expect(
      nextPaused(false, 'interrupt', { phase: 'playing', locked: true }),
    ).toBe(false)
  })

  test('resume always unpauses', () => {
    expect(nextPaused(true, 'resume', playing)).toBe(false)
    expect(nextPaused(false, 'resume', playing)).toBe(false)
  })
})
