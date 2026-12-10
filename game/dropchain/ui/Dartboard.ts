import * as Phaser from 'phaser'
import { pipMeter } from '../../../lib/dropchain/pips'
import { bonusMeter } from '../../../lib/dropchain/powers'
import type {
  BonusMeter,
  Orientation,
  PipMeter,
  Power,
} from '../../../lib/dropchain/types'
import { reducedEffects } from '../fx/effects'
import { drawBombIcon } from './bombIcon'
import { HUD } from './layout'
import {
  gridGreen,
  linkBlue,
  linkOrange,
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
/**
 * The wheel is drawn smooth, then into a texture 1/PIXEL as big and shown
 * scaled up with NEAREST filtering: one logical px stepped PIXEL by PIXEL.
 * 1 is the smooth vector look, 4 the old chunky one.
 */
const PIXEL = 3
const TEXTURE_KEY = 'dartboard-pixels'
/** Room around the ring in the texture: the pointer above, a margin around. */
const POINTER_ROOM = 28
const MARGIN = 10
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
/** The icons' outline: bracket green, drawn this much beyond the white shape. */
const OUTLINE = STROKE
/** The bomb's fuse sparks: a small pool reused, one new spark per tick. */
const SPARK_COLORS = [linkYellow, linkOrange, WHITE]
const SPARK_POOL = 8
const SPARK_TICK_MS = 50
const SPARK_LIFE_MS = 320
/** Half-size of an icon, in logical px. */
const ICON = 14

/** One short-lived fuse spark (pooled; `life` <= 0 means free). */
type Spark = {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  color: number
}

const REVEAL_SCALE = 1.25

/** How the board looks: resting, or showing the prize wheel at `rotation`. */
type Mode = { kind: 'rest' } | { kind: 'wheel'; rotation: number }

/**
 * The bottom gauge: an outer ring of 7 green segments (the row push) around a
 * disc of 5 gold wedges (the bonus). When the bonus is full the disc turns
 * into a prize wheel that spins and stops on the power the engine rolled.
 * Drawn as vector arcs with bold gaps into a low-res texture (see `PIXEL`),
 * so it reads pixelated; it carries no wording.
 */
export class Dartboard {
  private readonly root: Phaser.GameObjects.Container
  /** The smooth drawing, off the display list: it feeds `texture`. */
  private readonly gfx: Phaser.GameObjects.Graphics
  private texture: Phaser.Textures.DynamicTexture | null = null
  private readonly image: Phaser.GameObjects.Image
  private readonly sparkGfx: Phaser.GameObjects.Graphics
  private readonly sparks: Spark[] = Array.from({ length: SPARK_POOL }, () => ({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 0,
    color: WHITE,
  }))
  /** Where the bomb's fuse tip is now (root space); null when no bomb shows. */
  private fuseTip: { x: number; y: number } | null = null
  private ring: PipMeter = pipMeter(0)
  private bonus: BonusMeter = bonusMeter(1)
  private mode: Mode = { kind: 'rest' }
  private radius = 92
  /** The power the wheel last stopped on (for the test API). */
  landed: Power | null = null
  /** Spins started so far (for the test API). */
  spins = 0

  constructor(private readonly scene: Phaser.Scene) {
    this.gfx = scene.make.graphics({}, false)
    this.image = scene.add.image(0, 0, '__DEFAULT').setVisible(false)
    this.sparkGfx = scene.add.graphics()
    this.root = scene.add.container(0, 0, [this.image, this.sparkGfx])
    scene.time.addEvent({
      delay: SPARK_TICK_MS,
      loop: true,
      callback: () => this.tickSparks(),
    })
  }

  /** Spawns a spark at the fuse tip (reduced effects: none), ages the rest. */
  private tickSparks(): void {
    const tip = reducedEffects() ? null : this.fuseTip
    const live = this.sparks.filter(s => s.life > 0)
    if (!tip && live.length === 0) return
    const free = this.sparks.find(s => s.life <= 0)
    if (tip && free) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.4
      const speed = 0.03 + Math.random() * 0.04
      free.x = tip.x
      free.y = tip.y
      free.vx = Math.cos(angle) * speed
      free.vy = Math.sin(angle) * speed
      free.life = SPARK_LIFE_MS
      free.color = SPARK_COLORS[Math.floor(Math.random() * SPARK_COLORS.length)]
    }
    const g = this.sparkGfx
    g.clear()
    for (const s of this.sparks) {
      if (s.life <= 0) continue
      s.x += s.vx * SPARK_TICK_MS
      s.y += s.vy * SPARK_TICK_MS
      s.life -= SPARK_TICK_MS
      if (s.life <= 0) continue
      g.fillStyle(s.color, Math.min(1, s.life / (SPARK_LIFE_MS / 2)))
      g.fillCircle(s.x, s.y, 2 + (s.life / SPARK_LIFE_MS) * 2)
    }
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
    this.resizeTexture()
    this.draw()
  }

  /** A texture sized for the current radius (fresh: textures cannot be resized in place). */
  private resizeTexture(): void {
    const { textures } = this.scene
    const reach = this.radius + MARGIN
    const width = Math.ceil((2 * reach) / PIXEL)
    const height = Math.ceil((reach + this.radius + POINTER_ROOM) / PIXEL)
    if (textures.exists(TEXTURE_KEY)) textures.remove(TEXTURE_KEY)
    const texture = textures.addDynamicTexture(
      TEXTURE_KEY,
      width,
      height,
      false,
    )
    if (!texture) return
    texture.setFilter(Phaser.Textures.FilterMode.NEAREST)
    this.texture = texture
    // The wheel's centre sits `radius + POINTER_ROOM` px below the top edge.
    this.image
      .setTexture(TEXTURE_KEY)
      .setOrigin(0.5, (this.radius + POINTER_ROOM) / (height * PIXEL))
      .setScale(PIXEL)
      .setVisible(true)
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
   * `power` (`spin` false: a no-spin pop instead) under the pointer, holds there for `hold`, then (`ms` after the
   * spin started) goes back to the (now empty) bonus disc. With reduced
   * effects it shows the result at once with a short pop.
   */
  spin(power: Power, spin: boolean, ms: number, hold: number): void {
    // The intro powers (`spin` false) get the no-spin reveal.
    if (!spin && !reducedEffects()) {
      this.reveal(power, ms, ms - hold)
      return
    }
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

  /**
   * No spin: the wheel shows `power` under the pointer at once, pops large
   * over `pop`, holds, then (`ms` after the start) the power fires.
   */
  private reveal(power: Power, ms: number, pop: number): void {
    this.spins += 1
    const { tweens } = this.scene
    tweens.killTweensOf(this.root)
    this.mode = { kind: 'wheel', rotation: spinTarget(power, 0, 0) }
    this.root.setScale(0.9)
    this.draw()
    tweens.add({
      targets: this.root,
      scale: REVEAL_SCALE,
      duration: pop,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.landed = power
      },
    })
    this.restAfter(ms)
  }

  /** Back to the resting disc `ms` after the spin started (the power fires). */
  private restAfter(ms: number): void {
    this.scene.time.delayedCall(ms, () => {
      this.mode = { kind: 'rest' }
      this.root.setScale(1)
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
    this.fuseTip = null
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
    this.bake()
  }

  /** Renders the smooth drawing into the low-res texture. */
  private bake(): void {
    const { texture, gfx } = this
    if (!texture) return
    gfx.setScale(1 / PIXEL)
    gfx.setPosition(texture.width / 2, (this.radius + POINTER_ROOM) / PIXEL)
    texture.clear()
    texture.draw(gfx)
    texture.render()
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

  /** An icon: a white shape on a bracket-green outline, so it reads on any wedge. */
  private drawIcon(power: Power, cx: number, cy: number): void {
    const g = this.gfx
    const wide = STROKE + 2 * OUTLINE
    if (power === 'bomb') {
      this.fuseTip = drawBombIcon(g, cx, cy, ICON, STROKE)
    } else if (power === 'bolt') {
      const bolt = () => {
        g.beginPath()
        g.moveTo(cx + 5, cy - ICON)
        g.lineTo(cx - 5, cy + 1)
        g.lineTo(cx + 5, cy + 1)
        g.lineTo(cx - 5, cy + ICON)
        g.strokePath()
      }
      g.lineStyle(wide, gridGreen, 1)
      bolt()
      g.lineStyle(STROKE, WHITE, 1)
      bolt()
    } else {
      // A die showing five: it is the "mix" power.
      const die = () =>
        g.strokeRoundedRect(
          cx - ICON + 2,
          cy - ICON + 2,
          2 * ICON - 4,
          2 * ICON - 4,
          5,
        )
      g.lineStyle(wide, gridGreen, 1)
      die()
      g.lineStyle(STROKE, WHITE, 1)
      die()
      g.fillStyle(WHITE, 1)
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
