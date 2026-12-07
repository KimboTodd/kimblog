import { expect, test } from '@playwright/test'
import { classifyGesture } from '../../game/dropchain/input/swipe'

// Pure gesture rules (no browser); the touch wiring is in dropchain.mobile.spec.ts.
const PITCH = 50

test.describe('classifyGesture', () => {
  test('a short press is a tap, however long it lasts', () => {
    expect(classifyGesture(5, -8, 40, PITCH)).toEqual({ kind: 'tap' })
    expect(classifyGesture(0, 0, 900, PITCH)).toEqual({ kind: 'tap' })
  })

  test('a quick horizontal flick moves one column per column-width', () => {
    expect(classifyGesture(-60, 5, 120, PITCH)).toEqual({
      kind: 'swipe',
      direction: 'left',
      steps: 1,
    })
    expect(classifyGesture(130, 0, 200, PITCH)).toEqual({
      kind: 'swipe',
      direction: 'right',
      steps: 3,
    })
  })

  test('a short flick still moves at least one column', () => {
    expect(classifyGesture(41, 0, 100, PITCH)).toMatchObject({ steps: 1 })
  })

  test('a quick downward flick drops', () => {
    expect(classifyGesture(4, 90, 150, PITCH)).toEqual({
      kind: 'swipe',
      direction: 'down',
      steps: 1,
    })
  })

  test('slow drags and upward flicks do nothing, and are not taps', () => {
    expect(classifyGesture(-90, 0, 450, PITCH)).toEqual({ kind: 'none' })
    expect(classifyGesture(0, -90, 100, PITCH)).toEqual({ kind: 'none' })
  })
})
