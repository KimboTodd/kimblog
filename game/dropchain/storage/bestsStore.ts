import { loadBests, mergeBests, saveBests } from '../../../lib/dropchain/bests'
import type {
  Bests,
  BestsStorage,
  MergeResult,
} from '../../../lib/dropchain/types'

const noStore: BestsStorage = { getItem: () => null, setItem: () => {} }

/**
 * `window.localStorage` for personal bests, or a no-op store where it is
 * missing or throws on access (private mode, blocked cookies).
 */
const browserBestsStorage = (): BestsStorage => {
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

/** Merges a finished run into the saved bests, saves them and returns the result. */
export const saveRunBests = (run: Bests): MergeResult => {
  const storage = browserBestsStorage()
  const merged = mergeBests(loadBests(storage), run)
  saveBests(storage, merged.bests)
  return merged
}

/** The saved high score (0 when there is none). */
export const savedBestScore = (): number =>
  loadBests(browserBestsStorage()).score
