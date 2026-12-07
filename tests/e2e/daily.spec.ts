/**
 * Daily puzzle core (pure module, no browser page; runs in the Playwright runner).
 */
import { expect, test } from '@playwright/test'
import {
  attemptToday,
  DAILY_KEY,
  type DailyResult,
  type DailyStorage,
  dailyDate,
  dailySeed,
  loadDaily,
  saveDaily,
  shareText,
} from '../../lib/dropchain/daily'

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

  test('a year of days all differ', () => {
    const seeds = new Set<number>()
    for (let d = 0; d < 366; d++) {
      seeds.add(dailySeed(dailyDate(new Date(2026, 0, 1 + d))))
    }
    expect(seeds.size).toBe(366)
  })
})

test.describe('shareText', () => {
  test('shows date, score, level and a square row', () => {
    expect(shareText(result())).toBe(
      'DropChain 2026-12-07 · score 1234 · level 3\n🟩🟩🟩⬛⬛',
    )
  })

  test('caps squares at five and floors at none', () => {
    expect(shareText(result({ longestChain: 99 }))).toContain('🟩🟩🟩🟩🟩')
    expect(shareText(result({ longestChain: 0 }))).toContain('⬛⬛⬛⬛⬛')
  })

  test('is short and leaks no seed', () => {
    const text = shareText(result())
    expect(text.length).toBeLessThan(80)
    expect(text).not.toContain(String(dailySeed('2026-12-07')))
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
