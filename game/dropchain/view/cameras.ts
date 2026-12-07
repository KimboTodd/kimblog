import * as Phaser from 'phaser'

/**
 * Camera layering: the single place that decides which camera draws what.
 *
 * Two cameras with the same viewport, zoom and scroll:
 * - `board` (the scene's main camera) draws the board: slots, links, aim
 *   guide, "+points" pops and the CHAIN readout. It is the only camera that
 *   shakes.
 * - `hud` is added after it, so it draws on top and is never shaken. It draws
 *   everything else: score, stats, gear, pip meter, hint, ◀ DROP ▶ pad, the
 *   title / game-over overlay, the settings panel, the tutorial panel, the
 *   level-up flash and the pause cover (full-canvas, so they must not shake).
 *
 * The rule: every game object belongs to the layer that was current when it
 * was created. The default is `board`; build HUD objects inside
 * `rig.build('hud', ...)`. Each object is then hidden from the other camera
 * (`cameraFilter`), so nothing renders twice. Objects made later (tween
 * pops) simply take the current layer, i.e. `board`.
 *
 * Input: the hud camera is on top and covers the canvas, so Phaser resolves
 * every pointer through it. Pointer world coordinates are therefore the
 * unshaken layout coordinates, for HUD buttons and board taps alike (a tap
 * on a shaking board lands on the cell's resting position, at most a few px
 * off).
 */
export type Layer = 'board' | 'hud'

export class CameraRig {
  readonly board: Phaser.Cameras.Scene2D.Camera
  readonly hud: Phaser.Cameras.Scene2D.Camera
  private layer: Layer = 'board'

  constructor(scene: Phaser.Scene) {
    this.board = scene.cameras.main
    this.hud = scene.cameras.add(0, 0, this.board.width, this.board.height)
    scene.events.on(
      Phaser.Scenes.Events.ADDED_TO_SCENE,
      (object: Phaser.GameObjects.GameObject) => this.route(object),
    )
  }

  /** Runs `make` with `layer` current: objects it creates go to that layer. */
  build<T>(layer: Layer, make: () => T): T {
    const previous = this.layer
    this.layer = layer
    try {
      return make()
    } finally {
      this.layer = previous
    }
  }

  /** Both cameras to the same size and scroll (the world's top edge). */
  resize(width: number, height: number, scrollY: number): void {
    for (const camera of [this.board, this.hud]) {
      camera.setSize(width, height)
      camera.setScroll(0, scrollY)
    }
  }

  private route(object: Phaser.GameObjects.GameObject): void {
    // Set the bit directly: Camera.ignore skips a container itself.
    const other = this.layer === 'hud' ? this.board : this.hud
    object.cameraFilter |= other.id
  }
}
