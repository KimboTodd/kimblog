/**
 * The replay clock's rules (pure module, no browser page).
 */
import { expect, test } from '@playwright/test'
import { frameStep, MAX_FRAME_MS, Scheduler } from './scheduler'

/** Feeds `frames` (ms each) through the clock; returns when each step fired, in replay-clock-independent wall ms. */
const run = (offsets: number[], frames: number[]) => {
  const scheduler = new Scheduler()
  const fired: { step: number; wall: number }[] = []
  let wall = 0
  offsets.forEach((offset, step) =>
    scheduler.after(offset, () => fired.push({ step, wall })),
  )
  for (const frame of frames) {
    wall += frame
    scheduler.advance(frameStep(frame, false))
  }
  return fired
}

const steady = (ms: number, count: number) => Array(count).fill(ms)

test.describe('the replay clock', () => {
  test('steps fire in order, each once, even when scheduled out of order', () => {
    const fired = run([300, 100, 200], steady(16, 40))
    expect(fired.map(f => f.step)).toEqual([1, 2, 0])
  })

  test('a 30 fps stream finishes on time', () => {
    const fired = run([0, 500, 1000, 1500], steady(1000 / 30, 60))
    const last = fired[fired.length - 1]
    expect(fired).toHaveLength(4)
    expect(last.wall).toBeGreaterThanOrEqual(1500)
    expect(last.wall).toBeLessThan(1500 + 1000 / 30 + 1)
  })

  test('a hitch delays everything after it by the same amount and keeps the spacing', () => {
    const offsets = [500, 700, 900, 1100]
    const smooth = run(offsets, steady(10, 200))
    const hitch = run(offsets, [...steady(10, 10), 2000, ...steady(10, 200)])
    const lateness = hitch[0].wall - smooth[0].wall
    // The 2 s frame only advanced the replay by one frame, so the stall is almost all of it.
    expect(lateness).toBeGreaterThanOrEqual(1800)
    const gaps = (fired: { wall: number }[]) =>
      fired.slice(1).map((f, i) => f.wall - fired[i].wall)
    expect(gaps(hitch)).toEqual(gaps(smooth))
    expect(hitch.map(f => f.step)).toEqual([0, 1, 2, 3])
  })

  test('a single 5 s frame fires each step once and in order', () => {
    const fired = run([0, 50, 100, 150], [5000, ...steady(16, 30)])
    expect(fired.map(f => f.step)).toEqual([0, 1, 2, 3])
  })

  test('a step scheduled by a step is spaced from that step, not from the frame', () => {
    const scheduler = new Scheduler()
    const times: number[] = []
    scheduler.after(10, () => {
      times.push(scheduler.now)
      scheduler.after(30, () => times.push(scheduler.now))
    })
    scheduler.advance(MAX_FRAME_MS)
    expect(times).toEqual([10, 40])
  })

  test('a cancelled step never fires', () => {
    const scheduler = new Scheduler()
    let fired = 0
    scheduler
      .after(10, () => {
        fired += 1
      })
      .cancel()
    scheduler.advance(MAX_FRAME_MS)
    expect(fired).toBe(0)
    expect(scheduler.pending).toBe(0)
  })
})

test.describe('frame step', () => {
  test('passes an ordinary frame through whole', () => {
    expect(frameStep(33, false)).toBe(33)
    expect(frameStep(MAX_FRAME_MS, false)).toBe(MAX_FRAME_MS)
  })

  test('caps a hitch', () => {
    expect(frameStep(5000, false)).toBe(MAX_FRAME_MS)
  })

  test('pause and resume keep the elapsed time', () => {
    const scheduler = new Scheduler()
    let fired = false
    scheduler.after(100, () => {
      fired = true
    })
    scheduler.advance(frameStep(60, false))
    // Paused for a long while: nothing advances.
    for (let i = 0; i < 100; i++) scheduler.advance(frameStep(16, true))
    expect(scheduler.now).toBe(60)
    expect(fired).toBe(false)
    scheduler.advance(frameStep(16, false))
    scheduler.advance(frameStep(16, false))
    expect(fired).toBe(false)
    scheduler.advance(frameStep(16, false))
    expect(fired).toBe(true)
    expect(scheduler.now).toBe(60 + 48)
  })

  test('a negative delta advances nothing', () => {
    expect(frameStep(-5, false)).toBe(0)
  })
})
