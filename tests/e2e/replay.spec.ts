/**
 * The Play scene redraws the board by replaying engine events on a view
 * model (game/dropchain/view/replay.ts). No browser page: this checks that
 * replaying every action's events always ends on the engine's final state.
 */
import { expect, test } from '@playwright/test'
import {
  applyEvent,
  modelFromState,
  sameBoard,
} from '../../game/dropchain/view/replay'
import { createState, drop, move } from '../../lib/dropchain/engine'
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
