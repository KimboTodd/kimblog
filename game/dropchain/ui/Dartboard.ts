import type * as Phaser from 'phaser'
import { pipMeter } from '../../../lib/dropchain/pips'
import { bonusMeter } from '../../../lib/dropchain/powers'
import type {
  BonusMeter,
  Orientation,
  PipMeter,
  Power,
} from '../../../lib/dropchain/types'
import { reducedEffects } from '../fx/effects'
import { HUD } from './layout'
import {
  gridGreen,
  linkBlue,
  linkRed,
  linkYellow,
  NES_08,
  NES_16,
} from './palette'
import { inSectorGap, sectorAt, spinTarget, WHEEL } from './wheel'

/** One drawn pixel of the board, in logical px: square, so it stays crisp. */
const PIXEL = 4
/** Bold gaps between segments and wedges, in logical px. */
const GAP = 8
/** Ring and disc edges as fractions of the radius. */
const RING_FROM = 0.76
const DISC_TO = 0.64
const HUB_TO = 0.12
/** The spin: whole turns before the stop, and how far off-centre it may stop. */
const SPIN_TURNS = 4
const STOP_JITTER = 36
/** The wheel's colours, one per power (same order as `WHEEL`). */
const WEDGE_COLORS: Record<Power, number> = {
  bomb: linkRed,
  bolt: linkYellow,
  die: linkBlue,
}
const DIM_ALPHA = 0.22
const WHITE = 0xffffff

/** 7 x 7 icons: '#' is drawn white. */
const ICONS: Record<Power, string[]> = {
  bomb: [
    '....#.#',
    '...#.#.',
    '..###..',
    '.#####.',
    '.#####.',
    '.#####.',
    '..###..',
  ],
  bolt: [
    '....##.',
    '...##..',
    '..##...',
    '.#####.',
    '...##..',
    '..##...',
    '.##....',
  ],
  // A die showing five: it is the "mix" power.
  die: [
    '#######',
    '##...##',
    '#.###.#',
    '#..#..#',
    '#.###.#',
    '##...##',
    '#######',
  ],
}

/** How the board looks: resting, or showing the prize wheel at `rotation`. */
type Mode = { kind: 'rest' } | { kind: 'wheel'; rotation: number }

/**
 * The bottom gauge: an outer ring of 7 green segments (the row push) around a
 * disc of 5 gold wedges (the bonus). When the bonus is full the disc turns
 * into a prize wheel that spins and stops on the power the engine rolled.
 * Everything is drawn as square pixels with bold gaps; it carries no wording.
 */
export class Dartboard {
  private readonly root: Phaser.GameObjects.Container
  private readonly gfx: Phaser.GameObjects.Graphics
  private ring: PipMeter = pipMeter(0)
  private bonus: BonusMeter = bonusMeter(1)
  private mode: Mode = { kind: 'rest' }
  private radius = 92
  /** The power the wheel last stopped on (for the test API). */
  landed: Power | null = null
  /** Spins started so far (for the test API). */
  spins = 0

  constructor(private readonly scene: Phaser.Scene) {
    this.gfx = scene.add.graphics()
    this.root = scene.add.container(0, 0, [this.gfx])
  }

  /** Forgets the landing and spin count (the test API's reset). */
  resetCounts(): void {
    this.landed = null
    this.spins = 0
  }

  place(orientation: Orientation): void {
    const { x, y, radius } = HUD[orientation].dartboard
    this.radius = radius
    this.root.setPosition(x, y)
    this.draw()
  }

  setRing(meter: PipMeter): void {
    this.ring = meter
    this.draw()
  }

  setBonus(meter: BonusMeter): void {
    this.bonus = meter
    this.draw()
  }

  /** A brief swell (the row push is due). Tween-driven, so pause freezes it. */
  pulse(): void {
    this.scene.tweens.killTweensOf(this.root)
    this.root.setScale(1)
    this.scene.tweens.add({
      targets: this.root,
      scale: 1.1,
      duration: 160,
      yoyo: true,
      repeat: 1,
      ease: 'Sine.easeInOut',
    })
  }

  /**
   * The roll: the disc becomes a prize wheel that spins and stops with
   * `power` under the pointer, holds there for `hold`, then (`ms` after the
   * spin started) goes back to the (now empty) bonus disc. With reduced
   * effects it shows the result at once with a short pop.
   */
  spin(power: Power, ms: number, hold: number): void {
    this.spins += 1
    const { tweens } = this.scene
    const offset = (Math.random() * 2 - 1) * STOP_JITTER
    const target = spinTarget(power, SPIN_TURNS, offset)
    const land = () => {
      this.landed = power
    }
    tweens.killTweensOf(this.root)
    if (reducedEffects()) {
      this.mode = { kind: 'wheel', rotation: spinTarget(power, 0, 0) }
      this.draw()
      this.root.setScale(1.2)
      tweens.add({
        targets: this.root,
        scale: 1,
        duration: Math.min(ms, 240),
        onComplete: land,
      })
      this.restAfter(ms)
      return
    }
    this.root.setScale(1.06)
    const turn = { rotation: 0 }
    this.mode = { kind: 'wheel', rotation: 0 }
    this.draw()
    tweens.add({
      targets: this.root,
      scale: 1.12,
      duration: (ms - hold) * 0.3,
      yoyo: true,
      ease: 'Sine.easeInOut',
    })
    tweens.add({
      targets: turn,
      rotation: target,
      duration: ms - hold,
      ease: 'Cubic.easeOut',
      onUpdate: () => {
        this.mode = { kind: 'wheel', rotation: turn.rotation }
        this.draw()
      },
      onComplete: () => {
        this.mode = { kind: 'wheel', rotation: target }
        this.draw()
        this.root.setScale(1)
        land()
      },
    })
    this.restAfter(ms)
  }

  /** Back to the resting disc `ms` after the spin started (the power fires). */
  private restAfter(ms: number): void {
    this.scene.time.delayedCall(ms, () => {
      this.mode = { kind: 'rest' }
      this.draw()
    })
  }

  /** The colour (and alpha) of the pixel at (dx, dy) from the centre, or null. */
  private pixel(dx: number, dy: number): [number, number] | null {
    const r = Math.hypot(dx, dy)
    const R = this.radius
    const angle = (Math.atan2(dx, -dy) * 180) / Math.PI
    if (r >= R * RING_FROM && r <= R) {
      if (inSectorGap(angle, r, this.ring.total, GAP)) return null
      const lit = sectorAt(angle, this.ring.total) < this.ring.filled
      return lit ? [gridGreen, 1] : [gridGreen, DIM_ALPHA]
    }
    if (r > R * DISC_TO || r < R * HUB_TO) return null
    if (this.mode.kind === 'wheel') {
      const turned = angle - this.mode.rotation
      if (inSectorGap(turned, r, WHEEL.length, GAP)) return null
      return [WEDGE_COLORS[WHEEL[sectorAt(turned, WHEEL.length)]], 1]
    }
    if (inSectorGap(angle, r, this.bonus.total, GAP)) return null
    const lit = sectorAt(angle, this.bonus.total) < this.bonus.filled
    return lit ? [linkYellow, 1] : [NES_08, 0.55]
  }

  private draw(): void {
    const g = this.gfx
    const R = this.radius
    const n = Math.ceil(R / PIXEL)
    g.clear()
    for (let j = -n; j < n; j++) {
      const dy = (j + 0.5) * PIXEL
      let start = 0
      let run: [number, number] | null = null
      const flush = (end: number) => {
        if (!run) return
        g.fillStyle(run[0], run[1]).fillRect(
          start * PIXEL,
          j * PIXEL,
          (end - start) * PIXEL,
          PIXEL,
        )
      }
      for (let i = -n; i < n; i++) {
        const next = this.pixel((i + 0.5) * PIXEL, dy)
        if (run && next && run[0] === next[0] && run[1] === next[1]) continue
        flush(i)
        run = next
        start = i
      }
      flush(n)
    }
    this.drawPointer()
    if (this.mode.kind === 'wheel') this.drawIcons(this.mode.rotation)
  }

  /** A pointer above the ring, tip down: a fixed mark the wheel stops under. */
  private drawPointer(): void {
    const g = this.gfx
    const top = -this.radius - 6 * PIXEL
    g.fillStyle(NES_16, 1)
    for (let row = 0; row < 5; row++) {
      const half = 4 - row
      g.fillRect(
        (-half - 0.5) * PIXEL,
        top + row * PIXEL,
        (2 * half + 1) * PIXEL,
        PIXEL,
      )
    }
  }

  /** Each wedge's icon: upright, riding the wedge as the wheel turns. */
  private drawIcons(rotation: number): void {
    const g = this.gfx
    const reach = this.radius * 0.38
    WHEEL.forEach((power, i) => {
      const angle = ((i + 0.5) * 360) / WHEEL.length + rotation
      const rad = (angle * Math.PI) / 180
      const cx = Math.round((Math.sin(rad) * reach) / PIXEL) * PIXEL
      const cy = Math.round((-Math.cos(rad) * reach) / PIXEL) * PIXEL
      const icon = ICONS[power]
      g.fillStyle(WHITE, 1)
      icon.forEach((row, y) => {
        for (let x = 0; x < row.length; x++) {
          if (row[x] === '#')
            g.fillRect(
              cx + (x - 3.5) * PIXEL,
              cy + (y - 3.5) * PIXEL,
              PIXEL,
              PIXEL,
            )
        }
      })
    })
  }
}
