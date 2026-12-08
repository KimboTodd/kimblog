/**
 * The tutorial's progress: which step is on screen, the input wording and
 * when a step ends. Owner: tutorial. The scene owns the board and engine
 * state; it supplies them through `TutorialHost` and asks this class only
 * "is a tutorial running" and "what does the current step allow".
 */
import type { Preset } from '../../lib/dropchain/engine'
import type { TutorialInfo } from './testApi'
import {
  type InputMode,
  markTutorialDone,
  TUTORIAL,
  type TutorialStep,
} from './tutorial'
import type { TutorialView } from './view/TutorialView'

export type TutorialHost = {
  /** A step brings a fresh board: load it from `preset`. */
  loadPreset(preset: Preset): void
  /** The last step ended. */
  finished(): void
}

/** First guess at the input before any key or tap: touch on phones. */
export const guessInputMode = (): InputMode => {
  try {
    return window.matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys'
  } catch {
    return 'keys'
  }
}

export class TutorialFlow {
  /** Index of the step on screen; null outside the tutorial. */
  private index: number | null = null
  private mode: InputMode = guessInputMode()

  constructor(
    private readonly view: TutorialView,
    private readonly host: TutorialHost,
  ) {}

  get active(): boolean {
    return this.index !== null
  }

  get step(): TutorialStep | null {
    return this.index === null ? null : TUTORIAL[this.index]
  }

  get info(): TutorialInfo | null {
    const { step, index } = this
    if (!step || index === null) return null
    return {
      id: step.id,
      index,
      total: TUTORIAL.length,
      prompt: step.prompt[this.mode],
    }
  }

  /** Outside the tutorial, always; in it, only over the marked column. */
  allowsDrop(activeX: number | undefined): boolean {
    const { step } = this
    if (!step) return true
    return step.goal === 'drop' && activeX === step.target
  }

  /** Starts (or restarts) from the first step. */
  start(): void {
    this.show(0)
  }

  /** A move step ends when the link reaches its column (and nothing animates). */
  moved(x: number, busy: boolean): void {
    const { step } = this
    if (step?.goal === 'move' && x === step.target && !busy) this.next()
  }

  next(): void {
    if (this.index === null) return
    const next = this.index + 1
    if (next < TUTORIAL.length) {
      this.show(next)
      return
    }
    this.end()
    this.host.finished()
  }

  /** Remembers the tutorial as done and hides it. */
  end(): void {
    markTutorialDone()
    this.index = null
    this.view.hide()
  }

  /** Leaves the tutorial without remembering it as done (for the test API's reset). */
  abandon(): void {
    this.index = null
    this.view.hide()
  }

  setInputMode(mode: InputMode): void {
    if (mode === this.mode) return
    this.mode = mode
    const { step } = this
    if (step) this.view.setPrompt(step, mode)
  }

  private show(index: number): void {
    const step = TUTORIAL[index]
    this.index = index
    if (step.preset) this.host.loadPreset(step.preset)
    this.view.show(step, index, TUTORIAL.length, this.mode)
  }
}
