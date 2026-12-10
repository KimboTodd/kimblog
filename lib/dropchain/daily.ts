/**
 * Daily puzzle core: date, seed, share text and the daily result record.
 * Pure: no DOM, no Phaser; storage is injected like lib/dropchain/bests.ts.
 * Practice mode is never stored; callers just skip saveDaily.
 */
import type { DailyResult, DailyStorage } from './types'

export const DAILY_KEY = 'dropchain:daily'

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

/**
 * One square per link value. The palette has no pink or teal square, so 4
 * (pink) is white and 7 (teal) is brown; shells (8) are green.
 */
const SQUARES: Record<number, string> = {
  0: '⬛',
  1: '🟨',
  2: '🟥',
  3: '🟦',
  4: '⬜',
  5: '🟪',
  6: '🟧',
  7: '🟫',
  8: '🟩',
}

/** One square row per board row; an unknown value reads as empty. */
export const boardGrid = (board: number[][]): string =>
  board
    .map(row => row.map(value => SQUARES[value] ?? SQUARES[0]).join(''))
    .join('\n')

/**
 * Plain-text share, e.g.
 *   DropChain 2026-12-07 · score 1234 · level 3 · best combo ×4
 *   <the 7 x 7 board as squares, when the result has one>
 *   https://example.com/dropchain
 * `url` is the game's address, built by the caller at runtime.
 */
export const shareText = (result: DailyResult, url: string): string => {
  const header = `DropChain ${result.date} · score ${result.score} · level ${result.level} · best combo ×${result.longestChain}`
  const grid = result.board?.length ? [boardGrid(result.board)] : []
  return [header, ...grid, url].join('\n')
}

const count = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.floor(value)
    : 0

/** A stored board, or undefined when absent or malformed (an old result). */
const readBoard = (value: unknown): number[][] | undefined => {
  if (!Array.isArray(value) || value.length === 0) return undefined
  const rows = value.map(row =>
    Array.isArray(row) ? row.map(v => (Number.isInteger(v) ? v : -1)) : [],
  )
  const valid = rows.every(
    row => row.length > 0 && row.every(v => v >= 0 && v <= 8),
  )
  return valid ? rows : undefined
}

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
    const board = readBoard(record.board)
    return {
      date: record.date,
      score: count(record.score),
      level: count(record.level),
      longestChain: count(record.longestChain),
      ...(board && { board }),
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
