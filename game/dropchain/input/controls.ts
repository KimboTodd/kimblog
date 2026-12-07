import type * as Phaser from 'phaser'
import { CELL, columnAt, GAP } from '../view/layout'
import { classifyGesture } from './swipe'

export type Action = 'left' | 'right' | 'drop' | 'start'

export type ControlHandlers = {
  /** Returns false when the action was ignored (busy, wrong phase, locked). */
  act: (action: Action) => boolean
  /** Tap on a board column: aim there, or drop if already aimed there. */
  aim: (column: number) => boolean
  /** The `M` key. */
  onMute?: () => void
  /** Runs first on every key or pointer press (used to resume audio). */
  onInput?: () => void
}

/**
 * Keyboard: ←/→ move, ↓ drop, S start, M mute (arrow keys are captured so the page
 * doesn't scroll). Pointer: a tap on the board aims or drops (on release, so
 * a swipe never also taps); a quick swipe anywhere off the buttons moves
 * (one column per column-width travelled) or drops (downward). Presses on
 * buttons are handled by the buttons themselves.
 */
export const bindControls = (
  scene: Phaser.Scene,
  handlers: ControlHandlers,
): void => {
  const { act, aim, onInput, onMute } = handlers
  const kb = scene.input.keyboard
  if (kb) {
    kb.addCapture('LEFT,RIGHT,DOWN')
    const onKey =
      (action: Action, allowRepeat: boolean) => (e: KeyboardEvent) => {
        if (e.metaKey || e.ctrlKey || e.altKey) return
        if (e.repeat && !allowRepeat) return
        onInput?.()
        act(action)
      }
    kb.on('keydown-LEFT', onKey('left', true))
    kb.on('keydown-RIGHT', onKey('right', true))
    // No auto-repeat for drop/start: holding ↓ must not chain drops.
    kb.on('keydown-DOWN', onKey('drop', false))
    kb.on('keydown-S', onKey('start', false))
    kb.on('keydown-M', (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      onInput?.()
      onMute?.()
    })
  }

  // Where the current press started: a board column, or neither.
  let pressed: { column: number | null } | null = null
  scene.input.on(
    'pointerdown',
    (pointer: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      onInput?.()
      pressed =
        over.length > 0
          ? null
          : { column: columnAt(pointer.worldX, pointer.worldY) }
    },
  )
  scene.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
    const start = pressed
    pressed = null
    if (!start) return
    // Logical px per CSS px, to judge distance on the screen (the canvas has
    // `zoom` canvas px per logical px).
    const { zoom } = scene.cameras.main
    const { x: toCanvas, y: toCanvasY } = scene.scale.displayScale
    const toLogical = toCanvas / zoom
    const gesture = classifyGesture(
      (pointer.upX - pointer.downX) / toCanvas,
      (pointer.upY - pointer.downY) / toCanvasY,
      pointer.getDuration(),
      (CELL + GAP) / toLogical,
    )
    if (gesture.kind === 'tap') {
      if (start.column !== null) aim(start.column)
    } else if (gesture.kind === 'swipe') {
      if (gesture.direction === 'down') act('drop')
      else {
        for (let i = 0; i < gesture.steps; i++) {
          if (!act(gesture.direction)) break
        }
      }
    }
  })
}

/** Turn keyboard capture off while a DOM overlay (instructions) is open. */
export const setKeyboardCapture = (scene: Phaser.Scene, on: boolean): void => {
  const kb = scene.input.keyboard
  if (!kb) return
  if (on) kb.enableGlobalCapture()
  else kb.disableGlobalCapture()
}
