import { expect, test } from '@playwright/test'
import { createState, drop, move } from '../../lib/dropchain/engine'
import type { EngineEvent } from '../../lib/dropchain/types'
import { gridOf, TUTORIAL, TUTORIAL_DONE_KEY, TUTORIAL_SEED } from './tutorial'
import { TutorialFlow } from './tutorialFlow'
import {
  CELL,
  cellCenterX,
  cellCenterY,
  GAP,
  TUTORIAL_PANEL,
} from './view/layout'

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

  test('each step teaches its lesson when played as prompted', () => {
    const outcome: Record<string, string[]> = {}
    let state = createState(TUTORIAL_SEED)
    for (const step of TUTORIAL) {
      if (step.preset) state = createState(TUTORIAL_SEED, step.preset)
      while (state.active && state.active.x !== step.target) {
        state = move(state, step.target - state.active.x).state
      }
      if (step.goal === 'move') continue
      const result = drop(state)
      outcome[step.id] = kinds(result.events).filter(k => k !== 'dropStep')
      state = result.state
      if (step.id === 'unlock') {
        const scored = result.events.find(e => e.type === 'scored')
        expect(scored?.type === 'scored' && scored.unlocked).toHaveLength(1)
      }
    }
    expect(outcome).toEqual({
      drop: ['landed', 'spawned'],
      chain: ['landed', 'scored', 'spawned'],
      unlock: ['landed', 'scored', 'spawned'],
      combo: ['landed', 'scored', 'gravity', 'scored', 'spawned'],
      push: ['landed', 'spawned', 'rowPushed'],
    })
  })
})

test.describe('TutorialFlow.allowsDrop', () => {
  const flow = () =>
    new TutorialFlow(
      { show: () => {}, hide: () => {}, setPrompt: () => {} } as never,
      { loadPreset: () => {}, finished: () => {} },
    )

  test('allows any drop outside the tutorial', () => {
    expect(flow().allowsDrop(0)).toBe(true)
  })

  test('on a move step it allows no drop', () => {
    const f = flow()
    f.start()
    expect(f.step?.goal).toBe('move')
    expect(f.allowsDrop(f.step?.target)).toBe(false)
  })

  test('on a drop step it allows only the marked column', () => {
    const f = flow()
    f.start()
    f.next()
    const target = f.step?.target
    expect(f.step?.goal).toBe('drop')
    expect(f.allowsDrop(target)).toBe(true)
    expect(f.allowsDrop((target ?? 0) + 1)).toBe(false)
    expect(f.allowsDrop(undefined)).toBe(false)
  })
})
