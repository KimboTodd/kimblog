import * as Phaser from 'phaser'

// Imports Phaser: only import from code behind the GameIsland dynamic boundary.
export const EventBus = new Phaser.Events.EventEmitter()

export const EVENTS = {
  sceneReady: 'current-scene-ready',
  /** Game → React: open the instructions modal. */
  showInstructions: 'show-instructions',
  /** React → game: the instructions modal closed. */
  instructionsClosed: 'instructions-closed',
  /** React → game: start the tutorial (from the instructions modal). */
  replayTutorial: 'replay-tutorial',
} as const

/** Listens on the bus until the scene is destroyed. */
export const bindBus = (
  scene: Phaser.Scene,
  handlers: Partial<Record<(typeof EVENTS)[keyof typeof EVENTS], () => void>>,
): void => {
  const entries = Object.entries(handlers)
  for (const [event, fn] of entries) EventBus.on(event, fn)
  scene.events.once(Phaser.Scenes.Events.DESTROY, () => {
    for (const [event, fn] of entries) EventBus.off(event, fn)
  })
}

/** Ready marker for E2E waits (ships in prod; no test API needed). */
export const markSceneReady = (scene: Phaser.Scene): void => {
  const container = scene.scale.parent
  container.dataset.scene = 'play'
  scene.events.once(Phaser.Scenes.Events.DESTROY, () => {
    delete container.dataset.scene
  })
  EventBus.emit(EVENTS.sceneReady, scene)
}
