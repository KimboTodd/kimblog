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
import { sectorSpan, spinTarget, WHEEL } from './wheel'

/** Stroke weight of the icons and pointer outline: the board's bracket weight. */
const STROKE = 4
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
/** Half-size of an icon, in logical px. */
const ICON = 14

/** How the board looks: resting, or showing the prize wheel at `rotation`. */
type Mode = { kind: 'rest' } | { kind: 'wheel'; rotation: number }

/**
 * The bottom gauge: an outer ring of 7 green segments (the row push) around a
 * disc of 5 gold wedges (the bonus). When the bonus is full the disc turns
 * into a prize wheel that spins and stops on the power the engine rolled.
 * Drawn as smooth vector arcs with bold gaps, like the board's links; it
 * carries no wording.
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

  /** One annular sector as a thick arc stroke, inset so `GAP` px stay clear. */
  private sector(
    from: number,
    to: number,
    index: number,
    count: number,
    rotation: number,
    color: number,
    alpha: number,
  ): void {
    const R = this.radius
    const mid = (R * (from + to)) / 2
    const [a0, a1] = sectorSpan(index, count, mid, GAP)
    const toRad = (deg: number) => ((deg + rotation - 90) * Math.PI) / 180
    const g = this.gfx
    g.lineStyle(R * (to - from), color, alpha)
    g.beginPath()
    g.arc(0, 0, mid, toRad(a0), toRad(a1))
    g.strokePath()
  }

  private draw(): void {
    const { ring, bonus, mode } = this
    this.gfx.clear()
    for (let i = 0; i < ring.total; i++) {
      const alpha = i < ring.filled ? 1 : DIM_ALPHA
      this.sector(RING_FROM, 1, i, ring.total, 0, gridGreen, alpha)
    }
    if (mode.kind === 'wheel') {
      WHEEL.forEach((power, i) => {
        this.sector(
          HUB_TO,
          DISC_TO,
          i,
          WHEEL.length,
          mode.rotation,
          WEDGE_COLORS[power],
          1,
        )
      })
    } else {
      for (let i = 0; i < bonus.total; i++) {
        const lit = i < bonus.filled
        this.sector(
          HUB_TO,
          DISC_TO,
          i,
          bonus.total,
          0,
          lit ? linkYellow : NES_08,
          lit ? 1 : 0.55,
        )
      }
    }
    this.drawPointer()
    if (mode.kind === 'wheel') this.drawIcons(mode.rotation)
  }

  /** A pointer above the ring, tip down: a fixed mark the wheel stops under. */
  private drawPointer(): void {
    const g = this.gfx
    const tip = -this.radius - 4
    g.fillStyle(NES_16, 1)
    g.fillTriangle(-18, tip - 20, 18, tip - 20, 0, tip)
  }

  /** Each wedge's icon: upright, riding the wedge as the wheel turns. */
  private drawIcons(rotation: number): void {
    const reach = this.radius * 0.38
    WHEEL.forEach((power, i) => {
      const rad =
        (((i + 0.5) * 360) / WHEEL.length + rotation) * (Math.PI / 180)
      this.drawIcon(power, Math.sin(rad) * reach, -Math.cos(rad) * reach)
    })
  }

  private drawIcon(power: Power, cx: number, cy: number): void {
    const g = this.gfx
    g.fillStyle(WHITE, 1)
    g.lineStyle(STROKE, WHITE, 1)
    if (power === 'bomb') {
      g.fillCircle(cx, cy + 3, ICON * 0.72)
      g.lineBetween(cx + 4, cy - 6, cx + 8, cy - 12)
      g.fillCircle(cx + 9, cy - 13, 2.5)
    } else if (power === 'bolt') {
      g.beginPath()
      g.moveTo(cx + 5, cy - ICON)
      g.lineTo(cx - 5, cy + 1)
      g.lineTo(cx + 5, cy + 1)
      g.lineTo(cx - 5, cy + ICON)
      g.strokePath()
    } else {
      // A die showing five: it is the "mix" power.
      g.strokeRoundedRect(
        cx - ICON + 2,
        cy - ICON + 2,
        2 * ICON - 4,
        2 * ICON - 4,
        5,
      )
      for (const [dx, dy] of [
        [-1, -1],
        [1, -1],
        [0, 0],
        [-1, 1],
        [1, 1],
      ]) {
        g.fillCircle(cx + dx * 6, cy + dy * 6, 2.5)
      }
    }
  }
}
