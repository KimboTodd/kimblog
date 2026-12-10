/**
 * Daily puzzle core (pure module, no browser page; runs in the Playwright runner).
 */

import { expect, test } from '@playwright/test'
import {
  attemptToday,
  DAILY_KEY,
  dailyDate,
  dailySeed,
  loadDaily,
  saveDaily,
  shareText,
} from './daily'
import { createState } from './engine'
import type { DailyResult, DailyStorage } from './types'

const memoryStorage = (initial: Record<string, string> = {}): DailyStorage => {
  const data = { ...initial }
  return {
    getItem: key => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value
    },
  }
}

const result = (over: Partial<DailyResult> = {}): DailyResult => ({
  date: '2026-12-07',
  score: 1234,
  level: 3,
  longestChain: 3,
  ...over,
})

test.describe('dailyDate', () => {
  test('uses local date parts, zero padded', () => {
    expect(dailyDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
    expect(dailyDate(new Date(2026, 11, 31, 0, 0))).toBe('2026-12-31')
    expect(dailyDate(new Date(2028, 1, 29))).toBe('2028-02-29')
  })
})

test.describe('dailySeed', () => {
  test('same date gives the same seed', () => {
    expect(dailySeed('2026-12-07')).toBe(dailySeed('2026-12-07'))
  })

  test('is an unsigned 32-bit integer', () => {
    const seed = dailySeed('2026-12-07')
    expect(Number.isInteger(seed)).toBe(true)
    expect(seed).toBeGreaterThanOrEqual(0)
    expect(seed).toBeLessThan(2 ** 32)
  })

  test('consecutive days differ across month, year and leap-day boundaries', () => {
    const boundaries = [
      ['2026-01-31', '2026-02-01'],
      ['2026-12-31', '2027-01-01'],
      ['2028-02-28', '2028-02-29'],
      ['2028-02-29', '2028-03-01'],
    ] as const
    for (const [a, b] of boundaries) {
      expect(dailySeed(a), `${a} vs ${b}`).not.toBe(dailySeed(b))
    }
  })
})

const URL = 'https://example.com/dropchain'

const board = (): number[][] =>
  Array.from({ length: 7 }, (_, y) =>
    Array.from({ length: 7 }, (_, x) => (y === 6 ? 8 : (x + y) % 8)),
  )

test.describe('shareText', () => {
  test('without a board: header with best combo, then the link', () => {
    expect(shareText(result({ longestChain: 4 }), URL)).toBe(
      `DropChain 2026-12-07 · score 1234 · level 3 · best combo ×4\n${URL}`,
    )
  })

  test('with a board: header, 7 rows of squares, then the link', () => {
    const lines = shareText(result({ board: board() }), URL).split('\n')
    expect(lines).toHaveLength(9)
    expect(lines[1]).toBe('⬛🟨🟥🟦⬜🟪🟧')
    expect(lines[7]).toBe('🟩🟩🟩🟩🟩🟩🟩')
    expect(lines[8]).toBe(URL)
  })

  test('gives every link value its own square', () => {
    const all = [[0, 1, 2, 3, 4, 5, 6, 7, 8]]
    const row = shareText(result({ board: all }), URL).split('\n')[1]
    expect(new Set(row).size).toBe(9)
    expect(row).toBe('⬛🟨🟥🟦⬜🟪🟧🟫🟩')
  })

  test('leaks no seed', () => {
    expect(shareText(result({ board: board() }), URL)).not.toContain(
      String(dailySeed('2026-12-07')),
    )
  })
})

test.describe('loadDaily', () => {
  test('returns null when nothing is stored', () => {
    expect(loadDaily(memoryStorage())).toBeNull()
  })

  for (const [name, raw] of [
    ['bad JSON', '{nope'],
    ['a non-object', '42'],
    ['null', 'null'],
    ['a missing date', '{"score":5}'],
    ['a wrong-typed date', '{"date":20261207,"score":5}'],
    ['a malformed date', '{"date":"yesterday"}'],
  ]) {
    test(`returns null for ${name}`, () => {
      expect(loadDaily(memoryStorage({ [DAILY_KEY]: raw }))).toBeNull()
    })
  }

  test('zeroes wrong-typed numeric fields', () => {
    const raw =
      '{"date":"2026-12-07","score":"x","level":-2,"longestChain":null}'
    expect(loadDaily(memoryStorage({ [DAILY_KEY]: raw }))).toEqual(
      result({ score: 0, level: 0, longestChain: 0 }),
    )
  })

  test('loads an old result without a board, and shares without the grid', () => {
    const raw = '{"date":"2026-12-07","score":1234,"level":3,"longestChain":3}'
    const loaded = loadDaily(memoryStorage({ [DAILY_KEY]: raw }))
    expect(loaded).toEqual(result())
    expect(shareText(loaded as DailyResult, URL).split('\n')).toHaveLength(2)
  })

  test('drops a malformed board but keeps the result', () => {
    for (const bad of ['"x"', '[[1,"a"]]', '[[1,99]]', '[]', '[1,2]']) {
      const raw = `{"date":"2026-12-07","score":1234,"level":3,"longestChain":3,"board":${bad}}`
      expect(loadDaily(memoryStorage({ [DAILY_KEY]: raw }))).toEqual(result())
    }
  })

  test('never throws when storage does', () => {
    const throwing: DailyStorage = {
      getItem: () => {
        throw new Error('denied')
      },
      setItem: () => {
        throw new Error('full')
      },
    }
    expect(loadDaily(throwing)).toBeNull()
    expect(saveDaily(throwing, result())).toBe(false)
  })
})

test.describe('saveDaily', () => {
  test('round-trips a result', () => {
    const storage = memoryStorage()
    expect(saveDaily(storage, result())).toBe(true)
    expect(loadDaily(storage)).toEqual(result())
  })

  test('round-trips the board', () => {
    const storage = memoryStorage()
    saveDaily(storage, result({ board: board() }))
    expect(loadDaily(storage)?.board).toEqual(board())
  })

  test('does not enforce one attempt per day: the caller guards', () => {
    const storage = memoryStorage()
    saveDaily(storage, result({ score: 10 }))
    saveDaily(storage, result({ score: 20 }))
    expect(loadDaily(storage)?.score).toBe(20)
  })
})

test.describe('attemptToday', () => {
  test('is true only for the same date', () => {
    expect(attemptToday(result(), '2026-12-07')).toBe(true)
    expect(attemptToday(result(), '2026-12-08')).toBe(false)
    expect(attemptToday(null, '2026-12-07')).toBe(false)
  })
})

test.describe('a daily game', () => {
  test('the same date seeds the same first link every time', () => {
    const seed = dailySeed('2026-12-07')
    expect(createState(seed).active).toEqual(createState(seed).active)
    expect(createState(seed)).toEqual(createState(dailySeed('2026-12-07')))
  })
})
