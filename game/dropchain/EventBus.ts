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
