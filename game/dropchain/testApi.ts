import type { EngineState } from '../../lib/dropchain/engine'
import type { Action } from './input/controls'

export type Phase = 'title' | 'playing' | 'over'

/**
 * `window.__DROPCHAIN__`: a read-mostly handle for E2E tests. Installed only
 * when `createGame` gets `testApi: true` (the page passes it for `?e2e=1`).
 */
export type DropchainTestApi = {
  /** The Play scene has been created and accepts input. */
  readonly ready: boolean
  /** No engine events are still being shown (safe to read and act). */
  readonly idle: boolean
  readonly phase: Phase
  /** Replays whose final board differed from the engine state (expect 0). */
  readonly mismatches: number
  /**
   * Accepted actions so far. Phaser queues key events until the next frame,
   * so wait for this to grow before waiting for `idle`.
   */
  readonly actions: number
  /** A copy of the engine state, or null before the first game. */
  state(): EngineState | null
  /** Seed for the next `start` (otherwise random). */
  seed(n: number): void
  /** Same path as keys and buttons; false when ignored (busy, wrong phase). */
  act(action: Action): boolean
}

/** What the Play scene exposes to the test API. */
export type TestTarget = {
  readonly phase: Phase
  readonly idle: boolean
  readonly mismatches: number
  readonly actions: number
  readonly engineState: EngineState | null
  setNextSeed(n: number): void
  act(action: Action): boolean
}

declare global {
  interface Window {
    __DROPCHAIN__?: DropchainTestApi
  }
}

/** Installs the API; returns an uninstaller. */
export const installTestApi = (target: TestTarget): (() => void) => {
  const api: DropchainTestApi = {
    ready: true,
    get idle() {
      return target.idle
    },
    get phase() {
      return target.phase
    },
    get mismatches() {
      return target.mismatches
    },
    get actions() {
      return target.actions
    },
    state: () =>
      target.engineState ? structuredClone(target.engineState) : null,
    seed: n => target.setNextSeed(n),
    act: action => target.act(action),
  }
  window.__DROPCHAIN__ = api
  return () => {
    if (window.__DROPCHAIN__ === api) delete window.__DROPCHAIN__
  }
}
