import type * as Phaser from 'phaser'
import { columnAt } from '../view/layout'

export type Action = 'left' | 'right' | 'drop' | 'start'

export type ControlHandlers = {
  /** Returns false when the action was ignored (busy, wrong phase, locked). */
  act: (action: Action) => boolean
  /** Tap on a board column: aim there, or drop if already aimed there. */
  aim: (column: number) => boolean
}

/**
 * Keyboard: ←/→ move, ↓ drop, S start (arrow keys are captured so the page
 * doesn't scroll). Pointer: a tap on the board aims or drops; taps on buttons
 * are handled by the buttons themselves.
 */
export const bindControls = (
  scene: Phaser.Scene,
  handlers: ControlHandlers,
): void => {
  const { act, aim } = handlers
  const kb = scene.input.keyboard
  if (kb) {
    kb.addCapture('LEFT,RIGHT,DOWN')
    const onKey =
      (action: Action, allowRepeat: boolean) => (e: KeyboardEvent) => {
        if (e.metaKey || e.ctrlKey || e.altKey) return
        if (e.repeat && !allowRepeat) return
        act(action)
      }
    kb.on('keydown-LEFT', onKey('left', true))
    kb.on('keydown-RIGHT', onKey('right', true))
    // No auto-repeat for drop/start: holding ↓ must not chain drops.
    kb.on('keydown-DOWN', onKey('drop', false))
    kb.on('keydown-S', onKey('start', false))
  }

  scene.input.on(
    'pointerdown',
    (pointer: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length > 0) return
      const column = columnAt(pointer.worldX, pointer.worldY)
      if (column !== null) aim(column)
    },
  )
}

/** Turn keyboard capture off while a DOM overlay (instructions) is open. */
export const setKeyboardCapture = (scene: Phaser.Scene, on: boolean): void => {
  const kb = scene.input.keyboard
  if (!kb) return
  if (on) kb.enableGlobalCapture()
  else kb.disableGlobalCapture()
}
