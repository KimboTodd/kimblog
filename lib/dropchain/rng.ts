/** A random source returning floats in [0, 1). `state` resumes the sequence. */
export type Rng = {
  next: () => number
  readonly state: number
}

/**
 * Seedable mulberry32 PRNG. `createRng(rng.state)` continues the same
 * sequence, so engine states can store a plain number.
 */
export const createRng = (seed: number): Rng => {
  let a = seed >>> 0
  return {
    next: () => {
      a = (a + 0x6d2b79f5) >>> 0
      let t = a
      t = Math.imul(t ^ (t >>> 15), t | 1)
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    },
    get state() {
      return a
    },
  }
}

/** Unseeded source backed by Math.random (for the React game). */
export const mathRandomRng: Rng = { next: () => Math.random(), state: 0 }
