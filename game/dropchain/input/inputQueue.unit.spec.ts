import { expect, test } from '@playwright/test'
import { InputQueue, MAX_QUEUED, type QueuedInput } from './inputQueue'

const left: QueuedInput = { type: 'move', dx: -1 }
const right: QueuedInput = { type: 'move', dx: 1 }
const drop: QueuedInput = { type: 'drop' }

const drain = (queue: InputQueue, ready: () => boolean = () => true) => {
  const applied: QueuedInput[] = []
  queue.flush(ready, input => applied.push(input))
  return applied
}

test.describe('InputQueue', () => {
  test('applies inputs in the order they were made', () => {
    const queue = new InputQueue()
    queue.push(left)
    queue.push({ type: 'aim', column: 4 })
    queue.push(drop)
    expect(drain(queue)).toEqual([left, { type: 'aim', column: 4 }, drop])
    expect(queue.size).toBe(0)
  })

  test('refuses the newest input once full', () => {
    const queue = new InputQueue()
    const accepted = [left, right, left, drop].map(i => queue.push(i))
    expect(accepted).toEqual([true, true, true, false])
    expect(queue.size).toBe(MAX_QUEUED)
    expect(drain(queue)).toEqual([left, right, left])
  })

  test('clear forgets everything (game over, pause, tutorial)', () => {
    const queue = new InputQueue()
    queue.push(left)
    queue.push(drop)
    queue.clear()
    expect(drain(queue)).toEqual([])
  })

  test('stops when a drop starts a new replay and keeps the rest', () => {
    const queue = new InputQueue()
    for (const i of [left, drop, right]) queue.push(i)
    let busy = false
    const applied: QueuedInput[] = []
    queue.flush(
      () => !busy,
      input => {
        applied.push(input)
        if (input.type === 'drop') busy = true
      },
    )
    expect(applied).toEqual([left, drop])
    expect(drain(queue)).toEqual([right])
  })

  test('a refused input is dropped and the rest still run', () => {
    const queue = new InputQueue()
    queue.push(left)
    queue.push(drop)
    const applied: QueuedInput[] = []
    // The scene's apply returns nothing: a wall refusal is just a no-op there.
    queue.flush(
      () => true,
      input => {
        if (input.type === 'move') return
        applied.push(input)
      },
    )
    expect(applied).toEqual([drop])
  })
})
