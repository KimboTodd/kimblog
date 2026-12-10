import type * as Phaser from 'phaser'
import type { TutorialDemo as Demo } from '../../../lib/dropchain/types'
import {
  HALO_TINT,
  lightenHex,
  particleTint,
  reducedEffects,
} from '../fx/effects'
import {
  DEMO_CELL,
  demoLayout,
  demoPhase,
  demoShares,
  runLabel,
} from '../tutorialDemo'
import { COLORS } from './layout'
import { LINK_COLOR } from './palette'

/** Row offsets from the strip's top: points, cell centres, run bracket, caption. */
const POINTS_Y = 14
const CELL_Y = 62
const BRACKET_Y = 100
const LABEL_Y = 122
const CELL_HALF_H = 30
/** The board's link brackets, scaled down to a mini cell. */
const SCALE = DEMO_CELL / 92
const BRACKET_RADIUS = 52 * SCALE
const BRACKET_REACH = 34 * SCALE
const BRACKET_HALF = 32 * SCALE
/** Burst particles per breaking cell, how far they fly and their side. */
const SPARKS = 8
const SPARK_FLY = 42
const SPARK_SIZE = 8

const FONT = 'VT323, monospace'
const hexOf = (value: number): number =>
  Number.parseInt((LINK_COLOR[value] ?? LINK_COLOR[0]).slice(1), 16)
const numeralOf = (value: number): string => String(value === 8 ? 0 : value)

/**
 * The demo strip in the tutorial panel: the row before a drop (with its run
 * bracketed) and after it, where the breaking cells glow, burst into the
 * board's square particles and show their points while the rest stay. The
 * second frame loops off the scene's update, so board renders that kill tweens
 * do not stop it.
 */
export class TutorialDemo {
  private readonly scene: Phaser.Scene
  private readonly root: Phaser.GameObjects.Container
  private readonly sparks: Phaser.GameObjects.Graphics
  private demo: Demo | null = null
  private elapsed = 0
  private glows: Phaser.GameObjects.Rectangle[] = []
  private pops: { text: Phaser.GameObjects.Text; baseY: number }[] = []
  private cracked: Phaser.GameObjects.Text[] = []
  private centres: { x: number; value: number }[] = []

  /**
   * `onHud` runs a function with the HUD camera layer current: the strip's
   * objects are made on every `show`, after the layer was last switched.
   */
  constructor(
    scene: Phaser.Scene,
    x: number,
    top: number,
    private readonly onHud: <T>(make: () => T) => T,
  ) {
    this.scene = scene
    this.sparks = scene.add.graphics()
    this.root = scene.add.container(x, top).setDepth(6).setVisible(false)
  }

  /** Shows `demo` (or nothing) and restarts its loop. */
  show(demo: Demo | undefined): void {
    this.clear()
    this.demo = demo ?? null
    this.root.setVisible(this.demo !== null)
    if (!this.demo) return
    const demoNow = this.demo
    this.onHud(() => this.build(demoNow))
    this.scene.events.on('update', this.tick, this)
  }

  hide(): void {
    this.clear()
    this.root.setVisible(false)
  }

  private clear(): void {
    this.scene.events.off('update', this.tick, this)
    const children = [...this.root.list]
    this.root.removeAll()
    for (const child of children) {
      if (child !== this.sparks) child.destroy()
    }
    this.sparks.clear()
    this.glows = []
    this.pops = []
    this.cracked = []
    this.centres = []
    this.demo = null
    this.elapsed = 0
  }

  private label(
    x: number,
    y: number,
    text: string,
    size: number,
    color: string,
  ) {
    return this.scene.add
      .text(x, y, text, { fontFamily: FONT, fontSize: `${size}px`, color })
      .setOrigin(0.5)
  }

  private build(demo: Demo): void {
    const { scene } = this
    const layout = demoLayout(demo.cells.length)
    const shares = demoShares(demo)
    const items: Phaser.GameObjects.GameObject[] = []
    const brackets = scene.add.graphics()
    items.push(brackets)

    const cellX = (frame: number, i: number): number =>
      frame + layout.cellLeft(i) + DEMO_CELL / 2

    const drawBrackets = (cx: number): void => {
      brackets.lineStyle(3, COLORS.green, 1)
      const half = Math.asin(BRACKET_HALF / BRACKET_RADIUS)
      for (const side of [-1, 1]) {
        const centre = cx - side * (BRACKET_RADIUS - BRACKET_REACH)
        const mid = side < 0 ? Math.PI : 0
        brackets.beginPath()
        brackets.arc(centre, CELL_Y, BRACKET_RADIUS, mid - half, mid + half)
        brackets.strokePath()
      }
    }

    demo.cells.forEach((value, i) => {
      for (const frame of [layout.before, layout.after]) {
        const cx = cellX(frame, i)
        const breaking = frame === layout.after && demo.breaks.includes(i)
        const crack =
          frame === layout.after && demo.cracks?.find(c => c.index === i)
        drawBrackets(cx)
        const shown = crack ? crack.value : value
        const color = breaking
          ? `#${lightenHex(hexOf(shown), HALO_TINT).toString(16).padStart(6, '0')}`
          : (LINK_COLOR[shown] ?? LINK_COLOR[0])
        if (breaking) {
          const glow = scene.add.rectangle(
            cx,
            CELL_Y,
            DEMO_CELL,
            CELL_HALF_H * 2,
            hexOf(shown),
            0.3,
          )
          this.glows.push(glow)
          items.push(glow)
          const k = demo.breaks.indexOf(i)
          const pop = this.label(
            cx,
            POINTS_Y,
            `+${shares[k]}`,
            26,
            COLORS.greenText,
          )
          this.pops.push({ text: pop, baseY: POINTS_Y })
          items.push(pop)
          this.centres.push({ x: cx, value: shown })
        }
        const text = this.label(cx, CELL_Y, numeralOf(shown), 50, color)
        if (crack) this.cracked.push(text)
        items.push(text)
      }
    })

    const runMid =
      layout.before +
      (layout.cellLeft(demo.run[0]) +
        layout.cellLeft(demo.run[1]) +
        DEMO_CELL) /
        2
    const runLeft = layout.before + layout.cellLeft(demo.run[0]) + 4
    const runRight =
      layout.before + layout.cellLeft(demo.run[1]) + DEMO_CELL - 4
    brackets.lineStyle(3, COLORS.green, 1)
    brackets.beginPath()
    brackets.moveTo(runLeft, BRACKET_Y - 6)
    brackets.lineTo(runLeft, BRACKET_Y)
    brackets.lineTo(runRight, BRACKET_Y)
    brackets.lineTo(runRight, BRACKET_Y - 6)
    brackets.strokePath()
    items.push(
      this.label(runMid, LABEL_Y, runLabel(demo), 24, COLORS.greenText),
      this.label(
        layout.before +
          layout.frameWidth +
          (layout.after - layout.before - layout.frameWidth) / 2,
        CELL_Y,
        '→',
        44,
        COLORS.greenText,
      ),
      this.label(
        layout.after + layout.frameWidth / 2,
        LABEL_Y,
        demo.afterLabel,
        24,
        COLORS.greenText,
      ),
    )
    this.root.add([...items, this.sparks])
    this.tick(0, 0)
  }

  private tick(_time: number, delta: number): void {
    this.elapsed += delta
    const { burst } = demoPhase(this.elapsed)
    const still = reducedEffects()
    const pulse = 0.5 + 0.5 * Math.sin(this.elapsed / 120)
    for (const glow of this.glows) glow.setAlpha(0.3 + 0.35 * pulse)
    for (const { text, baseY } of this.pops)
      text.setY(baseY - (still ? 0 : 8 * burst))
    for (const text of this.cracked)
      text.setScale(1 + (still ? 0 : 0.3 * Math.sin(burst * Math.PI)))
    this.sparks.clear()
    if (still || burst >= 1) return
    for (const { x, value } of this.centres) {
      for (let i = 0; i < SPARKS; i++) {
        const angle = (i / SPARKS) * Math.PI * 2 + 0.4
        const dist = SPARK_FLY * (1 - (1 - burst) ** 2)
        this.sparks.fillStyle(
          particleTint(hexOf(value), i, SPARKS, 1),
          1 - burst,
        )
        this.sparks.fillRect(
          x + Math.cos(angle) * dist - SPARK_SIZE / 2,
          CELL_Y + Math.sin(angle) * dist - SPARK_SIZE / 2,
          SPARK_SIZE,
          SPARK_SIZE,
        )
      }
    }
  }
}
