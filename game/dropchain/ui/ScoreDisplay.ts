import type * as Phaser from 'phaser'
import { reducedEffects } from '../fx/effects'
import { Scheduler, type Step } from '../scheduler'
import { flightPlan, tallyFadeAt } from '../scoreTimeline'
import type { Timing } from '../timing'
import type { BoardView } from './BoardView'
import type { Hud } from './Hud'

/**
 * Everything the player sees of score: the share pops on the blocks, their
 * flights to the HUD score, the count-up and the CHAIN tally. It runs on its
 * own clock (`tick`), apart from the replay's, so none of it can hold the
 * board's replay or the next drop; shows from several drops overlap freely.
 *
 * The replay only calls `beat` when a chain breaks. While shares are in the
 * air the HUD number lags the engine's; it converges when the last one lands,
 * and BEST always reads the engine's score (see `Hud.floatScore`).
 */
export class ScoreDisplay {
  private readonly clock = new Scheduler()
  private steps: Step[] = []
  private fade: Step | null = null
  private countTween: Phaser.Tweens.Tween | null = null
  /** Shares in the air, and the score the count-up is heading for. */
  private pending = 0
  private target = 0

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly board: BoardView,
    private readonly hud: Hud,
    private readonly timing: () => Timing,
  ) {}

  /** True while a share is in the air or the score is counting up. */
  get counting(): boolean {
    return this.pending > 0 || this.countTween !== null
  }

  /** Moves the display's clock on by one frame. */
  tick(delta: number): void {
    this.clock.advance(delta)
  }

  /**
   * Chain `n` of a cascade broke `cells`, worth `points`; `total` is the
   * cascade's running total for the tally. A new tally replaces an older
   * one at once (the older shares keep flying and still land).
   */
  beat(
    cells: { x: number; y: number }[],
    points: number,
    n: number,
    total: number,
  ): void {
    const { board, hud } = this
    const t = this.timing()
    this.fade?.cancel()
    board.combo(n, total)
    const shares = board.pop(cells, points, n)
    if (reducedEffects()) {
      // Nothing flies: the share pops in place and the score is whole now.
      if (!this.counting) this.target = hud.shownScore
      this.target += points
      hud.setScore(this.target)
    } else {
      if (!this.counting) this.target = hud.shownScore
      if (shares.length > 0) hud.floatScore(true)
      this.pending += shares.length
      const flights = flightPlan(shares.length, t)
      flights.forEach((f, i) => {
        this.steps.push(
          this.clock.after(f.flyAt, () =>
            board.fly(shares[i], hud.scorePosition, t.scoreFly, p =>
              this.land(p),
            ),
          ),
        )
      })
      this.fade = this.clock.after(tallyFadeAt(flights, t), () =>
        board.comboEnd(),
      )
      this.steps.push(this.fade)
      return
    }
    this.fade = this.clock.after(tallyFadeAt([], t), () => board.comboEnd())
    this.steps.push(this.fade)
  }

  /** One share lands: the score counts up to include it. */
  private land(points: number): void {
    const { hud } = this
    const t = this.timing()
    this.pending -= 1
    this.target += points
    const to = this.target
    this.countTween?.remove()
    hud.punchScore(t.scoreCount)
    this.countTween = this.scene.tweens.addCounter({
      from: hud.shownScore,
      to,
      duration: t.scoreCount,
      ease: 'Quad.easeOut',
      onUpdate: tween => hud.setScore(Math.round(tween.getValue() ?? to)),
      onComplete: () => {
        this.countTween = null
        if (this.pending === 0) hud.floatScore(false)
      },
    })
  }

  /** Stops everything at once (a new run): the HUD shows the engine's score. */
  cancel(): void {
    for (const s of this.steps) s.cancel()
    this.steps = []
    this.fade = null
    this.countTween?.remove()
    this.countTween = null
    this.pending = 0
    this.board.clearShares()
    this.board.comboClear()
    this.hud.floatScore(false)
  }
}
