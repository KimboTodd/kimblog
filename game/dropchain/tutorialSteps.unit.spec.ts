import { expect, test } from '@playwright/test'
import { createState, drop, move } from '../../lib/dropchain/engine'
import type { EngineEvent, ScoredEvent } from '../../lib/dropchain/types'
import { splitPoints } from './score'
import { demoShares } from './tutorialDemo'
import { gridOf, TUTORIAL, TUTORIAL_SEED } from './tutorialSteps'

const kinds = (events: EngineEvent[]) => events.map(e => e.type)
// --- The script (pure: engine + tutorial data, no browser) -----------------

test.describe('tutorial script', () => {
  test('a preset starts from its board, plays its queue, then the seed', () => {
    const grid = gridOf([
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      '56.....',
    ])
    let state = createState(9, { grid, queue: [3, 6], linksDropped: 4 })
    expect(state.grid).toEqual(grid)
    expect(state.active?.value).toBe(3)
    expect(state.linksDropped).toBe(5)

    state = drop(state).state
    expect(state.active?.value).toBe(6)
    // Once the queue is used up, links come from the seed as in a new game.
    state = drop(state).state
    expect(state.active?.value).toBe(createState(9).active?.value)
  })
})

// --- Each step's staged board, played as prompted ---------------------------

/** Plays the step's drop from its preset; returns what the engine reports. */
const playStep = (id: string) => {
  const step = TUTORIAL.find(s => s.id === id)
  if (!step?.preset) throw new Error(`no staged board for ${id}`)
  let state = createState(TUTORIAL_SEED, step.preset)
  while (state.active && state.active.x !== step.target) {
    state = move(state, step.target - state.active.x).state
  }
  const { state: after, events } = drop(state)
  const scored = events.flatMap(e => (e.type === 'scored' ? [e] : []))
  return { events, scored, grid: after.grid }
}

const values = (e: ScoredEvent) => e.cells.map(c => c.value).sort()

test.describe('tutorial steps', () => {
  test('every demo shows the engine points, split over the breaking cells', () => {
    const withDemo = TUTORIAL.filter(s => s.demo)
    expect(withDemo.length).toBeGreaterThan(0)
    for (const step of withDemo) {
      const { scored } = playStep(step.id)
      const engine = splitPoints(
        scored[0].points,
        step.demo?.breaks.length ?? 0,
      )
      expect(demoShares(step.demo as NonNullable<typeof step.demo>)).toEqual(
        engine,
      )
    }
  })

  test('any: two cells breaking score 10, so 5 over each', () => {
    const { scored } = playStep('any')
    expect(scored[0].points).toBe(10)
  })

  test('one: a lone 1 is a run of 1 and breaks', () => {
    const { scored } = playStep('one')
    expect(scored.map(values)).toEqual([[1]])
  })

  test('pair: a 2 breaks in a run of 2', () => {
    const { scored } = playStep('pair')
    expect(scored.map(values)).toEqual([[2, 2]])
  })

  test('any: in [2][3][3] both 3s break and the 2 stays', () => {
    const { scored, grid } = playStep('any')
    expect(scored.map(values)).toEqual([[3, 3]])
    expect(grid[7][0][0]).toBe(2)
  })

  test('any: the demo strip shows the board it stages, breaking what breaks', () => {
    const step = TUTORIAL.find(s => s.id === 'any')
    const { scored } = playStep('any')
    expect(step?.demo?.cells).toEqual([2, 3, 3])
    expect(step?.demo?.breaks.map(i => step.demo?.cells[i]).sort()).toEqual(
      scored.flatMap(values),
    )
  })

  test('zero: the 0 block counts toward the run, then cracks into a 3', () => {
    const { scored, grid } = playStep('zero')
    expect(scored.map(values)).toEqual([[2]])
    expect(scored[0].unlocked).toEqual([{ x: 0, y: 7, value: 3 }])
    expect(grid[7][0][0]).toBe(3)
  })

  test('zero: the demo strip shows the break and the number the 0 becomes', () => {
    const step = TUTORIAL.find(s => s.id === 'zero')
    const { scored } = playStep('zero')
    expect(step?.demo?.breaks).toEqual([1])
    expect(step?.demo?.cracks).toEqual(
      scored[0].unlocked.map((u, i) => ({ index: i, value: u.value })),
    )
  })

  test('crack: the cracked number breaks in a run of its own length', () => {
    const { scored } = playStep('crack')
    expect(scored.map(values)).toEqual([[3, 3]])
  })

  test('cascade: a fall sets up a second break', () => {
    const { events } = playStep('cascade')
    expect(kinds(events).filter(k => k !== 'dropStep')).toEqual([
      'landed',
      'scored',
      'gravity',
      'scored',
      'spawned',
    ])
  })

  test('push: the seventh link pushes a row up', () => {
    expect(kinds(playStep('push').events)).toContain('rowPushed')
  })

  test('every prompt is two short lines at most, and every title fits the header', () => {
    for (const step of TUTORIAL) {
      for (const text of Object.values(step.prompt)) {
        expect(text.split(/\s+/).length).toBeLessThanOrEqual(16)
      }
      expect(step.title.length).toBeLessThanOrEqual(24)
    }
  })
})
