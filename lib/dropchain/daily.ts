/**
 * Daily puzzle core: date, seed, share text and the daily result record.
 * Pure: no DOM, no Phaser; storage is injected like lib/dropchain/bests.ts.
 * Practice mode is never stored; callers just skip saveDaily.
 */

export const DAILY_KEY = 'dropchain:daily'

export type DailyResult = {
  /** 'YYYY-MM-DD', the player's local day. */
  date: string
  score: number
  level: number
  longestChain: number
}

export type DailyStorage = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

const pad = (n: number, width: number): string => String(n).padStart(width, '0')

/**
 * The calendar day as 'YYYY-MM-DD' in the user's LOCAL time zone, so a
 * player's daily puzzle rolls over at their own midnight, not UTC's.
 */
export const dailyDate = (now: Date): string =>
  `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1, 2)}-${pad(now.getDate(), 2)}`

/**
 * Deterministic unsigned 32-bit seed from a date string: FNV-1a (32-bit,
 * offset basis 0x811c9dc5, prime 0x01000193) over the UTF-16 code units.
 */
export const dailySeed = (date: string): number => {
  let hash = 0x811c9dc5
  for (let i = 0; i < date.length; i++) {
    hash ^= date.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

export const SHARE_SQUARES = 5

/**
 * Spoiler-free share text, e.g.
 *   DropChain 2026-12-07 · score 1234 · level 3
 *   🟩🟩🟩⬛⬛
 * The squares show the longest chain, capped at SHARE_SQUARES (one green
 * square per link in that cascade). No seed, no board. Under 80 characters.
 */
export const shareText = (result: DailyResult): string => {
  const filled = Math.max(
    0,
    Math.min(SHARE_SQUARES, Math.floor(result.longestChain)),
  )
  const row = '🟩'.repeat(filled) + '⬛'.repeat(SHARE_SQUARES - filled)
  return `DropChain ${result.date} · score ${result.score} · level ${result.level}\n${row}`
}

const count = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.floor(value)
    : 0

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/** Never throws: missing, corrupt or malformed data yields null. */
export const loadDaily = (storage: DailyStorage): DailyResult | null => {
  try {
    const raw = storage.getItem(DAILY_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return null
    const record = parsed as Record<string, unknown>
    if (typeof record.date !== 'string' || !DATE_RE.test(record.date))
      return null
    return {
      date: record.date,
      score: count(record.score),
      level: count(record.level),
      longestChain: count(record.longestChain),
    }
  } catch {
    return null
  }
}

/**
 * Never throws (private mode or a full quota); returns whether it saved.
 * Does not enforce one attempt per day: overwriting is the caller's choice
 * (guard with attemptToday first).
 */
export const saveDaily = (
  storage: DailyStorage,
  result: DailyResult,
): boolean => {
  try {
    storage.setItem(DAILY_KEY, JSON.stringify(result))
    return true
  } catch {
    return false
  }
}

/** True when the stored attempt is for `today` (a dailyDate string). */
export const attemptToday = (
  stored: DailyResult | null,
  today: string,
): boolean => stored !== null && stored.date === today
