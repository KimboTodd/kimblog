import {
  attemptToday,
  loadDaily,
  saveDaily,
} from '../../../lib/dropchain/daily'
import type { DailyResult, DailyStorage } from '../../../lib/dropchain/types'

const noStore: DailyStorage = { getItem: () => null, setItem: () => {} }

/**
 * `window.localStorage` for the daily result, or a no-op store where it is
 * missing or throws on access (private mode, blocked cookies).
 */
export const browserDailyStorage = (): DailyStorage => {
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

/** The stored daily result, whatever day it is for; null if none. */
export const storedDaily = (): DailyResult | null =>
  loadDaily(browserDailyStorage())

/**
 * Saves `result` unless today's attempt is already stored (one attempt per
 * day). Returns whether it wrote.
 */
export const saveDailyOnce = (result: DailyResult): boolean => {
  const storage = browserDailyStorage()
  if (attemptToday(loadDaily(storage), result.date)) return false
  return saveDaily(storage, result)
}
