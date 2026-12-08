/**
 * The Play scene redraws the board by replaying engine events on a view
 * model (game/dropchain/view/replay.ts). No browser page.
 *
 * SEEDS: by seed 5 these games produce every event type and rare case (both
 * game-over reasons, unlocks, 4-step cascades, 3-chain steps, scoring after a
 * row push), and every detectable injected bug in replay.ts (mutation check,
 * Dec 2026) failed by seed 7. So the tests run seeds 5 and 7, not a sweep.
 */

import { expect, test } from '@playwright/test'
import { createState, drop, move } from '../../../lib/dropchain/engine'
import type { EngineEvent } from '../../../lib/dropchain/types'
import {
  applyViewEvent,
  beatsOf,
  mergeFalls,
  modelFromState,
  sameBoard,
  viewOrder,
} from './replay'

const SEEDS = [5, 7]

test(`the scene's replay order reproduces the engine state (seeds ${SEEDS.join(', ')})`, () => {
  let failure: string | null = null
  for (const seed of SEEDS) {
    if (failure) break
    let state = createState(seed)
    for (let i = 0; i < 200 && !state.gameOver && !failure; i++) {
      const result = i % 3 === 0 ? move(state, i % 2 ? 1 : -1) : drop(state)
      let model = modelFromState(state)
      for (const e of viewOrder(result.events)) model = applyViewEvent(model, e)
      if (!sameBoard(model, modelFromState(result.state))) {
        failure = `seed ${seed}, action ${i}`
      }
      state = result.state
    }
  }
  expect(failure).toBeNull()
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

test(`beats: one per chain, each cell once, points sum to the step (seeds ${SEEDS.join(', ')})`, () => {
  let steps = 0
  let failure: string | null = null
  for (const seed of SEEDS) {
    if (failure) break
    let state = createState(seed)
    for (let i = 0; i < 200 && !state.gameOver && !failure; i++) {
      const result = drop(state)
      for (const e of result.events) {
        if (e.type !== 'scored') continue
        const beats = beatsOf(e)
        const key = (c: { x: number; y: number }) => `${c.x},${c.y}`
        const broken = beats.flatMap(b => b.cells.map(key))
        const ok =
          beats.length === e.chains.length &&
          beats.reduce((n, b) => n + b.points, 0) === e.points &&
          new Set(broken).size === broken.length &&
          String(broken.sort()) === String(e.cells.map(key).sort()) &&
          beats.flatMap(b => b.unlocked).length === e.unlocked.length
        if (!ok) failure = `seed ${seed}, drop ${i}`
        steps += 1
      }
      state = result.state
    }
  }
  expect(failure).toBeNull()
  expect(steps).toBeGreaterThan(20)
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
