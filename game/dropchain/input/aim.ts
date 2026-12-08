/** Pure input rule: the moves that bring the staged link to a tapped column. */

import { move } from '../../../lib/dropchain/engine'
import type { EngineResult, EngineState } from '../../../lib/dropchain/types'
/**
 * Steps the link one column at a time toward `column` until it arrives or a
 * move does nothing. Events are empty when it cannot move at all.
 */
export const walkTo = (state: EngineState, column: number): EngineResult => {
  let result: EngineResult = { state, events: [] }
  if (!state.active) return result
  const dx = Math.sign(column - state.active.x)
  while (result.state.active && result.state.active.x !== column) {
    const step = move(result.state, dx)
    if (step.events.length === 0) break
    result = { state: step.state, events: [...result.events, ...step.events] }
  }
  return result
}
