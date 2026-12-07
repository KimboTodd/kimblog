import * as Phaser from 'phaser'

// Imports Phaser: only import from code behind the GameIsland dynamic boundary.
export const EventBus = new Phaser.Events.EventEmitter()

export const EVENTS = {
  sceneReady: 'current-scene-ready',
} as const
