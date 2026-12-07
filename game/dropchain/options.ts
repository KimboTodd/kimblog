/** Options for `createGame`. Nothing here depends on Next or React. */
export type GameOptions = {
  /** URL prefix of the game's audio files, without a trailing slash. */
  assetBase?: string
  /** Install `window.__DROPCHAIN__` for E2E tests. Off by default. */
  testApi?: boolean
  /** Multiplies every animation duration (E2E runs use < 1). Default 1. */
  timingScale?: number
  /**
   * Run the tutorial on the first Start until it was completed or skipped
   * (remembered in localStorage). Default true.
   */
  tutorial?: boolean
}

export const DEFAULT_ASSET_BASE = '/assets/blog/dropchain'

/** Keys under which `createGame` stores its options in the game registry. */
export const REGISTRY = {
  assetBase: 'dropchain.assetBase',
  testApi: 'dropchain.testApi',
  timingScale: 'dropchain.timingScale',
  tutorial: 'dropchain.tutorial',
} as const
