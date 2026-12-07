/**
 * The Play scene redraws the board by replaying engine events on a view
 * model (game/dropchain/view/replay.ts). No browser page: this checks that
 * replaying every action's events always ends on the engine's final state.
 */
import { expect, test } from '@playwright/test'
import {
  applyEvent,
  applyViewEvent,
  beatsOf,
  mergeFalls,
  modelFromState,
  sameBoard,
  viewOrder,
} from '../../game/dropchain/view/replay'
import {
  createState,
  drop,
  type EngineEvent,
  move,
} from '../../lib/dropchain/engine'
import { createRng } from '../../lib/dropchain/rng'

test('replaying events reproduces the engine state (300 seeded games)', () => {
  let actions = 0
  for (let seed = 1; seed <= 300; seed++) {
    const choose = createRng(seed * 31 + 7)
    let state = createState(seed)
    for (let i = 0; i < 200 && !state.gameOver; i++) {
      const roll = choose.next()
      const result =
        roll < 0.5 ? drop(state) : move(state, roll < 0.75 ? -1 : 1)
      let model = modelFromState(state)
      for (const e of result.events) model = applyEvent(model, e)
      expect(
        sameBoard(model, modelFromState(result.state)),
        `seed ${seed}, action ${i}`,
      ).toBe(true)
      state = result.state
      actions += 1
    }
  }
  expect(actions).toBeGreaterThan(1000)
})

test('the scene order (spawn first) also reproduces the engine state', () => {
  for (let seed = 1; seed <= 300; seed++) {
    let state = createState(seed)
    for (let i = 0; i < 200 && !state.gameOver; i++) {
      const result = i % 3 === 0 ? move(state, i % 2 ? 1 : -1) : drop(state)
      let model = modelFromState(state)
      for (const e of viewOrder(result.events)) model = applyViewEvent(model, e)
      expect(
        sameBoard(model, modelFromState(result.state)),
        `seed ${seed}, action ${i}`,
      ).toBe(true)
      state = result.state
    }
  }
})

test('mergeFalls turns gravity passes into one fall per cell', () => {
  const falls = mergeFalls([
    {
      moves: [
        { from: { x: 0, y: 4 }, to: { x: 0, y: 5 } },
        { from: { x: 0, y: 3 }, to: { x: 0, y: 4 } },
      ],
    },
    {
      moves: [
        { from: { x: 0, y: 5 }, to: { x: 0, y: 6 } },
        { from: { x: 0, y: 4 }, to: { x: 0, y: 5 } },
      ],
    },
  ])
  expect(falls).toEqual([
    { from: { x: 0, y: 4 }, to: { x: 0, y: 6 }, rows: 2 },
    { from: { x: 0, y: 3 }, to: { x: 0, y: 5 }, rows: 2 },
  ])
})

test('beats: one per chain, reading order, points sum to the step', () => {
  let steps = 0
  for (let seed = 1; seed <= 300; seed++) {
    let state = createState(seed)
    for (let i = 0; i < 200 && !state.gameOver; i++) {
      const result = drop(state)
      for (const e of result.events) {
        if (e.type !== 'scored') continue
        const beats = beatsOf(e)
        expect(beats).toHaveLength(e.chains.length)
        expect(beats.reduce((n, b) => n + b.points, 0)).toBe(e.points)
        // Every scored cell breaks exactly once, on some beat.
        const broken = beats.flatMap(b => b.cells.map(c => `${c.x},${c.y}`))
        expect(new Set(broken).size).toBe(broken.length)
        expect(broken.sort()).toEqual(e.cells.map(c => `${c.x},${c.y}`).sort())
        expect(beats.flatMap(b => b.unlocked)).toHaveLength(e.unlocked.length)
        steps += 1
      }
      state = result.state
    }
  }
  expect(steps).toBeGreaterThan(100)
})

test('beats split a two-chain step top-left first', () => {
  const scored: Extract<EngineEvent, { type: 'scored' }> = {
    type: 'scored',
    cells: [
      { x: 0, y: 7, value: 2 },
      { x: 1, y: 7, value: 2 },
      { x: 3, y: 6, value: 2 },
      { x: 3, y: 7, value: 2 },
    ],
    chains: [
      {
        axis: 'row',
        cells: [
          { x: 0, y: 7, value: 2 },
          { x: 1, y: 7, value: 2 },
        ],
      },
      {
        axis: 'column',
        cells: [
          { x: 3, y: 6, value: 2 },
          { x: 3, y: 7, value: 2 },
        ],
      },
    ],
    unlocked: [],
    linksBroken: 4,
    points: 30,
  }
  const beats = beatsOf(scored)
  expect(beats.map(b => b.axis)).toEqual(['column', 'row'])
  // Running totals 10 → 30, as fib(2)·10 then fib(4)·10.
  expect(beats.map(b => b.points)).toEqual([10, 20])
})
