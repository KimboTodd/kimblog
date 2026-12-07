/** Options for `createGame`. Nothing here depends on Next or React. */
export type GameOptions = {
  /** URL prefix of the game's audio files, without a trailing slash. */
  assetBase?: string
}

export const DEFAULT_ASSET_BASE = '/assets/blog/dropchain'

/** Keys under which `createGame` stores its options in the game registry. */
export const REGISTRY = {
  assetBase: 'dropchain.assetBase',
} as const
