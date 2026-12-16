import { expect, test } from '@playwright/test'
import type * as Phaser from 'phaser'
import { freezeReplay, nextPaused, thawReplay } from './pause'
import { frameStep, Scheduler } from './scheduler'
import { TIMING } from './timing'

const fakeScene = () => {
  const calls: string[] = []
  const scene = {
    time: { paused: false },
    tweens: {
      pauseAll: () => calls.push('tweens.pauseAll'),
      resumeAll: () => calls.push('tweens.resumeAll'),
    },
  }
  const board = {
    shakeEffect: { reset: () => calls.push('shake.reset') },
  }
  return {
    scene: scene as unknown as Phaser.Scene,
    board: board as unknown as Phaser.Cameras.Scene2D.Camera,
    time: scene.time,
    calls,
  }
}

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

test.describe('freezeReplay and thawReplay', () => {
  test('freeze pauses the scene clock, pauses tweens, and resets shake; thaw reverses it', () => {
    const { scene, board, time, calls } = fakeScene()

    freezeReplay(scene, board)
    expect(time.paused).toBe(true)
    expect(calls).toEqual(['tweens.pauseAll', 'shake.reset'])

    thawReplay(scene)
    expect(time.paused).toBe(false)
    expect(calls).toEqual([
      'tweens.pauseAll',
      'shake.reset',
      'tweens.resumeAll',
    ])
  })

  test('pausing during the start beat holds the first link until thaw', () => {
    const { scene, board, time } = fakeScene()
    const scheduler = new Scheduler()
    let linkShown = false

    scheduler.after(TIMING.firstLinkDelay, () => {
      linkShown = true
    })

    // Advance partway into the start beat, then freeze.
    scheduler.advance(frameStep(100, time.paused))
    freezeReplay(scene, board)

    // Frames well past firstLinkDelay must not fire the start beat while frozen.
    for (let i = 0; i < 100; i++) {
      scheduler.advance(frameStep(16, time.paused))
    }
    expect(linkShown).toBe(false)
    expect(scheduler.now).toBe(100)

    // Thawing resumes with the remaining delay intact.
    thawReplay(scene)
    const remaining = TIMING.firstLinkDelay - 100
    for (let elapsed = 0; elapsed < remaining - 1; elapsed += 100) {
      const chunk = Math.min(100, remaining - 1 - elapsed)
      scheduler.advance(frameStep(chunk, time.paused))
    }
    expect(linkShown).toBe(false)

    scheduler.advance(frameStep(1, time.paused))
    expect(linkShown).toBe(true)
  })

  test('pausing during a score count-up holds progress until thaw completes it', () => {
    const { scene, board, time } = fakeScene()
    const scheduler = new Scheduler()
    let displayed = 0
    const target = 100

    scheduler.after(TIMING.scoreCount, () => {
      displayed = target
    })

    // Advance partway through the count-up, then freeze both the scheduler and tween delta.
    const beforePause = 150
    scheduler.advance(frameStep(beforePause, time.paused))
    freezeReplay(scene, board)

    expect(frameStep(16, time.paused)).toBe(0)
    for (let i = 0; i < 60; i++) {
      scheduler.advance(frameStep(16, time.paused))
    }
    expect(displayed).toBe(0)
    expect(scheduler.now).toBe(beforePause)

    // Thawing lets the remaining duration finish the count-up.
    thawReplay(scene)
    const remaining = TIMING.scoreCount - beforePause
    for (let elapsed = 0; elapsed < remaining; elapsed += 16) {
      scheduler.advance(frameStep(16, time.paused))
    }
    expect(displayed).toBe(target)
  })
})
