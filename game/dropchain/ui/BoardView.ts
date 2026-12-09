import * as Phaser from 'phaser'
import { EMPTY, LINK, UNBREAKABLE } from '../../../lib/dropchain/links'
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
import { effectTiming, fallDuration, type Timing } from '../timing'
import { BLOCK, cellTextureKey } from './cellTextures'
import {
  CELL,
  COLORS,
  COLS,
  cellCenterX,
  cellCenterY,
  cellLeft,
  cellTop,
  GAME_WIDTH,
  ROWS,
} from './layout'
import { css, powerBolt } from './palette'

/** Draw depth of the burst particles: over tiles and glow groups (depth 0). */
const FX_DEPTH = 10

const colorOf = (value: number): string => LINK[value]?.color ?? LINK[0].color
/** Mix a hex color toward white so labels stay readable on the dark board. */
const lighten = (hex: number, amount: number): string => {
  const mix = (c: number) => Math.round(c + (255 - c) * amount)
  const [r, g, b] = [hex >> 16, (hex >> 8) & 0xff, hex & 0xff].map(mix)
  return `rgb(${r},${g},${b})`
}
const hexOf = (value: number): number =>
  Number.parseInt(colorOf(value).slice(1), 16)
// Unbreakable links show "(0)", as in the React game and its instructions.
const labelOf = (value: number): string =>
  `(${value === UNBREAKABLE ? 0 : value})`

const LABEL_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: 'VT323, monospace',
  fontSize: '50px',
  fontStyle: 'bold',
}

/** Gap between the tally and the COMBO label, and the label's wobble in degrees. */
const COMBO_GAP = 26
const COMBO_WOBBLE = 4

/** The beat a power's cleared cells break at (a mid-size break and burst). */
const POWER_BREAK_BEAT = 3

/** The standard line weight (logical px), and the heavier emphasis weight. */
const LINE = 2
const LINE_EMPHASIS = 3

/** One link on the board: a container centered on its cell. */
class Tile {
  readonly root: Phaser.GameObjects.Container
  private readonly bg: Phaser.GameObjects.Graphics
  /** The bevelled block (one generated texture per colour), when available. */
  private readonly block: Phaser.GameObjects.Image
  readonly glow: Phaser.GameObjects.Graphics
  private readonly label: Phaser.GameObjects.Text
  value = EMPTY
  private outline = LINE

  constructor(
    scene: Phaser.Scene,
    parent: Phaser.GameObjects.Container,
    value: number,
    x: number,
    y: number,
  ) {
    this.bg = scene.add.graphics()
    this.block = scene.add.image(0, 0, '__DEFAULT').setVisible(false)
    this.glow = scene.add.graphics().setAlpha(0)
    this.glow.lineStyle(3, 0xffffff, 0.9)
    this.glow.strokeRect(-CELL / 2, -CELL / 2, CELL, CELL)
    this.label = scene.add.text(0, 0, '', LABEL_STYLE).setOrigin(0.5)
    this.root = scene.add.container(x, y, [
      this.block,
      this.bg,
      this.glow,
      this.label,
    ])
    parent.add(this.root)
    this.setValue(value)
  }

  setValue(value: number): void {
    this.value = value
    const color = hexOf(value)
    this.bg.clear()
    const key = cellTextureKey(value)
    const bevelled = this.block.scene.textures.exists(key)
    this.block.setVisible(bevelled)
    if (bevelled) {
      this.block.setTexture(key)
      // Heavier emphasis rings the block in its own colour (staging link).
      if (this.outline > LINE) {
        this.bg.lineStyle(this.outline, color, 1)
        this.bg.strokeRect(-BLOCK / 2, -BLOCK / 2, BLOCK, BLOCK)
      }
    } else {
      this.bg.fillStyle(color, 0.22)
      this.bg.fillRect(-CELL / 2, -CELL / 2, CELL, CELL)
      this.bg.lineStyle(this.outline, color, 1)
      this.bg.strokeRect(-CELL / 2, -CELL / 2, CELL, CELL)
    }
    // Black reads on the full-colour block; the fallback keeps lighter text.
    const text = bevelled
      ? '#000000'
      : value === UNBREAKABLE
        ? css(color)
        : lighten(color, 0.35)
    this.label.setText(labelOf(value)).setColor(text)
  }

  /** Heavier outline for the staging link; the standard one once landed. */
  setEmphasis(on: boolean): void {
    this.outline = on ? LINE_EMPHASIS : LINE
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
export class BoardView {
  private readonly scene: Phaser.Scene
  private readonly guide: Phaser.GameObjects.Rectangle
  private readonly layer: Phaser.GameObjects.Container
  private readonly fx: Phaser.GameObjects.Container
  private tiles: (Tile | null)[][] = []
  /** Live glow groups (one container and one filter each). */
  private readonly halos = new Set<Phaser.GameObjects.Container>()
  /** Link value of each cell lit by `glow`, by cell index (gone once broken). */
  private readonly scoredValue = new Map<number, number>()
  /** Live burst particles (capped by `burstPlan`). */
  private readonly sparks = new Set<Phaser.GameObjects.Rectangle>()
  private active: Tile | null = null
  /** Where the staging link is (or is sliding to). */
  private activeX = 0
  private readonly comboText: Phaser.GameObjects.Text
  /** The "COMBO ×n" label beside the tally, from beat 2 of a cascade. */
  private readonly comboLabel: Phaser.GameObjects.Text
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
        fontSize: '24px',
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

  private drawSlots(): void {
    const g = this.scene.add.graphics()
    for (let y = 0; y < ROWS; y++) {
      const staging = y === 0
      for (let x = 0; x < COLS; x++) {
        g.fillStyle(COLORS.cellFill, 1)
        g.fillRect(cellLeft(x), cellTop(y), CELL, CELL)
        g.lineStyle(LINE, COLORS.green, staging ? 0.35 : 0.8)
        g.strokeRect(cellLeft(x), cellTop(y), CELL, CELL)
      }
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
    const outline = this.scene.add.graphics()
    outline.lineStyle(2, tint, 1)
    for (const { x, y } of cells) {
      outline.strokeRect(cellLeft(x), cellTop(y), CELL, CELL)
    }
    const group = this.scene.add.container(0, 0, [outline]).setAlpha(alpha)
    group.enableFilters()
    // Cheap: low sample count, short reach, inside the group's own bounds.
    group.filters?.internal.addGlow(tint, strength, 0, 1, false, 4, 12)
    this.halos.add(group)
    this.scene.tweens.add({
      targets: group,
      alpha: 0,
      duration: this.timing.glow + this.timing.break,
      ease: 'Quad.easeOut',
      onComplete: () => {
        this.halos.delete(group)
        group.destroy()
      },
    })
    return true
  }

  private clearHalos(): void {
    for (const group of this.halos) group.destroy()
    this.halos.clear()
    for (const spark of this.sparks) spark.destroy()
    this.sparks.clear()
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
        const spark = this.scene.add
          .rectangle(cx, cy, size, size, particleTint(link, i, each, beat))
          .setRotation(Math.random() * Math.PI)
        this.fx.add(spark)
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
            spark.destroy()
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
  scramble(cells: { to: Position; value: number }[]): void {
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
      // On the clock, not the tween: a slow frame must not let the replay end
      // (also a clock event) before the number has flipped.
      this.scene.time.delayedCall(to.x * stagger + flip / 2, () =>
        tile.setValue(value),
      )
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
    const points = [new Phaser.Math.Vector2(cx, top)]
    for (let y = 1; y < ROWS; y++) {
      const side = y % 2 === 0 ? -1 : 1
      points.push(
        new Phaser.Math.Vector2(cx + side * CELL * 0.28, cellCenterY(y)),
      )
    }
    points.push(new Phaser.Math.Vector2(cx, bottom))
    for (const [width, color] of [
      [10, powerBolt],
      [4, 0xffffff],
    ] as const) {
      zig.lineStyle(width, color, 1)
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
   * "+points" at the chain's centroid; rises and fades. A beat worth nothing
   * (a lone cell already scored by its row chain) shows no pop.
   */
  pop(chain: Position[], points: number, beat: number): void {
    if (points <= 0) return
    const cx = chain.reduce((n, c) => n + cellCenterX(c.x), 0) / chain.length
    const cy = chain.reduce((n, c) => n + cellCenterY(c.y), 0) / chain.length
    const size = Math.round(30 + 27 * escalation(beat))
    const text = this.scene.add
      .text(cx, cy, `+${points}`, {
        ...LABEL_STYLE,
        fontSize: `${size}px`,
        color: '#ffffff',
        stroke: COLORS.backgroundText,
        strokeThickness: 6,
      })
      .setOrigin(0.5)
    this.fx.add(text)
    // Rises over its life, held fully visible, then fades.
    const { scorePop, popHold } = this.timing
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
      onComplete: () => text.destroy(),
    })
  }

  /**
   * Combo readout under the HUD score: "CHAIN ×n +total" (the running cascade
   * sum), punched on every beat.
   */
  combo(n: number, total: number): void {
    this.scene.tweens.killTweensOf(this.comboText)
    this.comboText.setText(`CHAIN ×${n}  +${total}`).setAlpha(1).setScale(1.35)
    this.scene.tweens.add({
      targets: this.comboText,
      scale: 1,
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
    const left = tally.x - tally.width * tally.originX
    tweens.killTweensOf(label)
    label
      .setText(text)
      .setFontSize(size)
      .setColor(color)
      .setPosition(left + tally.width + COMBO_GAP, tally.y)
      .setAngle(0)
      .setAlpha(1)
      .setScale(1.6)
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
  placeCombo({ x, y, originX }: { x: number; y: number; originX: number }) {
    this.comboText.setPosition(x, y).setOrigin(originX, 0.5)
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
