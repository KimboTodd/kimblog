import type { BestsStorage } from '../../lib/dropchain/bests'

const noStore: BestsStorage = { getItem: () => null, setItem: () => {} }

/**
 * `window.localStorage` for personal bests, or a no-op store where it is
 * missing or throws on access (private mode, blocked cookies).
 */
export const browserBestsStorage = (): BestsStorage => {
  try {
    const { localStorage } = window
    return localStorage
      ? {
          getItem: key => localStorage.getItem(key),
          setItem: (key, value) => localStorage.setItem(key, value),
        }
      : noStore
  } catch {
    return noStore
  }
}
