import * as Phaser from 'phaser'
import { EMPTY, UNBREAKABLE } from '../../../lib/dropchain/links'
import type {
  ActiveLink,
  BoardModel,
  CellValue,
  Fall,
  Position,
  Power,
} from '../../../lib/dropchain/types'
import {
  burstPlan,
  comboLabelFor,
  escalation,
  HALO_TINT,
  lightenHex,
  PARTICLE_LIFE_MS,
  particleSize,
  particleTint,
  reducedEffects,
} from '../fx/effects'
import { splitPoints } from '../score'
import { effectTiming, fallDuration, type Timing } from '../timing'
import {
  CELL,
  COLORS,
  COLS,
  COMBO_TEXT_SCALE,
  cellCenterX,
  cellCenterY,
  cellLeft,
  cellTop,
  GAME_WIDTH,
  GAP,
  ROWS,
} from './layout'
import { LINK_COLOR, powerBolt } from './palette'

/** Draw depth of the burst particles: over tiles and glow groups (depth 0). */
const FX_DEPTH = 10

const colorOf = (value: number): string => LINK_COLOR[value] ?? LINK_COLOR[0]
const hexOf = (value: number): number =>
  Number.parseInt(colorOf(value).slice(1), 16)
// Unbreakable links show a 0, as in its instructions.
const numeralOf = (value: number): string =>
  String(value === UNBREAKABLE ? 0 : value)

const LABEL_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: 'VT323, monospace',
  fontSize: '50px',
  fontStyle: 'bold',
}

/** One block's share of a beat's points, waiting to fly to the score. */
export type Share = { text: Phaser.GameObjects.Text; points: number }

/** The numeral inside a link's brackets. */
const NUMERAL_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: 'VT323, monospace',
  fontSize: '68px',
}

/**
 * A link's brackets: each is an arc of a circle of radius BRACKET_RADIUS,
 * BRACKET_REACH from the cell centre and BRACKET_HALF tall each way.
 */
const BRACKET_RADIUS = 52
const BRACKET_REACH = 34
const BRACKET_HALF = 32
export const BRACKET_WIDTH = 4
/** The staging link's heavier brackets. */
const BRACKET_WIDTH_EMPHASIS = 6

/** Gap between the tally and the COMBO label, and the label's wobble in degrees. */
const COMBO_GAP = 26
const COMBO_WOBBLE = 4

/** A HUD text spot: its anchor, horizontal origin and the width it may fill. */
type Spot = { x: number; y: number; originX: number; width?: number }

/** The beat a power's cleared cells break at (a mid-size break and burst). */
const POWER_BREAK_BEAT = 3

/** Grid line weight (logical px). */
const LINE = 2
/** Point shares: the base font size, the width of a glyph (em) and the block share they may fill. */
const SHARE_BASE = 58
const SHARE_GLYPH = 0.52
const SHARE_FILL = 0.95

/** One link on the board: a container centered on its cell, drawn as "(n)". */
class Tile {
  readonly root: Phaser.GameObjects.Container
  private readonly brackets: Phaser.GameObjects.Graphics
  readonly glow: Phaser.GameObjects.Graphics
  private readonly label: Phaser.GameObjects.Text
  value = EMPTY
  private emphasis = false

  constructor(
    scene: Phaser.Scene,
    parent: Phaser.GameObjects.Container,
    value: number,
    x: number,
    y: number,
  ) {
    this.brackets = scene.add.graphics()
    this.glow = scene.add.graphics().setAlpha(0)
    this.glow.fillStyle(0xffffff, 0.2)
    this.glow.fillRect(-CELL / 2, -CELL / 2, CELL, CELL)
    this.glow.lineStyle(3, 0xffffff, 0.9)
    this.glow.strokeRect(-CELL / 2, -CELL / 2, CELL, CELL)
    this.label = scene.add.text(0, 2, '', NUMERAL_STYLE).setOrigin(0.5)
    this.root = scene.add.container(x, y, [
      this.glow,
      this.brackets,
      this.label,
    ])
    parent.add(this.root)
    this.setValue(value)
  }

  setValue(value: number): void {
    this.value = value
    const g = this.brackets
    const half = Math.asin(BRACKET_HALF / BRACKET_RADIUS)
    g.clear()
    g.lineStyle(
      this.emphasis ? BRACKET_WIDTH_EMPHASIS : BRACKET_WIDTH,
      COLORS.green,
      1,
    )
    // Left bracket bulges left (arc about a centre to its right); right mirrors.
    for (const side of [-1, 1]) {
      const centre = -side * (BRACKET_RADIUS - BRACKET_REACH)
      const mid = side < 0 ? Math.PI : 0
      g.beginPath()
      g.arc(centre, 0, BRACKET_RADIUS, mid - half, mid + half)
      g.strokePath()
    }
    this.label.setText(numeralOf(value)).setColor(colorOf(value))
  }

  /** Heavier brackets for the staging link; the standard ones once landed. */
  setEmphasis(on: boolean): void {
    this.emphasis = on
    this.setValue(this.value)
  }

  destroy(): void {
    this.root.destroy()
  }
}

/**
 * Draws the board: slots, settled links (one Tile each), the staging link and
 * its column guide. `render` snaps to a model; the other methods animate one
 * step of a replay with durations from `timing`.
 */
/** A reusable scored-cells glow: its group, the outline drawn in it and its filter. */
type Halo = {
  group: Phaser.GameObjects.Container
  outline: Phaser.GameObjects.Graphics
  glow: Phaser.Filters.Glow
}

export class BoardView {
  private readonly scene: Phaser.Scene
  private readonly guide: Phaser.GameObjects.Rectangle
  private readonly layer: Phaser.GameObjects.Container
  private readonly fx: Phaser.GameObjects.Container
  private tiles: (Tile | null)[][] = []
  /** Live glow groups, and idle ones kept to reuse (each is a container with one glow filter, created once). */
  private readonly halos = new Set<Halo>()
  private readonly idleHalos: Halo[] = []
  /** Link value of each cell lit by `glow`, by cell index (gone once broken). */
  private readonly scoredValue = new Map<number, number>()
  /** Points shares on the board or flying to the score. */
  private readonly shares = new Set<Phaser.GameObjects.Text>()
  /** Live burst particles (capped by `burstPlan`), and idle ones kept to reuse. */
  private readonly sparks = new Set<Phaser.GameObjects.Rectangle>()
  private readonly idleSparks: Phaser.GameObjects.Rectangle[] = []
  private active: Tile | null = null
  /** Where the staging link is (or is sliding to). */
  private activeX = 0
  private readonly comboText: Phaser.GameObjects.Text
  /** The "COMBO ×n" label beside the tally, from beat 2 of a cascade. */
  private readonly comboLabel: Phaser.GameObjects.Text
  /** Where the COMBO label pops; null: right after the tally. */
  private comboLabelSpot: Spot | null = null
  /** The widest the tally may be drawn (it shrinks to fit); null: no cap. */
  private comboCap: number | null = null
  timing: Timing

  constructor(scene: Phaser.Scene, timing: Timing) {
    this.scene = scene
    this.timing = timing
    this.drawSlots()
    const guideTop = cellTop(1)
    const guideHeight = cellTop(ROWS - 1) + CELL - guideTop
    // Aim guide: a faint stripe under the staging link's column.
    this.guide = scene.add
      .rectangle(0, guideTop + guideHeight / 2, CELL, guideHeight)
      .setFillStyle(COLORS.green, 0.08)
      .setVisible(false)
    this.layer = scene.add.container(0, 0)
    // Above the tiles and the glow groups, which are added later.
    this.fx = scene.add.container(0, 0).setDepth(FX_DEPTH)
    this.comboText = scene.add
      .text(0, 0, '', {
        ...LABEL_STYLE,
        fontSize: `${Math.round(24 * COMBO_TEXT_SCALE)}px`,
        color: COLORS.greenText,
      })
      .setOrigin(0.5)
      .setAlpha(0)
    this.comboLabel = scene.add
      .text(0, 0, '', {
        ...LABEL_STYLE,
        stroke: COLORS.backgroundText,
        strokeThickness: 6,
      })
      .setOrigin(0, 0.5)
      .setAlpha(0)
    this.tiles = this.emptyTiles()
  }

  private emptyTiles(): (Tile | null)[][] {
    return Array.from({ length: ROWS }, () =>
      Array.from({ length: COLS }, () => null),
    )
  }

  /**
   * The grid: one green line on each cell boundary (down the middle of the
   * gap between cells), so neighbours share a line. The staging row is its
   * own fainter band.
   */
  private drawSlots(): void {
    const g = this.scene.add.graphics()
    const bands = [
      { first: 0, last: 0, alpha: 0.35 },
      { first: 1, last: ROWS - 1, alpha: 0.8 },
    ]
    const half = GAP / 2
    const left = cellLeft(0) - half
    const right = cellLeft(COLS - 1) + CELL + half
    for (const { first, last, alpha } of bands) {
      const top = cellTop(first) - half
      const bottom = cellTop(last) + CELL + half
      g.fillStyle(COLORS.cellFill, 1)
      g.fillRect(left, top, right - left, bottom - top)
      g.lineStyle(LINE, COLORS.green, alpha)
      for (let x = 0; x <= COLS; x++) {
        const lx = cellLeft(x) - half
        g.lineBetween(lx, top, lx, bottom)
      }
      for (let y = first; y <= last; y++) {
        g.lineBetween(left, cellTop(y) - half, right, cellTop(y) - half)
      }
      g.lineBetween(left, bottom, right, bottom)
    }
  }

  private tile(value: number, x: number, y: number): Tile {
    return new Tile(
      this.scene,
      this.layer,
      value,
      cellCenterX(x),
      cellCenterY(y),
    )
  }

  /** Stops every board animation and snaps to `model`. */
  render(model: BoardModel): void {
    this.scene.tweens.killAll()
    this.clearHalos()
    this.layer.removeAll(true)
    this.fx.removeAll(true)
    this.comboText.setAlpha(0)
    this.comboLabel.setAlpha(0)
    this.tiles = this.emptyTiles()
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const value = model.grid[y][x]
        if (value !== EMPTY) this.tiles[y][x] = this.tile(value, x, y)
      }
    }
    this.active = null
    this.setActive(model.active, false)
  }

  /** True when the tiles show exactly `model` (values and staging link). */
  shows(model: BoardModel): boolean {
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if ((this.tiles[y][x]?.value ?? EMPTY) !== model.grid[y][x]) {
          return false
        }
      }
    }
    if (!model.active) return this.active === null
    return this.active?.value === model.active.value
  }

  /** Puts `link` in the staging row (fading in), or clears the row. */
  setActive(link: ActiveLink | null, animate = true): void {
    this.active?.destroy()
    this.active = null
    this.guide.setVisible(link !== null)
    if (!link) return
    const tile = this.tile(link.value, link.x, link.y)
    tile.setEmphasis(true)
    this.active = tile
    this.activeX = cellCenterX(link.x)
    this.guide.setX(this.activeX)
    if (animate) {
      tile.root.setAlpha(0)
      this.scene.tweens.add({
        targets: tile.root,
        alpha: 1,
        duration: this.timing.spawn,
      })
    }
  }

  /** Slides the staging link to column `x`. */
  moveActive(x: number): void {
    if (!this.active) return
    this.activeX = cellCenterX(x)
    this.slideX(this.active.root, this.activeX)
    this.slideX(this.guide, cellCenterX(x))
  }

  /** Rejected input: the staging link bumps toward (dx, dy) and back. */
  nudge(dx: number, dy: number): void {
    const tile = this.active
    if (!tile) return
    const axis = dx !== 0 ? 'x' : 'y'
    const home = axis === 'x' ? this.activeX : cellCenterY(0)
    this.scene.tweens.killTweensOf(tile.root)
    tile.root.setAlpha(1).setPosition(this.activeX, cellCenterY(0))
    this.scene.tweens.add({
      targets: tile.root,
      [axis]: home + 10 * (dx || dy),
      duration: this.timing.nudge / 2,
      yoyo: true,
      ease: 'Quad.easeOut',
    })
  }

  private slideX(target: { x: number }, x: number): void {
    this.scene.tweens.killTweensOf(target)
    this.scene.tweens.add({
      targets: target,
      x,
      duration: this.timing.move,
      ease: 'Cubic.easeOut',
    })
  }

  /**
   * Detaches the staging link and drops it `rows` rows to its landing cell,
   * accelerating (one `dropRow` per row overall).
   */
  drop(x: number, y: number, rows: number): void {
    const tile = this.active
    if (!tile) return
    this.active = null
    tile.setEmphasis(false)
    this.guide.setVisible(false)
    this.scene.tweens.killTweensOf(tile.root)
    tile.root.setX(cellCenterX(x)).setAlpha(1)
    this.tiles[y][x] = tile
    this.scene.tweens.add({
      targets: tile.root,
      y: cellCenterY(y),
      duration: rows * this.timing.dropRow,
      ease: 'Quad.easeIn',
    })
  }

  /** The landed link squashes 1 → 0.85 → 1 vertically. */
  land(x: number, y: number): void {
    const tile = this.tiles[y][x]
    if (!tile) return
    tile.root.setY(cellCenterY(y))
    this.scene.tweens.add({
      targets: tile.root,
      scaleY: 0.85,
      duration: this.timing.land / 2,
      yoyo: true,
      ease: 'Quad.easeOut',
    })
  }

  /**
   * Anticipation for cascade beat `beat` (1-based): the chain's cells light
   * up and swell a little more each beat; unlocked 8s show their new value.
   */
  glow(cells: Position[], unlocked: CellValue[], beat: number): void {
    for (const u of unlocked) this.tiles[u.y][u.x]?.setValue(u.value)
    const swell = Math.min(1.15, 1.03 + 0.02 * beat)
    for (const { x, y } of cells) {
      const tile = this.tiles[y][x]
      if (!tile) continue
      this.scoredValue.set(y * COLS + x, tile.value)
      this.scene.tweens.add({
        targets: tile.glow,
        alpha: 1,
        duration: this.timing.glow,
      })
      this.scene.tweens.add({
        targets: tile.root,
        scale: swell,
        duration: this.timing.glow,
      })
    }
  }

  /**
   * A soft glow around `cells` (one group, one filter pass), fading over
   * the glow time, tinted from the cells' link colour. Does nothing without WebGL. Returns whether it was shown.
   */
  halo(cells: Position[], strength: number, alpha: number): boolean {
    if (this.scene.sys.game.renderer.type !== Phaser.WEBGL) return false
    const first = cells[0]
    if (!first) return false
    const tint = lightenHex(
      hexOf(this.scoredValue.get(first.y * COLS + first.x) ?? EMPTY),
      HALO_TINT,
    )
    const halo = this.idleHalos.pop() ?? this.makeHalo()
    const { group, outline, glow } = halo
    outline.clear().lineStyle(2, tint, 1)
    for (const { x, y } of cells) {
      outline.strokeRect(cellLeft(x), cellTop(y), CELL, CELL)
    }
    glow.color = tint
    glow.outerStrength = strength
    group.setAlpha(alpha).setVisible(true)
    this.halos.add(halo)
    this.scene.tweens.add({
      targets: group,
      alpha: 0,
      duration: this.timing.glow + this.timing.break,
      ease: 'Quad.easeOut',
      onComplete: () => this.releaseHalo(halo),
    })
    return true
  }

  /** A glow group with its filter, built once and reused (a filter per beat hitched the frame). */
  private makeHalo(): Halo {
    const outline = this.scene.add.graphics()
    const group = this.scene.add.container(0, 0, [outline]).setVisible(false)
    group.enableFilters()
    // Cheap: low sample count, short reach, inside the group's own bounds.
    // Colour and strength are set per beat.
    const glow = group.filters?.internal.addGlow(
      0xffffff,
      0,
      0,
      1,
      false,
      4,
      12,
    )
    if (!glow) throw new Error('glow filter unavailable')
    return { group, outline, glow }
  }

  private releaseHalo(halo: Halo): void {
    if (!this.halos.delete(halo)) return
    halo.group.setVisible(false)
    this.idleHalos.push(halo)
  }

  private clearHalos(): void {
    for (const halo of [...this.halos]) {
      this.scene.tweens.killTweensOf(halo.group)
      this.releaseHalo(halo)
    }
    // The sparks live in `fx`, which `render` empties and destroys.
    this.sparks.clear()
    this.idleSparks.length = 0
  }

  private takeSpark(size: number, tint: number): Phaser.GameObjects.Rectangle {
    const spark = this.idleSparks.pop()
    if (!spark) {
      const made = this.scene.add.rectangle(0, 0, size, size, tint)
      this.fx.add(made)
      return made
    }
    return spark
      .setSize(size, size)
      .setFillStyle(tint)
      .setAlpha(1)
      .setScale(1)
      .setVisible(true)
  }

  /**
   * A small burst from each scored cell's centre, in the link's own colour:
   * square particles that fly out and fade. Bigger from beat 3; capped per
   * beat and on screen. Returns how many particles were launched.
   */
  burst(cells: Position[], beat: number): number {
    const each = burstPlan(beat, cells.length, this.sparks.size)
    const size = particleSize(beat)
    const reach = 34 + 26 * escalation(beat)
    let launched = 0
    for (const { x, y } of cells) {
      const link = hexOf(this.scoredValue.get(y * COLS + x) ?? EMPTY)
      const cx = cellCenterX(x)
      const cy = cellCenterY(y)
      for (let i = 0; i < each; i++) {
        const angle = ((i + Math.random() * 0.8) / each) * Math.PI * 2
        const dist = reach * (0.6 + Math.random() * 0.4)
        const spark = this.takeSpark(size, particleTint(link, i, each, beat))
          .setPosition(cx, cy)
          .setRotation(Math.random() * Math.PI)
        this.sparks.add(spark)
        launched += 1
        // Full alpha for the first part of the life, then a fade out.
        this.scene.tweens.add({
          targets: spark,
          alpha: 0,
          delay: PARTICLE_LIFE_MS * 0.4,
          duration: PARTICLE_LIFE_MS * 0.6,
        })
        this.scene.tweens.add({
          targets: spark,
          x: cx + Math.cos(angle) * dist,
          y: cy + Math.sin(angle) * dist,
          scale: 0.6,
          duration: PARTICLE_LIFE_MS,
          ease: 'Quad.easeOut',
          onComplete: () => {
            this.sparks.delete(spark)
            this.idleSparks.push(spark.setVisible(false))
          },
        })
      }
    }
    return launched
  }

  /** The beat's cells grow and fade (bigger on later beats), then go. */
  break(cells: Position[], beat: number, duration = this.timing.break): void {
    const scale = Math.min(1.6, 1.2 + 0.06 * (beat - 1))
    for (const { x, y } of cells) {
      const tile = this.tiles[y][x]
      if (!tile) continue
      this.tiles[y][x] = null
      this.scene.tweens.add({
        targets: tile.root,
        scale,
        alpha: 0,
        duration,
        ease: 'Quad.easeOut',
        onComplete: () => tile.destroy(),
      })
    }
  }

  /**
   * Cells a power cleared break like a scored chain (their colours are kept
   * for the burst); shells it cracked show their new number with a small pop.
   */
  clearByPower(cleared: CellValue[], cracked: CellValue[], ms: number): void {
    for (const c of cleared) this.scoredValue.set(c.y * COLS + c.x, c.value)
    this.break(cleared, POWER_BREAK_BEAT, ms)
    for (const c of cracked) {
      const tile = this.tiles[c.y][c.x]
      if (!tile) continue
      tile.setValue(c.value)
      tile.root.setScale(1.25)
      this.scene.tweens.add({
        targets: tile.root,
        scale: 1,
        duration: this.timing.break,
        ease: 'Back.easeOut',
      })
    }
  }

  /**
   * The numbers shuffle: each changed cell flips (scaleX to 0, new number,
   * back to 1), one column after another from the left.
   */
  scramble(
    cells: { to: Position; value: number }[],
    after: (ms: number, run: () => void) => void = (ms, run) => {
      this.scene.time.delayedCall(ms, run)
    },
  ): void {
    const { scramble } = effectTiming(this.timing, reducedEffects())
    const flip = scramble / 3
    const stagger = (scramble - flip) / COLS
    for (const { to, value } of cells) {
      const tile = this.tiles[to.y][to.x]
      if (!tile) continue
      this.scene.tweens.add({
        targets: tile.root,
        scaleX: 0,
        delay: to.x * stagger,
        duration: flip / 2,
        yoyo: true,
        ease: 'Sine.easeIn',
      })
      // On the replay scheduler, not Phaser's Clock: a slow frame must not let
      // the replay finish before the tile's number has flipped.
      after(to.x * stagger + flip / 2, () => tile.setValue(value))
    }
  }

  /**
   * A bolt down column `x`: a yellow zigzag with a white core, and the
   * column flashing white then yellow. Short; the caller skips it when
   * effects are reduced.
   */
  strikeBolt(x: number): void {
    const top = cellTop(1)
    const bottom = cellTop(ROWS - 1) + CELL
    const cx = cellCenterX(x)
    const zig = this.scene.add.graphics()
    // Jagged: a kink at each row centre and one between rows, jittered.
    const kink = (y: number, side: number) =>
      new Phaser.Math.Vector2(
        cx + side * CELL * (0.18 + Math.random() * 0.14),
        y + (Math.random() - 0.5) * CELL * 0.2,
      )
    const points = [new Phaser.Math.Vector2(cx, top)]
    for (let y = 1; y < ROWS; y++) {
      const side = y % 2 === 0 ? -1 : 1
      points.push(kink(cellCenterY(y) - CELL * 0.5, -side))
      points.push(kink(cellCenterY(y), side))
    }
    points.push(new Phaser.Math.Vector2(cx, bottom))
    // A wide soft glow, a yellow body and a bright white-yellow core.
    for (const [width, color, alpha] of [
      [28, powerBolt, 0.3],
      [18, powerBolt, 0.7],
      [9, 0xfffbd0, 1],
    ] as const) {
      zig.lineStyle(width, color, alpha)
      zig.strokePoints(points, false)
    }
    this.fx.add(zig)
    const third = effectTiming(this.timing, reducedEffects()).strike / 3
    this.scene.tweens.add({
      targets: zig,
      alpha: 0,
      duration: third,
      onComplete: () => zig.destroy(),
    })
    const column = this.scene.add
      .rectangle(cx, (top + bottom) / 2, CELL, bottom - top, 0xffffff, 0.7)
      .setAlpha(0.7)
    this.fx.add(column)
    // White first, then yellow: two short fades, one after the other.
    this.scene.tweens.add({
      targets: column,
      alpha: 0.2,
      duration: third,
      onComplete: () => {
        column.setFillStyle(powerBolt, 0.7)
        this.scene.tweens.add({
          targets: column,
          alpha: 0,
          duration: third,
          onComplete: () => column.destroy(),
        })
      },
    })
  }

  /**
   * Each breaking cell shows its share of the beat's points ON the block
   * (`splitPoints`), in the link's own colour. A share of 0 shows nothing.
   * Shares pop in and hold for the director to `fly` to the score; with
   * reduced effects they rise and fade in place instead (nothing to fly).
   * Returns the shares left to fly.
   */
  pop(cells: Position[], points: number, beat: number): Share[] {
    const shares = splitPoints(points, cells.length)
    // Big for a phone, but the widest share still fits its block at the base size.
    const widest = `+${Math.max(...shares)}`.length
    const fit = (CELL * SHARE_FILL) / (widest * SHARE_GLYPH)
    const size = Math.round(Math.min(SHARE_BASE, fit) + 36 * escalation(beat))
    const reduced = reducedEffects()
    const { scorePop, popHold } = this.timing
    const flying: Share[] = []
    shares.forEach((share, i) => {
      if (share <= 0) return
      const { x, y } = cells[i]
      const cx = cellCenterX(x)
      const cy = cellCenterY(y)
      const text = this.scene.add
        .text(cx, cy, `+${share}`, {
          ...LABEL_STYLE,
          fontSize: `${size}px`,
          color: colorOf(this.scoredValue.get(y * COLS + x) ?? EMPTY),
          stroke: COLORS.backgroundText,
          strokeThickness: 9,
        })
        .setOrigin(0.5)
        .setScale(0.4)
      this.fx.add(text)
      this.shares.add(text)
      this.scene.tweens.add({
        targets: text,
        scale: 1,
        duration: this.timing.break,
        ease: 'Back.easeOut',
      })
      if (!reduced) {
        flying.push({ text, points: share })
        return
      }
      // Rises over its life, held fully visible, then fades.
      this.scene.tweens.add({
        targets: text,
        y: cy - 70,
        duration: scorePop,
        ease: 'Quad.easeOut',
      })
      this.scene.tweens.add({
        targets: text,
        alpha: 0,
        delay: popHold,
        duration: scorePop - popHold,
        ease: 'Quad.easeIn',
        onComplete: () => this.dropShare(text),
      })
    })
    return flying
  }

  /** Flies one share up to `target` (the HUD score); `onLand` gets its points. */
  fly(
    { text, points }: Share,
    target: { x: number; y: number },
    duration: number,
    onLand: (points: number) => void,
  ): void {
    this.scene.tweens.add({
      targets: text,
      x: target.x,
      y: target.y,
      scale: 0.5,
      duration,
      ease: 'Cubic.easeIn',
      onComplete: () => {
        this.dropShare(text)
        onLand(points)
      },
    })
  }

  private dropShare(text: Phaser.GameObjects.Text): void {
    this.shares.delete(text)
    text.destroy()
  }

  /** Removes every share still on the board or in flight. */
  clearShares(): void {
    for (const text of this.shares) {
      this.scene.tweens.killTweensOf(text)
      text.destroy()
    }
    this.shares.clear()
  }

  /**
   * Combo readout under the HUD score: "CHAIN ×n +total" (the running cascade
   * sum), punched on every beat.
   */
  combo(n: number, total: number): void {
    this.scene.tweens.killTweensOf(this.comboText)
    this.comboText.setText(`CHAIN ×${n}  +${total}`).setAlpha(1)
    const { width } = this.comboText
    const cap = this.comboCap ?? Number.POSITIVE_INFINITY
    const fit = Math.min(1, cap / width)
    // The punch never swells past the cap (it would touch the dartboard).
    this.comboText.setScale(Math.max(fit, Math.min(fit * 1.35, cap / width)))
    this.scene.tweens.add({
      targets: this.comboText,
      scale: fit,
      duration: this.timing.break,
      ease: 'Back.easeOut',
    })
    if (n >= 2) this.popComboLabel(n)
  }

  /**
   * The "COMBO ×n" label beside the tally: it pops in big and settles, and
   * wobbles a little as it does (no wobble with reduced effects).
   */
  private popComboLabel(n: number): void {
    const { tweens } = this.scene
    const { text, size, color } = comboLabelFor(n)
    const { comboText: tally, comboLabel: label } = this
    const left = tally.x - tally.displayWidth * tally.originX
    const fixed = this.comboLabelSpot
    tweens.killTweensOf(label)
    label
      .setText(text)
      .setFontSize(Math.round(size * COMBO_TEXT_SCALE))
      .setColor(color)
      .setOrigin(fixed?.originX ?? 0, 0.5)
      .setPosition(
        fixed?.x ?? left + tally.width * tally.scaleX + COMBO_GAP,
        fixed?.y ?? tally.y,
      )
      .setAngle(0)
      .setAlpha(1)
    // A long label shrinks to its spot's width instead of running off it.
    if (fixed?.width && label.width > fixed.width) {
      label.setFontSize(
        Math.floor(
          Math.round(size * COMBO_TEXT_SCALE) * (fixed.width / label.width),
        ),
      )
    }
    // The pop swells only as far as the spot's width allows.
    label.setScale(
      Math.min(1.6, (fixed?.width ?? Number.POSITIVE_INFINITY) / label.width),
    )
    tweens.add({
      targets: label,
      scale: 1,
      duration: this.timing.break,
      ease: 'Back.easeOut',
    })
    if (reducedEffects()) return
    label.setAngle(-COMBO_WOBBLE)
    tweens.add({
      targets: label,
      angle: COMBO_WOBBLE,
      duration: this.timing.break / 3,
      yoyo: true,
      repeat: 1,
      ease: 'Sine.easeInOut',
      onComplete: () => label.setAngle(0),
    })
  }

  /** Puts the combo readout at a HUD layout's spot (just under the score). */
  placeCombo({ x, y, originX, width }: Spot, labelSpot?: Spot) {
    this.comboText.setPosition(x, y).setOrigin(originX, 0.5)
    this.comboCap = width ?? null
    this.comboLabelSpot = labelSpot ?? null
  }

  /** Where the combo readout sits (the cascade total flies from here). */
  get comboPosition(): { x: number; y: number } {
    return { x: this.comboText.x, y: this.comboText.y }
  }

  /** Hides the combo readout at once (its total is flying to the score). */
  comboClear(): void {
    this.scene.tweens.killTweensOf(this.comboText)
    this.scene.tweens.killTweensOf(this.comboLabel)
    this.comboText.setAlpha(0)
    this.comboLabel.setAlpha(0)
  }

  /** Fades the combo readout at the end of a cascade. */
  comboEnd(): void {
    if (this.comboText.alpha === 0) return
    this.scene.tweens.add({
      targets: [this.comboText, this.comboLabel],
      alpha: 0,
      duration: this.timing.comboFade,
    })
  }

  /** Cells fall to their new rows with a small settle. Returns the length. */
  fall(falls: Fall[]): number {
    let longest = 0
    const moving = falls.map(f => {
      const tile = this.tiles[f.from.y][f.from.x]
      this.tiles[f.from.y][f.from.x] = null
      return { f, tile }
    })
    for (const { f, tile } of moving) {
      if (!tile) continue
      this.tiles[f.to.y][f.to.x] = tile
      const duration = fallDuration(this.timing, f.rows)
      longest = Math.max(longest, duration)
      this.scene.tweens.add({
        targets: tile.root,
        y: cellCenterY(f.to.y),
        duration,
        ease: 'Back.easeOut',
        easeParams: [1.2],
      })
    }
    return longest
  }

  /** Every row slides up one; a row of 8s rises in at the bottom. */
  pushRow(): void {
    const [staging, , ...rest] = this.tiles
    const row = Array.from({ length: COLS }, (_, x) => {
      const tile = this.tile(UNBREAKABLE, x, ROWS - 1)
      tile.root.setAlpha(0)
      return tile
    })
    this.tiles = [staging, ...rest, row]
    const step = cellCenterY(2) - cellCenterY(1)
    for (let y = 1; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const tile = this.tiles[y][x]
        if (!tile) continue
        tile.root.setY(cellCenterY(y) + step)
        this.scene.tweens.add({
          targets: tile.root,
          y: cellCenterY(y),
          alpha: 1,
          duration: this.timing.rowPush,
          ease: 'Cubic.easeInOut',
        })
      }
    }
  }
}
