/**
 * Personal bests (pure module, no browser page; runs in the Playwright runner).
 */
import { expect, test } from '@playwright/test'
import {
  BESTS_KEY,
  type Bests,
  type BestsStorage,
  emptyBests,
  loadBests,
  mergeBests,
  saveBests,
} from '../../lib/dropchain/bests'

const memoryStorage = (initial: Record<string, string> = {}): BestsStorage => {
  const data = { ...initial }
  return {
    getItem: key => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value
    },
  }
}

const bests = (over: Partial<Bests> = {}): Bests => ({
  ...emptyBests(),
  ...over,
})

test.describe('loadBests', () => {
  test('returns zeros when nothing is stored', () => {
    expect(loadBests(memoryStorage())).toEqual(emptyBests())
  })

  for (const [name, raw] of [
    ['bad JSON', '{nope'],
    ['a non-object', '42'],
    ['null', 'null'],
    ['an empty string', ''],
  ]) {
    test(`returns zeros for ${name}`, () => {
      expect(loadBests(memoryStorage({ [BESTS_KEY]: raw }))).toEqual(
        emptyBests(),
      )
    })
  }

  test('zeroes invalid fields and keeps valid ones', () => {
    const raw = JSON.stringify({
      score: 120,
      longestChain: -3,
      bestDrop: 'lots',
      level: null,
    })
    expect(loadBests(memoryStorage({ [BESTS_KEY]: raw }))).toEqual(
      bests({ score: 120 }),
    )
  })

  test('zeroes NaN and Infinity (stored as null by JSON)', () => {
    const raw = JSON.stringify({ score: Number.NaN, level: Infinity })
    expect(loadBests(memoryStorage({ [BESTS_KEY]: raw }))).toEqual(emptyBests())
  })

  test('returns zeros when storage throws', () => {
    const throwing: BestsStorage = {
      getItem: () => {
        throw new Error('denied')
      },
      setItem: () => {},
    }
    expect(loadBests(throwing)).toEqual(emptyBests())
  })
})

test.describe('saveBests', () => {
  test('round-trips through load', () => {
    const storage = memoryStorage()
    const record = bests({
      score: 900,
      longestChain: 5,
      bestDrop: 340,
      level: 4,
    })
    expect(saveBests(storage, record)).toBe(true)
    expect(loadBests(storage)).toEqual(record)
  })

  test('reports false instead of throwing when storage rejects', () => {
    const full: BestsStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota')
      },
    }
    expect(saveBests(full, bests({ score: 1 }))).toBe(false)
  })
})

test.describe('mergeBests', () => {
  test('first run against zeros sets every field as a new best', () => {
    const run = bests({ score: 50, longestChain: 2, bestDrop: 30, level: 1 })
    const result = mergeBests(emptyBests(), run)
    expect(result.bests).toEqual(run)
    expect(result.deltas).toEqual({
      score: { delta: 50, isNewBest: true },
      longestChain: { delta: 2, isNewBest: true },
      bestDrop: { delta: 30, isNewBest: true },
      level: { delta: 1, isNewBest: true },
    })
  })

  test('improving fields report the delta over the previous best', () => {
    const prev = bests({ score: 100, longestChain: 3, bestDrop: 40, level: 2 })
    const run = bests({ score: 160, longestChain: 3, bestDrop: 90, level: 2 })
    const result = mergeBests(prev, run)
    expect(result.bests).toEqual(run)
    expect(result.deltas.score).toEqual({ delta: 60, isNewBest: true })
    expect(result.deltas.bestDrop).toEqual({ delta: 50, isNewBest: true })
  })

  test('a tie is not a new best', () => {
    const prev = bests({ score: 100 })
    const result = mergeBests(prev, bests({ score: 100 }))
    expect(result.deltas.score).toEqual({ delta: 0, isNewBest: false })
  })

  test('a non-improving run does not lower any stored best', () => {
    const prev = bests({ score: 500, longestChain: 6, bestDrop: 200, level: 5 })
    const run = bests({ score: 80, longestChain: 1, bestDrop: 20, level: 1 })
    const result = mergeBests(prev, run)
    expect(result.bests).toEqual(prev)
    expect(result.deltas.score).toEqual({ delta: -420, isNewBest: false })
    expect(result.deltas.level).toEqual({ delta: -4, isNewBest: false })
  })

  test('mixed run improves only the fields that beat the record', () => {
    const prev = bests({ score: 500, longestChain: 2, bestDrop: 200, level: 5 })
    const run = bests({ score: 80, longestChain: 4, bestDrop: 20, level: 1 })
    const result = mergeBests(prev, run)
    expect(result.bests).toEqual(
      bests({ score: 500, longestChain: 4, bestDrop: 200, level: 5 }),
    )
    expect(result.deltas.longestChain).toEqual({ delta: 2, isNewBest: true })
  })

  test('does not mutate its inputs', () => {
    const prev = bests({ score: 10 })
    const run = bests({ score: 20 })
    mergeBests(prev, run)
    expect(prev).toEqual(bests({ score: 10 }))
    expect(run).toEqual(bests({ score: 20 }))
  })
})
